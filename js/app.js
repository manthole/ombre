'use strict';
/* Ombre — application : navigation, écrans d’accueil et de verrouillage, actions. */

const NAV = [
  { id: 'dashboard', label: 'Tableau de bord', icon: 'dashboard' },
  { id: 'carte', label: 'Carte des accès', icon: 'graph' },
  { sep: 'Exposition' },
  { id: 'identite', label: 'Mon identité', icon: 'id' },
  { id: 'recherche', label: 'Recherche', icon: 'search' },
  { id: 'numero', label: 'Mon numéro', icon: 'phone' },
  { id: 'courtiers', label: 'Courtiers', icon: 'broker' },
  { id: 'fuites', label: 'Fuites', icon: 'leak' },
  { sep: 'Accès' },
  { id: 'personnes', label: 'Qui a accès à moi', icon: 'people' },
  { id: 'comptes', label: 'Comptes', icon: 'account' },
  { id: 'alias', label: 'Alias et spam', icon: 'mail' },
  { id: 'appareils', label: 'Appareils', icon: 'device' },
  { id: 'archives', label: 'Mes archives', icon: 'upload' },
  { sep: 'Outils' },
  { id: 'photos', label: 'Nettoyer une photo', icon: 'image' },
  { id: 'documents', label: 'Nettoyer un document', icon: 'report' },
  { id: 'liens', label: 'Nettoyer un lien', icon: 'link' },
  { id: 'email', label: 'Analyser un e-mail', icon: 'mail' },
  { sep: 'Agir' },
  { id: 'urgence', label: 'Plan d’urgence', icon: 'alert' },
  { id: 'demandes', label: 'Demandes RGPD', icon: 'letter' },
  { id: 'checklist', label: 'Checklist', icon: 'check' },
  { id: 'preuves', label: 'Journal de preuves', icon: 'shield' },
  { id: 'navigateur', label: 'Mon navigateur', icon: 'browser' },
  { sep: 'Suivi' },
  { id: 'journal', label: 'Journal', icon: 'log' },
  { id: 'rapport', label: 'Rapport', icon: 'report' },
  { id: 'reglages', label: 'Réglages', icon: 'settings' },
];

const App = {
  view: 'dashboard',
  lastActivity: Date.now(),

  start() {
    window.OMBRE_STARTED = true;
    applyDiscretion();
    document.addEventListener('keydown', onEscapeForExit, true);
    document.addEventListener('submit', e => { if (e.target.id === 'discretion-form') { e.preventDefault(); Actions['save-discretion'](); } });
    applyTheme(readThemePref());
    if (!Vault.available()) {
      $('#app').innerHTML = `<div class="gate"><div class="gate-box"><h1>Ombre</h1><p>Ce navigateur ne fournit pas les fonctions de chiffrement nécessaires. Ouvre Ombre dans une version récente de Firefox, Chrome, Edge ou Safari.</p></div></div>`;
      return;
    }
    Store.init();
    if (/[?&]demo(=|&|$)/.test(location.search)) Store.startDemo();
    this.view = this.routeFromHash();
    window.addEventListener('hashchange', () => { this.view = this.routeFromHash(); if (Store.status === 'ready') this.renderView(true); });
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchstart']) document.addEventListener(ev, () => { this.lastActivity = Date.now(); }, { passive: true, capture: true });
    setInterval(() => this.checkAutolock(), 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') Store.sync(); else if (Store.status === 'ready') Store.saveNow(); });
    window.addEventListener('pagehide', () => { if (Store.status === 'ready') Store.saveNow(); });
    // Ombre ouverte dans plusieurs onglets : chacun reprend aussitôt les changements des autres.
    Store.onExternal = onExternalChange;
    window.addEventListener('storage', e => { if (e.key === null || e.key === STORAGE_KEY) Store.sync(); });
    for (const ev of ['focus', 'pageshow']) window.addEventListener(ev, () => Store.sync());
    if (window.matchMedia) {
      const mq = matchMedia('(prefers-color-scheme: dark)');
      const onScheme = () => { if (Store.ui.fp) Store.ui.fp = null; syncThemeButtons(); };
      if (mq.addEventListener) mq.addEventListener('change', onScheme); else if (mq.addListener) mq.addListener(onScheme);
    }
    this.render();
  },

  routeFromHash() {
    const id = (location.hash.match(/^#\/([\w-]+)/) || [])[1];
    return Views[id] ? id : 'dashboard';
  },

  render() {
    const root = $('#app');
    if (Store.status === 'new') return renderWelcome(root);
    if (Store.status === 'locked') return renderLock(root);
    root.innerHTML = `
      <button type="button" class="skip-link" data-act="skip">Aller au contenu</button>
      <div class="shell">
        <header class="topbar">
          <button type="button" class="icon-btn" data-act="menu" aria-label="Menu">${icon('menu')}</button>
          <span class="brand-sm">${icon('eye')} Ombre</span>
          <span class="grow"></span>
          <span id="top-score"></span>
          <button type="button" class="icon-btn" data-act="palette" title="Rechercher (Ctrl+K)" aria-label="Rechercher">${icon('search')}</button>
          ${exitBtn()}
          ${themeBtn()}
        </header>
        <aside class="sidebar" id="sidebar">
          <div class="brand">${icon('eye', 'brand-ic')}<div><strong>Ombre</strong><span>Console de confidentialité</span></div></div>
          <a class="score-pill" id="side-score" href="#/dashboard"></a>
          <button type="button" class="side-search" data-act="palette">${icon('search')}<span>Rechercher</span><kbd>Ctrl K</kbd></button>
          <div id="side-next"></div>
          <nav aria-label="Navigation principale">${NAV.filter(n => !(n.id === 'preuves' && Store.state.settings.hideEvidence)).map(n => n.sep ? `<div class="nav-sep">${n.sep}</div>` : `<a class="nav-item" href="#/${n.id}" data-nav="${n.id}">${icon(n.icon)}<span>${n.label}</span></a>`).join('')}</nav>
          <div class="side-foot">
            ${Store.demo ? `<span class="local-badge">${icon('eye')}Démo · rien n’est enregistré</span>` : Store.encrypted ? `<span class="local-badge">${icon('shield')}Chiffré · local</span>` : `<a class="local-badge warn" href="#/reglages" title="Définir un mot de passe maître dans les réglages">${icon('unlock')}Non chiffré</a>`}
            <div class="side-btns">
              ${Store.encrypted ? `<button type="button" class="icon-btn" data-act="lock" title="Verrouiller" aria-label="Verrouiller">${icon('lock')}</button>` : ''}
              ${themeBtn()}
            </div>
          </div>
          ${exitBtn('btn ghost sm exit-btn')}
        </aside>
        <div class="scrim" data-act="menu"></div>
        <main id="main" tabindex="-1"></main>
      </div>`;
    this.renderView(false);
  },

  renderView(scrollTop) {
    const main = $('#main');
    if (!main) return this.render();
    if (currentGraph) { currentGraph.destroy(); currentGraph = null; }
    const y = scrollTop ? 0 : window.scrollY;
    const v = Views[this.view];
    // Première vue de la session : on garde la date de la visite précédente avant d’afficher l’écran.
    if (!Store.ui.visitDone) { Store.ui.visitDone = true; Store.ui.prevVisit = Store.state.lastVisit; Store.state.lastVisit = new Date().toISOString(); Store.save(); }
    main.innerHTML = (Store.demo ? `<div class="demo-banner" role="status"><span><strong>Mode démo.</strong> Données fictives : rien n’est enregistré, rien n’est envoyé.</span><button type="button" class="btn sm" data-act="demo-exit">Quitter la démo</button></div>` : '') + v.render(Store.state);
    document.title = screenTitle(v.title);
    for (const a of $$('[data-nav]')) a.classList.toggle('on', a.dataset.nav === this.view);
    const sc = Analysis.score(Store.state);
    if (Analysis.recordHistory(Store.state, sc.total)) Store.save();
    $('#side-score').innerHTML = `<span class="sp-v ${sc.level.tone}">${sc.total}</span><span class="sp-l">Indice d’exposition<br><strong>${sc.level.label}</strong></span>`;
    $('#top-score').innerHTML = `<span class="badge ${sc.level.tone}">${sc.total}/100</span>`;
    const jr = Analysis.journey(Store.state, Store.encrypted || Store.demo);
    $('#side-next').innerHTML = jr.next && Store.state.settings.showJourney ? `<a class="next-step" href="#/${jr.next.view}"><span>Étape ${jr.steps.indexOf(jr.next) + 1}/${jr.steps.length}</span><strong>${esc(jr.next.title)}</strong></a>` : '';
    document.body.classList.remove('menu-open');
    if (v.mount) v.mount(main, Store.state);
    window.scrollTo(0, y);
    if (scrollTop) main.focus({ preventScroll: true });
  },

  refresh() {
    Store.save();
    if (Store.status === 'ready') this.renderView(false);
  },

  checkAutolock() {
    if (Store.status !== 'ready' || !Store.encrypted) return;
    const min = Number(Store.state.settings.autolockMin);
    if (!min) return;
    if (Date.now() - this.lastActivity > min * 60000) lockNow('Verrouillé après inactivité');
  },
};

/* ---------- Sortie rapide et mode discret ---------- */
// Lus avant le déverrouillage : la clé doit rester identique à celle de theme-boot.js.
const PRIV_KEY = 'ombre.discretion';
const NEUTRAL_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2' stroke-linecap='round'%3E%3Crect x='5' y='3' width='14' height='18' rx='2'/%3E%3Cpath d='M9 8h6M9 12h6M9 16h4'/%3E%3C/svg%3E";
let OMBRE_ICON = null;
function privacyPrefs() {
  const def = { discret: false, titre: 'Notes', sortie: PAYS.sortieRapide };
  try { const p = Object.assign(def, JSON.parse(localStorage.getItem(PRIV_KEY) || '{}')); if (!safeUrl(p.sortie)) p.sortie = PAYS.sortieRapide; return p; } catch (e) { return def; }
}
function savePrivacyPrefs(p) {
  try { localStorage.setItem(PRIV_KEY, JSON.stringify({ discret: !!p.discret, titre: String(p.titre || 'Notes').slice(0, 40), sortie: safeUrl(p.sortie) || PAYS.sortieRapide })); } catch (e) { /* rien */ }
  applyDiscretion();
}
function screenTitle(t) { const p = privacyPrefs(); return p.discret ? p.titre : t ? `${t} · Ombre` : 'Ombre'; }
function applyDiscretion() {
  const link = document.querySelector('link[rel="icon"]');
  if (link) { if (!OMBRE_ICON) OMBRE_ICON = link.getAttribute('href'); link.setAttribute('href', privacyPrefs().discret ? NEUTRAL_ICON : OMBRE_ICON); }
  document.title = screenTitle(App.view && Store.status === 'ready' && Views[App.view] ? Views[App.view].title : '');
}
const exitBtn = (cls = 'icon-btn') => `<button type="button" class="${cls}" data-act="quick-exit" title="Sortie rapide : ferme Ombre et ouvre un site neutre (ou appuie 3 fois sur Échap)" aria-label="Sortie rapide">${icon('exit')}${cls === 'icon-btn' ? '' : 'Sortie rapide'}</button>`;
let exiting = false;
function quickExit() {
  if (exiting) return;
  exiting = true;
  const dest = privacyPrefs().sortie;
  closeModals();
  const root = document.getElementById('app');
  if (root) root.innerHTML = '';
  document.title = privacyPrefs().discret ? privacyPrefs().titre : 'Nouvel onglet';
  const go = () => location.replace(dest);
  if (Store.status === 'ready' && !Store.demo) {
    Promise.race([Store.saveNow(), new Promise(r => setTimeout(r, 400))]).then(() => { Store.forget(); go(); });
  } else go();
}
let escHits = [];
function onEscapeForExit(e) {
  if (e.key !== 'Escape') return;
  const now = Date.now();
  escHits = escHits.filter(t => now - t < 1500).concat(now);
  if (escHits.length >= 3) quickExit();
}

/* ---------- Thème ---------- */

// Le thème est une préférence de l’appareil (lue avant le déverrouillage), sombre par défaut.
let themeMem = null; // si le stockage du navigateur est bloqué
function readThemePref() {
  try { const t = localStorage.getItem(THEME_KEY); if (t) return t; } catch (e) { /* bloqué */ }
  return themeMem || 'dark';
}
function applyTheme(t) {
  t = ['light', 'dark', 'auto'].includes(t) ? t : 'dark';
  themeMem = t;
  const root = document.documentElement;
  if (t === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
  try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* rien */ }
  syncThemeButtons();
}
function effectiveTheme() {
  const t = document.documentElement.getAttribute('data-theme');
  if (t) return t;
  return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function themeBtn() {
  const dark = effectiveTheme() === 'dark';
  const l = dark ? 'Passer en thème clair' : 'Passer en thème sombre';
  return `<button type="button" class="icon-btn" data-act="theme-toggle" title="${l}" aria-label="${l}">${icon(dark ? 'sun' : 'moon')}</button>`;
}
function syncThemeButtons() { for (const b of $$('[data-act="theme-toggle"]')) b.outerHTML = themeBtn(); }

/* ---------- Accueil et verrouillage ---------- */

function renderWelcome(root) {
  root.innerHTML = `<div class="gate"><div class="gate-theme">${exitBtn()}${themeBtn()}</div><div class="gate-box wide">
    <div class="gate-brand">${icon('eye', 'brand-ic big')}<div><h1>Ombre</h1><p>Ta console personnelle de confidentialité</p></div></div>
    <ul class="gate-points">
      <li>${icon('search')}<span><strong>Vois ce qu’on trouve sur toi</strong> : recherches prêtes à l’emploi, courtiers en données, fuites.</span></li>
      <li>${icon('people')}<span><strong>Sache qui a accès à toi</strong> : personnes, comptes, appareils, localisation, sur une carte.</span></li>
      <li>${icon('letter')}<span><strong>Efface-toi</strong> : demandes de retrait, courriers RGPD, checklist et rappels.</span></li>
      <li>${icon('shield')}<span><strong>Rien ne quitte ton appareil.</strong> Pas de serveur, pas de compte.</span></li>
    </ul>
    <form class="form" id="welcome-form" autocomplete="off">
      <h2>Protège ton coffre</h2>
      <p class="muted small">Recommandé : tes données seront chiffrées avec ce mot de passe. S’il est perdu, elles le sont aussi.</p>
      <div class="grid2">
        <label class="field"><span>Mot de passe maître</span><input type="password" name="pw" autocomplete="new-password" minlength="8"></label>
        <label class="field"><span>Confirmer</span><input type="password" name="pw2" autocomplete="new-password"></label>
      </div>
      ${pwMeterHtml()}
      <div class="row-wrap">
        <button type="submit" class="btn primary">${icon('lock')}Créer mon coffre chiffré</button>
        <button type="button" class="btn ghost" data-act="start-plain">Continuer sans mot de passe</button>
        <button type="button" class="btn ghost" data-act="import">${icon('upload')}Importer une sauvegarde</button>
        <button type="button" class="btn ghost" data-act="demo">${icon('eye')}Essayer avec des données fictives</button>
      </div>
    </form>
    ${!Store.storageOk ? '<p class="notice warn">Le stockage de ce navigateur semble bloqué : tes données ne seront pas conservées. Exporte une sauvegarde avant de fermer.</p>' : ''}
  </div></div>`;
  bindPwMeter($('#welcome-form input[name=pw]'), $('#welcome-form .pw-meter'));
  $('#welcome-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    if (pwRejectReason(f.pw.value)) return toast(pwRejectReason(f.pw.value), 'err');
    if (f.pw.value !== f.pw2.value) return toast('Les deux mots de passe sont différents.', 'err');
    const b = f.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Chiffrement…';
    await Store.start(f.pw.value);
    location.hash = '#/identite';
    App.view = 'identite';
    App.render();
    toast('Coffre chiffré créé');
  });
}

function renderLock(root) {
  root.innerHTML = `<div class="gate"><div class="gate-theme">${exitBtn()}${themeBtn()}</div><div class="gate-box">
    <div class="gate-brand">${icon('lock', 'brand-ic big')}<div><h1>Ombre est verrouillé</h1><p>Saisis ton mot de passe maître.</p></div></div>
    <form class="form" id="lock-form" autocomplete="off">
      <label class="field"><span>Mot de passe maître</span><input type="password" name="pw" autocomplete="current-password" autofocus></label>
      <div class="row-wrap"><button type="submit" class="btn primary">Déverrouiller</button></div>
    </form>
    <p class="muted small">Mot de passe oublié ? Les données chiffrées sont irrécupérables. ${'<button type="button" class="link-btn" data-act="wipe">Tout effacer et recommencer</button>'}</p>
    <p class="muted small"><button type="button" class="link-btn" data-act="demo">Essayer la démo avec des données fictives</button> (ton coffre n’est pas touché)</p>
  </div></div>`;
  const form = $('#lock-form');
  form.pw.focus();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const b = form.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Déchiffrement…';
    const ok = await Store.unlock(form.pw.value);
    if (!ok) { b.disabled = false; b.textContent = 'Déverrouiller'; form.pw.value = ''; form.pw.focus(); toast('Mot de passe incorrect.', 'err'); return; }
    App.lastActivity = Date.now();
    App.render();
  });
}

async function lockNow(msg) {
  closeModals();
  await Store.lock();
  App.render();
  if (msg) toast(msg, 'info');
}

/* Le coffre a été modifié, verrouillé ou effacé dans un autre onglet (Store a déjà repris la nouvelle version). */
function onExternalChange(kind, unsaved) {
  if (exiting) return;
  const visible = document.visibilityState !== 'hidden';
  if (kind === 'data') {
    const f = document.activeElement;
    const typing = visible && f && f.closest('#main') && f.matches('textarea, select, input:not([type=checkbox]):not([type=radio])');
    if (!typing) { const y = window.scrollY; App.render(); window.scrollTo(0, y); } // ne pas effacer une saisie en cours
    if (visible) toast('Données mises à jour depuis un autre onglet.', 'info');
    return;
  }
  closeModals();
  if (kind === 'new') { location.hash = ''; App.view = 'dashboard'; }
  App.render();
  toast(kind === 'new' ? 'Les données d’Ombre ont été effacées dans un autre onglet.'
    : 'Le coffre a changé dans un autre onglet. Déverrouille-le pour continuer.' + (unsaved ? ' La dernière modification faite ici n’a pas pu être enregistrée.' : ''), unsaved ? 'err' : 'info');
}

/* ---------- Événements globaux ---------- */

function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = Actions[el.dataset.act];
  if (!fn) return;
  if (el.tagName !== 'A') e.preventDefault();
  fn(el, e);
}
function onChange(e) {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  const fn = Changes[el.dataset.change];
  if (fn) fn(el, e);
}
function onInput(e) {
  const el = e.target;
  if (el.dataset && el.dataset.filter) {
    const q = el.value.trim().toLowerCase();
    for (const row of $$(`${el.dataset.filter} [data-q]`)) row.hidden = !!q && !row.dataset.q.includes(q);
  }
}

const Changes = {
  'search-status'(el) {
    const key = el.dataset.key;
    const val = el.value;
    Store.state.searches[key] = { status: val, checkedAt: val === 'todo' ? null : todayISO() };
    const [iid, idx] = key.split(':');
    const ident = Store.get('identifiers', iid);
    const d = ident ? Analysis.dorksFor(Store.state, ident)[Number(idx)] : null;
    if (d && val !== 'todo') Store.log(`Recherche « ${d.label} » sur ${ident.value} : ${optLabel(CATALOG.searchStatuses, val).toLowerCase()}`);
    App.refresh();
    if (val === 'found') {
      toast('Note ce que tu as trouvé pour suivre son retrait.', 'info');
      openEditor('findings', null, { identifierId: iid, title: d ? `${d.label} — ${ident.value}` : '' });
    }
  },
  'plan-step'(el) {
    if (el.checked) Store.state.plans[el.dataset.id] = { done: true, at: todayISO() }; else delete Store.state.plans[el.dataset.id];
    App.refresh();
  },
  emergency(el) { Store.state.emergency[el.dataset.k] = el.value.trim().slice(0, 200); Store.save(); },
  'phone-status'(el) {
    const [iid, cid] = el.dataset.key.split(':');
    const ident = Store.get('identifiers', iid), c = CATALOG.phoneChecks.find(x => x.id === cid);
    if (!ident || !c) return;
    if (el.value === 'todo') delete Store.state.phoneChecks[el.dataset.key];
    else Store.state.phoneChecks[el.dataset.key] = { status: el.value, checkedAt: todayISO() };
    Store.log(`${c.name}, numéro ${ident.value} : ${optLabel(CATALOG.phoneStatuses, el.value).toLowerCase()}`, el.value === 'hidden' ? 'ok' : el.value === 'visible' ? 'warn' : 'info');
    App.refresh();
  },
  'finding-status'(el) {
    const f = Store.get('findings', el.dataset.id);
    if (!f) return;
    f.status = el.value; f.updatedAt = new Date().toISOString();
    Store.log(`Trouvaille « ${f.title} » : ${optLabel(CATALOG.findingStatuses, f.status).toLowerCase()}`, f.status === 'removed' ? 'ok' : 'info');
    App.refresh();
  },
  'broker-status'(el) {
    const id = el.dataset.id;
    const prev = Store.state.brokers[id] || {};
    const st = Object.assign({}, prev, { status: el.value, checkedAt: todayISO() });
    if (el.value === 'requested') st.requestedAt = todayISO();
    if (el.value === 'removed') st.removedAt = todayISO();
    Store.state.brokers[id] = st;
    const b = Analysis.brokerList(Store.state).find(x => x.id === id);
    Store.log(`${b ? b.name : id} : ${optLabel(CATALOG.brokerStatuses, el.value).toLowerCase()}`, el.value === 'removed' || el.value === 'notfound' ? 'ok' : el.value === 'found' || el.value === 'reappeared' ? 'warn' : 'info');
    App.refresh();
  },
  'broker-filter'(el) {
    Store.ui.brokerFilter[el.dataset.k] = el.value;
    App.renderView(false);
  },
  'request-status'(el) {
    const r = Store.get('requests', el.dataset.id);
    if (!r) return;
    r.status = el.value;
    if (el.value === 'sent' && !r.sentAt) r.sentAt = todayISO();
    Store.log(`Demande ${optLabel(CATALOG.requestKinds, r.kind)} à ${r.org} : ${optLabel(CATALOG.requestStatuses, r.status).toLowerCase()}`, el.value === 'done' ? 'ok' : 'info');
    App.refresh();
  },
  'person-access'(el) {
    const p = Store.get('persons', el.dataset.id);
    if (!p) return;
    const set = new Set(p.access || []);
    if (el.checked) set.add(el.dataset.k); else set.delete(el.dataset.k);
    p.access = CATALOG.accessTypes.map(a => a[0]).filter(k => set.has(k));
    Store.log(`${p.name} : ${el.checked ? 'a accès à' : 'n’a plus accès à'} « ${optLabel(CATALOG.accessTypes, el.dataset.k)} »`, el.checked ? 'warn' : 'ok');
    App.refresh();
  },
  'person-status'(el) {
    const p = Store.get('persons', el.dataset.id);
    if (!p) return;
    p.status = el.value;
    Store.log(`${p.name} : ${optLabel(CATALOG.personStatuses, p.status).toLowerCase()}`, el.value === 'revoked' ? 'ok' : el.value === 'revoke' ? 'warn' : 'info');
    App.refresh();
  },
  check(el) {
    const id = el.dataset.id;
    const st = Store.state.checklist[id] || {};
    st.done = el.checked; st.at = el.checked ? todayISO() : null;
    Store.state.checklist[id] = st;
    const it = CATALOG.checklist.flatMap(g => g.items).find(x => x.id === id);
    if (it && el.checked) Store.log(`Fait : ${it.t}`, 'ok');
    App.refresh();
  },
  'hide-done'(el) { Store.ui.hideDone = el.checked; App.renderView(false); },
  'graph-filter'(el) { graphFilters()[el.dataset.k] = el.checked; App.renderView(false); },
  setting(el) {
    const k = el.dataset.k;
    Store.state.settings[k] = el.type === 'checkbox' ? el.checked : ['autolockMin', 'recheckDays'].includes(k) ? Number(el.value) : el.value;
    if (k === 'theme') applyTheme(el.value);
    App.refresh();
    toast('Réglage enregistré');
  },
};

const Actions = {
  menu() { document.body.classList.toggle('menu-open'); },
  add(el) { openEditor(el.dataset.coll); },
  edit(el) { openEditor(el.dataset.coll, el.dataset.id); },
  copy(el) { copyText(el.dataset.text || ''); },
  print() { window.print(); },
  'print-sheet'() { $('#fiche').innerHTML = urgenceSheet(Store.state); window.print(); },
  'plan-pick'(el) {
    Store.ui.urgence = Store.ui.urgence === el.dataset.id ? null : el.dataset.id;
    App.renderView(false);
    const p = $('#plan'); if (p) p.scrollIntoView({ block: 'start' });
  },
  'plan-reset'(el) {
    for (const g of urgenceSteps(CATALOG.urgences.find(u => u.id === el.dataset.id))) for (const x of g.steps) delete Store.state.plans[x.id];
    App.refresh();
  },
  'quick-exit'() { quickExit(); },
  palette() { openPalette(); },
  'visit-dismiss'() { Store.ui.visitDismissed = true; App.renderView(false); },
  'broker-chain'() { brokerChain(); },
  async 'hibp-load'() {
    toast('Téléchargement de la liste des fuites connues…', 'info');
    try { const o = await hibpDownload(); toast(`Liste à jour : ${o.list.length.toLocaleString('fr-FR')} fuites connues.`); }
    catch (e) { toast(`Téléchargement impossible : ${e.message || 'vérifie ta connexion'}.`, 'err'); }
    App.renderView(false);
  },
  'hibp-clear'() { try { localStorage.removeItem(HIBP_KEY); } catch (e) { /* rien */ } hibpCache = null; App.renderView(false); },
  'hibp-note'(el) {
    const x = knownBreachMatches(Store.state)[Number(el.dataset.i)];
    if (!x) return;
    const exposed = [...new Set(x.breach.dc.map(d => (HIBP_DATA[d] || [, 'autre'])[1]))];
    openEditor('breaches', null, { service: x.breach.t, date: x.breach.bd, identifierId: x.account.login || '', exposed, status: 'open', note: `Fuite connue d’après Have I Been Pwned (${x.breach.dc.slice(0, 8).map(hibpLabel).join(', ')}). Compte concerné : ${x.account.name}.` });
  },
  'del-done'(el) {
    const a = Store.get('accounts', el.dataset.id);
    if (!a) return;
    a.action = 'deleted'; a.lastReview = todayISO();
    Store.log(`Compte supprimé : ${a.name}`, 'ok');
    App.refresh();
    toastAction(`${a.name} marqué comme supprimé.`, 'Annuler', () => { a.action = 'delete'; App.refresh(); });
  },
  'del-letter'(el) {
    const a = Store.get('accounts', el.dataset.id);
    if (a) openEditor('requests', null, { org: a.name, kind: 'effacement', contact: '', details: `Suppression de mon compte ${a.name} et effacement de toutes les données associées.` });
  },
  'mail-clear'() { Store.ui.mailRaw = ''; App.renderView(false); },
  'mail-to-spam'() {
    const r = analyzeEmail(Store.ui.mailRaw || '');
    if (r.error) return;
    const a = Store.state.aliases.find(x => r.to.includes(String(x.value).toLowerCase()));
    openEditor('spam', null, { date: r.dateISO || todayISO(), aliasId: a ? a.id : '', sender: r.from.name ? `${r.from.name} <${r.from.email}>` : r.from.email, channel: 'email', subject: r.subject.slice(0, 160),
      note: `Analyse : ${plural(r.pixels.length, 'pixel espion', 'pixels espions')}, ${r.trackedLinks} lien(s) pisteur(s), SPF ${r.auth.spf || '?'}, DMARC ${r.auth.dmarc || '?'}.` });
  },
  'mail-origin'() {
    const r = analyzeEmail(Store.ui.mailRaw || '');
    if (r.error) return;
    const a = Store.state.aliases.find(x => r.to.includes(String(x.value).toLowerCase()));
    openEditor('requests', null, { org: r.from.name || r.from.domain, kind: 'origine', contact: r.from.email, aliasId: a ? a.id : '', idents: [],
      details: `E-mail reçu le ${r.dateISO ? fmtDate(r.dateISO) : '[date]'} de ${r.from.email}${a ? ` sur ${a.value}, que je n’ai communiqué qu’à ${a.givenTo}` : ''}.${r.subject ? `\nObjet : ${r.subject}` : ''}` });
  },
  'docs-clear'() { for (const d of Store.ui.docs || []) if (d.cleanUrl) URL.revokeObjectURL(d.cleanUrl); Store.ui.docs = []; App.renderView(false); },
  'arch-close'() { Store.ui.archive = null; App.renderView(false); },
  'arch-save'() {
    const R = Store.ui.archive;
    if (!R || R.error) return;
    const im = cleanImport(Object.assign({}, R, { id: uid() }));
    Store.state.imports.unshift(im);
    if (Store.state.imports.length > 20) Store.state.imports.length = 20;
    if (im.apps.length && ARCH_SOURCES[im.source]) {
      let acc = Store.state.accounts.find(a => a.name.toLowerCase() === im.source.toLowerCase());
      if (!acc) { const p = CATALOG.accountPresets.find(x => x[0] === im.source) || [im.source, 'social', ['identite', 'email']]; acc = Store.upsert('accounts', { name: p[0], category: p[1], data: p[2].slice(), mfa: 'unknown', pwUnique: 'unknown', action: 'keep', login: '', thirdParty: true, url: '', note: '', lastReview: '' }); }
      acc.thirdParty = true;
      acc.note = `${acc.note ? acc.note + '\n' : ''}Applications reliées (archive du ${fmtDate(im.date)}) : ${im.apps.slice(0, 30).map(a => a.name).join(', ')}${im.apps.length > 30 ? '…' : ''}`.slice(0, 2000);
    }
    Store.log(`Archive ${im.source} importée : ${plural(im.sessions.length, 'session')}, ${plural(im.apps.length, 'application')}, ${plural(im.companies.length + im.advertisers.length, 'entreprise')}`, 'ok');
    Store.ui.archive = null;
    App.refresh();
    toast('Résumé gardé dans ton coffre');
  },
  'arch-delete'(el) { const im = Store.state.imports.find(x => x.id === el.dataset.id); if (im) deleteWithUndo('imports', im.id, `résumé d’archive ${im.source}`); },
  'arch-devices'() {
    const R = Store.ui.archive;
    if (!R) return;
    const have = new Set(Store.state.devices.map(d => d.name.toLowerCase()));
    let n = 0;
    for (const d of R.devices) { if (have.has(d.name.toLowerCase())) continue; have.add(d.name.toLowerCase()); Store.upsert('devices', { name: d.name, type: deviceTypeOf(d.name + ' ' + d.model), lock: 'strong', encrypted: 'unknown', updates: 'unknown', location: 'me', spyCheck: '', note: `Trouvé dans l’archive ${R.source}${d.model ? ' (' + d.model + ')' : ''}` }); n++; }
    App.refresh();
    toast(n ? `${plural(n, 'appareil ajouté', 'appareils ajoutés')}. Précise leur verrouillage.` : 'Ces appareils sont déjà notés.');
  },
  'arch-requests'(el) {
    const R = el.dataset.imp === 'cur' ? Store.ui.archive : Store.state.imports.find(x => x.id === el.dataset.imp);
    if (!R) return;
    const orgs = R.companies.map(c => ({ name: c.name, d: `D’après mon archive ${R.source} du ${fmtDate(R.date)}, votre organisme a transmis à ${R.source === 'Instagram' ? 'Meta' : R.source} des informations me concernant (${plural(c.events, 'interaction')}).` }))
      .concat(R.advertisers.map(a => ({ name: a, d: `D’après mon archive ${R.source} du ${fmtDate(R.date)}, votre organisme a utilisé une liste contenant mes coordonnées pour me cibler.` })));
    const picked = [...el.closest('.arch-sec').querySelectorAll('.arch-org:checked')].map(c => orgs[Number(c.value)]).filter(Boolean).slice(0, 30);
    if (!picked.length) return toast('Coche d’abord les entreprises concernées.', 'info');
    for (const o of picked) Store.upsert('requests', { org: o.name, kind: 'origine', contact: '', details: o.d, idents: defaultLetterIdents(Store.state).map(i => i.id), sentAt: '', status: 'draft', response: '' });
    Store.log(`${plural(picked.length, 'demande préparée', 'demandes préparées')} depuis l’archive ${R.source}`, 'ok');
    App.refresh();
    toast(`${plural(picked.length, 'brouillon créé', 'brouillons créés')} dans Demandes RGPD : ajoute le contact de chaque entreprise.`);
  },
  'ev-add'() { evidenceEditor(null); },
  'ev-edit'(el) { evidenceEditor(el.dataset.id); },
  async 'ev-export'() {
    const withName = await confirmDialog('Le dossier est un fichier lisible par toute personne qui l’ouvre : garde-le en lieu sûr ou transmets-le directement à la personne qui t’accompagne. Y faire figurer ton nom ?', { okLabel: 'Oui, avec mon nom', danger: false });
    download(`dossier-incidents-${todayISO()}.html`, evidenceDossier(withName), 'text/html');
  },
  'add-spam'(el) { openEditor('spam', null, { date: todayISO(), aliasId: el.dataset.alias || '', channel: 'email' }); },
  'spam-origin'(el) {
    const m = Store.get('spam', el.dataset.id);
    if (!m) return;
    const a = m.aliasId ? Store.get('aliases', m.aliasId) : null;
    const contact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.sender || '') ? m.sender : '';
    const details = `${optLabel(CATALOG.spamChannels, m.channel)} reçu le ${m.date ? fmtDate(m.date) : '[date]'}${a ? ` sur ${a.value}, que je n’ai communiqué qu’à ${a.givenTo || 'un seul organisme'}` : ''}.${m.subject ? `\nObjet : ${m.subject}` : ''}`;
    openEditor('requests', null, { org: m.sender, kind: 'origine', contact, aliasId: a ? a.id : '', idents: [], details }, saved => { m.requestId = saved.id; Store.save(); });
  },
  'alias-ask-service'(el) {
    const a = Store.get('aliases', el.dataset.id);
    if (!a) return;
    const senders = [...new Set(Store.state.spam.filter(m => m.aliasId === a.id && m.sender).map(m => m.sender))].slice(0, 5).join(', ');
    openEditor('requests', null, { org: a.givenTo, kind: 'acces', aliasId: a.id, idents: [],
      details: `L’adresse ${a.value}, que je n’ai communiquée qu’à vous, reçoit des messages d’autres organismes${senders ? ` (${senders})` : ''}. Merci de m’indiquer en particulier à quels destinataires vous l’avez transmise.` });
  },
  'photos-clear'() {
    for (const p of Store.ui.photos || []) { if (p.preview) URL.revokeObjectURL(p.preview); if (p.cleanUrl) URL.revokeObjectURL(p.cleanUrl); }
    Store.ui.photos = [];
    App.renderView(false);
  },
  'save-discretion'() {
    const f = $('#discretion-form');
    const sortie = f.sortie.value.trim();
    if (sortie && !safeUrl(sortie)) return toast('Le site de sortie doit commencer par https://', 'err');
    savePrivacyPrefs({ discret: f.discret.checked, titre: f.titre.value.trim() || 'Notes', sortie: sortie || PAYS.sortieRapide });
    toast('Réglages de discrétion enregistrés');
  },
  'test-exit-url'() { const u = safeUrl($('#discretion-form').sortie.value.trim()); if (u) window.open(u, '_blank', 'noopener,noreferrer'); },
  demo() {
    Store.startDemo();
    location.hash = '#/dashboard'; App.view = 'dashboard';
    App.render();
    toast('Mode démo : données fictives, rien n’est enregistré.', 'info');
  },
  'demo-exit'() { Store.demo = false; Store.state = null; location.href = location.pathname; },
  skip() { const m = $('#main'); if (m) m.focus(); },
  'journey-hide'() { Store.state.settings.showJourney = false; App.refresh(); toast('Parcours masqué. Tu peux le réafficher dans les réglages.', 'info'); },
  async lock() { await lockNow('Coffre verrouillé'); },
  'theme-toggle'() {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    if (Store.status === 'ready') { Store.state.settings.theme = next; App.refresh(); }
  },

  async 'start-plain'() {
    if (!(await confirmDialog('Sans mot de passe, tes données seront enregistrées en clair : toute personne qui utilise cet ordinateur pourra les lire. Tu pourras en définir un plus tard dans les réglages.', { okLabel: 'Continuer sans mot de passe', danger: false }))) return;
    await Store.start(null);
    location.hash = '#/identite';
    App.view = 'identite';
    App.render();
  },

  'save-profile'() {
    const form = $('#profile-form');
    for (const k of Object.keys(Store.state.profile)) if (form.elements[k]) Store.state.profile[k] = form.elements[k].value.trim();
    Store.log('Profil mis à jour');
    App.refresh();
    toast('Profil enregistré');
  },
  'profile-to-ids'() {
    Actions['save-profile']();
    const p = Store.state.profile;
    const wanted = [
      ['nom', [p.firstName, p.lastName].filter(Boolean).join(' ')],
      ['email', p.email], ['telephone', p.phone],
      ['adresse', [p.address, p.city].filter(Boolean).join(', ')],
    ];
    let n = 0;
    for (const [type, value] of wanted) {
      if (!value) continue;
      if (Store.state.identifiers.some(i => i.type === type && i.value.toLowerCase() === value.toLowerCase())) continue;
      Store.upsert('identifiers', { type, value, note: '' }, `identifiant « ${value} »`);
      n++;
    }
    App.refresh();
    toast(n ? `${plural(n, 'identifiant')} ajouté${n > 1 ? 's' : ''}` : 'Rien de nouveau à ajouter', n ? 'ok' : 'info');
  },
  'search-id'(el) { Store.ui.searchId = el.dataset.id; location.hash = '#/recherche'; },
  'pick-phone'(el) { Store.ui.phoneId = el.dataset.id; App.renderView(false); },
  'add-phone'() { openEditor('identifiers', null, { type: 'telephone' }); },
  'pick-id'(el) { Store.ui.searchId = el.dataset.id; App.renderView(false); },
  'add-finding'(el) { openEditor('findings', null, { identifierId: el.dataset.id }); },

  'request-from-finding'(el) {
    const f = Store.get('findings', el.dataset.id);
    if (!f) return;
    let org = '';
    try { org = safeUrl(f.url) ? new URL(f.url).hostname.replace(/^www\./, '') : ''; } catch (e) { org = ''; }
    openEditor('requests', null, { org, kind: 'effacement', details: `- ${f.title}${f.url ? ' : ' + f.url : ''}` }, () => {
      f.status = 'requested'; f.updatedAt = new Date().toISOString();
    });
  },

  'broker-request'(el) {
    const b = Analysis.brokerList(Store.state).find(x => x.id === el.dataset.id);
    if (!b) return;
    const kind = b.kind === 'Moteur de recherche' ? 'dereferencement' : 'effacement';
    openEditor('requests', null, { org: b.name, kind, contact: b.optout || '' });
  },
  'broker-note'(el) {
    const id = el.dataset.id;
    const st = Store.state.brokers[id] || { status: 'unknown' };
    const b = Analysis.brokerList(Store.state).find(x => x.id === id);
    openModal({
      title: `Note — ${b ? b.name : ''}`,
      body: `<label class="field"><span>Note (numéro de dossier, e-mail utilisé…)</span><textarea rows="4" data-m="txt">${esc(st.note || '')}</textarea></label>`,
      footer: `<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="ok">Enregistrer</button>`,
      onMount(m, close) {
        m.querySelector('[data-m=ok]').onclick = () => {
          st.note = m.querySelector('[data-m=txt]').value.trim();
          Store.state.brokers[id] = st;
          close(); App.refresh();
        };
      },
    });
  },

  'quick-accounts'() {
    const existing = new Set(Store.state.accounts.map(a => a.name.toLowerCase()));
    const mainEmail = Store.state.identifiers.find(i => i.type === 'email');
    openModal({
      title: 'Ajout rapide de comptes',
      wide: true,
      body: `<p class="muted small">Coche les services que tu utilises. Les données qu’ils détiennent sont pré-remplies ; tu pourras préciser la double authentification et le mot de passe ensuite.</p>
        <div class="chip-picks big">${CATALOG.accountPresets.map((p, i) => `<label class="pick"><input type="checkbox" value="${i}"${existing.has(p[0].toLowerCase()) ? ' disabled' : ''}><span>${esc(p[0])}${existing.has(p[0].toLowerCase()) ? ' ✓' : ''}</span></label>`).join('')}</div>`,
      footer: `<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="ok">Ajouter la sélection</button>`,
      onMount(m, close) {
        m.querySelector('[data-m=ok]').onclick = () => {
          const picks = $$('input:checked:not(:disabled)', m).map(i => CATALOG.accountPresets[Number(i.value)]);
          for (const [name, category, data] of picks) {
            Store.upsert('accounts', { name, category, data: data.slice(), mfa: 'unknown', pwUnique: 'unknown', action: 'keep', login: mainEmail ? mainEmail.id : '', thirdParty: false, url: '', note: '', lastReview: '' });
          }
          if (picks.length) Store.log(`${plural(picks.length, 'compte')} ajouté${picks.length > 1 ? 's' : ''} : ${picks.map(p => p[0]).join(', ')}`, 'ok');
          close(); App.refresh();
          if (picks.length) toast(`${plural(picks.length, 'compte')} ajouté${picks.length > 1 ? 's' : ''}. Précise maintenant la 2FA de chacun.`);
        };
      },
    });
  },

  'import-passwords'() { importPasswordsDialog(); },
  'quick-devices'() { quickDevicesDialog(); },
  'quick-persons'() { quickPersonsDialog(); },

  letter(el) {
    const r = Store.get('requests', el.dataset.id);
    if (r) openLetter(r, el.dataset.kind || r.kind);
  },

  'check-na'(el) {
    const id = el.dataset.id;
    const st = Store.state.checklist[id] || {};
    st.na = !st.na;
    if (st.na) st.done = false;
    Store.state.checklist[id] = st;
    App.refresh();
  },

  async 'pw-check'() {
    const form = $('#pw-form');
    const out = $('#pw-result');
    const pw = form.pw.value;
    if (!pw) return toast('Saisis un mot de passe.', 'err');
    if (!form.consent.checked) return toast('Coche la case d’accord pour lancer la vérification.', 'err');
    out.innerHTML = '<p class="muted">Vérification…</p>';
    try {
      const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(pw));
      const hash = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      form.pw.value = '';
      const res = await fetch('https://api.pwnedpasswords.com/range/' + hash.slice(0, 5), { headers: { 'Add-Padding': 'true' }, referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' });
      if (!res.ok) throw new Error('réponse ' + res.status);
      const text = await res.text();
      let count = 0;
      for (const line of text.split('\n')) {
        const [suf, c] = line.trim().split(':');
        if (suf === hash.slice(5)) { count = parseInt(c, 10) || 0; break; }
      }
      out.innerHTML = count
        ? `<div class="notice bad"><strong>Ce mot de passe apparaît ${count.toLocaleString('fr-FR')} fois dans des fuites.</strong> Ne l’utilise plus nulle part et remplace-le partout.</div>`
        : `<div class="notice ok"><strong>Introuvable dans les fuites connues.</strong> Ça ne garantit pas qu’il est solide : il doit aussi être long et unique.</div>`;
    } catch (e) {
      out.innerHTML = `<div class="notice warn">Vérification impossible (${esc(e.message)}). Es-tu connecté·e à Internet ?</div>`;
    }
  },

  'run-fp'() { Store.ui.fp = null; App.renderView(false); },
  'graph-zoom'(el) { if (currentGraph) currentGraph.zoom(Number(el.dataset.f)); },
  'graph-reset'() { if (currentGraph) currentGraph.resetView(); },

  async 'clear-log'() {
    if (!(await confirmDialog('Vider tout le journal ?', { okLabel: 'Vider' }))) return;
    Store.state.log = [];
    App.refresh();
  },

  'export-ics'() {
    const { text, count } = Analysis.ics(Store.state);
    if (!count) return toast('Aucun rappel daté pour l’instant (demandes envoyées, retraits à revérifier…).', 'info');
    download(`ombre-rappels-${todayISO()}.ics`, text, 'text/calendar');
    toast(`${plural(count, 'rappel')} exporté${count > 1 ? 's' : ''}`);
  },
  async 'export-json'() {
    if (!(await confirmDialog('Ce fichier sera lisible par n’importe qui. Préfère l’export chiffré si tu le stockes dans le cloud ou sur une clé USB.', { okLabel: 'Exporter quand même', danger: false }))) return;
    download(`ombre-sauvegarde-${todayISO()}.json`, await Store.exportPlain());
    Store.log('Sauvegarde lisible exportée');
    Store.state.lastBackupAt = todayISO();
    App.refresh();
  },
  async 'export-enc'() {
    const pw = await passwordDialog('Export chiffré', 'Choisis le mot de passe de cette sauvegarde (il peut être différent du mot de passe maître).', { confirm: true, okLabel: 'Exporter' });
    if (!pw) return;
    download(`ombre-sauvegarde-chiffree-${todayISO()}.json`, await Store.exportEncrypted(pw));
    Store.log('Sauvegarde chiffrée exportée', 'ok');
    Store.state.lastBackupAt = todayISO();
    App.refresh();
    toast('Sauvegarde chiffrée téléchargée');
  },
  async import() {
    if (Store.demo) return toast('Indisponible en mode démo. Quitte la démo pour utiliser tes vraies données.', 'info');
    const text = await readFileText();
    if (!text) return;
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return toast('Fichier illisible : ce n’est pas une sauvegarde Ombre.', 'err'); }
    let data = null;
    if (obj && obj.enc) {
      const pw = await passwordDialog('Sauvegarde chiffrée', 'Saisis le mot de passe de cette sauvegarde.');
      if (!pw) return;
      try { data = (await Vault.open(pw, obj)).data; } catch (e) { return toast('Mot de passe incorrect.', 'err'); }
    } else if (obj && obj.data) data = obj.data;
    if (!data || typeof data !== 'object') return toast('Ce fichier n’est pas une sauvegarde Ombre.', 'err');
    if (Store.status === 'ready' && !(await confirmDialog('Remplacer toutes les données actuelles par celles de la sauvegarde ?', { okLabel: 'Remplacer' }))) return;
    Store.state = migrate(data);
    Store.status = 'ready';
    Store.log('Sauvegarde importée', 'ok');
    await Store.saveNow();
    App.render();
    toast('Sauvegarde importée');
  },

  async 'set-pw'() {
    if (Store.demo) return toast('Indisponible en mode démo. Quitte la démo pour utiliser tes vraies données.', 'info');
    const pw = await passwordDialog(Store.encrypted ? 'Changer le mot de passe maître' : 'Définir un mot de passe maître', 'Il chiffre toutes tes données. S’il est perdu, elles sont irrécupérables.', { confirm: true });
    if (!pw) return;
    await Store.setPassword(pw);
    App.render();
    toast('Données chiffrées');
  },
  async 'remove-pw'() {
    if (Store.demo) return toast('Indisponible en mode démo. Quitte la démo pour utiliser tes vraies données.', 'info');
    if (!(await confirmDialog('Retirer le chiffrement ? Tes données seront lisibles par toute personne qui utilise ce navigateur.', { okLabel: 'Retirer' }))) return;
    await Store.removePassword();
    App.render();
  },
  async wipe() {
    if (Store.demo) return Actions['demo-exit']();
    const ok = await confirmDialog('Effacer définitivement toutes les données d’Ombre de ce navigateur ? Exporte une sauvegarde avant si tu veux les garder.', { okLabel: 'Tout effacer' });
    if (!ok) return;
    Store.wipe();
    location.hash = '';
    App.view = 'dashboard';
    App.render();
    toast('Toutes les données ont été effacées', 'info');
  },
};

/* ---------- Courriers RGPD ---------- */

const KIND_PHRASE = {
  acces: 'd’accès (article 15 du RGPD)', effacement: 'd’effacement (article 17 du RGPD)', opposition: 'd’opposition (article 21 du RGPD)',
  rectification: 'de rectification (article 16 du RGPD)', dereferencement: 'de déréférencement (article 17 du RGPD)',
  origine: 'd’information sur l’origine de mes données (articles 14 et 15 du RGPD)', relance: '', cnil: '',
};

function buildLetter(r, kind) {
  const s = Store.state, p = s.profile;
  const nom = [p.firstName, p.lastName].filter(Boolean).join(' ') || '[Prénom Nom]';
  const chosen = (r.idents || []).map(id => Store.get('identifiers', id)).filter(Boolean);
  const alias = r.aliasId ? Store.get('aliases', r.aliasId) : null;
  // Avec un alias, on ne cite que lui : l’organisme n’apprend ni ton adresse principale ni ton adresse postale.
  const idents = (chosen.length ? chosen : alias ? [] : defaultLetterIdents(s)).map(i => `- ${optLabel(CATALOG.idTypes, i.type)} : ${i.value}`);
  if (alias) idents.unshift(`- ${optLabel(CATALOG.aliasKinds, alias.kind)} : ${alias.value}`);
  if (!idents.length) {
    if (p.email) idents.push(`- E-mail : ${p.email}`);
    if (p.phone) idents.push(`- Téléphone : ${p.phone}`);
  }
  const ctx = {
    organisme: r.org, details: r.details || '', identifiants: idents.join('\n') || '- [tes identifiants : nom, e-mail, téléphone]',
    dateEnvoi: r.sentAt ? fmtDate(r.sentAt) : '[date d’envoi]', typeInitial: KIND_PHRASE[r.kind] || '',
  };
  const L = CATALOG.letters[kind](ctx);
  if (kind === 'cnil') return { subject: L.subject, text: L.body };
  const today = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const addr = [p.address, p.city && !(p.address || '').toLowerCase().includes(p.city.toLowerCase()) ? p.city : ''].filter(Boolean).join(', ');
  const contactLines = alias ? `${alias.kind === 'email' ? alias.value : '[e-mail de réponse]'}` : `${addr || '[adresse postale]'}\n${p.email || '[e-mail]'}`;
  const head = `${nom}\n${contactLines}\n\nÀ l’attention du délégué à la protection des données\n${r.org}\n${r.contact && !safeUrl(r.contact) ? r.contact + '\n' : ''}\n${p.city ? `À ${p.city}, ` : ''}le ${today}\n\nObjet : ${L.subject}\n\n`;
  return { subject: L.subject, text: head + L.body + `\n\n${nom}` };
}

function openLetter(r, kind) {
  const L = buildLetter(r, kind);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.contact || '') ? r.contact : '';
  const form = safeUrl(r.contact);
  const markLabel = kind === 'relance' ? 'Relance envoyée' : kind === 'cnil' ? 'Plainte déposée' : 'Marquer comme envoyée';
  openModal({
    title: `${optLabel(CATALOG.requestKinds, kind)} — ${r.org}`,
    wide: true,
    body: `<p class="muted small">Relis et complète le texte avant de l’envoyer. Tu peux le modifier directement ici.</p>
      <textarea class="letter" rows="18" data-m="txt" spellcheck="true">${esc(L.text)}</textarea>
      ${kind === 'cnil' ? `<p class="small">Dépose la plainte sur ${extLink(PAYS.autorite.plainte, PAYS.autorite.plainte.replace(/^https?:\/\/(www\.)?/, ''))} et joins tes preuves d’envoi.</p>` : ''}
      ${form ? `<p class="small">Formulaire de l’organisme : ${extLink(form, form.replace(/^https?:\/\//, '').slice(0, 60))}</p>` : ''}`,
    footer: `<button type="button" class="btn ghost" data-m="copy">${icon('copy')}Copier</button>
      ${email ? `<button type="button" class="btn ghost" data-m="mail">${icon('mail')}Ouvrir dans ma messagerie</button>` : ''}
      <button type="button" class="btn ghost" data-m="dl">${icon('download')}.txt</button>
      <span class="grow"></span>
      <button type="button" class="btn primary" data-m="sent">${markLabel}</button>`,
    onMount(m, close) {
      const txt = () => m.querySelector('[data-m=txt]').value;
      m.querySelector('[data-m=copy]').onclick = () => copyText(txt());
      m.querySelector('[data-m=dl]').onclick = () => download(`demande-${kind}-${r.org.replace(/[^\w-]+/g, '_')}.txt`, txt(), 'text/plain');
      const mail = m.querySelector('[data-m=mail]');
      if (mail) mail.onclick = () => {
        const body = txt();
        const url = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(L.subject)}&body=${encodeURIComponent(body)}`;
        if (url.length > 1900) { copyText(body); toast('Texte long : copié. Colle-le dans le message qui s’ouvre.', 'info'); location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(L.subject)}`; }
        else location.href = url;
      };
      m.querySelector('[data-m=sent]').onclick = () => {
        const d = todayISO();
        if (kind === 'relance') { r.response = `${r.response ? r.response + '\n' : ''}Relance envoyée le ${fmtDate(d)}.`; Store.log(`Relance envoyée à ${r.org}`); }
        else if (kind === 'cnil') { r.status = 'cnil'; r.response = `${r.response ? r.response + '\n' : ''}Plainte ${PAYS.autorite.nom} déposée le ${fmtDate(d)}.`; Store.log(`Plainte CNIL déposée contre ${r.org}`, 'warn'); }
        else { r.status = 'sent'; r.sentAt = r.sentAt || d; Store.log(`Demande ${optLabel(CATALOG.requestKinds, r.kind)} envoyée à ${r.org}`, 'ok'); }
        close(); App.refresh(); toast('C’est noté');
      };
    },
  });
}

document.addEventListener('DOMContentLoaded', () => App.start());
