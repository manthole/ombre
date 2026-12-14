'use strict';
/* Ombre — service worker de la version installable. Il garde une copie des fichiers d’Ombre pour fonctionner
   hors ligne. Il ne voit et ne garde que les fichiers de l’application : tes données restent dans le stockage
   du navigateur, et les requêtes vers d’autres sites (test de mot de passe) ne passent pas par lui. */

const VERSION = '31'; // même numéro que les « ?v= » d’index.html (vérifié par les tests)
const CACHE = 'ombre-' + VERSION;
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './js/compat.js', './js/theme-boot.js', './js/pwa.js', './js/pays/fr.js', './js/catalog.js', './js/store.js', './js/ui.js', './js/analysis.js',
  './js/graph.js', './js/fingerprint.js', './js/views.js', './js/importers.js', './js/demo.js', './js/photos.js', './js/alias.js', './js/phone.js', './js/urgence.js', './js/links.js', './js/mail.js', './js/zip.js', './js/docs.js', './js/archives.js', './js/evidence.js', './js/hibp.js', './js/assist.js', './js/palette.js', './js/app.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('ombre-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* Réseau d’abord, pour toujours avoir la dernière version ; copie locale si l’appareil est hors ligne. */
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(url.origin + url.pathname, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
