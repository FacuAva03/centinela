// Buscar a una persona: combina el nombre con datos específicos y arma búsquedas
// (dorks) afinadas. Cuantos más datos, más preciso. Abre en el buscador elegido.
import { $, esc } from './util.js';

const MOTORES = {
  google: q => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  bing: q => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
  ddg: q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
};

const tok = v => `"${v}"`;
const redes = '(site:linkedin.com/in OR site:facebook.com OR site:instagram.com OR site:x.com OR site:tiktok.com)';

function construir(d) {
  const nombre = (d.nombre || '').trim().replace(/"/g, '');
  if (nombre.length < 3) return [];
  const N = `"${nombre}"`;
  const e = {};
  for (const k of ['ciudad', 'trabajo', 'usuario', 'profesion', 'mail', 'telefono', 'anio']) {
    const v = (d[k] || '').trim().replace(/"/g, '');
    if (v) e[k] = v;
  }
  const items = [];

  const juntos = ['ciudad', 'trabajo', 'profesion', 'anio'].filter(k => e[k]).map(k => tok(e[k]));
  if (juntos.length > 1) items.push(['Nombre + todos los datos', `${N} ${juntos.join(' ')}`]);

  if (e.ciudad) items.push(['Nombre + ciudad', `${N} ${tok(e.ciudad)}`]);
  if (e.trabajo) items.push(['Nombre + trabajo/estudio', `${N} ${tok(e.trabajo)}`]);
  if (e.profesion) items.push(['Nombre + profesión', `${N} ${tok(e.profesion)}`]);
  if (e.usuario) items.push(['Nombre + usuario conocido', `${N} ${tok(e.usuario)}`]);
  if (e.anio) items.push(['Nombre + año de nacimiento', `${N} ${tok(e.anio)}`]);

  const afin = ['ciudad', 'trabajo'].filter(k => e[k]).map(k => tok(e[k])).join(' ');
  items.push(['En redes sociales', `${N} ${afin} ${redes}`.replace(/\s+/g, ' ').trim()]);
  items.push(['LinkedIn', `${N} ${afin} site:linkedin.com/in`.replace(/\s+/g, ' ').trim()]);
  items.push(['En documentos (PDF, planillas)', `${N} ${afin} (filetype:pdf OR filetype:xlsx OR filetype:docx)`.replace(/\s+/g, ' ').trim()]);

  if (e.mail) items.push(['Su mail en cualquier lado', `"${e.mail}"`]);
  if (e.telefono) {
    const t = e.telefono.replace(/\D/g, '');
    const vs = new Set([e.telefono, t]);
    if (t.length >= 10) { const u = t.slice(-10); vs.add(`${u.slice(0, 3)} ${u.slice(3, 6)}-${u.slice(6)}`); vs.add(`+54 9 ${u}`); }
    items.push(['Su teléfono', [...vs].filter(Boolean).map(v => `"${v}"`).join(' OR ')]);
  }

  const flex = [nombre, e.ciudad, e.trabajo].filter(Boolean).join(' ');
  items.push(['Versión flexible (sin comillas)', flex]);
  items.push(['Gobierno / Boletín Oficial (AR)', `${N} (site:boletinoficial.gob.ar OR site:gob.ar)`]);
  items.push(['Imágenes', N]);

  return items;
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Buscar a una persona</h2>
      <p class="ayuda">Combiná el nombre con datos específicos: cuantos más pongas, más preciso. Arma búsquedas afinadas y las abre en el buscador. Para tu propia huella o con un motivo legítimo.</p>
      <label class="campo" for="k-nombre">Nombre y apellido</label>
      <input id="k-nombre" type="search" placeholder="Juan Pérez" autocomplete="off" enterkeyhint="search">
      <div class="rejilla2">
        <div><label class="campo" for="k-ciudad">Ciudad / zona</label><input id="k-ciudad" type="text" placeholder="Córdoba" autocomplete="off"></div>
        <div><label class="campo" for="k-trabajo">Trabajo / estudio</label><input id="k-trabajo" type="text" placeholder="empresa, escuela…" autocomplete="off"></div>
        <div><label class="campo" for="k-usuario">Usuario / apodo</label><input id="k-usuario" type="text" placeholder="juanpe" autocomplete="off"></div>
        <div><label class="campo" for="k-profesion">Profesión</label><input id="k-profesion" type="text" placeholder="abogado…" autocomplete="off"></div>
        <div><label class="campo" for="k-mail">Mail</label><input id="k-mail" type="text" placeholder="juan@…" autocomplete="off"></div>
        <div><label class="campo" for="k-tel">Teléfono</label><input id="k-tel" type="text" placeholder="351…" autocomplete="off"></div>
        <div><label class="campo" for="k-anio">Año de nacimiento</label><input id="k-anio" type="text" placeholder="1998" autocomplete="off"></div>
      </div>
      <label class="campo" for="k-motor">Buscador</label>
      <select id="k-motor"><option value="google">Google</option><option value="bing">Bing</option><option value="ddg">DuckDuckGo</option></select>
    </section>
    <section class="tarjeta">
      <h2>Búsquedas</h2>
      <ul id="k-lista" class="lista"><li class="tenue">Completá al menos el nombre (3+ letras).</li></ul>
    </section>`;

  const pintar = () => {
    const d = {
      nombre: $('#k-nombre').value, ciudad: $('#k-ciudad').value, trabajo: $('#k-trabajo').value,
      usuario: $('#k-usuario').value, profesion: $('#k-profesion').value, mail: $('#k-mail').value,
      telefono: $('#k-tel').value, anio: $('#k-anio').value,
    };
    const lista = $('#k-lista');
    const items = construir(d);
    if (!items.length) { lista.innerHTML = '<li class="tenue">Completá al menos el nombre (3+ letras).</li>'; return; }
    const motor = MOTORES[$('#k-motor').value];
    const img = $('#k-motor').value === 'google'
      ? s => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(s)}`
      : motor;
    lista.innerHTML = items.map(([t, s]) => {
      const url = t === 'Imágenes' ? img(s) : motor(s);
      return `<li><span class="crece">${esc(t)}<small>${esc(s)}</small></span>
        <button class="chico sec" data-copiar="${esc(s)}">Copiar</button>
        <a class="boton chico" target="_blank" rel="noopener noreferrer" href="${esc(url)}">Ir</a></li>`;
    }).join('');
  };
  ['k-nombre', 'k-ciudad', 'k-trabajo', 'k-usuario', 'k-profesion', 'k-mail', 'k-tel', 'k-anio', 'k-motor']
    .forEach(id => $('#' + id).addEventListener('input', pintar));
}
