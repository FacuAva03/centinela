// Búsqueda de un nombre de usuario en ~450 sitios (lista de Sherlock), vía el Worker.
// El navegador no puede consultar Instagram, GitHub, etc. directo (CORS), por eso pasa por el Worker.
import { $, esc, urlSegura, urlWorker, pedir, copiar, error } from './util.js';

// Respaldo sin Worker: links directos a los perfiles más comunes, para abrir a mano.
const POPULARES = [
  ['Instagram', 'https://www.instagram.com/{}'], ['TikTok', 'https://www.tiktok.com/@{}'], ['X / Twitter', 'https://x.com/{}'],
  ['Facebook', 'https://www.facebook.com/{}'], ['YouTube', 'https://www.youtube.com/@{}'], ['Twitch', 'https://www.twitch.tv/{}'],
  ['Reddit', 'https://www.reddit.com/user/{}'], ['GitHub', 'https://github.com/{}'], ['Threads', 'https://www.threads.net/@{}'],
  ['Pinterest', 'https://www.pinterest.com/{}'], ['Spotify', 'https://open.spotify.com/user/{}'], ['Steam', 'https://steamcommunity.com/id/{}'],
  ['SoundCloud', 'https://soundcloud.com/{}'], ['Medium', 'https://medium.com/@{}'], ['Linktree', 'https://linktr.ee/{}'],
  ['Telegram', 'https://t.me/{}'], ['Snapchat', 'https://www.snapchat.com/add/{}'], ['Kick', 'https://kick.com/{}'],
  ['HackTheBox', 'https://app.hackthebox.com/users/search?q={}'], ['TryHackMe', 'https://tryhackme.com/p/{}'],
];

let cancelado = false;

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Buscar un usuario</h2>
      <p class="ayuda">Revisa en unos 450 sitios si existe una cuenta con ese nombre de usuario (misma lista que usa Sherlock). Que exista la cuenta no quiere decir que sea la misma persona: abrí cada perfil y confirmalo.</p>
      <div class="fila">
        <input id="u-nombre" type="search" placeholder="nombre_de_usuario" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
        <button id="u-buscar">Buscar</button>
      </div>
      <label class="chk"><input id="u-dudosos" type="checkbox"> Mostrar los dudosos (sitios que bloquean o no responden)</label>
      <label class="chk"><input id="u-nsfw" type="checkbox"> Incluir sitios +18</label>
      <div id="u-estado"></div>
    </section>
    <section id="u-res" class="tarjeta oculto"></section>
    <section class="tarjeta">
      <h2>Abrir a mano</h2>
      <p class="ayuda">Los perfiles más comunes, para revisar uno por uno (no necesita el Worker).</p>
      <div id="u-manual" class="chips"><span class="tenue">Escribí un usuario arriba.</span></div>
    </section>`;

  const input = $('#u-nombre');
  input.addEventListener('input', () => manual(input.value.trim()));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') buscar(); });
  $('#u-buscar').onclick = buscar;
  $('#u-dudosos').onchange = () => $('#u-res').classList.toggle('ver-dudosos', $('#u-dudosos').checked);
}

function valido(u) {
  return /^[A-Za-z0-9._-]{1,40}$/.test(u);
}

function manual(u) {
  const el = $('#u-manual');
  if (!u || !valido(u)) { el.innerHTML = '<span class="tenue">Escribí un usuario arriba (letras, números, punto, guion o guion bajo).</span>'; return; }
  const enc = encodeURIComponent(u);
  el.innerHTML = POPULARES.map(([n, url]) => `<a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(url.replace('{}', enc)))}">${esc(n)}</a>`).join('')
    + `<a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(`"${u}"`)}">Google "${esc(u)}"</a>`;
}

async function buscar() {
  const btn = $('#u-buscar');
  if (btn.dataset.corriendo) { cancelado = true; return; }

  const u = $('#u-nombre').value.trim().replace(/^@/, '');
  $('#u-nombre').value = u;
  manual(u);
  const estado = $('#u-estado');
  if (!valido(u)) { estado.innerHTML = error('Usuario inválido: solo letras, números, punto, guion y guion bajo (hasta 40).'); return; }
  const base = urlWorker();
  if (!base) {
    estado.innerHTML = error('Falta configurar el Worker (engranaje de arriba). Mientras, usá "Abrir a mano".');
    return;
  }

  let sitios;
  estado.innerHTML = '<p class="tenue"><span class="cargando"></span> Cargando la lista de sitios…</p>';
  try {
    const r = await pedir(base + '/sitios', {}, 20000);
    if (!r.ok) throw new Error(`El Worker respondió ${r.status}`);
    sitios = await r.json();
  } catch (e) {
    estado.innerHTML = error(e.message + '. Revisá el Worker en Ajustes.');
    return;
  }
  if (!$('#u-nsfw').checked) sitios = sitios.filter(s => !s.nsfw);

  cancelado = false;
  btn.dataset.corriendo = '1';
  btn.textContent = 'Cancelar';
  btn.classList.add('peligro');

  const res = $('#u-res');
  res.classList.remove('oculto');
  res.classList.toggle('ver-dudosos', $('#u-dudosos').checked);
  res.innerHTML = `
    <h2>Resultados para ${esc(u)}</h2>
    <div class="progreso"><span id="u-barra"></span></div>
    <p id="u-cuenta" class="tenue"></p>
    <ul id="u-si" class="lista"></ul>
    <h3 class="dudoso">Dudosos</h3>
    <ul id="u-dud" class="lista"></ul>
    <div class="botones"><button id="u-copiar" class="sec chico">Copiar encontrados</button></div>`;
  // Los dudosos se esconden salvo que se pida verlos
  const estilo = document.createElement('style');
  estilo.textContent = '#u-res:not(.ver-dudosos) #u-dud, #u-res:not(.ver-dudosos) h3.dudoso { display: none; }';
  res.append(estilo);
  estado.innerHTML = '';

  const encontrados = [];
  let hechos = 0, dudosos = 0;
  const total = sitios.length;
  const cola = [...sitios];

  const pintar = () => {
    $('#u-barra').style.width = `${(hechos / total) * 100}%`;
    $('#u-cuenta').textContent = `${hechos}/${total} revisados · ${encontrados.length} encontrados · ${dudosos} dudosos`;
  };

  async function trabajador() {
    while (cola.length && !cancelado) {
      const s = cola.shift();
      let d = { estado: '?' };
      try {
        const r = await pedir(`${base}/usuario?sitio=${encodeURIComponent(s.n)}&u=${encodeURIComponent(u)}`, {}, 20000);
        if (r.ok) d = await r.json();
      } catch { /* queda como dudoso */ }
      hechos++;
      if (d.estado === 'si') {
        encontrados.push({ n: s.n, url: d.url });
        $('#u-si').insertAdjacentHTML('beforeend', fila(s.n, d.url, '<span class="etiqueta ok">EXISTE</span>'));
      } else if (d.estado === '?') {
        dudosos++;
        $('#u-dud').insertAdjacentHTML('beforeend', fila(s.n, d.url || s.main, `<span class="etiqueta dudoso">${esc(d.motivo || '¿?')}</span>`));
      }
      pintar();
    }
  }

  pintar();
  await Promise.all(Array.from({ length: 12 }, trabajador));

  delete btn.dataset.corriendo;
  btn.textContent = 'Buscar';
  btn.classList.remove('peligro');
  $('#u-cuenta').textContent = `${cancelado ? 'Cancelado · ' : ''}${hechos}/${total} revisados · ${encontrados.length} encontrados · ${dudosos} dudosos`;
  if (!encontrados.length && !cancelado) $('#u-si').innerHTML = '<li class="tenue">No apareció en ningún sitio (o todos bloquearon la consulta).</li>';
  $('#u-copiar').onclick = () => copiar(encontrados.map(e => `${e.n}: ${e.url}`).join('\n') || 'Sin resultados');
}

function fila(nombre, url, etiqueta) {
  const seguro = urlSegura(url);
  return `<li><span class="crece">${esc(nombre)}<small>${esc(seguro)}</small></span>${etiqueta}<a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="${esc(seguro)}">Abrir</a></li>`;
}
