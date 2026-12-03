// Buscar un usuario: links directos a sus perfiles en las redes principales (al toque),
// y opcionalmente un chequeo en ~450 sitios (lista de Sherlock) vía el Worker.
import { $, esc, urlSegura, urlWorker, pedir, copiar, error } from './util.js';

const POPULARES = [
  ['Instagram', 'https://www.instagram.com/{}'], ['TikTok', 'https://www.tiktok.com/@{}'], ['X / Twitter', 'https://x.com/{}'],
  ['Facebook', 'https://www.facebook.com/{}'], ['YouTube', 'https://www.youtube.com/@{}'], ['Twitch', 'https://www.twitch.tv/{}'],
  ['Threads', 'https://www.threads.net/@{}'], ['Snapchat', 'https://www.snapchat.com/add/{}'], ['Reddit', 'https://www.reddit.com/user/{}'],
  ['GitHub', 'https://github.com/{}'], ['Telegram', 'https://t.me/{}'], ['Pinterest', 'https://www.pinterest.com/{}'],
  ['Spotify', 'https://open.spotify.com/user/{}'], ['SoundCloud', 'https://soundcloud.com/{}'], ['Linktree', 'https://linktr.ee/{}'],
  ['Kick', 'https://kick.com/{}'], ['Steam', 'https://steamcommunity.com/id/{}'], ['Wattpad', 'https://www.wattpad.com/user/{}'],
];
const valido = u => /^[A-Za-z0-9._-]{1,40}$/.test(u);
let cancelado = false;

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Buscar un usuario</h2>
      <p class="ayuda">Poné un nombre de usuario y te armo los links directos a sus perfiles en las redes principales. Que exista la cuenta no confirma que sea la misma persona: abrí y mirá.</p>
      <div class="fila">
        <input id="u-n" type="search" placeholder="nombre_de_usuario" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
        <button id="u-ir">Ver</button>
      </div>
      <div id="u-princ"></div>
    </section>
    <section class="tarjeta">
      <h2>Chequeo en ~450 sitios</h2>
      <p class="ayuda">Revisa la lista grande (Sherlock) y marca dónde existe la cuenta. Las redes grandes (Instagram, TikTok…) bloquean este chequeo automático, por eso están arriba como links directos.</p>
      <label class="chk"><input id="u-nsfw" type="checkbox"> Incluir sitios +18</label>
      <div class="botones"><button id="u-scan" class="sec">Chequear en ~450 sitios</button></div>
      <div id="u-estado"></div>
    </section>
    <section id="u-res" class="tarjeta oculto"></section>`;
  const ir = () => principales($('#u-n').value.trim().replace(/^@/, ''));
  $('#u-ir').onclick = ir;
  $('#u-n').addEventListener('input', ir);
  $('#u-scan').onclick = scan;
}

function principales(u) {
  const el = $('#u-princ');
  if (!u || !valido(u)) { el.innerHTML = '<p class="tenue" style="margin-top:10px">Escribí un usuario (letras, números, punto, guion).</p>'; return; }
  const enc = encodeURIComponent(u);
  el.innerHTML = `<ul class="lista">${POPULARES.map(([n, t]) => {
    const url = urlSegura(t.replace('{}', enc));
    return `<li><span class="crece">${esc(n)}<small>${esc(url)}</small></span><a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="${esc(url)}">Abrir</a></li>`;
  }).join('')}<li><span class="crece">Google<small>"${esc(u)}"</small></span><a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent('"' + u + '"')}">Abrir</a></li></ul>`;
}

async function scan() {
  const btn = $('#u-scan');
  if (btn.dataset.corriendo) { cancelado = true; return; }
  const u = $('#u-n').value.trim().replace(/^@/, '');
  const estado = $('#u-estado');
  if (!valido(u)) { estado.innerHTML = error('Escribí primero un usuario válido arriba.'); return; }
  const base = urlWorker();
  if (!base) { estado.innerHTML = error('El chequeo en 450 sitios necesita el Worker (engranaje de arriba). Igual tenés los links de arriba.'); return; }
  let sitios;
  estado.innerHTML = '<p class="tenue"><span class="cargando"></span> Cargando la lista…</p>';
  try {
    const r = await pedir(base + '/sitios', {}, 20000);
    if (!r.ok) throw new Error(`El Worker respondió ${r.status}`);
    sitios = await r.json();
  } catch (e) { estado.innerHTML = error(e.message + '. Revisá el Worker en Ajustes.'); return; }
  if (!$('#u-nsfw').checked) sitios = sitios.filter(s => !s.nsfw);

  cancelado = false;
  btn.dataset.corriendo = '1'; btn.textContent = 'Cancelar'; btn.classList.add('peligro');
  const res = $('#u-res'); res.classList.remove('oculto');
  res.innerHTML = `<h2>Encontrados para ${esc(u)}</h2><div class="progreso"><span id="u-barra"></span></div><p id="u-cuenta" class="tenue"></p><ul id="u-si" class="lista"></ul><div class="botones"><button id="u-copiar" class="sec chico">Copiar encontrados</button></div>`;
  estado.innerHTML = '';

  const encontrados = []; let hechos = 0; const total = sitios.length; const cola = [...sitios];
  const pintar = () => { $('#u-barra').style.width = `${(hechos / total) * 100}%`; $('#u-cuenta').textContent = `${hechos}/${total} revisados · ${encontrados.length} encontrados`; };
  async function trabajador() {
    while (cola.length && !cancelado) {
      const s = cola.shift(); let d = { estado: '?' };
      try { const r = await pedir(`${base}/usuario?sitio=${encodeURIComponent(s.n)}&u=${encodeURIComponent(u)}`, {}, 20000); if (r.ok) d = await r.json(); } catch { /* dudoso */ }
      hechos++;
      if (d.estado === 'si' && d.url) {
        encontrados.push({ n: s.n, url: d.url });
        $('#u-si').insertAdjacentHTML('beforeend', `<li><span class="crece">${esc(s.n)}<small>${esc(urlSegura(d.url))}</small></span><span class="etiqueta ok">EXISTE</span><a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(d.url))}">Abrir</a></li>`);
      }
      if (hechos % 5 === 0) pintar();
    }
  }
  pintar();
  await Promise.all(Array.from({ length: 12 }, trabajador));
  delete btn.dataset.corriendo; btn.textContent = 'Chequear en ~450 sitios'; btn.classList.remove('peligro');
  $('#u-cuenta').textContent = `${cancelado ? 'Cancelado · ' : ''}${hechos}/${total} revisados · ${encontrados.length} encontrados`;
  if (!encontrados.length && !cancelado) $('#u-si').innerHTML = '<li class="tenue">No apareció en los sitios chequeados (o todos bloquearon).</li>';
  $('#u-copiar').onclick = () => copiar(encontrados.map(e => `${e.n}: ${e.url}`).join('\n') || 'Sin resultados');
}
