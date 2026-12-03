// Investigar una tarjeta por su BIN (primeros dígitos): marca en el celu + banco/país
// por API pública. El número completo no sale del teléfono (solo los primeros 6-8).
import { $, esc, pedirJSON, error } from './util.js';

function luhn(num) {
  let s = 0, alt = false;
  for (let i = num.length - 1; i >= 0; i--) { let n = +num[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; }
  return num.length >= 12 && s % 10 === 0;
}
function marca(n) {
  if (/^4/.test(n)) return 'Visa';
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)/.test(n)) return 'Mastercard';
  if (/^3[47]/.test(n)) return 'American Express';
  if (/^(6011|65|64[4-9]|622)/.test(n)) return 'Discover';
  if (/^3(0[0-5]|[68])/.test(n)) return 'Diners Club';
  if (/^(50|5[6-9]|6[0-9])/.test(n)) return 'Maestro / débito';
  return 'desconocida';
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Investigar una tarjeta (BIN)</h2>
      <p class="ayuda">Los primeros 6-8 números de una tarjeta (el BIN) dicen el banco, el país, la marca y el tipo. No hace falta el número completo; si lo ponés, se chequea que sea válido, pero <b>solo los primeros 8 dígitos salen del celu</b>.</p>
      <div class="fila">
        <input id="b-n" type="text" inputmode="numeric" placeholder="45789312" autocomplete="off" enterkeyhint="search">
        <button id="b-ir">Ver</button>
      </div>
      <div id="b-res"></div>
    </section>`;
  const ir = () => ver($('#b-n').value.replace(/\D/g, ''));
  $('#b-ir').onclick = ir;
  $('#b-n').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
}

async function ver(n) {
  const res = $('#b-res');
  if (n.length < 6) { res.innerHTML = error('Poné al menos los primeros 6 dígitos.'); return; }
  const local = `<dl class="kv"><dt>Marca</dt><dd>${esc(marca(n))}</dd>${n.length >= 12 ? `<dt>Número válido (Luhn)</dt><dd><span class="${luhn(n) ? 'ok' : 'mal'}">${luhn(n) ? 'sí' : 'no'}</span></dd>` : ''}</dl>`;
  res.innerHTML = local + '<div id="b-api"><p class="tenue" style="margin-top:8px"><span class="cargando"></span> Buscando banco y país…</p></div>';
  try {
    const { status, datos } = await pedirJSON(`https://lookup.binlist.net/${n.slice(0, 6)}`, { headers: { 'Accept-Version': '3' } }, 12000);
    const el = $('#b-api'); if (!el) return;
    if (status === 429) { el.innerHTML = '<p class="tenue">El servicio de BINs está limitando consultas. La marca de arriba igual es correcta.</p>'; return; }
    if (status !== 200 || !datos) { el.innerHTML = '<p class="tenue">No se encontró el banco para ese BIN.</p>'; return; }
    const kv = [];
    if (datos.bank?.name) kv.push(['Banco', esc(datos.bank.name)]);
    if (datos.country?.name) kv.push(['País', `${esc(datos.country.emoji || '')} ${esc(datos.country.name)}`]);
    if (datos.scheme) kv.push(['Red', esc(datos.scheme)]);
    if (datos.type) kv.push(['Tipo', esc(datos.type === 'debit' ? 'débito' : datos.type === 'credit' ? 'crédito' : datos.type)]);
    if (datos.brand) kv.push(['Producto', esc(datos.brand)]);
    el.innerHTML = kv.length ? `<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '<p class="tenue">Sin datos de banco para ese BIN.</p>';
  } catch { const el = $('#b-api'); if (el) el.innerHTML = '<p class="tenue">No se pudo consultar el banco (el servicio puede estar caído). La marca de arriba igual sirve.</p>'; }
}
