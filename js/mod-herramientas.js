// Caja de herramientas: transformar texto, hashes, identificar hashes, decodificar JWT y generar contraseñas.
// Todo corre en el celu, sin internet.
import { $, $$, esc, copiar } from './util.js';
import { md5 } from './md5.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64aBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '') + '='.repeat((4 - (s.replace(/\s/g, '').length % 4)) % 4)), c => c.charCodeAt(0));
const bytesAb64 = b => btoa(String.fromCharCode(...b));

const OPERACIONES = {
  'b64-cod': ['Base64 →', t => bytesAb64(enc.encode(t))],
  'b64-dec': ['← Base64', t => dec.decode(b64aBytes(t.trim()))],
  'url-cod': ['URL →', t => encodeURIComponent(t)],
  'url-dec': ['← URL', t => decodeURIComponent(t.replace(/\+/g, ' '))],
  'hex-cod': ['Hex →', t => [...enc.encode(t)].map(b => b.toString(16).padStart(2, '0')).join('')],
  'hex-dec': ['← Hex', t => dec.decode(Uint8Array.from((t.replace(/[^0-9a-f]/gi, '').match(/../g) || []).map(h => parseInt(h, 16))))],
  'bin-cod': ['Binario →', t => [...enc.encode(t)].map(b => b.toString(2).padStart(8, '0')).join(' ')],
  'bin-dec': ['← Binario', t => dec.decode(Uint8Array.from((t.replace(/[^01]/g, '').match(/.{8}/g) || []).map(b => parseInt(b, 2))))],
  'rot13': ['ROT13', t => t.replace(/[a-z]/gi, c => String.fromCharCode((c <= 'Z' ? 65 : 97) + ((c.toLowerCase().charCodeAt(0) - 97 + 13) % 26)))],
  'html-cod': ['HTML →', t => esc(t)],
  'invertir': ['Invertir', t => [...t].reverse().join('')],
};

// Identificación por forma: [regex, nombre, modo hashcat]
const FORMAS = [
  [/^\$2[abxy]?\$\d{2}\$[./A-Za-z0-9]{53}$/, 'bcrypt', '3200'],
  [/^\$argon2(id|i|d)\$/, 'Argon2', '—'],
  [/^\$6\$/, 'SHA-512 crypt (Linux /etc/shadow)', '1800'],
  [/^\$5\$/, 'SHA-256 crypt', '7400'],
  [/^\$1\$/, 'MD5 crypt', '500'],
  [/^\$y\$/, 'yescrypt (Linux moderno /etc/shadow)', '— (john)'],
  [/^\$apr1\$/, 'Apache MD5 (htpasswd)', '1600'],
  [/^\$P\$|^\$H\$/, 'phpass (WordPress, phpBB)', '400'],
  [/^pbkdf2_sha256\$/, 'Django PBKDF2-SHA256', '10000'],
  [/^\{SHA\}/, 'SHA-1 en base64 (htpasswd/LDAP)', '101'],
  [/^[a-f0-9]{32}:[a-f0-9]{32}$/i, 'NetNTLM / LM:NTLM (pwdump)', '1000 (parte NT)'],
  [/^[a-f0-9]{32}$/i, 'MD5 · NTLM · MD4', '0 · 1000 · 900'],
  [/^[a-f0-9]{40}$/i, 'SHA-1 · RIPEMD-160', '100 · 6000'],
  [/^[a-f0-9]{56}$/i, 'SHA-224 · SHA3-224', '1300 · 17300'],
  [/^[a-f0-9]{64}$/i, 'SHA-256 · SHA3-256 · Keccak-256', '1400 · 17400 · 17800'],
  [/^[a-f0-9]{96}$/i, 'SHA-384', '10800'],
  [/^[a-f0-9]{128}$/i, 'SHA-512 · SHA3-512 · Whirlpool', '1700 · 17600 · 6100'],
  [/^[a-f0-9]{16}$/i, 'MySQL323 · Half MD5 · CRC64', '200'],
  [/^\*[A-F0-9]{40}$/i, 'MySQL 4.1+ (mysql_native_password)', '300'],
  [/^[a-f0-9]{8}$/i, 'CRC32 · Adler-32', '11500'],
  [/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/, 'JWT (no es un hash: decodificalo abajo)', '16500'],
];

export function montar(vista) {
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Transformar texto</h2>
      <textarea id="t-ent" placeholder="Texto de entrada" spellcheck="false" autocapitalize="off"></textarea>
      <div class="chips" id="t-ops">${Object.entries(OPERACIONES).map(([k, [n]]) => `<button class="chico sec" data-op="${k}">${esc(n)}</button>`).join('')}</div>
      <div class="salida" id="t-sal"></div>
      <div class="botones"><button class="chico sec" id="t-copiar">Copiar resultado</button><button class="chico sec" id="t-subir">↑ Usar como entrada</button></div>
    </section>
    <section class="tarjeta">
      <h2>Hashes</h2>
      <input id="h-ent" type="text" placeholder="Texto a hashear" autocomplete="off" autocapitalize="off" spellcheck="false">
      <ul class="lista" id="h-sal"></ul>
    </section>
    <section class="tarjeta">
      <h2>¿Qué hash es?</h2>
      <p class="ayuda">Pegá un hash y te digo qué algoritmo puede ser y el modo de hashcat (<code>-m</code>).</p>
      <input id="i-ent" type="text" placeholder="5f4dcc3b5aa765d61d8327deb882cf99" autocomplete="off" autocapitalize="off" spellcheck="false">
      <div id="i-sal"></div>
    </section>
    <section class="tarjeta">
      <h2>Decodificar JWT</h2>
      <p class="ayuda">Los tokens de sesión de muchas webs. Se decodifica acá; no se verifica la firma.</p>
      <textarea id="j-ent" placeholder="eyJhbGciOi…" spellcheck="false" autocapitalize="off" style="min-height:80px"></textarea>
      <div id="j-sal"></div>
    </section>
    <section class="tarjeta">
      <h2>Generar contraseña</h2>
      <div class="fila"><label class="campo" for="g-largo" style="margin:0">Largo: <b id="g-num">20</b></label><input id="g-largo" type="range" min="8" max="64" value="20" style="flex:1;accent-color:var(--verde)"></div>
      <label class="chk"><input id="g-sim" type="checkbox" checked> Símbolos</label>
      <label class="chk"><input id="g-amb" type="checkbox" checked> Sin caracteres confusos (O/0, l/1)</label>
      <div class="salida" id="g-sal" style="font-size:16px"></div>
      <div class="botones"><button id="g-otra">Otra</button><button class="sec" id="g-copiar">Copiar</button></div>
    </section>`;

  // Transformar
  let ultimo = '';
  $$('#t-ops [data-op]').forEach(b => b.onclick = () => {
    try { ultimo = OPERACIONES[b.dataset.op][1]($('#t-ent').value); $('#t-sal').textContent = ultimo; }
    catch { ultimo = ''; $('#t-sal').innerHTML = '<span class="mal">No se pudo: la entrada no tiene ese formato.</span>'; }
  });
  $('#t-copiar').onclick = () => { if (ultimo) copiar(ultimo); };
  $('#t-subir').onclick = () => { if (ultimo) $('#t-ent').value = ultimo; };

  // Hashes en vivo
  const hashear = async () => {
    const t = $('#h-ent').value;
    const b = enc.encode(t);
    const sha = async alg => [...new Uint8Array(await crypto.subtle.digest(alg, b))].map(x => x.toString(16).padStart(2, '0')).join('');
    const filas = [['MD5', md5(b)], ['SHA-1', await sha('SHA-1')], ['SHA-256', await sha('SHA-256')], ['SHA-512', await sha('SHA-512')]];
    $('#h-sal').innerHTML = filas.map(([n, v]) => `<li><span class="crece">${n}<small>${v}</small></span><button class="chico sec" data-copiar="${v}">Copiar</button></li>`).join('');
  };
  $('#h-ent').addEventListener('input', hashear);
  hashear();

  // Identificar
  $('#i-ent').addEventListener('input', () => {
    const h = $('#i-ent').value.trim();
    const sal = $('#i-sal');
    if (!h) { sal.innerHTML = ''; return; }
    const hallados = FORMAS.filter(([re]) => re.test(h));
    sal.innerHTML = hallados.length
      ? `<ul class="lista">${hallados.map(([, n, m]) => `<li><span class="crece">${esc(n)}<small>hashcat -m ${esc(m)}</small></span></li>`).join('')}</ul>`
      : '<p class="tenue">No reconozco el formato.</p>';
  });

  // JWT
  $('#j-ent').addEventListener('input', () => {
    const t = $('#j-ent').value.trim();
    const sal = $('#j-sal');
    if (!t) { sal.innerHTML = ''; return; }
    try {
      const [h, p] = t.split('.');
      const cab = JSON.parse(dec.decode(b64aBytes(h)));
      const carga = JSON.parse(dec.decode(b64aBytes(p)));
      const avisos = [];
      if (String(cab.alg).toLowerCase() === 'none') avisos.push('<div class="alerta roja"><b>alg: none</b> — token sin firma. Si el servidor lo acepta, cualquiera puede falsificarlo.</div>');
      if (/^HS/.test(cab.alg)) avisos.push('<div class="alerta">Firma HMAC (clave compartida): si la clave es débil, se puede crackear (<code>hashcat -m 16500</code>).</div>');
      if (carga.exp) {
        const vence = new Date(carga.exp * 1000);
        avisos.push(`<div class="alerta ${vence < new Date() ? 'roja' : 'verde'}">${vence < new Date() ? 'Venció' : 'Vence'} el ${vence.toLocaleString('es-AR')}</div>`);
      }
      sal.innerHTML = `${avisos.join('')}<h3>Cabecera</h3><div class="salida">${esc(JSON.stringify(cab, null, 2))}</div><h3>Contenido</h3><div class="salida">${esc(JSON.stringify(carga, null, 2))}</div>`;
    } catch {
      sal.innerHTML = '<p class="mal">No es un JWT válido.</p>';
    }
  });

  // Contraseñas
  const generar = () => {
    const largo = +$('#g-largo').value;
    $('#g-num').textContent = largo;
    let chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    if (!$('#g-amb').checked) chars += 'lIO01';
    if ($('#g-sim').checked) chars += '!@#$%&*-_=+?';
    const max = 256 - (256 % chars.length); // sin sesgo
    let out = '';
    while (out.length < largo) {
      for (const b of crypto.getRandomValues(new Uint8Array(largo * 2))) {
        if (b < max && out.length < largo) out += chars[b % chars.length];
      }
    }
    $('#g-sal').textContent = out;
  };
  ['g-largo', 'g-sim', 'g-amb'].forEach(id => $('#' + id).addEventListener('input', generar));
  $('#g-otra').onclick = generar;
  $('#g-copiar').onclick = () => copiar($('#g-sal').textContent);
  generar();
}
