// Historial de una web (Wayback Machine de archive.org, con CORS): cómo era antes,
// cuándo se vio por primera y última vez, y capturas para abrir.
import { $, esc, pedirJSON, cargando, error, urlSegura } from './util.js';

function ts(t) {
  if (!t || t.length < 8) return '—';
  return `${t.slice(6, 8)}/${t.slice(4, 6)}/${t.slice(0, 4)}`;
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Historial de una web</h2>
      <p class="ayuda">Mirá cómo era una página antes, si cambió o desapareció. Usa el archivo histórico de archive.org.</p>
      <div class="fila">
        <input id="w-u" type="search" placeholder="ejemplo.com o una URL" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
        <button id="w-ir">Ver</button>
      </div>
      <div id="w-res"></div>
    </section>`;
  const ir = () => ver($('#w-u').value.trim());
  $('#w-ir').onclick = ir;
  $('#w-u').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
}

async function ver(u) {
  const res = $('#w-res');
  if (!u || u.length < 3) { res.innerHTML = error('Escribí un dominio o URL.'); return; }
  const url = u.replace(/^https?:\/\//, '');
  res.innerHTML = cargando('Buscando en el archivo…');
  try {
    const cdx = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(url)}&output=json&fl=timestamp,statuscode&collapse=timestamp:6`;
    const { datos } = await pedirJSON(cdx, {}, 25000);
    const filas = Array.isArray(datos) ? datos.slice(1) : [];
    if (!filas.length) { res.innerHTML = '<div class="alerta">No hay capturas de esa URL en el archivo.</div>'; return; }
    const primera = filas[0], ultima = filas[filas.length - 1];
    const verU = t => `https://web.archive.org/web/${t}/${url}`;
    const recientes = filas.slice(-10).reverse();
    res.innerHTML = `
      <dl class="kv">
        <dt>Capturas</dt><dd>${filas.length} (agrupadas por mes)</dd>
        <dt>Primera vez</dt><dd>${ts(primera[0])}</dd>
        <dt>Última vez</dt><dd>${ts(ultima[0])}</dd>
      </dl>
      <h3>Capturas recientes</h3>
      <ul class="lista">${recientes.map(f => `<li><span class="crece">${ts(f[0])}<small>estado HTTP ${esc(f[1] || '?')}</small></span><a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(verU(f[0])))}">Ver</a></li>`).join('')}</ul>
      <div class="botones"><a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://web.archive.org/web/*/${esc(url)}">Ver todo el calendario ↗</a></div>`;
  } catch (e) { res.innerHTML = error(e.message); }
}
