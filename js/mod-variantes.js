// Variantes de usuario: a partir de un usuario base, o de un nombre + apellido,
// genera handles probables, los cruza contra los sitios populares (vía Worker) y
// arma búsquedas por plataforma. Devuelve candidatos y búsquedas para que vos
// confirmes, no una ficha automática de la persona.
import { $, esc, urlSegura, urlWorker, pedir, copiar, error } from './util.js';

// Perfiles para "abrir a mano" (sin Worker). {} = el usuario.
const POPULARES = [
  ['Instagram', 'https://www.instagram.com/{}'], ['TikTok', 'https://www.tiktok.com/@{}'], ['X', 'https://x.com/{}'],
  ['Facebook', 'https://www.facebook.com/{}'], ['GitHub', 'https://github.com/{}'], ['Telegram', 'https://t.me/{}'],
  ['YouTube', 'https://www.youtube.com/@{}'], ['Twitch', 'https://www.twitch.tv/{}'], ['Reddit', 'https://www.reddit.com/user/{}'],
];

// Nombres de sitios (tal como vienen de Sherlock) que vale la pena chequear para cada candidato.
// Se cruzan con la lista real del Worker, así que si alguno no está, se saltea.
const CHEQUEO = ['Instagram', 'TikTok', 'GitHub', 'Reddit', 'Telegram', 'Twitch', 'Pinterest',
  'Spotify', 'SoundCloud', 'Steam', 'Snapchat', 'Threads', 'Medium', 'Patreon', 'Wattpad',
  'VSCO', 'Chess.com', 'Linktree', 'YouTube', 'Kick', 'Xbox Gamertag', 'Lichess'];

const sinAcentos = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const limpiar = s => sinAcentos(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
const valido = u => /^[a-z0-9._-]{2,40}$/.test(u);

function deUsuario(base) {
  const b = limpiar(base);
  if (!b) return [];
  const o = new Set();
  for (const s of ['', '_', '.', '1', '01', '02', '03', '7', '69', '2024', 'ok', 'oficial', 'real', 'arg']) o.add(b + s);
  o.add('_' + b); o.add('.' + b); o.add('el' + b); o.add('soy' + b); o.add(b + '__');
  return [...o];
}

function deNombre(nombre, apellido) {
  const n = limpiar(nombre), a = limpiar(apellido);
  if (!n && !a) return [];
  if (!n || !a) return deUsuario(n || a);
  const o = new Set([
    n + a, n + '.' + a, n + '_' + a, a + n, a + '.' + n,
    n[0] + a, n[0] + '.' + a, n[0] + '_' + a, n + a[0], a + n[0], n + '.' + a[0],
    n, a,
  ].filter(Boolean));
  for (const b of [...o].slice(0, 8)) { o.add(b + '01'); o.add(b + '7'); o.add(b + '_'); }
  return [...o];
}

function candidatos({ usuario, nombre, apellido }) {
  const todos = new Set([...deUsuario(usuario), ...deNombre(nombre, apellido)]);
  return [...todos].filter(valido).slice(0, 24);
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Variantes de usuario</h2>
      <p class="ayuda">Arma handles probables desde un usuario base, o desde un nombre y apellido, y revisa en qué redes existen. Son <b>conjeturas</b>: que exista el handle no confirma que sea la persona. Usalo con tu propia huella o con un objetivo autorizado.</p>
      <label class="campo" for="v-usuario">Usuario base (opcional)</label>
      <input id="v-usuario" type="search" placeholder="facuava" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div class="rejilla2">
        <div><label class="campo" for="v-nombre">Nombre (opcional)</label><input id="v-nombre" type="text" placeholder="Facundo" autocomplete="off"></div>
        <div><label class="campo" for="v-apellido">Apellido (opcional)</label><input id="v-apellido" type="text" placeholder="Ava" autocomplete="off"></div>
      </div>
      <div class="botones"><button id="v-buscar">Generar y buscar</button></div>
      <label class="chk"><input id="v-todos" type="checkbox"> Mostrar también los candidatos sin resultados</label>
      <div id="v-estado"></div>
    </section>
    <section id="v-dorks" class="tarjeta oculto"></section>
    <section id="v-res" class="tarjeta oculto"></section>`;

  $('#v-buscar').onclick = correr;
  ['v-usuario', 'v-nombre', 'v-apellido'].forEach(id =>
    $('#' + id).addEventListener('keydown', e => { if (e.key === 'Enter') correr(); }));
  $('#v-todos').onchange = () => $('#v-res').classList.toggle('ver-todos', $('#v-todos').checked);
}

let cancelado = false;

function pintarDorks(nombre, apellido) {
  const cont = $('#v-dorks');
  const full = [nombre, apellido].filter(Boolean).join(' ').trim();
  if (!full) { cont.classList.add('oculto'); return; }
  const q = `"${full}"`;
  const g = s => `https://www.google.com/search?q=${encodeURIComponent(s)}`;
  const items = [
    ['Instagram', `${q} site:instagram.com`],
    ['Facebook', `${q} site:facebook.com`],
    ['LinkedIn', `${q} site:linkedin.com/in`],
    ['X / Twitter', `${q} site:x.com OR site:twitter.com`],
    ['TikTok', `${q} site:tiktok.com`],
    ['Todas las redes', `${q} (site:instagram.com OR site:facebook.com OR site:x.com OR site:tiktok.com OR site:threads.net OR site:linkedin.com)`],
    ['Documentos (PDF, planillas)', `${q} (filetype:pdf OR filetype:xlsx OR filetype:docx)`],
    ['Boletín Oficial / gobierno', `${q} (site:boletinoficial.gob.ar OR site:gob.ar)`],
  ];
  cont.classList.remove('oculto');
  cont.innerHTML = `
    <h2>Investigar el nombre</h2>
    <p class="ayuda">Búsquedas listas para <b>${esc(full)}</b>. Las abrís y confirmás vos.</p>
    <ul class="lista">
      ${items.map(([t, s]) => `<li><span class="crece">${esc(t)}<small>${esc(s)}</small></span>
        <button class="chico sec" data-copiar="${esc(s)}">Copiar</button>
        <a class="boton chico" target="_blank" rel="noopener noreferrer" href="${esc(g(s))}">Ir</a></li>`).join('')}
      <li><span class="crece">Imágenes<small>${esc(q)}</small></span>
        <a class="boton chico" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}">Ir</a></li>
    </ul>`;
}

async function correr() {
  const btn = $('#v-buscar');
  if (btn.dataset.corriendo) { cancelado = true; return; }

  const usuario = $('#v-usuario').value.trim().replace(/^@/, '');
  const nombre = $('#v-nombre').value.trim();
  const apellido = $('#v-apellido').value.trim();
  const estado = $('#v-estado');

  pintarDorks(nombre, apellido);

  const cands = candidatos({ usuario, nombre, apellido });
  if (!cands.length) { estado.innerHTML = error('Completá un usuario, o un nombre y apellido.'); return; }

  const res = $('#v-res');
  res.classList.remove('oculto');
  res.classList.toggle('ver-todos', $('#v-todos').checked);
  res.innerHTML = `
    <h2>Candidatos (${cands.length})</h2>
    <div class="progreso"><span id="v-barra"></span></div>
    <p id="v-cuenta" class="tenue"></p>
    <ul id="v-lista" class="lista"></ul>
    <div class="botones"><button id="v-copiar" class="sec chico">Copiar encontrados</button></div>`;
  if (!$('#v-res').querySelector('style')) {
    const st = document.createElement('style');
    st.textContent = '#v-res:not(.ver-todos) li.vacio { display:none; } .v-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}';
    res.append(st);
  }

  // una fila por candidato; los links "abrir a mano" siempre están
  const fila = {};
  for (const c of cands) {
    const enc = encodeURIComponent(c);
    const manual = POPULARES.map(([n, u]) => `<a class="chip" target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(u.replace('{}', enc)))}" title="Abrir ${esc(n)}">${esc(n)}↗</a>`).join('');
    $('#v-lista').insertAdjacentHTML('beforeend', `
      <li class="vacio" id="v-${esc(c)}"><span class="crece"><b>${esc(c)}</b>
        <span class="v-chips" data-hits></span>
        <small class="tenue">abrir a mano: </small><span class="v-chips">${manual}</span></span></li>`);
    fila[c] = $('#v-' + CSS.escape(c)).querySelector('[data-hits]');
  }

  const base = urlWorker();
  if (!base) {
    estado.innerHTML = error('Sin Worker configurado (engranaje de arriba) no puedo chequear las redes; igual tenés los candidatos para abrir a mano y las búsquedas de arriba.');
    $('#v-barra').style.width = '100%';
    $('#v-cuenta').textContent = `${cands.length} candidatos generados · chequeo de redes deshabilitado`;
    res.classList.add('ver-todos');
    return;
  }

  // sitios reales del Worker que están en nuestra lista de chequeo
  let sitios;
  estado.innerHTML = '<p class="tenue"><span class="cargando"></span> Cargando sitios…</p>';
  try {
    const r = await pedir(base + '/sitios', {}, 20000);
    if (!r.ok) throw new Error(`El Worker respondió ${r.status}`);
    const todos = await r.json();
    const quiero = new Set(CHEQUEO.map(x => x.toLowerCase()));
    sitios = todos.filter(s => quiero.has(s.n.toLowerCase()));
  } catch (e) {
    estado.innerHTML = error(e.message + '. Revisá el Worker en Ajustes.');
    return;
  }
  estado.innerHTML = '';

  cancelado = false;
  btn.dataset.corriendo = '1';
  btn.textContent = 'Cancelar';
  btn.classList.add('peligro');

  // cola de pares (candidato, sitio)
  const cola = [];
  for (const c of cands) for (const s of sitios) cola.push([c, s]);
  const total = cola.length;
  const encontrados = [];
  let hechos = 0;

  const pintar = () => {
    $('#v-barra').style.width = `${(hechos / total) * 100}%`;
    $('#v-cuenta').textContent = `${hechos}/${total} chequeos · ${encontrados.length} perfiles encontrados`;
  };

  async function trabajador() {
    while (cola.length && !cancelado) {
      const [c, s] = cola.shift();
      let d = { estado: '?' };
      try {
        const r = await pedir(`${base}/usuario?sitio=${encodeURIComponent(s.n)}&u=${encodeURIComponent(c)}`, {}, 20000);
        if (r.ok) d = await r.json();
      } catch { /* ignora */ }
      hechos++;
      if (d.estado === 'si' && d.url) {
        encontrados.push({ c, sitio: s.n, url: d.url });
        const li = $('#v-' + CSS.escape(c));
        if (li) li.classList.remove('vacio');
        fila[c]?.insertAdjacentHTML('beforeend',
          `<a class="chip ok" target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(d.url))}">${esc(s.n)} ✓</a>`);
      }
      if (hechos % 5 === 0) pintar();
    }
  }

  pintar();
  await Promise.all(Array.from({ length: 15 }, trabajador));

  delete btn.dataset.corriendo;
  btn.textContent = 'Generar y buscar';
  btn.classList.remove('peligro');
  $('#v-cuenta').textContent = `${cancelado ? 'Cancelado · ' : ''}${hechos}/${total} chequeos · ${encontrados.length} perfiles encontrados`;
  if (!encontrados.length && !cancelado) {
    res.classList.add('ver-todos');
    $('#v-cuenta').insertAdjacentHTML('afterend', '<p class="tenue">Ningún candidato apareció en las redes chequeadas. Probá las búsquedas por nombre de arriba.</p>');
  }
  $('#v-copiar').onclick = () => copiar(encontrados.map(e => `${e.c} — ${e.sitio}: ${e.url}`).join('\n') || 'Sin resultados');
}
