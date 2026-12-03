// Enrutador: secciones (barra de abajo) → herramientas (pestañas de arriba).
// Cada herramienta es un módulo que exporta montar(contenedor).
import { $, $$, copiar, esc, urlWorker, aviso } from './util.js';
import * as usuario from './mod-usuario.js';
import * as dorks from './mod-dorks.js';
import * as github from './mod-github.js';
import * as mail from './mod-mail.js';
import * as telefono from './mod-telefono.js';
import * as dominio from './mod-dominio.js';
import * as ip from './mod-ip.js';
import * as links from './mod-links.js';
import * as ssl from './mod-ssl.js';
import * as wayback from './mod-wayback.js';
import * as bin from './mod-bin.js';
import * as mac from './mod-mac.js';
import * as cbu from './mod-cbu.js';
import * as imagen from './mod-imagen.js';
import * as qr from './mod-qr.js';

const SECCIONES = {
  persona: { titulo: 'persona', herramientas: [['usuario', 'Usuario', usuario], ['dorks', 'Nombre', dorks], ['github', 'GitHub', github], ['mail', 'Mail', mail], ['telefono', 'Teléfono', telefono]] },
  web: { titulo: 'web', herramientas: [['dominio', 'Dominio', dominio], ['ip', 'IP', ip], ['link', 'Link', links], ['ssl', 'SSL', ssl], ['wayback', 'Historial', wayback]] },
  datos: { titulo: 'datos', herramientas: [['bin', 'Tarjeta', bin], ['mac', 'MAC', mac], ['cbu', 'CBU/CUIT', cbu]] },
  foto: { titulo: 'foto', herramientas: [['foto', 'Foto', imagen]] },
  qr: { titulo: 'qr', herramientas: [['qr', 'Escáner', qr]] },
};

function ajustes(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Worker</h2>
      <p class="ayuda">URL de tu Cloudflare Worker. Solo lo usan dos cosas: expandir links acortados (Web → Link) y leer las cabeceras de una web (Web → Dominio). Todo lo demás anda sin él.</p>
      <input id="aj-worker" type="url" placeholder="https://centinela.tu-usuario.workers.dev" value="${esc(urlWorker())}" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div class="botones">
        <button id="aj-guardar">Guardar</button>
        <button id="aj-probar" class="sec">Probar conexión</button>
      </div>
      <div id="aj-res"></div>
    </section>
    <section class="tarjeta">
      <h2>Privacidad</h2>
      <p class="ayuda">Centinela no tiene cuentas ni base de datos: nada de lo que investigás se guarda en ningún servidor propio. Las consultas van directo a cada servicio público (GitHub, Gravatar, XposedOrNot, Google DNS, RDAP, Shodan InternetDB, ipwho.is, Cert Spotter, archive.org, binlist) o a tu Worker.</p>
      <p class="ayuda">Usala con lo tuyo o con permiso. Juntar datos de otra persona para molestarla es delito y no es para lo que está hecha.</p>
    </section>`;
  $('#aj-guardar').onclick = () => {
    const v = $('#aj-worker').value.trim();
    if (v && !/^https:\/\/[^\s/]+/.test(v) && !/^http:\/\/127\.0\.0\.1:\d+/.test(v)) { aviso('Tiene que empezar con https://'); return; }
    v ? localStorage.setItem('centinela.worker', v) : localStorage.removeItem('centinela.worker');
    aviso('Guardado');
  };
  $('#aj-probar').onclick = async () => {
    const res = $('#aj-res');
    const base = $('#aj-worker').value.trim().replace(/\/+$/, '');
    if (!base) { res.innerHTML = '<div class="alerta">Pegá primero la URL.</div>'; return; }
    res.innerHTML = '<p class="tenue"><span class="cargando"></span> Probando…</p>';
    try {
      const r = await fetch(base + '/salud');
      const d = await r.json();
      res.innerHTML = d.ok ? '<div class="alerta verde">Anda. El Worker responde bien.</div>' : '<div class="alerta roja">Respondió, pero algo falla.</div>';
    } catch {
      res.innerHTML = '<div class="alerta roja">No responde. Revisá la URL y que el Worker permita este origen.</div>';
    }
  };
}

function mostrar() {
  const [sec, herr] = location.hash.replace(/^#/, '').split('/');
  const vista = $('#vista');
  const subtabs = $('#subtabs');
  $$('.tabbar a').forEach(a => a.classList.toggle('activa', a.dataset.tab === sec));

  if (sec === 'ajustes') {
    $('#titulo').textContent = 'ajustes';
    subtabs.innerHTML = '';
    ajustes(vista);
    return;
  }
  const seccion = SECCIONES[sec];
  if (!seccion) { location.replace('#persona'); return; }
  const lista = seccion.herramientas;
  const actual = lista.find(([id]) => id === herr) || lista[0];
  $('#titulo').textContent = seccion.titulo;
  subtabs.innerHTML = lista.length > 1
    ? lista.map(([id, txt]) => `<a href="#${sec}/${id}" class="${id === actual[0] ? 'activa' : ''}">${txt}</a>`).join('')
    : '';
  vista.innerHTML = '';
  actual[2].montar(vista);
  window.scrollTo(0, 0);
}

// Cualquier botón con data-copiar copia su texto (sirve para todos los módulos).
// Los links con data-ip / data-dominio le pasan el dato a la herramienta de destino.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-copiar]');
  if (b) copiar(b.dataset.copiar);
  const a = e.target.closest('a[data-ip], a[data-dominio]');
  if (a?.dataset.ip) sessionStorage.setItem('centinela.ip', a.dataset.ip);
  if (a?.dataset.dominio) sessionStorage.setItem('centinela.dominio', a.dataset.dominio);
});

window.addEventListener('hashchange', mostrar);
if (!location.hash) history.replaceState(null, '', '#persona');
mostrar();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
