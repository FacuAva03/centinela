// Mail falso: analiza las cabeceras de un mail (el "original") y dice si el remitente es quien dice ser.
import { $, esc, error } from './util.js';

function parsear(crudo) {
  // Solo la parte de cabeceras (hasta la primera línea vacía) y "desplegada" (líneas que siguen con espacio)
  const cab = crudo.replace(/\r\n/g, '\n').split(/\n\s*\n/)[0];
  const lineas = cab.replace(/\n[ \t]+/g, ' ').split('\n');
  const h = {};
  for (const l of lineas) {
    const m = l.match(/^([A-Za-z0-9-]+):\s*(.*)$/);
    if (!m) continue;
    const k = m[1].toLowerCase();
    (h[k] ||= []).push(m[2].trim());
  }
  return h;
}

const dominioDe = s => (s || '').match(/@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/)?.[1]?.toLowerCase() || '';
const raiz = d => d.split('.').slice(-2).join('.');

function resultado(auth, mecanismo) {
  const m = auth.match(new RegExp(`\\b${mecanismo}=(\\w+)`, 'i'));
  return m ? m[1].toLowerCase() : null;
}

function analizar(h) {
  const se = [];
  const from = h.from?.[0] || '';
  const dFrom = dominioDe(from);
  const auth = (h['authentication-results'] || []).join(' ; ') + ' ; ' + (h['arc-authentication-results'] || []).join(' ; ');
  const spf = resultado(auth, 'spf') || (h['received-spf']?.[0]?.match(/^(\w+)/)?.[1]?.toLowerCase() ?? null);
  const dkim = resultado(auth, 'dkim');
  const dmarc = resultado(auth, 'dmarc');

  const pinta = (v, nombre, que) => {
    if (!v) return se.push(['dudoso', `${nombre}: sin dato`, `No hay resultado de ${nombre} en las cabeceras.`]);
    if (v === 'pass') return se.push(['ok', `${nombre}: pass`, que]);
    se.push([v === 'none' || v === 'neutral' || v === 'softfail' ? 'dudoso' : 'mal', `${nombre}: ${v}`, `Falló la verificación ${nombre}.`]);
  };
  pinta(spf, 'SPF', 'El servidor que lo mandó está autorizado por el dominio.');
  pinta(dkim, 'DKIM', 'La firma digital del mail es válida (no fue modificado).');
  pinta(dmarc, 'DMARC', 'El dominio del remitente coincide con el que se verificó.');

  // Nombre visible con un mail distinto adentro: "Mercado Pago <soporte@mercadopago.com>" <x@raro.ru>
  const visible = from.split('<')[0];
  const mailEnNombre = dominioDe(visible);
  if (mailEnNombre && mailEnNombre !== dFrom) se.push(['mal', 'Nombre engañoso', `El nombre muestra un mail de ${esc(mailEnNombre)}, pero en realidad viene de ${esc(dFrom)}.`]);

  const rp = dominioDe(h['return-path']?.[0]);
  if (rp && dFrom && raiz(rp) !== raiz(dFrom)) se.push(['dudoso', 'Return-Path distinto', `Los rebotes van a ${esc(rp)} y no a ${esc(dFrom)}. Normal en mails de newsletters/servicios, raro en mails personales o de bancos.`]);

  const rt = dominioDe(h['reply-to']?.[0]);
  if (rt && dFrom && raiz(rt) !== raiz(dFrom)) se.push(['mal', 'Responder a otro lado', `Si contestás, la respuesta va a ${esc(rt)}, no a ${esc(dFrom)}. Clásico de estafas.`]);

  const mid = dominioDe(h['message-id']?.[0]);
  if (mid && dFrom && raiz(mid) !== raiz(dFrom) && !/google|outlook|amazonses|sendgrid|mailchimp|mcsv|sparkpost|mandrill/.test(mid)) {
    se.push(['dudoso', 'Message-ID de otro dominio', `El ID del mensaje lo generó ${esc(mid)}.`]);
  }

  // Saltos: los Received van del último al primero; tomamos IPs públicas
  const saltos = (h.received || []).map(r => {
    const ip = r.match(/\[(\d{1,3}(?:\.\d{1,3}){3})\]/)?.[1] || r.match(/\((?:[^()]*?)(\d{1,3}(?:\.\d{1,3}){3})(?:[^()]*?)\)/)?.[1] || '';
    const de = r.match(/from\s+([^\s(;]+)/i)?.[1] || '';
    const por = r.match(/by\s+([^\s(;]+)/i)?.[1] || '';
    const cuando = r.split(';').pop().trim();
    return { de, por, ip, cuando };
  }).reverse();

  return { from, dFrom, asunto: h.subject?.[0], fecha: h.date?.[0], se, saltos };
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>¿Este mail es falso?</h2>
      <p class="ayuda">Pegá las cabeceras completas del mail ("original"). Dicen por qué servidores pasó y si el remitente es realmente quien dice ser.</p>
      <details><summary>¿Cómo saco las cabeceras?</summary>
        <p class="ayuda" style="margin-top:8px"><b>Gmail (compu):</b> abrí el mail → ⋮ → <i>Mostrar original</i> → <i>Copiar al portapapeles</i>.<br>
        <b>Outlook web:</b> ⋯ → <i>Ver</i> → <i>Ver origen del mensaje</i>.<br>
        <b>iPhone:</b> la app Mail no las muestra; abrilo desde la compu o desde gmail.com en Safari (versión de escritorio).</p>
      </details>
      <textarea id="p-cab" placeholder="Delivered-To: …&#10;Received: from …&#10;Authentication-Results: …&#10;From: …" spellcheck="false" autocapitalize="off"></textarea>
      <div class="botones"><button id="p-ir">Analizar</button><button id="p-borrar" class="sec">Borrar</button></div>
    </section>
    <section id="p-res" class="tarjeta oculto"></section>`;
  $('#p-ir').onclick = ver;
  $('#p-borrar').onclick = () => { $('#p-cab').value = ''; $('#p-res').classList.add('oculto'); };
}

function ver() {
  const res = $('#p-res');
  res.classList.remove('oculto');
  const h = parsear($('#p-cab').value);
  if (!h.from && !h.received) { res.innerHTML = error('No encontré cabeceras (From, Received…). Copiá el "original" completo.'); return; }
  const a = analizar(h);
  const malas = a.se.filter(s => s[0] === 'mal').length;
  const pasan = a.se.filter(s => s[0] === 'ok').length;
  const ver = malas ? ['roja', 'Tiene señales de mail falso. No hagas clic ni respondas.'] : pasan >= 3 ? ['verde', 'El remitente está verificado. Ojo: eso dice que el mail viene de ese dominio, no que el dominio sea confiable — mirá que sea el oficial.'] : ['', 'No se puede confirmar del todo. Si te pide datos, plata o apuro, desconfiá.'];
  res.innerHTML = `
    <h2>Resultado</h2>
    <dl class="kv">
      <dt>De</dt><dd>${esc(a.from)}</dd>
      ${a.asunto ? `<dt>Asunto</dt><dd>${esc(a.asunto)}</dd>` : ''}
      ${a.fecha ? `<dt>Fecha</dt><dd>${esc(a.fecha)}</dd>` : ''}
    </dl>
    <div class="alerta ${ver[0]}">${ver[1]}</div>
    <ul class="lista">${a.se.map(([c, t, d]) => `<li><span class="etiqueta ${c}">${c === 'ok' ? 'OK' : c === 'mal' ? 'MAL' : 'OJO'}</span><span class="crece">${t}<small>${d}</small></span></li>`).join('')}</ul>
    ${a.dFrom ? `<div class="botones"><a class="boton chico sec" href="#red/dominio" data-dominio="${esc(a.dFrom)}">Investigar ${esc(a.dFrom)}</a></div>` : ''}
    ${a.saltos.length ? `<h3>Camino del mail (${a.saltos.length} saltos)</h3>
      <ul class="lista">${a.saltos.map((s, i) => `<li><span class="crece">${i + 1}. ${esc(s.de || '?')} → ${esc(s.por || '?')}<small>${esc(s.cuando)}</small></span>${s.ip && !/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s.ip) ? `<a class="boton chico sec" href="#red/ip" data-ip="${esc(s.ip)}">${esc(s.ip)}</a>` : ''}</li>`).join('')}</ul>` : ''}`;
}
