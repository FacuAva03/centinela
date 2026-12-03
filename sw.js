// Service worker: la app abre sin conexión. Archivos propios "red primero" (cada publicación
// llega al toque); las consultas a APIs externas y al Worker NUNCA se cachean.
const CACHE = 'centinela-v6';
const ARCHIVOS = [
  './', './index.html', './styles.css', './config.js', './manifest.webmanifest',
  './js/app.js', './js/util.js', './js/exif.js', './js/md5.js', './js/jsqr.js',
  './js/mod-usuario.js', './js/mod-dorks.js', './js/mod-github.js', './js/mod-mail.js', './js/mod-telefono.js',
  './js/mod-dominio.js', './js/mod-ip.js', './js/mod-links.js', './js/mod-ssl.js', './js/mod-wayback.js',
  './js/mod-bin.js', './js/mod-mac.js', './js/mod-cbu.js', './js/mod-imagen.js', './js/mod-qr.js',
  './icons/icon-192.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(claves => Promise.all(claves.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Solo gestionamos los archivos propios de la app; todo lo demás (APIs, Worker) va directo a la red.
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(res => {
        if (res.ok) { const c = res.clone(); caches.open(CACHE).then(k => k.put(req, c)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
