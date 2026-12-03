// Validar CBU/CVU y CUIT/CUIL (Argentina), todo en el celu: dígitos verificadores
// y de qué banco/billetera o tipo de persona es.
import { $, esc } from './util.js';

const BANCOS = {
  '007': 'Banco Galicia', '011': 'Banco Nación', '014': 'Banco Provincia (BA)', '015': 'ICBC', '016': 'Citibank',
  '017': 'BBVA', '020': 'Banco Córdoba', '027': 'Supervielle', '029': 'Banco Ciudad', '034': 'Banco Patagonia',
  '044': 'Banco Hipotecario', '072': 'Banco Santander', '083': 'Banco del Chubut', '093': 'Banco La Pampa',
  '150': 'HSBC', '191': 'Banco Credicoop', '259': 'Itaú', '268': 'Brubank', '285': 'Banco Macro',
  '299': 'Banco Comafi', '305': 'Banco Industrial (BIND)', '321': 'Banco Santiago del Estero',
  '330': 'Nuevo Banco de Santa Fe', '000': 'CVU — billetera virtual (Mercado Pago, Ualá, etc.)',
};

function digito(bloque, pesos) {
  const s = [...bloque.slice(0, pesos.length)].reduce((a, c, i) => a + (+c) * pesos[i], 0);
  return (10 - (s % 10)) % 10;
}
function validarCBU(c) {
  if (!/^\d{22}$/.test(c)) return null;
  const b1 = c.slice(0, 8), b2 = c.slice(8);
  const ok1 = digito(b1, [7, 1, 3, 9, 7, 1, 3]) === +b1[7];
  const ok2 = digito(b2, [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3]) === +b2[13];
  return { ok: ok1 && ok2, entidad: c.slice(0, 3), sucursal: c.slice(3, 7) };
}
function validarCUIT(c) {
  if (!/^\d{11}$/.test(c)) return null;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const s = [...c.slice(0, 10)].reduce((a, d, i) => a + (+d) * pesos[i], 0);
  let v = 11 - (s % 11); if (v === 11) v = 0; if (v === 10) v = 9;
  const tipo = { '20': 'Hombre', '23': 'Persona', '24': 'Persona', '27': 'Mujer', '30': 'Empresa', '33': 'Empresa', '34': 'Empresa' }[c.slice(0, 2)] || 'otro';
  return { ok: v === +c[10], tipo, dni: c.slice(2, 10) };
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Validar CBU / CVU</h2>
      <p class="ayuda">Chequeá si un CBU (22 dígitos) es válido y de qué banco o billetera es. Todo en el celu.</p>
      <div class="fila"><input id="c-cbu" type="text" inputmode="numeric" placeholder="0070999030004009085133" autocomplete="off" enterkeyhint="search"><button id="c-cbu-ir">Ver</button></div>
      <div id="c-cbu-res"></div>
    </section>
    <section class="tarjeta">
      <h2>Validar CUIT / CUIL</h2>
      <p class="ayuda">Chequeá si un CUIT/CUIL (11 dígitos) es válido y si es de persona o empresa.</p>
      <div class="fila"><input id="c-cuit" type="text" inputmode="numeric" placeholder="20-12345678-9" autocomplete="off" enterkeyhint="search"><button id="c-cuit-ir">Ver</button></div>
      <div id="c-cuit-res"></div>
    </section>`;
  const vc = () => {
    const c = $('#c-cbu').value.replace(/\D/g, '');
    const res = $('#c-cbu-res');
    const r = validarCBU(c);
    if (!r) { res.innerHTML = '<div class="alerta">Un CBU/CVU tiene 22 dígitos.</div>'; return; }
    const banco = BANCOS[r.entidad] || `entidad ${r.entidad}`;
    res.innerHTML = `<div class="alerta ${r.ok ? 'verde' : 'roja'}"><b>${r.ok ? 'CBU válido' : 'CBU inválido'}</b> ${r.ok ? '(los dígitos verificadores cierran)' : '(los dígitos verificadores no cierran)'}</div>
      <dl class="kv"><dt>Banco / billetera</dt><dd>${esc(banco)}</dd><dt>Sucursal</dt><dd>${esc(r.sucursal)}</dd></dl>`;
  };
  const vq = () => {
    const c = $('#c-cuit').value.replace(/\D/g, '');
    const res = $('#c-cuit-res');
    const r = validarCUIT(c);
    if (!r) { res.innerHTML = '<div class="alerta">Un CUIT/CUIL tiene 11 dígitos.</div>'; return; }
    res.innerHTML = `<div class="alerta ${r.ok ? 'verde' : 'roja'}"><b>${r.ok ? 'CUIT/CUIL válido' : 'CUIT/CUIL inválido'}</b></div>
      <dl class="kv"><dt>Tipo</dt><dd>${esc(r.tipo)}</dd><dt>DNI</dt><dd>${esc(r.dni.replace(/^0+/, ''))}</dd></dl>`;
  };
  $('#c-cbu-ir').onclick = vc; $('#c-cbu').addEventListener('keydown', e => { if (e.key === 'Enter') vc(); });
  $('#c-cuit-ir').onclick = vq; $('#c-cuit').addEventListener('keydown', e => { if (e.key === 'Enter') vq(); });
}
