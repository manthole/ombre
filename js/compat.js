/* Ombre — message pour les navigateurs trop anciens.
   Écrit volontairement en JavaScript ancien (ES5) : il doit fonctionner partout, même là où le reste d’Ombre
   ne peut pas être lu. Si l’application n’a pas démarré peu après le chargement, il explique pourquoi. */
(function () {
  'use strict';
  function supported() {
    try {
      return !!(window.Promise && window.crypto && window.crypto.subtle && window.TextEncoder &&
        Object.fromEntries && Array.prototype.flatMap && 'noModule' in document.createElement('script'));
    } catch (e) { return false; }
  }
  function show() {
    if (window.OMBRE_STARTED) return;
    var app = document.getElementById('app');
    if (!app) return;
    var old = !supported();
    var title = old ? 'Ton navigateur est trop ancien pour Ombre' : 'Ombre n’a pas pu démarrer';
    var text = old
      ? 'Ouvre Ombre avec une version récente de Firefox, Chrome, Edge, Safari (15 ou plus), Brave, Opera ou Samsung Internet. Tes données ne sont pas perdues.'
      : 'Recharge la page. Si le problème continue, ouvre Ombre dans un autre navigateur récent (Firefox, Chrome, Edge, Safari). Tes données ne sont pas perdues.';
    app.innerHTML = '<div style="max-width:560px;margin:12vh auto;padding:24px 16px;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif">' +
      '<h1 style="font-size:1.4rem;margin:0 0 12px">' + title + '</h1><p>' + text + '</p></div>';
  }
  if (window.addEventListener) window.addEventListener('load', function () { setTimeout(show, 1500); });
  else if (window.attachEvent) window.attachEvent('onload', function () { setTimeout(show, 1500); });
})();
