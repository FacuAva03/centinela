// Escáner de QR: lee un QR con la cámara (o desde una foto) acá en el celu, sin
// mandarlo a ningún lado, y si es un link avisa si parece sospechoso antes de abrirlo.
import { $, esc, urlSegura } from './util.js';

let stream = null, raf = 0;

function parar() {
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
}

function mostrar(texto) {
  const out = $('#q-out');
  if (!out) return;
  let extra = '', url = null;
  try { url = new URL(texto); } catch { /* no es URL */ }
  if (url && (url.protocol === 'http:' || url.protocol === 'https:')) {
    const sospechoso = url.protocol === 'http:' || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) || /(^|\.)(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|is\.gd|acortar\.link|goo\.gl)$/i.test(url.hostname);
    extra = `<dl class="kv"><dt>Es un link</dt><dd>${esc(url.hostname)}</dd></dl>
      ${sospechoso ? '<div class="alerta roja">Ojo: usa HTTP sin cifrar, una IP directa o un acortador. Verificá a dónde lleva antes de abrir.</div>' : ''}
      <div class="botones">
        <button class="chico sec" data-copiar="${esc(texto)}">Copiar</button>
        <a class="boton chico" target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(texto))}">Abrir ↗</a>
      </div>`;
  } else {
    extra = `<div class="botones"><button class="chico sec" data-copiar="${esc(texto)}">Copiar</button></div>`;
  }
  out.innerHTML = `<section class="tarjeta"><h2>Contenido del QR</h2><div class="salida">${esc(texto)}</div>${extra}</section>`;
}

export function montar(vista) {
  parar();
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Escáner de QR</h2>
      <p class="ayuda">Apuntá la cámara a un QR (cartel, menú, factura) y te digo a dónde lleva antes de abrirlo. Se lee acá en el celu, no se manda a ningún lado.</p>
      <div class="botones">
        <button id="q-cam">Usar la cámara</button>
        <label class="boton sec" for="q-file">Subir una foto</label>
        <input id="q-file" type="file" accept="image/*" class="oculto">
      </div>
      <video id="q-video" playsinline muted class="oculto" style="width:100%;border-radius:12px;border:1px solid var(--borde);margin-top:12px"></video>
      <canvas id="q-canvas" class="oculto"></canvas>
      <div id="q-estado"></div>
    </section>
    <div id="q-out"></div>`;
  $('#q-cam').onclick = iniciarCam;
  $('#q-file').onchange = e => { const f = e.target.files[0]; if (f) leerArchivo(f); };
  window.addEventListener('hashchange', parar, { once: true });
}

async function iniciarCam() {
  const estado = $('#q-estado'), video = $('#q-video'), canvas = $('#q-canvas');
  if (!window.jsQR) { estado.innerHTML = '<div class="alerta roja">No cargó el lector de QR. Recargá la app.</div>'; return; }
  if (!navigator.mediaDevices?.getUserMedia) { estado.innerHTML = '<div class="alerta">Este navegador no da acceso a la cámara.</div>'; return; }
  estado.innerHTML = '<p class="tenue"><span class="cargando"></span> Pidiendo la cámara…</p>';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch { estado.innerHTML = '<div class="alerta roja">No se pudo abrir la cámara (¿diste permiso?).</div>'; return; }
  video.classList.remove('oculto'); video.srcObject = stream;
  try { await video.play(); } catch { /* ignore */ }
  estado.innerHTML = '<p class="tenue">Apuntá al QR…</p>';
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = () => {
    if (!stream) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (code && code.data) { parar(); video.classList.add('oculto'); $('#q-estado').innerHTML = '<div class="alerta verde">QR leído.</div>'; mostrar(code.data); return; }
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

function leerArchivo(file) {
  const estado = $('#q-estado');
  estado.innerHTML = '<p class="tenue"><span class="cargando"></span> Leyendo la foto…</p>';
  const img = new Image();
  img.onload = () => {
    const canvas = $('#q-canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = window.jsQR ? window.jsQR(d.data, d.width, d.height) : null;
    URL.revokeObjectURL(img.src);
    if (code && code.data) { estado.innerHTML = '<div class="alerta verde">QR leído.</div>'; mostrar(code.data); }
    else estado.innerHTML = '<div class="alerta">No se encontró ningún QR en la foto.</div>';
  };
  img.onerror = () => { estado.innerHTML = '<div class="alerta roja">No se pudo abrir la imagen.</div>'; };
  img.src = URL.createObjectURL(file);
}
