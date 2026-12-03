// Certificado SSL: certificados emitidos para un dominio, de los registros públicos
// de Certificate Transparency (Cert Spotter, con CORS). Emisor, vigencia, y si es nuevo.
import { $, esc, pedir, cargando, error, fecha, limpiarDominio } from './util.js';

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Certificado SSL</h2>
      <p class="ayuda">Los certificados emitidos para un dominio (registros públicos de Certificate Transparency): quién los emitió, desde y hasta cuándo. Un dominio con su primer certificado recién emitido suele ser sospechoso.</p>
      <div class="fila">
        <input id="s-d" type="search" placeholder="ejemplo.com" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" inputmode="url">
        <button id="s-ir">Ver</button>
      </div>
      <div id="s-res"></div>
    </section>`;
  const ir = () => ver(limpiarDominio($('#s-d').value));
  $('#s-ir').onclick = ir;
  $('#s-d').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
}

async function ver(dom) {
  const res = $('#s-res');
  if (!dom || !dom.includes('.')) { res.innerHTML = error('Escribí un dominio.'); return; }
  res.innerHTML = cargando('Buscando certificados…');
  try {
    const r = await pedir(`https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(dom)}&include_subdomains=true&expand=dns_names&expand=issuer`, {}, 25000);
    if (r.status === 429) { res.innerHTML = '<p class="tenue">Cert Spotter está limitando consultas (10 por hora). Probá más tarde.</p>'; return; }
    if (!r.ok) throw new Error(`Cert Spotter respondió ${r.status}`);
    const certs = await r.json();
    if (!certs.length) { res.innerHTML = '<div class="alerta">No hay certificados públicos para ese dominio. Puede ser muy nuevo o no usar HTTPS.</div>'; return; }
    const ahora = Date.now();
    certs.sort((a, b) => new Date(b.not_after) - new Date(a.not_after));
    const vigentes = certs.filter(c => new Date(c.not_after) > ahora);
    const ultimo = certs[0];
    const primerNotBefore = certs.reduce((min, c) => Math.min(min, +new Date(c.not_before)), Infinity);
    const diasNuevo = Math.floor((ahora - primerNotBefore) / 864e5);
    const emisor = n => (n || '').replace(/,.*$/, '').replace(/O=|CN=/g, '').trim() || 'emisor ?';
    res.innerHTML = `
      ${diasNuevo >= 0 && diasNuevo < 60 ? `<div class="alerta roja"><b>Primer certificado hace ${diasNuevo} días.</b> El dominio es muy nuevo: ojo si te lo pasaron como algo confiable.</div>` : ''}
      <dl class="kv">
        <dt>Certificados</dt><dd>${certs.length} emitidos · ${vigentes.length} vigentes</dd>
        <dt>Último emisor</dt><dd>${esc(emisor(ultimo.issuer?.name))}</dd>
        <dt>Vigencia</dt><dd>${fecha(ultimo.not_before)} → ${fecha(ultimo.not_after)} ${new Date(ultimo.not_after) > ahora ? '<span class="ok">(vigente)</span>' : '<span class="mal">(vencido)</span>'}</dd>
      </dl>
      <h3>Últimos certificados</h3>
      <ul class="lista">${certs.slice(0, 8).map(c => `<li><span class="crece">${esc(emisor(c.issuer?.name))}<small>${fecha(c.not_before)} → ${fecha(c.not_after)} · ${(c.dns_names || []).length} dominios</small></span>${new Date(c.not_after) > ahora ? '<span class="etiqueta ok">vigente</span>' : '<span class="etiqueta tenue">vencido</span>'}</li>`).join('')}</ul>`;
  } catch (e) { res.innerHTML = error(e.message); }
}
