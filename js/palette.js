'use strict';
/* Ombre — recherche globale (Ctrl+K ou Cmd+K) : écrans, actions et données, sans accents ni majuscules. */

const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function paletteItems(s) {
  const items = [];
  const add = (kind, label, sub, run, extra) => items.push({ kind, label: String(label || ''), sub: String(sub || ''), run, key: fold(`${label} ${sub} ${extra || ''}`) });
  const go = (view, after) => () => { location.hash = '#/' + view; if (after) setTimeout(after, 120); };
  for (const n of NAV) if (n.id && !(n.id === 'preuves' && s.settings.hideEvidence)) add('Écran', n.label, '', go(n.id));
  const acts = [['Ajouter un identifiant', 'identite', () => openEditor('identifiers')], ['Ajouter un compte', 'comptes', () => openEditor('accounts')], ['Ajouter une personne', 'personnes', () => openEditor('persons')],
    ['Ajouter un appareil', 'appareils', () => openEditor('devices')], ['Noter un spam', 'alias', () => Actions['add-spam']({ dataset: {} })], ['Nouvelle demande RGPD', 'demandes', () => openEditor('requests')],
    ['Vérifier les courtiers à la chaîne', 'courtiers', () => brokerChain()], ['Exporter une sauvegarde chiffrée', 'reglages', () => Actions['export-enc']()],
    ['Changer de thème', null, () => Actions['theme-toggle']()], ['Sortie rapide', null, () => quickExit()]];
  for (const u of CATALOG.urgences) acts.push([`Urgence : ${u.name}`, 'urgence', () => { Store.ui.urgence = u.id; App.renderView(false); }]);
  if (Store.encrypted) acts.push(['Verrouiller Ombre', null, () => Actions.lock()]);
  for (const [l, v, f] of acts) add('Action', l, '', () => { if (v) location.hash = '#/' + v; setTimeout(f, 120); });
  const edit = (coll, view) => x => go(view, () => openEditor(coll, x.id));
  for (const i of s.identifiers) add('Identifiant', i.value, optLabel(CATALOG.idTypes, i.type), edit('identifiers', 'identite')(i));
  for (const a of s.accounts) add('Compte', a.name, optLabel(CATALOG.accountCats, a.category), edit('accounts', 'comptes')(a));
  for (const p of s.persons) add('Personne', p.name, optLabel(CATALOG.relations, p.relation), edit('persons', 'personnes')(p));
  for (const d of s.devices) add('Appareil', d.name, optLabel(CATALOG.deviceTypes, d.type), edit('devices', 'appareils')(d));
  for (const a of s.aliases) add('Alias', a.value, a.givenTo, edit('aliases', 'alias')(a));
  for (const r of s.requests) add('Demande', r.org, optLabel(CATALOG.requestKinds, r.kind), edit('requests', 'demandes')(r));
  for (const f of s.findings) add('Trouvaille', f.title, f.url, edit('findings', 'recherche')(f));
  for (const b of s.breaches) add('Fuite', b.service, b.date ? fmtDate(b.date) : '', edit('breaches', 'fuites')(b));
  for (const b of Analysis.brokerList(s)) add('Courtier', b.name, b.kind, go('courtiers', () => { const f = $('[data-filter]'); if (f) { f.value = b.name.split(' ')[0]; f.dispatchEvent(new Event('input', { bubbles: true })); } }));
  for (const g of CATALOG.checklist) for (const it of g.items) add('Réglage', it.t, g.title, go('checklist', () => { const el = document.querySelector(`[data-id="${CSS.escape(it.id)}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }));
  if (!s.settings.hideEvidence) for (const e of s.evidence) add('Incident', e.title, e.date ? e.date.slice(0, 10) : '', go('preuves', () => Actions['ev-edit']({ dataset: { id: e.id } })));
  return items;
}

function paletteSearch(items, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return items.filter(x => x.kind === 'Écran' || x.kind === 'Action').slice(0, 40);
  const rank = { 'Écran': 0, 'Action': 1 };
  return items.filter(x => words.every(w => x.key.includes(w)))
    .map(x => ({ x, s: (fold(x.label).startsWith(words[0]) ? 0 : 1) * 10 + (rank[x.kind] !== undefined ? rank[x.kind] : 2) }))
    .sort((a, b) => a.s - b.s || a.x.label.localeCompare(b.x.label, 'fr')).slice(0, 40).map(o => o.x);
}

function openPalette() {
  if (Store.status !== 'ready' || document.querySelector('.palette')) return;
  const items = paletteItems(Store.state);
  let res = [], cur = 0;
  openModal({
    title: 'Rechercher dans Ombre',
    wide: true,
    body: `<div class="palette"><input type="search" id="pal-q" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list" placeholder="Écran, compte, personne, réglage, action…" autocomplete="off">
      <ul id="pal-list" role="listbox" class="pal-list"></ul><p class="muted small">↑ ↓ pour choisir, Entrée pour ouvrir, Échap pour fermer.</p></div>`,
    onMount(m, close) {
      const q = m.querySelector('#pal-q'), list = m.querySelector('#pal-list');
      const draw = () => {
        res = paletteSearch(items, q.value);
        cur = Math.min(cur, Math.max(res.length - 1, 0));
        list.innerHTML = res.length ? res.map((x, i) => `<li id="pal-${i}" role="option" aria-selected="${i === cur}" class="${i === cur ? 'on' : ''}" data-i="${i}"><span class="pal-kind">${esc(x.kind)}</span><span class="pal-label">${esc(x.label)}</span>${x.sub ? `<span class="muted small">${esc(x.sub)}</span>` : ''}</li>`).join('') : '<li class="muted">Rien trouvé.</li>';
        q.setAttribute('aria-activedescendant', res.length ? `pal-${cur}` : '');
        const on = list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
      };
      const pick = i => { const x = res[i]; if (!x) return; close(); x.run(); };
      q.addEventListener('input', () => { cur = 0; draw(); });
      q.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); cur = Math.min(cur + 1, res.length - 1); draw(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); cur = Math.max(cur - 1, 0); draw(); }
        else if (e.key === 'Enter') { e.preventDefault(); pick(cur); }
      });
      list.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) pick(Number(li.dataset.i)); });
      draw(); q.focus();
    },
  });
}
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); } });
