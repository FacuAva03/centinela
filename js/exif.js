// Lector de metadatos EXIF de JPEG (sin librerías). Devuelve {etiquetas, gps} o null.
// Formato: marcador APP1 "Exif\0\0" → cabecera TIFF (II/MM) → IFD0 → SubIFD Exif + IFD GPS.

const TAGS = {
  0x010f: 'Marca', 0x0110: 'Modelo', 0x0112: 'Orientación', 0x0131: 'Software', 0x0132: 'Fecha de modificación',
  0x013b: 'Autor', 0x8298: 'Copyright', 0x010e: 'Descripción', 0xa420: 'ID único de imagen',
  0x9003: 'Fecha en que se sacó', 0x9004: 'Fecha digitalizada', 0x9010: 'Zona horaria',
  0x9011: 'Zona horaria (original)', 0x829a: 'Exposición', 0x829d: 'Apertura (f/)', 0x8827: 'ISO',
  0x920a: 'Distancia focal (mm)', 0xa405: 'Focal equivalente 35mm', 0xa433: 'Marca del lente', 0xa434: 'Modelo del lente',
  0xa431: 'N° de serie de la cámara', 0xa435: 'N° de serie del lente', 0xa002: 'Ancho (px)', 0xa003: 'Alto (px)',
  0x9209: 'Flash', 0xa402: 'Modo de exposición', 0x8830: 'Tipo de sensibilidad',
};

const PUNTEROS = { EXIF: 0x8769, GPS: 0x8825 };

export function leerExif(buffer) {
  const v = new DataView(buffer);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null; // no es JPEG
  let off = 2;
  while (off + 4 < v.byteLength) {
    const marcador = v.getUint16(off);
    const largo = v.getUint16(off + 2);
    if (marcador === 0xffe1 && v.getUint32(off + 4) === 0x45786966) { // "Exif"
      return leerTiff(v, off + 10);
    }
    if ((marcador & 0xff00) !== 0xff00 || marcador === 0xffda) break; // empieza la imagen
    off += 2 + largo;
  }
  return null;
}

function leerTiff(v, base) {
  const le = v.getUint16(base) === 0x4949; // "II" = little endian
  const u16 = o => v.getUint16(base + o, le);
  const u32 = o => v.getUint32(base + o, le);
  const i32 = o => v.getInt32(base + o, le);
  const etiquetas = {};
  const gps = {};

  function valor(tipo, cuenta, offValor) {
    const tam = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[tipo] || 1;
    const dentro = tam * cuenta <= 4;
    const p = dentro ? offValor : u32(offValor);
    if (base + p + tam * cuenta > v.byteLength) return null;
    const leer = i => {
      const o = p + i * tam;
      switch (tipo) {
        case 1: case 7: return v.getUint8(base + o);
        case 3: return u16(o);
        case 4: return u32(o);
        case 9: return i32(o);
        case 5: { const d = u32(o + 4); return d ? u32(o) / d : 0; }
        case 10: { const d = i32(o + 4); return d ? i32(o) / d : 0; }
        default: return null;
      }
    };
    if (tipo === 2) {
      let s = '';
      for (let i = 0; i < cuenta; i++) { const c = v.getUint8(base + p + i); if (!c) break; s += String.fromCharCode(c); }
      return s.trim();
    }
    if (tipo === 7) return null; // datos crudos (MakerNote, etc.)
    if (cuenta === 1) return leer(0);
    return Array.from({ length: Math.min(cuenta, 16) }, (_, i) => leer(i));
  }

  function ifd(o, destino, esGps) {
    if (!o || base + o + 2 > v.byteLength) return {};
    const n = u16(o);
    const punteros = {};
    for (let i = 0; i < n && i < 400; i++) {
      const e = o + 2 + i * 12;
      if (base + e + 12 > v.byteLength) break;
      const tag = u16(e), tipo = u16(e + 2), cuenta = u32(e + 4);
      if (tag === PUNTEROS.EXIF || tag === PUNTEROS.GPS) { punteros[tag] = u32(e + 8); continue; }
      const val = valor(tipo, cuenta, e + 8);
      if (val === null || val === '') continue;
      if (esGps) destino[tag] = val;
      else if (TAGS[tag]) destino[TAGS[tag]] = val;
    }
    return punteros;
  }

  const p0 = ifd(u32(4), etiquetas, false);
  if (p0[PUNTEROS.EXIF]) ifd(p0[PUNTEROS.EXIF], etiquetas, false);
  if (p0[PUNTEROS.GPS]) ifd(p0[PUNTEROS.GPS], gps, true);

  // Formatos lindos
  if (etiquetas['Exposición'] && etiquetas['Exposición'] < 1) etiquetas['Exposición'] = `1/${Math.round(1 / etiquetas['Exposición'])} s`;
  for (const k of ['Apertura (f/)', 'Distancia focal (mm)']) if (typeof etiquetas[k] === 'number') etiquetas[k] = +etiquetas[k].toFixed(1);

  let coordenadas = null;
  // 1/2 = ref lat (N/S) y lat; 3/4 = ref lon (E/W) y lon; 6 = altitud
  if (Array.isArray(gps[2]) && Array.isArray(gps[4])) {
    const dec = ([g, m, s]) => g + m / 60 + s / 3600;
    let lat = dec(gps[2]), lon = dec(gps[4]);
    if (gps[1] === 'S') lat = -lat;
    if (gps[3] === 'W') lon = -lon;
    if (isFinite(lat) && isFinite(lon) && (lat || lon)) coordenadas = { lat: +lat.toFixed(6), lon: +lon.toFixed(6), alt: typeof gps[6] === 'number' ? Math.round(gps[6]) : null };
  }
  return { etiquetas, gps: coordenadas };
}
