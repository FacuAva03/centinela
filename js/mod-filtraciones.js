// Filtraciones: ¿mi contraseña o mi mail aparecen en bases filtradas?
// Contraseña: Have I Been Pwned con k-anonimato (sale solo el principio del hash SHA-1).
// Mail: XposedOrNot (gratis, sin clave).
import { $, esc, pedir, pedirJSON, cargando, error } from './util.js';

async function sha1(texto) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function fuerza(p) {
  let pool = 0;
  if (/[a-z]/.test(p)) pool += 26;
  if (/[A-Z]/.test(p)) pool += 26;
  if (/\d/.test(p)) pool += 10;
  if (/[^A-Za-z0-9]/.test(p)) pool += 33;
  const bits = Math.round(p.length * Math.log2(pool || 1));
  // Tiempo para probar la mitad del espacio a 10 mil millones de intentos por segundo (GPU con hash rápido)
  const seg = Math.pow(2, bits - 1) / 1e10;
  const tiempo = seg < 1 ? 'al instante' : seg < 3600 ? `${Math.ceil(seg / 60)} minutos` : seg < 86400 * 365 ? `${Math.ceil(seg / 86400)} días` : seg < 86400 * 365 * 1e6 ? `${Math.round(seg / (86400 * 365)).toLocaleString('es-AR')} años` : 'millones de años';
  const nivel = bits < 40 ? 'mal' : bits < 65 ? 'dudoso' : 'ok';
  return { bits, tiempo, nivel };
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>¿Mi contraseña está filtrada?</h2>
      <p class="ayuda">Se calcula el hash SHA-1 en tu celu y solo se mandan los primeros 5 caracteres del hash. Tu contraseña nunca sale del teléfono (técnica k-anonimato de Have I Been Pwned).</p>
      <div class="fila">
        <input id="f-pass" type="password" placeholder="contraseña" autocomplete="off" autocapitalize="off" spellcheck="false">
        <button id="f-pass-ir">Revisar</button>
      </div>
      <label class="chk"><input id="f-ver" type="checkbox"> Mostrar</label>
      <div id="f-pass-res"></div>
    </section>
    <section class="tarjeta">
      <h2>¿Mi mail está en filtraciones?</h2>
      <p class="ayuda">Consulta XposedOrNot (base pública de filtraciones). El mail sí se manda a ese servicio.</p>
      <div class="fila">
        <input id="f-mail" type="email" placeholder="tu@mail.com" autocomplete="email" autocapitalize="off" spellcheck="false">
        <button id="f-mail-ir">Revisar</button>
      </div>
      <div id="f-mail-res"></div>
    </section>`;

  $('#f-ver').onchange = e => { $('#f-pass').type = e.target.checked ? 'text' : 'password'; };
  $('#f-pass-ir').onclick = revisarPass;
  $('#f-pass').addEventListener('keydown', e => { if (e.key === 'Enter') revisarPass(); });
  $('#f-mail-ir').onclick = revisarMail;
  $('#f-mail').addEventListener('keydown', e => { if (e.key === 'Enter') revisarMail(); });
}

async function revisarPass() {
  const p = $('#f-pass').value;
  const res = $('#f-pass-res');
  if (!p) return;
  res.innerHTML = cargando();
  try {
    const h = await sha1(p);
    const r = await pedir(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' } });
    if (!r.ok) throw new Error(`HIBP respondió ${r.status}`);
    const txt = await r.text();
    const linea = txt.split('\n').find(l => l.startsWith(h.slice(5)));
    const veces = linea ? parseInt(linea.split(':')[1], 10) : 0;
    const f = fuerza(p);
    res.innerHTML = (veces
      ? `<div class="alerta roja"><b>Filtrada ${veces.toLocaleString('es-AR')} veces.</b> Está en las listas que se usan para adivinar contraseñas: cambiala en todos lados donde la uses.</div>`
      : '<div class="alerta verde"><b>No aparece</b> en filtraciones conocidas.</div>')
      + `<dl class="kv"><dt>Fuerza</dt><dd class="${f.nivel}">${f.bits} bits</dd><dt>Fuerza bruta</dt><dd>${esc(f.tiempo)} <span class="tenue">(si roban un hash rápido)</span></dd></dl>
      <p class="ayuda" style="margin-top:8px">Lo ideal: una contraseña distinta por sitio, guardadas en el llavero del iPhone o un gestor, y 2FA activado.</p>`;
  } catch (e) {
    res.innerHTML = error(e.message);
  }
}

async function revisarMail() {
  const m = $('#f-mail').value.trim().toLowerCase();
  const res = $('#f-mail-res');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { res.innerHTML = error('Mail inválido.'); return; }
  res.innerHTML = cargando();
  try {
    const { status, datos } = await pedirJSON(`https://api.xposedornot.com/v1/check-email/${encodeURIComponent(m)}`);
    const lista = datos?.breaches?.[0] || [];
    if (status === 404 || !lista.length) {
      res.innerHTML = '<div class="alerta verde"><b>No aparece</b> en las filtraciones que conoce XposedOrNot.</div><p class="ayuda">Para doble chequeo: <a target="_blank" rel="noopener noreferrer" href="https://haveibeenpwned.com/">haveibeenpwned.com ↗</a></p>';
      return;
    }
    res.innerHTML = `
      <div class="alerta roja"><b>Aparece en ${lista.length} filtraciones.</b> Si usaste la misma contraseña en esos sitios, cambiala en todos lados y activá 2FA.</div>
      <div class="chips">${lista.map(b => `<a class="chip" target="_blank" rel="noopener noreferrer" href="https://xposedornot.com/xposed#${encodeURIComponent(b)}">${esc(b)}</a>`).join('')}</div>
      <p class="ayuda" style="margin-top:10px">Detalle de cada filtración (qué datos se filtraron y cuándo) en <a target="_blank" rel="noopener noreferrer" href="https://haveibeenpwned.com/">haveibeenpwned.com ↗</a></p>`;
  } catch (e) {
    res.innerHTML = error(e.message);
  }
}
