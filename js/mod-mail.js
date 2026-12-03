// Investigar un mail: Gravatar (foto/perfil público), filtraciones (XposedOrNot)
// y quién maneja el correo (MX por Google DNS). Todo con APIs públicas con CORS.
import { $, esc, pedirJSON, cargando, error } from './util.js';
import { md5 } from './md5.js';

async function dnsMX(dom) {
  try {
    const { datos } = await pedirJSON(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=MX`);
    return (datos?.Answer || []).filter(a => a.type === 15).map(a => a.data.replace(/^\d+\s+/, '').replace(/\.$/, ''));
  } catch { return []; }
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Investigar un mail</h2>
      <p class="ayuda">Qué hay detrás de una dirección: foto y perfil de Gravatar, en qué filtraciones apareció y quién maneja ese correo.</p>
      <div class="fila">
        <input id="m-mail" type="email" placeholder="alguien@mail.com" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
        <button id="m-ir">Investigar</button>
      </div>
      <div id="m-res"></div>
    </section>`;
  const ir = () => investigar($('#m-mail').value.trim().toLowerCase());
  $('#m-ir').onclick = ir;
  $('#m-mail').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
}

async function investigar(m) {
  const res = $('#m-res');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { res.innerHTML = error('Mail inválido.'); return; }
  const dom = m.split('@')[1];
  const hash = md5(new TextEncoder().encode(m)).toLowerCase();
  res.innerHTML = `
    <section class="tarjeta"><h2>Gravatar</h2>
      <div style="display:flex;gap:12px;align-items:center">
        <img id="m-grav-img" src="https://www.gravatar.com/avatar/${hash}?s=160&d=404" alt="" style="width:72px;height:72px;border-radius:12px;border:1px solid var(--borde)">
        <div id="m-grav-txt" class="tenue">Tiene Gravatar. <a target="_blank" rel="noopener noreferrer" href="https://gravatar.com/${hash}">ver perfil ↗</a></div>
      </div>
    </section>
    <section class="tarjeta"><h2>Filtraciones</h2><div id="m-fil">${cargando()}</div></section>
    <section class="tarjeta"><h2>Proveedor</h2><div id="m-prov">${cargando()}</div></section>`;

  const img = $('#m-grav-img');
  img.onerror = () => { const t = $('#m-grav-txt'); if (t) t.textContent = 'Sin Gravatar para este mail.'; img.remove(); };

  (async () => {
    const el = $('#m-fil');
    try {
      const { status, datos } = await pedirJSON(`https://api.xposedornot.com/v1/check-email/${encodeURIComponent(m)}`);
      const lista = datos?.breaches?.[0] || [];
      if (!el) return;
      el.innerHTML = (status === 404 || !lista.length)
        ? '<div class="alerta verde"><b>No aparece</b> en filtraciones conocidas (XposedOrNot).</div>'
        : `<div class="alerta roja"><b>Aparece en ${lista.length} filtraciones.</b></div><div class="chips">${lista.map(b => `<a class="chip" target="_blank" rel="noopener noreferrer" href="https://xposedornot.com/xposed#${encodeURIComponent(b)}">${esc(b)}</a>`).join('')}</div>`;
    } catch (e) { if (el) el.innerHTML = error(e.message); }
  })();

  (async () => {
    const el = $('#m-prov');
    const mx = await dnsMX(dom);
    if (!el) return;
    const comun = { 'gmail.com': 'Google (Gmail)', 'googlemail.com': 'Google', 'outlook.com': 'Microsoft', 'hotmail.com': 'Microsoft', 'live.com': 'Microsoft', 'yahoo.com': 'Yahoo', 'yahoo.com.ar': 'Yahoo', 'proton.me': 'Proton', 'protonmail.com': 'Proton', 'icloud.com': 'Apple' };
    const prov = comun[dom] || (mx.length ? mx.join(', ') : 'desconocido');
    el.innerHTML = `<dl class="kv"><dt>Dominio</dt><dd>${esc(dom)}</dd><dt>Maneja el correo</dt><dd>${esc(prov)}</dd>${mx.length ? `<dt>Servidores (MX)</dt><dd>${mx.map(esc).join('<br>')}</dd>` : ''}</dl>
      ${comun[dom] ? '' : `<div class="botones"><a class="boton chico sec" href="#web/dominio" data-dominio="${esc(dom)}">Investigar el dominio</a></div>`}`;
  })();
}
