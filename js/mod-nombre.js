// Generador de "dorks": búsquedas avanzadas armadas para un nombre (o un mail / teléfono).
import { $, esc } from './util.js';

const MOTORES = {
  google: q => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  bing: q => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
  ddg: q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
};

function dorks({ nombre, lugar, extra, tipo }) {
  const n = `"${nombre}"`;
  const l = lugar ? ` "${lugar}"` : '';
  const x = extra ? ` "${extra}"` : '';

  if (tipo === 'email' || tipo === 'telefono') {
    const que = tipo === 'email' ? 'mail' : 'teléfono';
    const variantes = tipo === 'telefono' ? variantesTelefono(nombre) : [nombre];
    const ors = variantes.map(v => `"${v}"`).join(' OR ');
    return [
      [`El ${que} en cualquier página`, ors],
      [`El ${que} en redes`, `(${ors}) (site:facebook.com OR site:instagram.com OR site:x.com OR site:linkedin.com)`],
      [`El ${que} en documentos`, `(${ors}) (filetype:pdf OR filetype:xlsx OR filetype:docx OR filetype:csv)`],
      [`El ${que} en pastes y foros`, `(${ors}) (site:pastebin.com OR site:reddit.com OR site:github.com)`],
      ...(tipo === 'email' ? [['Otras cuentas del mismo usuario', `"${nombre.split('@')[0]}" -"${nombre}"`]] : []),
    ];
  }

  return [
    ['Búsqueda exacta', `${n}${l}${x}`],
    ['Con apellido primero', `"${invertir(nombre)}"${l}`],
    ['LinkedIn (trabajo, estudios)', `${n} site:linkedin.com/in`],
    ['Redes sociales', `${n}${l} (site:instagram.com OR site:facebook.com OR site:x.com OR site:tiktok.com OR site:threads.net)`],
    ['Documentos PDF', `${n}${l} filetype:pdf`],
    ['Planillas y documentos', `${n} (filetype:xlsx OR filetype:xls OR filetype:docx OR filetype:csv)`],
    ['Sitios de gobierno (.gob.ar)', `${n} (site:gob.ar OR site:gov.ar)`],
    ['Boletín Oficial', `${n} site:boletinoficial.gob.ar`],
    ['Universidades (.edu.ar)', `${n} site:edu.ar`],
    ['Noticias', `${n}${l} (diario OR noticia OR nota)`],
    ['GitHub / código', `${n} (site:github.com OR site:gitlab.com)`],
    ['Currículum', `${n} (cv OR "curriculum vitae" OR currículum)`],
    ['YouTube', `${n} site:youtube.com`],
    ['Foros y comentarios', `${n} (site:reddit.com OR site:taringa.net OR inurl:foro)`],
  ];
}

function invertir(nombre) {
  const p = nombre.trim().split(/\s+/);
  return p.length < 2 ? nombre : `${p.slice(1).join(' ')} ${p[0]}`;
}

function variantesTelefono(t) {
  const d = t.replace(/\D/g, '');
  const set = new Set([t, d]);
  if (d.length >= 10) {
    const ult10 = d.slice(-10);
    set.add(`${ult10.slice(0, 3)} ${ult10.slice(3, 6)}-${ult10.slice(6)}`);
    set.add(`${ult10.slice(0, 2)} ${ult10.slice(2, 6)}-${ult10.slice(6)}`);
    set.add(`+54 9 ${ult10}`);
  }
  return [...set].filter(Boolean).slice(0, 5);
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Buscar por nombre</h2>
      <p class="ayuda">Arma búsquedas avanzadas (dorks) y las abre en el buscador. Sirve para ver tu propia huella en internet o investigar con un motivo legítimo.</p>
      <label class="campo" for="n-tipo">Qué buscás</label>
      <select id="n-tipo">
        <option value="nombre">Nombre y apellido</option>
        <option value="email">Mail</option>
        <option value="telefono">Teléfono</option>
      </select>
      <label class="campo" for="n-nombre" id="n-etiqueta">Nombre y apellido</label>
      <input id="n-nombre" type="search" placeholder="Juan Pérez" autocomplete="off" enterkeyhint="go">
      <div id="n-solo-nombre">
        <div class="rejilla2">
          <div><label class="campo" for="n-lugar">Ciudad (opcional)</label><input id="n-lugar" type="text" placeholder="Córdoba"></div>
          <div><label class="campo" for="n-extra">Extra (opcional)</label><input id="n-extra" type="text" placeholder="empresa, escuela…"></div>
        </div>
      </div>
      <label class="campo" for="n-motor">Buscador</label>
      <select id="n-motor"><option value="google">Google</option><option value="bing">Bing</option><option value="ddg">DuckDuckGo</option></select>
    </section>
    <section class="tarjeta">
      <h2>Búsquedas</h2>
      <ul id="n-lista" class="lista"><li class="tenue">Completá arriba.</li></ul>
    </section>`;

  const pintar = () => {
    const tipo = $('#n-tipo').value;
    $('#n-solo-nombre').classList.toggle('oculto', tipo !== 'nombre');
    $('#n-etiqueta').textContent = { nombre: 'Nombre y apellido', email: 'Mail', telefono: 'Teléfono' }[tipo];
    $('#n-nombre').placeholder = { nombre: 'Juan Pérez', email: 'alguien@gmail.com', telefono: '351 555-1234' }[tipo];
    const nombre = $('#n-nombre').value.trim().replace(/"/g, '');
    const lista = $('#n-lista');
    if (nombre.length < 3) { lista.innerHTML = '<li class="tenue">Completá arriba.</li>'; return; }
    const motor = MOTORES[$('#n-motor').value];
    const items = dorks({ nombre, lugar: $('#n-lugar').value.trim().replace(/"/g, ''), extra: $('#n-extra').value.trim().replace(/"/g, ''), tipo });
    lista.innerHTML = items.map(([titulo, q]) => `
      <li>
        <span class="crece">${esc(titulo)}<small>${esc(q)}</small></span>
        <button class="chico sec" data-copiar="${esc(q)}">Copiar</button>
        <a class="boton chico" target="_blank" rel="noopener noreferrer" href="${esc(motor(q))}">Ir</a>
      </li>`).join('');
    if (tipo === 'nombre') {
      lista.insertAdjacentHTML('beforeend', `
        <li><span class="crece">Imágenes<small>${esc(`"${nombre}"`)}</small></span>
        <a class="boton chico" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`"${nombre}"`)}">Ir</a></li>
        <li><span class="crece">Google Noticias<small>${esc(`"${nombre}"`)}</small></span>
        <a class="boton chico" target="_blank" rel="noopener noreferrer" href="https://news.google.com/search?hl=es-419&q=${encodeURIComponent(`"${nombre}"`)}">Ir</a></li>`);
    }
  };
  ['n-tipo', 'n-nombre', 'n-lugar', 'n-extra', 'n-motor'].forEach(id => $('#' + id).addEventListener('input', pintar));
}
