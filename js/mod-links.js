// Links: ¿este link es trucho? Análisis local (dominio parecido a una marca, IDN, IP, acortador…)
// + expandir redirecciones (vía Worker, sin abrir el link) + atajos a VirusTotal y urlscan.
import { $, esc, pedir, cargando, error, urlWorker, urlSegura } from './util.js';

// Marcas que más se usan en estafas en Argentina (comparamos el dominio contra estas)
const MARCAS = {
  mercadolibre: 'mercadolibre.com.ar', mercadopago: 'mercadopago.com.ar', galicia: 'bancogalicia.com', santander: 'santander.com.ar',
  bbva: 'bbva.com.ar', macro: 'macro.com.ar', bna: 'bna.com.ar', bancoprovincia: 'bancoprovincia.com.ar', brubank: 'brubank.com',
  uala: 'uala.com.ar', naranjax: 'naranjax.com', personalpay: 'personalpay.com.ar', modo: 'modo.com.ar', afip: 'afip.gob.ar', arca: 'arca.gob.ar',
  anses: 'anses.gob.ar', correoargentino: 'correoargentino.com.ar', andreani: 'andreani.com', oca: 'oca.com.ar', paypal: 'paypal.com',
  google: 'google.com', apple: 'apple.com', icloud: 'icloud.com', microsoft: 'microsoft.com', outlook: 'outlook.com', netflix: 'netflix.com',
  instagram: 'instagram.com', facebook: 'facebook.com', whatsapp: 'whatsapp.com', binance: 'binance.com', lemon: 'lemon.me', steam: 'steampowered.com',
  amazon: 'amazon.com', spotify: 'spotify.com', disney: 'disneyplus.com', tiktok: 'tiktok.com', telegram: 'telegram.org', discord: 'discord.com',
};
const ACORTADORES = new Set(['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'cutt.ly', 'rb.gy', 'shorturl.at', 'tiny.cc', 'bit.do', 't.ly', 'rebrand.ly', 'buff.ly', 'acortar.link', 'shorturl.com', 'lnkd.in', 'qrco.de']);
const TLD_RAROS = new Set(['zip', 'mov', 'xyz', 'top', 'click', 'link', 'live', 'shop', 'online', 'site', 'icu', 'buzz', 'cyou', 'rest', 'monster', 'sbs', 'cfd', 'lol', 'quest', 'support', 'help', 'tk', 'ml', 'ga', 'cf', 'gq', 'pw', 'cc', 'ru', 'cn']);

function distancia(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return m[a.length][b.length];
}

// Normaliza trucos visuales: 0→o, 1→l, rn→m, vv→w…
const normal = s => s.replace(/0/g, 'o').replace(/1/g, 'l').replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/3/g, 'e').replace(/5/g, 's');

function analizar(texto) {
  let url;
  try { url = new URL(/^[a-z]+:\/\//i.test(texto) ? texto : 'http://' + texto); } catch { return null; }
  const host = url.hostname.toLowerCase();
  const partes = host.split('.');
  const tld = partes.at(-1);
  const se = [];

  if (url.protocol === 'http:') se.push(['dudoso', 'Sin HTTPS', 'La conexión no va cifrada. Ningún banco o tienda seria usa http a secas.']);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[')) se.push(['mal', 'Es una IP', 'Los sitios legítimos usan un nombre, no una IP pelada.']);
  if (host.split('.').some(p => p.startsWith('xn--'))) se.push(['mal', 'Letras disfrazadas (IDN)', `Usa caracteres de otro alfabeto que se ven iguales a los normales: ${esc(host)}`]);
  if (url.username || url.password || texto.includes('@')) se.push(['mal', 'Tiene "@"', 'Todo lo que va antes de la @ se ignora: el destino real es lo que sigue.']);
  if (ACORTADORES.has(host)) se.push(['dudoso', 'Link acortado', 'No se ve a dónde lleva. Usá "Expandir" para ver el destino real sin abrirlo.']);
  if (TLD_RAROS.has(tld)) se.push(['dudoso', `Terminación .${esc(tld)}`, 'Muy usada en estafas por lo barata.']);
  if (partes.length > 4) se.push(['dudoso', 'Muchos subdominios', 'Truco común: "mercadopago.com.ar.verificar-cuenta.xyz" — el dominio real es el final.']);
  if (/(login|verif|seguridad|secure|account|cuenta|update|actualiz|premio|regalo|sorteo|bloque|reembolso|token|wallet)/.test(host)) se.push(['dudoso', 'Palabras de gancho', 'El dominio incluye palabras típicas de phishing (verificar, cuenta, premio…).']);

  // ¿Se parece a una marca sin serlo?
  for (const [marca, oficial] of Object.entries(MARCAS)) {
    const esOficial = host === oficial || host.endsWith('.' + oficial);
    if (esOficial) { se.push(['ok', `Dominio oficial de ${marca}`, oficial]); break; }
    // Trozos del dominio sin la terminación: "mercad0pago-verificar.com.ar" → ["mercadopago", "verificar", "com"]
    const trozos = partes.slice(0, -1).join('.').split(/[.-]/).map(normal);
    const cuerpo = trozos.join('');
    // Marcas cortas (bna, oca, modo…) solo cuentan como palabra entera; las largas, en cualquier parte
    const contiene = marca.length >= 6 ? cuerpo.includes(marca) : trozos.includes(marca);
    const parecido = marca.length >= 5 && trozos.some(t => t.length >= 4 && t !== marca && distancia(t, marca) <= (marca.length > 7 ? 2 : 1));
    if (contiene || parecido) {
      se.push(['mal', `Se hace pasar por ${marca}`, `Nombra o imita a ${marca}, pero el dominio oficial es ${oficial}.`]);
      break;
    }
  }
  return { url, host, señales: se };
}

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>¿Este link es trucho?</h2>
      <p class="ayuda">Pegá un link que te llegó por WhatsApp, SMS o mail. Se analiza acá mismo sin abrirlo.</p>
      <input id="l-url" type="url" placeholder="https://…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">
      <div class="botones">
        <button id="l-ir">Analizar</button>
        <button id="l-expandir" class="sec">Expandir redirecciones</button>
      </div>
    </section>
    <section id="l-res" class="tarjeta oculto"></section>
    <section id="l-exp" class="tarjeta oculto"></section>`;
  $('#l-ir').onclick = ver;
  $('#l-url').addEventListener('keydown', e => { if (e.key === 'Enter') ver(); });
  $('#l-expandir').onclick = expandir;
}

function ver() {
  const t = $('#l-url').value.trim();
  const res = $('#l-res');
  res.classList.remove('oculto');
  const a = analizar(t);
  if (!a) { res.innerHTML = error('No parece un link.'); return; }
  const malas = a.señales.filter(s => s[0] === 'mal').length;
  const dudosas = a.señales.filter(s => s[0] === 'dudoso').length;
  const veredicto = malas ? ['roja', 'Muy probablemente es una estafa. No lo abras ni pongas datos.'] : dudosas ? ['', 'Tiene señales raras. Si no esperabas este link, no lo abras.'] : ['verde', 'No se ven señales obvias. Igual: entrá a tu banco o app escribiendo la dirección vos, no desde links.'];
  const enc = encodeURIComponent(a.url.href);
  res.innerHTML = `
    <h2>${esc(a.host)}</h2>
    <div class="alerta ${veredicto[0]}">${veredicto[1]}</div>
    <ul class="lista">${a.señales.map(([c, t, d]) => `<li><span class="etiqueta ${c}">${c === 'ok' ? 'OK' : c === 'mal' ? 'PELIGRO' : 'OJO'}</span><span class="crece">${t}<small>${d}</small></span></li>`).join('') || '<li class="tenue">Sin señales de alerta.</li>'}</ul>
    <h3>Segunda opinión</h3>
    <div class="botones">
      <a class="boton chico sec" href="#red/dominio" data-dominio="${esc(a.host)}">Ver edad del dominio</a>
      <a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://www.virustotal.com/gui/search/${enc}">VirusTotal ↗</a>
      <a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://urlscan.io/search/#${encodeURIComponent('domain:' + a.host)}">urlscan ↗</a>
    </div>`;
}

async function expandir() {
  const t = $('#l-url').value.trim();
  const caja = $('#l-exp');
  caja.classList.remove('oculto');
  const base = urlWorker();
  if (!base) { caja.innerHTML = error('Expandir necesita el Worker (configuralo en Ajustes).'); return; }
  let url;
  try { url = new URL(/^[a-z]+:\/\//i.test(t) ? t : 'https://' + t).href; } catch { caja.innerHTML = error('No parece un link.'); return; }
  caja.innerHTML = cargando('Siguiendo las redirecciones desde el Worker (tu celu no abre nada)…');
  try {
    const r = await pedir(`${base}/expandir?url=${encodeURIComponent(url)}`, {}, 25000);
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    caja.innerHTML = `
      <h2>Redirecciones</h2>
      <ul class="lista">${d.saltos.map((s, i) => `<li><span class="etiqueta ${s.status >= 300 && s.status < 400 ? 'info' : s.status < 300 ? 'ok' : 'mal'}">${esc(s.status || 'ERR')}</span><span class="crece">${i === d.saltos.length - 1 ? '<b>Destino final</b>' : `Salto ${i + 1}`}<small>${esc(s.url)}</small></span></li>`).join('')}</ul>
      <div class="botones"><button class="chico" id="l-final">Analizar el destino</button></div>`;
    $('#l-final').onclick = () => { $('#l-url').value = urlSegura(d.saltos.at(-1).url); ver(); window.scrollTo(0, 0); };
  } catch (e) {
    caja.innerHTML = error(e.message);
  }
}
