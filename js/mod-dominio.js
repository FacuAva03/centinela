// Dominio: DNS (Google DNS por HTTPS), dueño y fechas (RDAP), seguridad del mail (SPF/DMARC),
// subdominios (certificados en Cert Spotter) y cabeceras de seguridad de la web (vía Worker).
import { $, esc, pedirJSON, pedir, cargando, error, fecha, limpiarDominio, urlWorker } from './util.js';

const TIPOS = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'CAA'];

async function dns(nombre, tipo) {
  const { datos } = await pedirJSON(`https://dns.google/resolve?name=${encodeURIComponent(nombre)}&type=${tipo}`);
  return (datos?.Answer || []).filter(a => a.type === { A: 1, AAAA: 28, CNAME: 5, MX: 15, NS: 2, TXT: 16, CAA: 257 }[tipo]).map(a => a.data);
}

// Dominio registrable aproximado (para RDAP): "www.foo.com.ar" → "foo.com.ar"
function registrable(host) {
  const p = host.split('.');
  const dobles = /^(com|net|org|gob|gov|edu|co|mil|int|tur|ac)$/;
  if (p.length > 2 && dobles.test(p[p.length - 2]) && p[p.length - 1].length === 2) return p.slice(-3).join('.');
  return p.slice(-2).join('.');
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Investigar un dominio</h2>
      <p class="ayuda">Quién lo registró y cuándo (los sitios truchos suelen tener días de vida), a dónde apunta, si sus mails se pueden falsificar, subdominios y qué tan bien configurada está la web.</p>
      <div class="fila">
        <input id="d-valor" type="search" placeholder="ejemplo.com.ar" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" inputmode="url">
        <button id="d-ir">Investigar</button>
      </div>
    </section>
    <div id="d-res"></div>`;
  const ir = () => investigar(limpiarDominio($('#d-valor').value));
  $('#d-ir').onclick = ir;
  $('#d-valor').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
  const previa = sessionStorage.getItem('centinela.dominio');
  if (previa) { sessionStorage.removeItem('centinela.dominio'); $('#d-valor').value = previa; ir(); }
}

let corrida = 0; // cada consulta sube el número; las respuestas de una vieja se descartan

async function investigar(host) {
  const res = $('#d-res');
  if (!host || !host.includes('.')) { res.innerHTML = `<section class="tarjeta">${error('Escribí un dominio, por ejemplo ejemplo.com')}</section>`; return; }
  $('#d-valor').value = host;
  const base = registrable(host);
  const miCorrida = ++corrida;
  res.innerHTML = `
    <section class="tarjeta"><h2>Registro (whois)</h2><div id="d-rdap">${cargando()}</div></section>
    <section class="tarjeta"><h2>DNS</h2><div id="d-dns">${cargando()}</div></section>
    <section class="tarjeta"><h2>Mails falsos</h2><div id="d-mail">${cargando()}</div></section>
    <section class="tarjeta"><h2>Web</h2><div id="d-web">${cargando()}</div></section>
    <section class="tarjeta"><h2>Subdominios</h2><div id="d-sub">${cargando('Buscando en certificados emitidos…')}</div></section>`;

  // Escribe solo si seguimos en la misma consulta y el bloque sigue en pantalla (evita escribir sobre null al navegar).
  const poner = (id, h) => { if (miCorrida !== corrida) return; const el = $('#' + id); if (el) el.innerHTML = h; };
  rdap(base).then(h => poner('d-rdap', h)).catch(e => poner('d-rdap', error(e.message)));
  registros(host).then(h => poner('d-dns', h)).catch(e => poner('d-dns', error(e.message)));
  mail(base).then(h => poner('d-mail', h)).catch(e => poner('d-mail', error(e.message)));
  web(host).then(h => poner('d-web', h)).catch(e => poner('d-web', error(e.message)));
  subdominios(base).then(h => poner('d-sub', h)).catch(e => poner('d-sub', error(e.message)));
}

async function rdap(dominio) {
  const r = await pedir(`https://rdap.org/domain/${encodeURIComponent(dominio)}`);
  if (r.status === 404) return '<p class="tenue">El registro no publica datos por RDAP (o el dominio no existe).</p>';
  if (!r.ok) throw new Error(`RDAP respondió ${r.status}`);
  const d = await r.json();
  const ev = t => d.events?.find(e => e.eventAction === t)?.eventDate;
  const creado = ev('registration');
  const dias = creado ? Math.floor((Date.now() - new Date(creado)) / 864e5) : null;
  const entidad = rol => {
    const e = d.entities?.find(x => x.roles?.includes(rol));
    if (!e) return null;
    const v = e.vcardArray?.[1] || [];
    return v.find(x => x[0] === 'fn')?.[3] || v.find(x => x[0] === 'org')?.[3] || e.handle || null;
  };
  return `
    ${dias !== null && dias < 90 ? `<div class="alerta roja"><b>Dominio nuevo: ${dias} días.</b> Los sitios de estafa casi siempre son recién creados.</div>` : ''}
    <dl class="kv">
      <dt>Dominio</dt><dd>${esc(d.ldhName || dominio)}</dd>
      <dt>Creado</dt><dd>${fecha(creado)}${dias !== null ? ` <span class="tenue">(${dias} días)</span>` : ''}</dd>
      <dt>Vence</dt><dd>${fecha(ev('expiration'))}</dd>
      <dt>Último cambio</dt><dd>${fecha(ev('last changed'))}</dd>
      <dt>Registrador</dt><dd>${esc(entidad('registrar') || '—')}</dd>
      <dt>Titular</dt><dd>${esc(entidad('registrant') || 'oculto / no publicado')}</dd>
      <dt>Estado</dt><dd>${esc((d.status || []).join(', ') || '—')}</dd>
      <dt>Servidores</dt><dd>${(d.nameservers || []).map(n => esc(n.ldhName?.toLowerCase())).join('<br>') || '—'}</dd>
    </dl>`;
}

async function registros(host) {
  const todos = await Promise.all(TIPOS.map(t => dns(host, t).then(v => [t, v]).catch(() => [t, []])));
  const filas = todos.filter(([, v]) => v.length);
  if (!filas.length) return '<p class="tenue">No tiene registros DNS (¿existe el dominio?).</p>';
  const ips = todos.find(([t]) => t === 'A')?.[1] || [];
  return `<dl class="kv">${filas.map(([t, v]) => `<dt>${t}</dt><dd>${v.slice(0, 12).map(x => esc(x.length > 160 ? x.slice(0, 160) + '…' : x)).join('<br>')}</dd>`).join('')}</dl>
    ${ips.length ? `<div class="botones">${ips.slice(0, 4).map(ip => `<a class="boton chico sec" href="#red/ip" data-ip="${esc(ip)}">Investigar ${esc(ip)}</a>`).join('')}</div>` : ''}`;
}

async function mail(dominio) {
  const [txt, dmarc, mx] = await Promise.all([dns(dominio, 'TXT'), dns('_dmarc.' + dominio, 'TXT'), dns(dominio, 'MX')]);
  const spf = txt.map(t => t.replace(/^"|"$/g, '').replace(/" "/g, '')).find(t => t.startsWith('v=spf1'));
  const dm = dmarc.map(t => t.replace(/^"|"$/g, '').replace(/" "/g, '')).find(t => t.startsWith('v=DMARC1'));
  const politica = dm?.match(/;\s*p=(\w+)/)?.[1];
  const items = [];
  if (!mx.length) items.push(['info', 'Sin MX', 'Este dominio no recibe mails.']);
  if (!spf) items.push(['mal', 'Sin SPF', 'No dice qué servidores pueden mandar mails en su nombre.']);
  else if (/[~?]all/.test(spf)) items.push(['dudoso', 'SPF blando', `Termina en ${spf.match(/[~?]all/)[0]}: los mails falsos se marcan pero no se rechazan.`]);
  else items.push(['ok', 'SPF estricto', '-all: los servidores no autorizados se rechazan.']);
  if (!dm) items.push(['mal', 'Sin DMARC', 'Cualquiera puede mandar mails haciéndose pasar por este dominio y muchos llegan a la bandeja.']);
  else if (politica === 'none') items.push(['dudoso', 'DMARC en "none"', 'Solo monitorea: no frena los mails falsos.']);
  else items.push(['ok', `DMARC en "${esc(politica)}"`, 'Los mails falsos se mandan a spam o se rechazan.']);
  return `<ul class="lista">${items.map(([c, t, d]) => `<li><span class="etiqueta ${c}">${t}</span><span class="crece">${d}</span></li>`).join('')}</ul>
    ${spf ? `<details><summary>Ver registros</summary><div class="salida">${esc(spf)}${dm ? '\n\n' + esc(dm) : ''}</div></details>` : ''}`;
}

const CABECERAS = [
  ['strict-transport-security', 'HSTS', 'Obliga a usar HTTPS.'],
  ['content-security-policy', 'CSP', 'Limita qué scripts pueden correr (frena XSS).'],
  ['x-frame-options', 'X-Frame-Options', 'Evita que la metan en un iframe (clickjacking).'],
  ['x-content-type-options', 'X-Content-Type-Options', 'Evita que el navegador "adivine" tipos de archivo.'],
  ['referrer-policy', 'Referrer-Policy', 'Controla qué URL se filtra al salir del sitio.'],
  ['permissions-policy', 'Permissions-Policy', 'Limita cámara, micrófono, ubicación, etc.'],
];

async function web(host) {
  const base = urlWorker();
  if (!base) return '<p class="tenue">Para revisar las cabeceras de seguridad hace falta el Worker (Ajustes).</p>';
  const r = await pedir(`${base}/cabeceras?host=${encodeURIComponent(host)}`, {}, 20000);
  if (!r.ok) throw new Error(`El Worker respondió ${r.status}`);
  const d = await r.json();
  if (d.error) return error(d.error);
  const h = d.cabeceras || {};
  const tiene = CABECERAS.filter(([k]) => h[k]).length;
  const nota = d.https ? Math.round((tiene / CABECERAS.length) * 10) : 0;
  return `
    <dl class="kv">
      <dt>URL final</dt><dd>${esc(d.final)}</dd>
      <dt>Estado</dt><dd>${esc(d.status)}</dd>
      <dt>HTTPS</dt><dd>${d.https ? '<span class="ok">sí</span>' : '<span class="mal">no</span>'}</dd>
      ${h.server ? `<dt>Servidor</dt><dd>${esc(h.server)}</dd>` : ''}
      ${h['x-powered-by'] ? `<dt>Tecnología</dt><dd>${esc(h['x-powered-by'])} <span class="dudoso">(filtra versión)</span></dd>` : ''}
      <dt>Nota</dt><dd><b class="${nota >= 7 ? 'ok' : nota >= 4 ? 'dudoso' : 'mal'}">${nota}/10</b> en cabeceras de seguridad</dd>
    </dl>
    <ul class="lista">${CABECERAS.map(([k, n, desc]) => `<li><span class="etiqueta ${h[k] ? 'ok' : 'mal'}">${h[k] ? 'SÍ' : 'NO'}</span><span class="crece">${n}<small>${desc}</small></span></li>`).join('')}</ul>`;
}

async function subdominios(dominio) {
  const r = await pedir(`https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(dominio)}&include_subdomains=true&expand=dns_names`, {}, 25000);
  if (r.status === 429) return '<p class="tenue">Cert Spotter está limitando consultas (10 por hora). Probá más tarde.</p>';
  if (!r.ok) throw new Error(`Cert Spotter respondió ${r.status}`);
  const certs = await r.json();
  const set = new Set();
  for (const c of certs) for (const n of c.dns_names || []) {
    const limpio = n.replace(/^\*\./, '').toLowerCase();
    if (limpio === dominio || limpio.endsWith('.' + dominio)) set.add(limpio);
  }
  const lista = [...set].sort();
  if (!lista.length) return '<p class="tenue">No aparecen subdominios en certificados públicos.</p>';
  return `<p class="tenue">${lista.length} encontrados en certificados SSL emitidos:</p>
    <div class="salida">${lista.map(esc).join('\n')}</div>
    <div class="botones"><button class="chico sec" data-copiar="${esc(lista.join('\n'))}">Copiar lista</button></div>`;
}
