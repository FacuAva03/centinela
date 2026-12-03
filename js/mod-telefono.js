// Investigar un teléfono: país, zona y tipo (móvil/fijo), calculado en el celu.
// La operadora no se puede saber (en AR los números se portan entre compañías).
import { $, esc } from './util.js';

const PAISES = { '54': 'Argentina', '598': 'Uruguay', '595': 'Paraguay', '591': 'Bolivia', '56': 'Chile', '55': 'Brasil', '51': 'Perú', '57': 'Colombia', '58': 'Venezuela', '52': 'México', '34': 'España', '39': 'Italia', '49': 'Alemania', '33': 'Francia', '44': 'Reino Unido', '351': 'Portugal', '1': 'EE.UU./Canadá' };

const AREAS_AR = { '11': 'AMBA (Buenos Aires)', '351': 'Córdoba', '341': 'Rosario', '342': 'Santa Fe', '261': 'Mendoza', '381': 'Tucumán', '387': 'Salta', '388': 'Jujuy', '299': 'Neuquén', '294': 'Bariloche', '280': 'Chubut', '221': 'La Plata', '223': 'Mar del Plata', '264': 'San Juan', '266': 'San Luis', '385': 'Santiago del Estero', '362': 'Resistencia (Chaco)', '379': 'Corrientes', '376': 'Posadas (Misiones)', '345': 'Concordia (Entre Ríos)', '343': 'Paraná (Entre Ríos)', '383': 'Catamarca', '2920': 'Viedma (Río Negro)' };

function analizar(bruto) {
  const limpio = bruto.replace(/[^\d+]/g, '');
  const d = limpio.replace(/\D/g, '');
  const tieneMas = limpio.startsWith('+');
  let pais = 'Argentina', cod = '54', resto = d;
  if (tieneMas || d.startsWith('54')) {
    for (const c of Object.keys(PAISES).sort((a, b) => b.length - a.length)) {
      if (d.startsWith(c)) { cod = c; pais = PAISES[c]; resto = d.slice(c.length); break; }
    }
  } else {
    cod = '54'; pais = 'Argentina'; resto = d.replace(/^0/, '');
  }
  const out = { pais, cod, nacional: resto };
  if (pais === 'Argentina') {
    const movil = resto.startsWith('9') || /15\d{6,}$/.test(resto);
    let r = resto.replace(/^9/, '').replace(/^0/, '');
    let area = null, zona = null;
    for (const len of [4, 3, 2]) {
      const a = r.slice(0, len);
      if (AREAS_AR[a]) { area = a; zona = AREAS_AR[a]; break; }
    }
    out.tipo = movil ? 'Móvil' : 'Fijo';
    out.area = area; out.zona = zona;
    out.valido = r.length >= 10 && r.length <= 11;
    out.intl = `+54 ${movil ? '9 ' : ''}${r}`;
  } else {
    out.tipo = '—'; out.valido = resto.length >= 7; out.intl = `+${cod} ${resto}`;
  }
  return out;
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Investigar un teléfono</h2>
      <p class="ayuda">País, zona y tipo (móvil/fijo) de un número, calculado en el celu. La operadora (Claro/Movistar/Personal) no se puede saber: en Argentina los números se portan entre compañías.</p>
      <div class="fila">
        <input id="t-num" type="tel" placeholder="+54 9 351 555-1234" autocomplete="off" enterkeyhint="search">
        <button id="t-ir">Analizar</button>
      </div>
      <div id="t-res"></div>
    </section>`;
  const ir = () => {
    const v = $('#t-num').value.trim();
    const res = $('#t-res');
    if (v.replace(/\D/g, '').length < 7) { res.innerHTML = '<div class="alerta">Escribí un número más largo.</div>'; return; }
    const a = analizar(v);
    res.innerHTML = `
      <dl class="kv">
        <dt>País</dt><dd>${esc(a.pais)} <span class="tenue">(+${esc(a.cod)})</span></dd>
        <dt>Tipo</dt><dd>${esc(a.tipo)}</dd>
        ${a.zona ? `<dt>Zona</dt><dd>${esc(a.zona)} <span class="tenue">(área ${esc(a.area)})</span></dd>` : ''}
        <dt>Internacional</dt><dd>${esc(a.intl)}</dd>
        <dt>¿Válido?</dt><dd><span class="${a.valido ? 'ok' : 'dudoso'}">${a.valido ? 'parece válido' : 'longitud rara'}</span></dd>
      </dl>
      <div class="botones">
        <a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent('"' + v + '"')}">Buscar en Google</a>
        <a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://wa.me/${esc(a.cod + a.nacional)}">Ver en WhatsApp ↗</a>
      </div>
      <p class="ayuda" style="margin-top:8px">Abrir el número en WhatsApp muestra si la cuenta existe (y a veces foto y nombre).</p>`;
  };
  $('#t-ir').onclick = ir;
  $('#t-num').addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });
}
