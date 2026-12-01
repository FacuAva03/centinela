// Utilidades compartidas: escape, plantillas, pedidos con tiempo límite, copiar y avisos.
import { CONFIG } from '../config.js';

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

/** Escapa texto para meterlo en HTML (contenido y atributos). Todo dato externo pasa por acá. */
export function esc(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Solo deja pasar links http(s); cualquier otra cosa (javascript:, data:) se descarta. */
export function urlSegura(url) {
  try {
    const u = new URL(url);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
  } catch { return '#'; }
}

/** fetch con tiempo límite. Devuelve la Response o tira un error con mensaje entendible. */
export async function pedir(url, opciones = {}, ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...opciones, signal: opciones.signal || ctl.signal, referrerPolicy: 'no-referrer' });
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Tardó demasiado en responder');
    throw new Error('No se pudo conectar (¿sin internet?)');
  } finally {
    clearTimeout(t);
  }
}

export async function pedirJSON(url, opciones = {}, ms) {
  const r = await pedir(url, opciones, ms);
  if (!r.ok && r.status !== 404) throw new Error(`El servicio respondió ${r.status}`);
  return { status: r.status, datos: await r.json().catch(() => null) };
}

/** URL del Worker: la de Ajustes (localStorage) gana sobre config.js. */
export function urlWorker() {
  const propia = localStorage.getItem('centinela.worker');
  return (propia || CONFIG.worker || '').replace(/\/+$/, '');
}

let temporizador;
export function aviso(texto) {
  const el = $('#aviso');
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { el.hidden = true; }, 1800);
}

export async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    aviso('Copiado');
  } catch {
    // Respaldo para navegadores sin permiso de portapapeles
    const ta = document.createElement('textarea');
    ta.value = texto; document.body.append(ta); ta.select();
    document.execCommand('copy'); ta.remove();
    aviso('Copiado');
  }
}

export function abrir(url) {
  window.open(urlSegura(url), '_blank', 'noopener,noreferrer');
}

/** Bloque de comando con botón Copiar. `texto` se escapa acá. */
export function comando(texto, desc = '') {
  return `<div class="comando">${desc ? `<div class="desc">${esc(desc)}</div>` : ''}<pre>${esc(texto)}</pre><button class="chico sec" data-copiar="${esc(texto)}">Copiar</button></div>`;
}

export function cargando(texto = 'Consultando…') {
  return `<p class="tenue"><span class="cargando"></span> ${esc(texto)}</p>`;
}

export function error(texto) {
  return `<div class="alerta roja">${esc(texto)}</div>`;
}

export function fecha(valor) {
  if (!valor) return '—';
  const d = new Date(valor);
  return isNaN(d) ? String(valor) : d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Normaliza un dominio pegado como URL ("https://www.x.com/algo" → "www.x.com"). */
export function limpiarDominio(texto) {
  let t = String(texto || '').trim().toLowerCase();
  if (!t) return '';
  if (!/^[a-z]+:\/\//.test(t)) t = 'http://' + t;
  try { return new URL(t).hostname.replace(/\.$/, ''); } catch { return ''; }
}

export const esIPv4 = s => /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(s);
export const esIPv6 = s => /^[0-9a-f:]+$/i.test(s) && s.includes(':');
