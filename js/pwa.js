'use strict';
/* Ombre — version installable (téléphone, tablette, ordinateur). Active seulement quand Ombre est servie par un site
   (https, ou localhost pour tester) : ouverte depuis un fichier, rien ne change. */
(function () {
  if (!/^https?:$/.test(location.protocol)) return;
  const base = new URL('../', document.currentScript ? document.currentScript.src : location.href);
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = new URL('manifest.webmanifest', base).href;
  document.head.appendChild(link);
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(new URL('sw.js', base).href, { scope: base.href }).catch(() => { /* hors ligne impossible, Ombre fonctionne quand même */ });
    });
  }
})();
