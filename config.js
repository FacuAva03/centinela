// Configuración pública de Centinela (no hay secretos acá: el repo es público).
// worker: URL del Cloudflare Worker que hace las consultas que el navegador no puede hacer
// directo (usuarios en redes, expandir links, cabeceras de una web). También se puede
// pegar desde Ajustes en la app, y esa gana sobre esta.
export const CONFIG = {
  worker: '',
};
