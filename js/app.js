// Enrutador: secciones (barra de abajo) → herramientas (pestañas de arriba).
// Cada herramienta es un módulo que exporta montar(contenedor).
import { $, $$, copiar, esc, urlWorker, aviso } from './util.js';
import * as usuario from './mod-usuario.js';
import * as nombre from './mod-nombre.js';
import * as variantes from './mod-variantes.js';
import * as imagen from './mod-imagen.js';
import * as conexion from './mod-conexion.js';
import * as dominio from './mod-dominio.js';
import * as ip from './mod-ip.js';
import * as filtraciones from './mod-filtraciones.js';
import * as phishing from './mod-phishing.js';
import * as links from './mod-links.js';
import * as herramientas from './mod-herramientas.js';
import * as hack from './mod-hack.js';

const SECCIONES = {
  buscar: { titulo: 'reconocimiento', herramientas: [['usuario', 'Usuario', usuario], ['variantes', 'Variantes', variantes], ['nombre', 'Nombre', nombre]] },
  imagen: { titulo: 'imágenes', herramientas: [['foto', 'Foto', imagen]] },
  red: { titulo: 'redes', herramientas: [['conexion', 'Mi conexión', conexion], ['dominio', 'Dominio', dominio], ['ip', 'IP', ip]] },
  defensa: { titulo: 'defensa', herramientas: [['links', 'Links', links], ['filtraciones', 'Filtraciones', filtraciones], ['phishing', 'Mail falso', phishing]] },
  kit: { titulo: 'kit', herramientas: [['herramientas', 'Herramientas', herramientas], ['hack4u', 'Hack4u', hack]] },
};

function ajustes(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Worker</h2>
      <p class="ayuda">URL de tu Cloudflare Worker (la búsqueda por usuario, expandir links y las cabeceras de una web pasan por ahí). Sin esto, esas tres herramientas no andan; el resto sí.</p>
      <input id="aj-worker" type="url" placeholder="https://centinela.tu-usuario.workers.dev" value="${esc(urlWorker())}" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div class="botones">
        <button id="aj-guardar">Guardar</button>
        <button id="aj-probar" class="sec">Probar conexión</button>
      </div>
      <div id="aj-res"></div>
    </section>
    <section class="tarjeta">
      <h2>Privacidad</h2>
      <p class="ayuda">Centinela no tiene cuentas ni base de datos: nada de lo que buscás se guarda en ningún servidor propio. Las consultas van directo a cada servicio (Google DNS, RDAP, Have I Been Pwned, XposedOrNot, Shodan InternetDB, ipwho.is, Cert Spotter) o a tu Worker.</p>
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
      res.innerHTML = d.ok ? `<div class="alerta verde">Anda. ${esc(d.sitios)} sitios cargados para buscar usuarios.</div>` : '<div class="alerta roja">Respondió, pero algo falla.</div>';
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
  if (!seccion) { location.replace('#buscar'); return; }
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
if (!location.hash) history.replaceState(null, '', '#buscar');
mostrar();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
