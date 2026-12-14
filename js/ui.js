'use strict';
/* Ombre — utilitaires d’interface : échappement, icônes, fenêtres, formulaires génériques. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const daysUntil = iso => Math.round((new Date(iso + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 86400000);
const fmtDate = iso => {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
  return isNaN(d) ? '—' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
};
const fmtDateTime = iso => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const optLabel = (opts, v) => { const o = opts.find(x => x[0] === v); return o ? o[1] : (v || '—'); };
const safeUrl = u => (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
const plural = (n, one, many) => `${n} ${n > 1 ? (many || one + 's') : one}`;

function extLink(url, label, cls = '') {
  const u = safeUrl(url);
  if (!u) return '';
  return `<a class="ext ${cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span aria-hidden="true"> ↗</span></a>`;
}

/* Icônes (trait 24×24). */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  graph: '<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M6.5 6.5l3.6 3.6M17.5 6.5l-3.6 3.6M6.5 17.5l3.6-3.6M17.5 17.5l-3.6-3.6"/>',
  id: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 16.5c.8-1.6 2-2.3 3.5-2.3s2.7.7 3.5 2.3M14.5 10h4M14.5 13.5h3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
  broker: '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>',
  leak: '<path d="M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.3.2 4 1.8 5 4.4"/>',
  device: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  letter: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12.5l2.7 2.7L16.5 9"/>',
  browser: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M6.5 6.5h.01M9 6.5h.01"/>',
  log: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>',
  report: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  exit: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 7.6-1.8"/>',
  shield: '<path d="M12 3l7.5 3v6c0 4.5-3.2 8-7.5 9-4.3-1-7.5-4.5-7.5-9V6z"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  print: '<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  zap: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  phone: '<path d="M6.5 3H9l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v2.5A3.5 3.5 0 0 1 17.5 21 14.5 14.5 0 0 1 3 6.5 3.5 3.5 0 0 1 6.5 3z"/>',
  alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
};
const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;

/* Petits composants HTML. */
const badge = (text, tone = '') => `<span class="badge ${tone}">${esc(text)}</span>`;
const btn = (label, act, attrs = '', cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${attrs}>${label}</button>`;
const pageHead = (title, sub, actions = '') => `<header class="page-head"><div><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${actions ? `<div class="head-actions">${actions}</div>` : ''}</header>`;
const emptyState = (text, action = '') => `<div class="empty"><p>${text}</p>${action}</div>`;
const progress = (done, total, tone = '') => {
  const p = total ? Math.round(done / total * 100) : 0;
  return `<div class="progress ${tone}" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><span style="width:${p}%"></span></div>`;
};
const selectHtml = (opts, value, attrs = '') => `<select ${attrs}>${opts.map(o => `<option value="${esc(o[0])}"${o[0] === value ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
const chips = (values, opts) => (values || []).map(v => `<span class="chip">${esc(optLabel(opts, v))}</span>`).join('');
const toneFor = { low: 'ok', medium: 'warn', high: 'bad', ok: 'ok', review: 'warn', revoke: 'bad', revoked: 'muted' };

/* Notifications. */
function toast(msg, kind = 'ok') {
  let host = $('#toasts');
  if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  host.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, kind === 'err' ? 5000 : 2600);
}

/* Solidité d’un mot de passe : estimation simple, sans dictionnaire complet ni envoi nulle part. */
const COMMON_PW = ['password', 'motdepasse', 'azerty', 'qwerty', 'qwertz', '123456', 'soleil', 'bonjour', 'doudou', 'chouchou',
  'loulou', 'marseille', 'paris', 'football', 'iloveyou', 'jetaime', 'admin', 'ombre', 'princesse', 'abc123', 'secret', 'welcome',
  'dragon', 'monkey', 'sunshine', 'coucou', 'chocolat', 'toto', 'test', 'motdepass', 'liberte', 'france', 'amour', 'pomme'];
function pwStrength(pw) {
  pw = String(pw || '');
  if (!pw) return { score: 0, bits: 0, label: '', hint: '' };
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/\d/.test(pw)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(pw)) pool += 33;
  const per = Math.log2(Math.max(pool, 2));
  const low = pw.toLowerCase();
  let eff = 0; // longueur utile : répétitions (aaa) et suites (abc, 123) comptent peu
  for (let i = 0; i < low.length; i++) {
    const c = low.charCodeAt(i), p = low.charCodeAt(i - 1), q = low.charCodeAt(i - 2);
    if (i > 0 && c === p) eff += 0.25;
    else if (i > 1 && c - p === p - q && Math.abs(c - p) === 1) eff += 0.25;
    else eff += 1;
  }
  let bits = eff * per;
  const hits = COMMON_PW.filter(w => low.includes(w));
  for (const w of hits) bits -= Math.max(0, w.length * per - 10); // un mot courant vaut à peine un caractère
  const years = low.match(/(19|20)\d{2}/g) || [];
  bits -= years.length * Math.max(0, 4 * per - 7);
  if (/^[a-z]+\d{1,4}[^a-z0-9]?$/i.test(pw)) bits -= 10; // mot + chiffres (+ symbole) : le schéma le plus deviné
  bits = Math.max(0, Math.round(bits));
  const score = bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  const hint = score >= 3 ? ''
    : hits.length ? 'Évite les mots de passe courants, ton prénom et les dates.'
      : pw.length < 14 ? 'Allonge-le : une phrase de quatre mots ou plus est facile à retenir et difficile à deviner.'
        : 'Ajoute un mot ou quelques caractères variés.';
  return { score, bits, label: ['Très faible', 'Faible', 'Correct', 'Fort', 'Très fort'][score], hint };
}
const pwMeterHtml = () => '<div class="pw-meter" data-score="" aria-live="polite"><span class="pw-bar"><i></i></span><span class="pw-label"></span><span class="pw-hint"></span></div>';
function bindPwMeter(input, meter) {
  const upd = () => {
    const s = pwStrength(input.value);
    meter.dataset.score = input.value ? s.score : '';
    meter.querySelector('.pw-label').textContent = input.value ? `Solidité : ${s.label}` : '';
    meter.querySelector('.pw-hint').textContent = input.value ? s.hint : '';
  };
  input.addEventListener('input', upd);
  upd();
}
/* Le mot de passe maître protège tout : on refuse ce qui se devine trop facilement. */
function pwRejectReason(pw) {
  if (pw.length < 8) return '8 caractères minimum.';
  const s = pwStrength(pw);
  if (s.score < 2) return `Mot de passe ${s.label.toLowerCase()} : ${s.hint || 'choisis-en un plus long.'}`;
  return '';
}

/* Notification avec un bouton (« Annuler »), et Ctrl+Z tant qu’elle est affichée. */
let lastUndo = null;
function toastAction(msg, label, fn, ms = 9000) {
  let host = $('#toasts');
  if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
  const t = document.createElement('div');
  t.className = 'toast info toast-action';
  const span = document.createElement('span'); span.textContent = msg;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = label;
  t.append(span, b);
  host.appendChild(t);
  const done = () => { t.classList.add('out'); setTimeout(() => t.remove(), 300); if (lastUndo && lastUndo.t === t) lastUndo = null; };
  const run = () => { done(); fn(); };
  b.addEventListener('click', run);
  lastUndo = { t, run, until: Date.now() + ms };
  setTimeout(done, ms);
}
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && lastUndo && Date.now() < lastUndo.until && !e.target.closest('input, textarea, [contenteditable]')) { e.preventDefault(); lastUndo.run(); }
});
/* Supprime tout de suite, avec la possibilité d’annuler pendant quelques secondes. quiet : rien dans le journal d’activité. */
function deleteWithUndo(coll, id, label, quiet) {
  const arr = Store.state && Store.state[coll];
  const index = arr ? arr.findIndex(x => x.id === id) : -1;
  if (index < 0) return false;
  const item = arr[index];
  const results = coll === 'identifiers' ? BY_IDENT.map(m => [m, Object.entries(Store.state[m]).filter(([k]) => k.startsWith(id + ':'))]) : [];
  Store.remove(coll, id, quiet ? undefined : label);
  if (typeof App !== 'undefined') App.refresh();
  toastAction(quiet ? 'Supprimé.' : `Supprimé : ${label}.`, 'Annuler', () => {
    if (Store.status !== 'ready' || !Store.state[coll] || Store.get(coll, id)) return;
    Store.state[coll].splice(Math.min(index, Store.state[coll].length), 0, item);
    for (const [m, list] of results) for (const [k, v] of list) Store.state[m][k] = v;
    if (!quiet) Store.log(`Restauré : ${label}`, 'ok');
    if (typeof App !== 'undefined') App.refresh();
    toast('Suppression annulée');
  });
  return true;
}

/* Ferme d’un coup toutes les fenêtres (verrouillage, sortie rapide) et rend la page de nouveau utilisable. */
function closeModals() {
  for (const m of $$('.modal-wrap')) m.remove();
  const appRoot = document.getElementById('app');
  if (appRoot) appRoot.inert = false;
}

/* Fenêtres modales. */
function openModal({ title, body, footer = '', wide = false, onMount, onClose }) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Fermer">✕</button></div>
    <div class="modal-body">${body}</div>
    ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
  </div>`;
  const opener = document.activeElement;
  document.body.appendChild(wrap);
  const appRoot = document.getElementById('app');
  if (appRoot) appRoot.inert = true; // lecteurs d’écran et touche Tab restent dans la fenêtre
  let downOnBackdrop = false;
  const onKey = e => {
    const all = $$('.modal-wrap');
    if (all[all.length - 1] !== wrap) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'Tab') {
      const f = $$('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])', wrap).filter(x => x.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  };
  function close() {
    wrap.remove();
    document.removeEventListener('keydown', onKey);
    if (appRoot && !$$('.modal-wrap').length) appRoot.inert = false;
    if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus();
    if (onClose) onClose();
  }
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('mousedown', e => { downOnBackdrop = e.target === wrap; });
  wrap.addEventListener('click', e => {
    if ((e.target === wrap && downOnBackdrop) || e.target.closest('[data-close]')) close();
  });
  const m = wrap.querySelector('.modal');
  if (onMount) onMount(m, close);
  const first = m.querySelector('input:not([type=checkbox]):not([type=hidden]),select,textarea');
  if (first) first.focus();
  else { m.setAttribute('tabindex', '-1'); m.focus(); }
  return { el: m, close };
}

function confirmDialog(message, { okLabel = 'Confirmer', danger = true } = {}) {
  return new Promise(resolve => {
    let done = false;
    openModal({
      title: 'Confirmation',
      body: `<p>${esc(message)}</p>`,
      footer: `<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-m="ok">${esc(okLabel)}</button>`,
      onMount(m, close) {
        const ok = m.querySelector('[data-m=ok]');
        ok.onclick = () => { done = true; close(); resolve(true); };
        ok.focus();
      },
      onClose() { if (!done) resolve(false); },
    });
  });
}

function passwordDialog(title, message, { confirm = false, okLabel = 'Valider' } = {}) {
  return new Promise(resolve => {
    let done = false;
    openModal({
      title,
      body: `<form class="form" data-m="form"><p class="muted">${esc(message)}</p>
        <label class="field"><span>Mot de passe</span><input type="password" name="pw" autocomplete="new-password" required minlength="${confirm ? 8 : 1}"></label>
        ${confirm ? pwMeterHtml() + '<label class="field"><span>Confirmer</span><input type="password" name="pw2" autocomplete="new-password" required></label>' : ''}
      </form>`,
      footer: `<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="ok">${esc(okLabel)}</button>`,
      onMount(m, close) {
        const form = m.querySelector('form');
        if (confirm) bindPwMeter(form.pw, m.querySelector('.pw-meter'));
        const submit = () => {
          const pw = form.pw.value;
          if (confirm && pwRejectReason(pw)) return toast(pwRejectReason(pw), 'err');
          if (confirm && pw !== form.pw2.value) return toast('Les deux mots de passe sont différents.', 'err');
          if (!pw) return;
          done = true; close(); resolve(pw);
        };
        form.addEventListener('submit', e => { e.preventDefault(); submit(); });
        m.querySelector('[data-m=ok]').onclick = submit;
      },
      onClose() { if (!done) resolve(null); },
    });
  });
}

function download(filename, content, mime = 'application/json') {
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copié dans le presse-papiers'); }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Copié dans le presse-papiers'); } catch (_) { toast('Copie impossible : sélectionne le texte à la main.', 'err'); }
    ta.remove();
  }
}

function readFileText(accept = '.json,application/json') {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept;
    input.onchange = () => {
      const f = input.files && input.files[0];
      if (!f) return resolve(null);
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => resolve(null);
      r.readAsText(f);
    };
    input.click();
  });
}

/* ---------- Formulaires génériques ---------- */

const refLabel = (coll, item) => {
  if (!item) return '—';
  if (coll === 'identifiers') return `${item.value} (${optLabel(CATALOG.idTypes, item.type)})`;
  return item.name || item.value || item.service || item.title || item.id;
};

const SCHEMAS = {
  identifiers: {
    label: 'Identifiant', name: x => x.value,
    fields: [
      { k: 'type', l: 'Type', t: 'select', opts: CATALOG.idTypes, def: 'nom' },
      { k: 'value', l: 'Valeur', t: 'text', req: true, ph: 'Ex. Camille Martin, camille@exemple.fr, 06 12 34 56 78…' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
  findings: {
    label: 'Trouvaille', name: x => x.title, wide: true,
    fields: [
      { k: 'title', l: 'Ce qui est exposé', t: 'text', req: true, ph: 'Ex. Mon adresse sur un annuaire' },
      { k: 'url', l: 'Adresse de la page', t: 'url', ph: 'https://…' },
      { k: 'identifierId', l: 'Identifiant concerné', t: 'ref', ref: 'identifiers' },
      { k: 'source', l: 'Type de source', t: 'select', opts: CATALOG.findingSources, def: 'moteur' },
      { k: 'severity', l: 'Gravité', t: 'select', opts: CATALOG.severities, def: 'medium' },
      { k: 'status', l: 'Statut', t: 'select', opts: CATALOG.findingStatuses, def: 'open' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
  accounts: {
    label: 'Compte', name: x => x.name, wide: true,
    fields: [
      { k: 'name', l: 'Service', t: 'text', req: true, ph: 'Ex. Instagram' },
      { k: 'category', l: 'Catégorie', t: 'select', opts: CATALOG.accountCats, def: 'autre' },
      { k: 'login', l: 'Identifiant utilisé', t: 'ref', ref: 'identifiers' },
      { k: 'url', l: 'Lien (paramètres ou suppression)', t: 'url' },
      { k: 'data', l: 'Données que ce service détient', t: 'multi', opts: CATALOG.dataCats },
      { k: 'mfa', l: 'Double authentification', t: 'select', opts: CATALOG.mfa, def: 'unknown' },
      { k: 'pwUnique', l: 'Mot de passe', t: 'select', opts: CATALOG.pwUnique, def: 'unknown' },
      { k: 'thirdParty', l: 'Des applis tierces y sont connectées', t: 'checkbox' },
      { k: 'action', l: 'Décision', t: 'select', opts: CATALOG.accountActions, def: 'keep' },
      { k: 'lastReview', l: 'Dernière vérification', t: 'date' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
  persons: {
    label: 'Personne', name: x => x.name, wide: true,
    fields: [
      { k: 'name', l: 'Nom ou surnom', t: 'text', req: true },
      { k: 'relation', l: 'Relation', t: 'select', opts: CATALOG.relations, def: 'ami' },
      { k: 'trust', l: 'Niveau de confiance', t: 'select', opts: CATALOG.trust, def: 'neutral' },
      { k: 'access', l: 'Ce à quoi cette personne a accès', t: 'multi', opts: CATALOG.accessTypes },
      { k: 'accounts', l: 'Comptes auxquels elle a accès', t: 'refmulti', ref: 'accounts' },
      { k: 'devices', l: 'Appareils auxquels elle a accès', t: 'refmulti', ref: 'devices' },
      { k: 'status', l: 'Décision', t: 'select', opts: CATALOG.personStatuses, def: 'review' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
  devices: {
    label: 'Appareil', name: x => x.name, wide: true,
    fields: [
      { k: 'name', l: 'Nom', t: 'text', req: true, ph: 'Ex. iPhone perso' },
      { k: 'type', l: 'Type', t: 'select', opts: CATALOG.deviceTypes, def: 'smartphone' },
      { k: 'lock', l: 'Verrouillage', t: 'select', opts: CATALOG.locks, def: 'strong' },
      { k: 'encrypted', l: 'Stockage chiffré', t: 'select', opts: CATALOG.yesNoUnknown, def: 'unknown' },
      { k: 'updates', l: 'Mises à jour automatiques', t: 'select', opts: CATALOG.yesNoUnknown, def: 'unknown' },
      { k: 'location', l: 'Localisation', t: 'select', opts: CATALOG.locationModes, def: 'me' },
      { k: 'spyCheck', l: 'Dernière vérification anti-espion', t: 'date' },
      { k: 'serial', l: 'Numéro IMEI (téléphone) ou de série', t: 'text', ph: 'Sur un téléphone, compose *#06#' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
  breaches: {
    label: 'Fuite de données', name: x => x.service,
    fields: [
      { k: 'service', l: 'Service concerné', t: 'text', req: true, ph: 'Ex. Free, Deezer, Canva…' },
      { k: 'date', l: 'Date de la fuite', t: 'date' },
      { k: 'identifierId', l: 'Identifiant exposé', t: 'ref', ref: 'identifiers' },
      { k: 'exposed', l: 'Données exposées', t: 'multi', opts: CATALOG.breachData },
      { k: 'pwChanged', l: 'Mot de passe changé partout où il était utilisé', t: 'checkbox' },
      { k: 'mfaOn', l: 'Double authentification activée', t: 'checkbox' },
      { k: 'status', l: 'Statut', t: 'select', opts: CATALOG.breachStatuses, def: 'open' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
  requests: {
    label: 'Demande RGPD', name: x => x.org, wide: true,
    fields: [
      { k: 'org', l: 'Organisme', t: 'text', req: true, ph: 'Ex. Pappers', list: 'org-suggest' },
      { k: 'kind', l: 'Type de demande', t: 'select', opts: CATALOG.requestKinds, def: 'effacement' },
      { k: 'contact', l: 'Contact (e-mail du DPO, adresse ou formulaire)', t: 'text', ph: 'dpo@… ou https://…' },
      { k: 'details', l: 'Précisions à inclure dans le courrier', t: 'textarea', ph: 'URL concernées, données précises, numéro client…' },
      { k: 'idents', l: 'Identifiants à citer dans le courrier (le strict nécessaire pour te retrouver)', t: 'refmulti', ref: 'identifiers' },
      { k: 'aliasId', l: 'Alias concerné (cité seul, sans ton adresse principale)', t: 'ref', ref: 'aliases' },
      { k: 'sentAt', l: 'Date d’envoi', t: 'date' },
      { k: 'status', l: 'Statut', t: 'select', opts: CATALOG.requestStatuses, def: 'draft' },
      { k: 'response', l: 'Réponse reçue / suivi', t: 'textarea' },
    ],
  },
  aliases: {
    label: 'Alias', name: x => x.value,
    fields: [
      { k: 'value', l: 'Alias (adresse ou numéro)', t: 'text', req: true, ph: 'Ex. boutique.k7@exemple.fr' },
      { k: 'kind', l: 'Type', t: 'select', opts: CATALOG.aliasKinds, def: 'email' },
      { k: 'givenTo', l: 'Donné à (service)', t: 'text', req: true, ph: 'Ex. Boutique de chaussures', list: 'org-suggest' },
      { k: 'date', l: 'Créé le', t: 'date' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
  spam: {
    label: 'Spam', name: x => x.sender || 'message indésirable',
    fields: [
      { k: 'date', l: 'Reçu le', t: 'date' },
      { k: 'aliasId', l: 'Reçu sur l’alias', t: 'ref', ref: 'aliases' },
      { k: 'sender', l: 'Expéditeur (entreprise, adresse ou numéro)', t: 'text', req: true },
      { k: 'channel', l: 'Canal', t: 'select', opts: CATALOG.spamChannels, def: 'email' },
      { k: 'subject', l: 'Objet ou contenu', t: 'text' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
  customBrokers: {
    label: 'Site personnalisé', name: x => x.name,
    fields: [
      { k: 'name', l: 'Nom', t: 'text', req: true },
      { k: 'region', l: 'Région', t: 'select', opts: CATALOG.regions, def: 'FR' },
      { k: 'kind', l: 'Type', t: 'text', ph: 'Annuaire, forum, courtier…' },
      { k: 'search', l: 'Lien de recherche', t: 'url' },
      { k: 'optout', l: 'Lien de retrait', t: 'url' },
      { k: 'method', l: 'Méthode', t: 'text', ph: 'Formulaire, e-mail…' },
      { k: 'note', l: 'Note', t: 'textarea' },
    ],
  },
};

function fieldHtml(f, value, state) {
  const name = `f-${f.k}`;
  const id = `fld-${f.k}`;
  const ph = f.ph ? ` placeholder="${esc(f.ph)}"` : '';
  const req = f.req ? ' required' : '';
  switch (f.t) {
    case 'textarea':
      return `<label class="field full"><span>${esc(f.l)}</span><textarea id="${id}" name="${name}" rows="3"${ph}>${esc(value)}</textarea></label>`;
    case 'select':
      return `<label class="field"><span>${esc(f.l)}</span>${selectHtml(f.opts, value == null ? f.def : value, `id="${id}" name="${name}"`)}</label>`;
    case 'checkbox':
      return `<label class="field check full"><input type="checkbox" id="${id}" name="${name}"${value ? ' checked' : ''}><span>${esc(f.l)}</span></label>`;
    case 'multi': {
      const vals = new Set(value || []);
      return `<fieldset class="field full"><legend>${esc(f.l)}</legend><div class="chip-picks">${f.opts.map(o => `<label class="pick"><input type="checkbox" name="${name}" value="${esc(o[0])}"${vals.has(o[0]) ? ' checked' : ''}><span>${esc(o[1])}</span></label>`).join('')}</div></fieldset>`;
    }
    case 'ref': {
      const items = state[f.ref] || [];
      const opts = [['', '—']].concat(items.map(x => [x.id, refLabel(f.ref, x)]));
      return `<label class="field"><span>${esc(f.l)}</span>${selectHtml(opts, value || '', `id="${id}" name="${name}"`)}</label>`;
    }
    case 'refmulti': {
      const items = state[f.ref] || [];
      const vals = new Set(value || []);
      const inner = items.length
        ? items.map(x => `<label class="pick"><input type="checkbox" name="${name}" value="${esc(x.id)}"${vals.has(x.id) ? ' checked' : ''}><span>${esc(refLabel(f.ref, x))}</span></label>`).join('')
        : `<span class="muted small">Aucun élément pour l’instant. Ajoute-les dans l’onglet correspondant.</span>`;
      return `<fieldset class="field full"><legend>${esc(f.l)}</legend><div class="chip-picks">${inner}</div></fieldset>`;
    }
    default: {
      const type = f.t === 'url' ? 'url' : f.t === 'date' ? 'date' : f.t === 'email' ? 'email' : 'text';
      const list = f.list ? ` list="${f.list}"` : '';
      return `<label class="field"><span>${esc(f.l)}</span><input type="${type}" id="${id}" name="${name}" value="${esc(value)}"${ph}${req}${list} autocomplete="off"></label>`;
    }
  }
}

function readForm(form, schema) {
  const out = {};
  for (const f of schema.fields) {
    const name = `f-${f.k}`;
    if (f.t === 'multi' || f.t === 'refmulti') out[f.k] = $$(`[name="${name}"]:checked`, form).map(i => i.value);
    else if (f.t === 'checkbox') out[f.k] = !!(form.elements[name] && form.elements[name].checked);
    else { const el = form.elements[name]; out[f.k] = el ? String(el.value).trim() : ''; }
  }
  return out;
}

function defaultLetterIdents(state) {
  const nom = state.identifiers.find(i => i.type === 'nom');
  const mail = state.identifiers.find(i => i.type === 'email');
  return [nom, mail].filter(Boolean);
}

function openEditor(coll, id, preset = {}, after) {
  const schema = SCHEMAS[coll];
  const state = Store.state;
  const existing = id ? Store.get(coll, id) : null;
  const item = existing ? Object.assign({}, existing) : Object.assign({}, preset);
  if (!existing) for (const f of schema.fields) if (item[f.k] === undefined && f.def !== undefined) item[f.k] = f.def;
  if (!existing && coll === 'requests' && !item.idents) item.idents = defaultLetterIdents(state).map(i => i.id);
  let datalist = '';
  if (coll === 'requests') {
    const names = new Set([...CATALOG.brokers.map(b => b.name), ...state.customBrokers.map(b => b.name), ...state.accounts.map(a => a.name)]);
    datalist = `<datalist id="org-suggest">${[...names].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
  }
  openModal({
    title: `${existing ? 'Modifier' : 'Ajouter'} — ${schema.label}`,
    wide: !!schema.wide,
    body: `<form class="form grid2" novalidate>${schema.fields.map(f => fieldHtml(f, item[f.k], state)).join('')}${datalist}<button type="submit" hidden></button></form>`,
    footer: `${existing ? `<button type="button" class="btn danger ghost" data-m="del">${icon('trash')}Supprimer</button>` : ''}<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="save">Enregistrer</button>`,
    onMount(m, close) {
      const form = m.querySelector('form');
      const save = () => {
        const data = readForm(form, schema);
        const missing = schema.fields.find(f => f.req && !String(data[f.k] || '').trim());
        if (missing) { toast(`« ${missing.l} » est obligatoire.`, 'err'); return; }
        for (const f of schema.fields) if (f.t === 'url' && data[f.k] && !safeUrl(data[f.k])) { toast(`« ${f.l} » doit commencer par https://`, 'err'); return; }
        const saved = Store.upsert(coll, Object.assign(item, data), `${schema.label.toLowerCase()} « ${schema.name(data)} »`);
        close();
        if (after) after(saved);
        App.refresh();
        toast('Enregistré');
      };
      form.addEventListener('submit', e => { e.preventDefault(); save(); });
      m.querySelector('[data-m=save]').onclick = save;
      const del = m.querySelector('[data-m=del]');
      if (del) del.onclick = () => { close(); deleteWithUndo(coll, id, `${schema.label.toLowerCase()} « ${schema.name(existing)} »`); };
    },
  });
}
