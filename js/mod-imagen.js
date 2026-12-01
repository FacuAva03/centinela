// Foto: metadatos EXIF (cámara, fecha, GPS), versión limpia sin metadatos y búsqueda inversa.
// Google Lens y Bing reciben la foto por formulario (POST) en una pestaña nueva; la mandamos
// re-codificada, así no viajan los metadatos. TinEye y Yandex no aceptan eso: se abren para subirla a mano.
import { $, esc, aviso } from './util.js';
import { leerExif } from './exif.js';

let limpia = null; // Blob JPEG sin metadatos

export function montar(vista) {
  limpia = null;
  vista.innerHTML = `
    <section class="tarjeta">
      <h2>Analizar una foto</h2>
      <p class="ayuda">Mirá qué datos esconde una foto (modelo del celu, fecha, ubicación GPS) y buscá en qué otras páginas aparece. Sirve para detectar perfiles falsos, estafas con fotos robadas o ver si alguien está usando las tuyas.</p>
      <form id="f-lens" method="POST" action="https://lens.google.com/v3/upload?hl=es-419" enctype="multipart/form-data" target="_blank">
        <input id="i-archivo" type="file" name="encoded_image" accept="image/*">
      </form>
      <form id="f-bing" method="POST" action="https://www.bing.com/images/search?view=detailv2&amp;iss=sbiupload&amp;FORM=SBIIDP" enctype="multipart/form-data" target="_blank" class="oculto">
        <input type="hidden" name="imageBin" id="i-bin">
      </form>
      <img id="i-previa" class="vista-previa oculto" alt="Vista previa">
    </section>
    <section id="i-buscar" class="tarjeta oculto">
      <h2>¿Dónde más aparece?</h2>
      <p class="ayuda">Google Lens y Bing la reciben directo (sin metadatos). En TinEye y Yandex tenés que subirla vos: primero tocá <b>Guardar sin metadatos</b> abajo.</p>
      <div class="botones">
        <button id="i-lens">Google Lens</button>
        <button id="i-bing">Bing</button>
        <a class="boton sec" href="https://tineye.com/" target="_blank" rel="noopener noreferrer">TinEye ↗</a>
        <a class="boton sec" href="https://yandex.com/images/" target="_blank" rel="noopener noreferrer">Yandex ↗</a>
      </div>
    </section>
    <section id="i-meta" class="tarjeta oculto"></section>`;

  $('#i-archivo').addEventListener('change', cargar);
  $('#i-lens').onclick = () => enviarLens();
  $('#i-bing').onclick = () => enviarBing();
}

async function cargar(e) {
  const archivo = e.target.files[0];
  if (!archivo) return;
  if (!archivo.type.startsWith('image/')) { aviso('Eso no es una imagen'); return; }

  const previa = $('#i-previa');
  previa.src = URL.createObjectURL(archivo);
  previa.classList.remove('oculto');
  $('#i-buscar').classList.remove('oculto');

  const buffer = await archivo.arrayBuffer();
  const exif = leerExif(buffer);
  limpia = await recodificar(archivo);
  prepararBing(limpia || archivo);
  pintarMeta(archivo, exif);
}

/** Dibuja la foto en un canvas y la exporta como JPEG: el resultado no lleva EXIF ni GPS. */
async function recodificar(archivo, max = 2000) {
  try {
    const bmp = await createImageBitmap(archivo); // respeta la orientación EXIF
    const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
  } catch {
    return null; // formato que el navegador no sabe dibujar
  }
}

function pintarMeta(archivo, exif) {
  const meta = $('#i-meta');
  meta.classList.remove('oculto');
  const etiquetas = exif?.etiquetas || {};
  const filas = Object.entries(etiquetas);
  const gps = exif?.gps;
  const kb = n => `${(n / 1024).toFixed(0)} KB`;

  meta.innerHTML = `
    <h2>Metadatos</h2>
    <dl class="kv">
      <dt>Archivo</dt><dd>${esc(archivo.name)}</dd>
      <dt>Tipo</dt><dd>${esc(archivo.type)} · ${kb(archivo.size)}</dd>
      ${filas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(Array.isArray(v) ? v.join(', ') : v)}</dd>`).join('')}
    </dl>
    ${gps ? `
      <div class="alerta roja"><b>Tiene ubicación GPS.</b> Cualquiera que reciba esta foto original puede ver dónde se sacó.</div>
      <dl class="kv"><dt>Coordenadas</dt><dd>${gps.lat}, ${gps.lon}${gps.alt !== null ? ` · ${gps.alt} m` : ''}</dd></dl>
      <div class="botones">
        <a class="boton chico sec" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat=${gps.lat}&mlon=${gps.lon}#map=17/${gps.lat}/${gps.lon}">Ver en el mapa</a>
        <button class="chico sec" data-copiar="${gps.lat}, ${gps.lon}">Copiar coordenadas</button>
      </div>` : ''}
    ${!exif ? `<div class="alerta">No tiene metadatos EXIF${archivo.type === 'image/jpeg' ? '' : ' (o el formato no los guarda así)'}. Las fotos que bajás de redes sociales casi nunca los traen: las redes los borran.</div>` : ''}
    ${exif && !gps ? '<div class="alerta verde">No tiene ubicación GPS.</div>' : ''}
    <p class="ayuda" style="margin-top:12px">Tip iPhone: al compartir una foto, en <b>Opciones</b> podés apagar <b>Ubicación</b> antes de mandarla.</p>
    <div class="botones">
      <button id="i-guardar" ${limpia ? '' : 'disabled'}>Guardar sin metadatos</button>
    </div>`;
  $('#i-guardar').onclick = guardarLimpia;
}

async function guardarLimpia() {
  if (!limpia) return;
  const archivo = new File([limpia], 'foto-limpia.jpg', { type: 'image/jpeg' });
  // En el iPhone, compartir deja elegir "Guardar imagen" (va a Fotos sin metadatos)
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(limpia);
  a.download = 'foto-limpia.jpg';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function enviarLens() {
  const input = $('#i-archivo');
  if (!input.files.length) { aviso('Elegí una foto primero'); return; }
  // Si el navegador deja, reemplazamos el archivo por la versión limpia antes de mandarlo.
  const original = input.files;
  let reemplazado = false;
  if (limpia && typeof DataTransfer === 'function') {
    try {
      const dt = new DataTransfer();
      dt.items.add(new File([limpia], 'foto.jpg', { type: 'image/jpeg' }));
      input.files = dt.files;
      reemplazado = true;
    } catch { /* se manda la original */ }
  }
  $('#f-lens').submit();
  if (reemplazado) setTimeout(() => { try { input.files = original; } catch { /* nada */ } }, 500);
}

// La foto en base64 se prepara al cargarla: si se esperara al tocar el botón, Safari
// bloquearía la pestaña nueva por no venir "directo" del toque.
function prepararBing(fuente) {
  $('#i-bin').value = '';
  if (!fuente) return;
  const fr = new FileReader();
  fr.onload = () => { $('#i-bin').value = String(fr.result).split(',')[1] || ''; };
  fr.readAsDataURL(fuente);
}

function enviarBing() {
  if (!$('#i-bin').value) { aviso('Elegí una foto primero'); return; }
  $('#f-bing').submit();
}
