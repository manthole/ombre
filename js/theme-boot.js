'use strict';
/* Ombre — applique le thème avant le premier affichage, pour éviter un éclair clair.
   La clé doit rester identique à THEME_KEY (store.js). Thème sombre par défaut. */
(function () {
  var t = 'dark';
  try {
    t = localStorage.getItem('ombre.theme.v2') || 'dark';
    localStorage.removeItem('ombre.theme');
  } catch (e) { /* stockage bloqué : sombre */ }
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  // Mode discret (même clé que PRIV_KEY dans app.js) : nom d’onglet neutre dès l’ouverture.
  try {
    var p = JSON.parse(localStorage.getItem('ombre.discretion') || '{}');
    if (p && p.discret) document.title = String(p.titre || 'Notes');
  } catch (e) { /* rien */ }
})();
