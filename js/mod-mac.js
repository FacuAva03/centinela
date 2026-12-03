// MAC → fabricante: los primeros 3 bytes de una dirección MAC identifican la marca
// del dispositivo (API pública macvendors, con CORS).
import { $, esc, pedir, cargando, error } from './util.js';

const norm = m => m.replace(/[^0-9a-fA-F]/g, '').toUpperCase();

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>MAC → fabricante</h2>
      <p class="ayuda">Una dirección MAC (la de un dispositivo en la red) revela la marca del fabricante. Útil para saber qué es cada cosa conectada a tu WiFi.</p>
      <div class="fila">
        <input id="mc-n" type="text" placeholder="AC:DE:48:00:11:22" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search">
        <button id="mc-ir">Ver</button>
      </div>
      <div id="mc-res"></div>
    </section>`;
  const ir = () => ver($('#mc-n').value.trim());
  $('#mc-ir').onclick = ir;
  $('#mc-n').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
}

async function ver(v) {
  const res = $('#mc-res');
  const hex = norm(v);
  if (hex.length < 6) { res.innerHTML = error('Poné al menos los primeros 3 bytes (ej: AC:DE:48).'); return; }
  res.innerHTML = cargando();
  try {
    const r = await pedir(`https://api.macvendors.com/${hex.slice(0, 6)}`, {}, 12000);
    if (r.status === 404) { res.innerHTML = '<div class="alerta">No se encontró el fabricante para esa MAC.</div>'; return; }
    if (r.status === 429) { res.innerHTML = '<p class="tenue">El servicio limita a 1 consulta por segundo. Probá de nuevo en un rato.</p>'; return; }
    if (!r.ok) throw new Error(`Respondió ${r.status}`);
    const txt = (await r.text()).trim();
    const esLocal = (parseInt(hex[1], 16) & 0x2) === 0x2;
    res.innerHTML = `<dl class="kv"><dt>Fabricante</dt><dd>${esc(txt)}</dd><dt>MAC</dt><dd>${esc(hex.replace(/(..)(?=.)/g, '$1:').slice(0, 17))}</dd>${esLocal ? '<dt>Ojo</dt><dd class="dudoso">MAC administrada localmente: puede ser aleatoria o falseada</dd>' : ''}</dl>`;
  } catch (e) { res.innerHTML = error(e.message + '. El servicio de MACs puede estar caído.'); }
}
