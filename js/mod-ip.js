// IP: ubicación aproximada y proveedor (ipwho.is), puertos que ve internet (Shodan InternetDB)
// y nombre inverso (PTR por Google DNS).
import { $, esc, pedirJSON, cargando, error, esIPv4, esIPv6 } from './util.js';

const PUERTOS = {
  21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 80: 'HTTP', 110: 'POP3', 111: 'RPC', 135: 'RPC Windows', 139: 'NetBIOS',
  143: 'IMAP', 161: 'SNMP', 443: 'HTTPS', 445: 'SMB', 554: 'RTSP (cámaras)', 1723: 'PPTP', 1883: 'MQTT', 1900: 'UPnP', 3306: 'MySQL', 3389: 'Escritorio remoto',
  5000: 'UPnP/web', 5060: 'SIP (VoIP)', 5432: 'PostgreSQL', 5900: 'VNC', 6379: 'Redis', 7547: 'TR-069 (router del ISP)', 8080: 'HTTP alt', 8443: 'HTTPS alt', 8291: 'MikroTik', 9000: 'Web', 27017: 'MongoDB',
};
const RIESGOSOS = new Set([21, 23, 135, 139, 445, 1900, 3306, 3389, 5432, 5900, 6379, 27017, 161]);

function ptrNombre(ip) {
  if (esIPv4(ip)) return ip.split('.').reverse().join('.') + '.in-addr.arpa';
  return null; // IPv6 PTR: no hace falta para el uso de acá
}

/** Arma el HTML con todo lo que se sabe de una IP pública. */
export async function infoIP(ip) {
  const [geo, idb, ptr] = await Promise.allSettled([
    pedirJSON(`https://ipwho.is/${encodeURIComponent(ip)}`),
    pedirJSON(`https://internetdb.shodan.io/${encodeURIComponent(ip)}`),
    ptrNombre(ip) ? pedirJSON(`https://dns.google/resolve?name=${ptrNombre(ip)}&type=PTR`) : Promise.resolve(null),
  ]);

  const g = geo.status === 'fulfilled' ? geo.value.datos : null;
  const d = idb.status === 'fulfilled' && idb.value.status === 200 ? idb.value.datos : null;
  const p = ptr.status === 'fulfilled' && ptr.value ? (ptr.value.datos?.Answer || []).map(a => a.data.replace(/\.$/, '')) : [];

  let html = '';
  if (g && g.success !== false) {
    const c = g.connection || {};
    html += `
      <h3>Ubicación y proveedor</h3>
      <dl class="kv">
        <dt>IP</dt><dd>${esc(g.ip)} <span class="tenue">(${esc(g.type)})</span></dd>
        <dt>Lugar</dt><dd>${esc(g.flag?.emoji || '')} ${esc([g.city, g.region, g.country].filter(Boolean).join(', '))}</dd>
        <dt>Proveedor</dt><dd>${esc(c.isp || c.org || '—')}</dd>
        <dt>ASN</dt><dd>${c.asn ? `AS${esc(c.asn)}` : '—'} ${c.org && c.org !== c.isp ? `· ${esc(c.org)}` : ''}</dd>
        ${p.length ? `<dt>Nombre (PTR)</dt><dd>${p.map(esc).join('<br>')}</dd>` : ''}
        <dt>Huso horario</dt><dd>${esc(g.timezone?.id || '—')}</dd>
      </dl>
      <p class="ayuda" style="margin-top:8px">La ubicación por IP es aproximada (suele marcar la ciudad del proveedor, no la casa).</p>`;
  } else {
    html += error(g?.message ? `ipwho.is: ${g.message}` : 'No se pudo ubicar la IP.');
  }

  html += '<h3>Lo que ve internet (Shodan)</h3>';
  if (d) {
    const puertos = d.ports || [];
    html += puertos.length
      ? `<ul class="lista">${puertos.map(pt => `<li><span class="crece">${pt}<small>${esc(PUERTOS[pt] || 'servicio')}</small></span>${RIESGOSOS.has(pt) ? '<span class="etiqueta mal">OJO</span>' : '<span class="etiqueta info">ABIERTO</span>'}</li>`).join('')}</ul>`
      : '<p class="tenue">Sin puertos registrados.</p>';
    if (d.hostnames?.length) html += `<dl class="kv"><dt>Dominios</dt><dd>${d.hostnames.slice(0, 10).map(esc).join('<br>')}</dd></dl>`;
    if (d.tags?.length) html += `<div class="chips">${d.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>`;
    if (d.vulns?.length) {
      html += `<div class="alerta roja"><b>${d.vulns.length} vulnerabilidades conocidas</b> según la versión del software que expone:</div>
        <div class="chips">${d.vulns.slice(0, 40).map(v => `<a class="chip" target="_blank" rel="noopener noreferrer" href="https://nvd.nist.gov/vuln/detail/${encodeURIComponent(v)}">${esc(v)}</a>`).join('')}</div>`;
    }
    html += `<p class="ayuda" style="margin-top:8px">Datos de escaneos de Shodan (pueden tener unos días). <a target="_blank" rel="noopener noreferrer" href="https://www.shodan.io/host/${encodeURIComponent(ip)}">Ver más en Shodan ↗</a></p>`;
  } else {
    html += '<p class="tenue">Shodan no tiene nada registrado de esta IP (buena señal si es la tuya).</p>';
  }
  return html;
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Investigar una IP</h2>
      <p class="ayuda">Proveedor, ubicación aproximada, puertos expuestos a internet y vulnerabilidades conocidas. Ideal para IPs que aparecen en un mail sospechoso o en los logs de tu web.</p>
      <div class="fila">
        <input id="ip-valor" type="search" placeholder="8.8.8.8" inputmode="decimal" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
        <button id="ip-ir">Investigar</button>
      </div>
    </section>
    <section id="ip-res" class="tarjeta oculto"></section>`;
  const ir = async () => {
    const ip = $('#ip-valor').value.trim();
    const res = $('#ip-res');
    res.classList.remove('oculto');
    if (!esIPv4(ip) && !esIPv6(ip)) { res.innerHTML = error('Eso no parece una IP.'); return; }
    if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(ip)) {
      res.innerHTML = '<div class="alerta">Es una IP privada (de una red local): no existe en internet, no hay nada que buscar afuera.</div>';
      return;
    }
    res.innerHTML = cargando();
    const html = await infoIP(ip);
    if (!document.contains(res)) return; // saliste de la vista mientras cargaba
    res.innerHTML = `<h2>${esc(ip)}</h2>` + html;
  };
  $('#ip-ir').onclick = ir;
  $('#ip-valor').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
  const previa = sessionStorage.getItem('centinela.ip');
  if (previa) { sessionStorage.removeItem('centinela.ip'); $('#ip-valor').value = previa; ir(); }
}
