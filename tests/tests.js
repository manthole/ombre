'use strict';
/* Tests d’Ombre. Ils vérifient la logique (catalogue, stockage, chiffrement, import, indice, écrans) sans dépendance.
   Lancement : « node tests/run.js », ou ouvre tests/index.html dans un navigateur. */

const TESTS = [];
function test(name, fn) { TESTS.push({ name, fn }); }
function ok(v, msg) { if (!v) throw new Error(msg || 'condition fausse'); }
function eq(a, b, msg) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error(`${msg || 'valeurs différentes'} : obtenu ${A}, attendu ${B}`);
}
const isHttps = u => /^https:\/\/[^\s]+$/.test(u);
const allItems = () => CATALOG.checklist.flatMap(g => g.items);
const optIds = list => list.map(o => o[0]);

/* Un état réaliste (données fictives) pour les tests d’analyse et d’affichage. */
function sampleState() {
  const s = defaultState();
  s.profile = Object.assign(s.profile, { firstName: 'Camille', lastName: 'Martin', email: 'camille@exemple.fr', city: 'Lyon' });
  s.identifiers.push({ id: 'i1', type: 'nom', value: 'Camille Martin' }, { id: 'i2', type: 'email', value: 'camille@exemple.fr' },
    { id: 'i3', type: 'telephone', value: '06 12 34 56 78' }, { id: 'i4', type: 'pseudo', value: 'camille_m' });
  s.accounts.push({ id: 'a1', name: 'Google', category: 'email', login: 'i2', data: ['identite', 'email', 'localisation'], mfa: 'none', pwUnique: 'no', action: 'keep' },
    { id: 'a2', name: 'Instagram', category: 'social', login: 'i2', data: ['photos'], mfa: 'app', pwUnique: 'yes', action: 'keep' },
    { id: 'a3', name: 'Vieux forum', category: 'autre', data: ['email'], mfa: 'unknown', pwUnique: 'unknown', action: 'delete' });
  s.devices.push({ id: 'd1', name: 'Mon téléphone', type: 'smartphone', lock: 'weak', encrypted: 'yes', updates: 'no', location: 'shared' });
  s.persons.push({ id: 'p1', name: 'Alex', relation: 'ex', trust: 'low', access: ['localisation', 'code_tel'], accounts: ['a1'], devices: ['d1'], status: 'revoke' },
    { id: 'p2', name: 'Sam', relation: 'famille', trust: 'high', access: ['localisation'], accounts: [], devices: [], status: 'ok' });
  s.findings.push({ id: 'f1', title: 'Adresse sur un annuaire', url: 'https://exemple.fr/fiche', identifierId: 'i1', source: 'courtier', severity: 'high', status: 'open' });
  s.breaches.push({ id: 'b1', service: 'Exemple', date: '2024-03-01', identifierId: 'i2', exposed: ['email', 'mdp'], status: 'open' });
  s.requests.push({ id: 'r1', org: 'Annuaire X', kind: 'effacement', contact: 'dpo@exemple.fr', sentAt: '2026-01-10', status: 'sent', idents: ['i1', 'i2'] });
  s.brokers[CATALOG.brokers[0].id] = { status: 'found', checkedAt: '2026-01-01' };
  s.searches['i1:0'] = { status: 'found', checkedAt: '2026-01-01' };
  s.checklist[allItems()[0].id] = { done: true, at: '2026-01-01' };
  s.log.push({ at: '2026-01-01T10:00:00.000Z', msg: 'Test', kind: 'ok' });
  return s;
}

/* ---------- Fichier pays ---------- */

test('Le fichier pays contient tout ce que l’application utilise', () => {
  for (const k of ['code', 'nom', 'aide', 'courtiers', 'comptes', 'checklist', 'sites']) ok(PAYS[k], `PAYS.${k} manquant`);
  for (const k of ['nom', 'article', 'nomLong', 'plainte']) ok(PAYS.autorite[k], `PAYS.autorite.${k} manquant`);
  ok(isHttps(PAYS.autorite.plainte), 'lien de plainte invalide');
  for (const k of ['registresNom', 'camarades', 'presse', 'annuairesTel', 'signalementsTel', 'forums', 'forums2', 'annuairesAdresse', 'immobilier', 'domiciliation', 'registresEntreprise'])
    ok(Array.isArray(PAYS.sites[k]) && PAYS.sites[k].length, `PAYS.sites.${k} doit être une liste non vide`);
  ok(Array.isArray(PAYS.sites.journalOfficiel) && PAYS.sites.journalOfficiel.length === 2, 'PAYS.sites.journalOfficiel = [libellé, [sites]]');
});

/* ---------- Catalogue ---------- */

test('Courtiers : identifiants uniques et champs valides', () => {
  const ids = new Set();
  const regions = optIds(CATALOG.regions);
  for (const b of CATALOG.brokers) {
    ok(/^[\w-]+$/.test(b.id), `id invalide : ${b.id}`);
    ok(!ids.has(b.id), `id en double : ${b.id}`); ids.add(b.id);
    ok(b.name && b.kind && b.method, `${b.id} : nom, type ou méthode manquant`);
    ok(regions.includes(b.region), `${b.id} : région inconnue ${b.region}`);
    ok([1, 2, 3].includes(b.diff), `${b.id} : difficulté entre 1 et 3`);
    for (const k of ['search', 'optout']) ok(!b[k] || isHttps(b[k]), `${b.id} : lien ${k} doit être en https`);
    ok(!b.checked || /^\d{4}-\d{2}-\d{2}$/.test(b.checked), `${b.id} : date de contrôle au format AAAA-MM-JJ`);
  }
});

test('Checklist : identifiants uniques, priorités et liens valides', () => {
  const ids = new Set();
  for (const g of CATALOG.checklist) {
    ok(g.id && g.title && g.items.length, `groupe incomplet : ${g.id}`);
    for (const it of g.items) {
      ok(!ids.has(it.id), `élément en double : ${it.id}`); ids.add(it.id);
      ok([1, 2, 3].includes(it.prio), `${it.id} : priorité entre 1 et 3`);
      ok(it.t, `${it.id} : texte manquant`);
      ok(!it.l || isHttps(it.l), `${it.id} : lien en https`);
    }
  }
});

test('Services courants : catégories et données connues', () => {
  const cats = optIds(CATALOG.accountCats), data = optIds(CATALOG.dataCats);
  const names = new Set();
  for (const [name, cat, d] of CATALOG.accountPresets) {
    ok(!names.has(name), `service en double : ${name}`); names.add(name);
    ok(cats.includes(cat), `${name} : catégorie inconnue ${cat}`);
    for (const x of d) ok(data.includes(x), `${name} : donnée inconnue ${x}`);
  }
});

test('Recherches préparées : chaque type produit des requêtes complètes', () => {
  for (const t of optIds(CATALOG.idTypes)) {
    const gen = CATALOG.dorks[t] || CATALOG.dorks.autre;
    for (const d of gen('Camille Martin', { city: 'Lyon' })) {
      ok(d.label && d.q, `${t} : requête incomplète`);
      ok(!/undefined|null|\[object/.test(d.q + d.label), `${t} : « ${d.label} » contient une valeur manquante`);
    }
  }
});

test('Courriers : chaque type de demande a un modèle complet', () => {
  const ctx = { nom: 'Camille Martin', adresse: '1 rue X', email: 'c@e.fr', organisme: 'Org', identifiants: '- Camille Martin', details: 'URL', dateEnvoi: '1 janv. 2026', typeInitial: 'd’effacement', ville: 'Lyon', date: '1 févr. 2026' };
  for (const k of optIds(CATALOG.requestKinds)) {
    ok(CATALOG.letters[k], `pas de modèle pour ${k}`);
    const L = CATALOG.letters[k](ctx);
    ok(L.subject && L.body && !/undefined/.test(L.subject + L.body), `${k} : modèle incomplet`);
  }
});

test('Types d’accès : poids de 1 à 3', () => {
  for (const a of CATALOG.accessTypes) ok([1, 2, 3].includes(a[2]), `${a[0]} : poids invalide`);
});

/* ---------- Utilitaires ---------- */

test('Échappement HTML et liens sûrs', () => {
  eq(esc('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  eq(safeUrl('javascript:alert(1)'), '');
  eq(safeUrl('data:text/html,x'), '');
  eq(safeUrl(' https://exemple.fr/a '), 'https://exemple.fr/a');
  ok(!extLink('javascript:alert(1)', 'x'), 'un lien javascript: ne doit pas être affiché');
});

test('Dates : ajout de jours et écart', () => {
  eq(addDays('2026-01-31', 1), '2026-02-01');
  eq(daysUntil(addDays(todayISO(), 10)), 10);
});

/* ---------- Stockage et chiffrement ---------- */

test('Chargement : une sauvegarde piégée est nettoyée', () => {
  const evil = JSON.parse('{"__proto__": {"polluted": true}, "settings": {"engine": "evil", "autolockMin": "0", "showJourney": "oui"},'
    + '"profile": {"firstName": 42, "email": "a@b.c"}, "identifiers": [null, "x", {"id": "\\"><img>", "type": "nom", "value": 123}, {"id": "ok-1", "value": "v", "nested": {"a": 1}, "tags": ["a", 2]}, {"id": "ok-1", "value": "dup"}],'
    + '"brokers": {"__proto__": {"status": "found"}, "pimeyes": {"status": "found", "deep": {"a": 1}}, "bad key!": {}}, "log": [{"msg": "m", "kind": "bad kind", "at": 5}, {"msg": 1}], "lastBackupAt": "nope"}');
  const s = migrate(evil);
  ok(({}).polluted === undefined, 'pollution du prototype');
  ok(Object.getPrototypeOf(s) === Object.prototype, 'prototype de l’état modifié');
  eq(s.settings.engine, 'google'); eq(s.settings.autolockMin, 15); eq(s.settings.showJourney, true);
  eq(s.profile.firstName, ''); eq(s.profile.email, 'a@b.c');
  eq(s.identifiers.length, 3, 'éléments non-objets retirés');
  eq(s.identifiers[0].value, '123', 'nombres convertis en texte');
  ok(/^[\w-]+$/.test(s.identifiers[0].id), 'identifiant dangereux remplacé');
  ok(!('nested' in s.identifiers[1]), 'objets imbriqués retirés');
  eq(s.identifiers[1].tags, ['a']);
  ok(s.identifiers[2].id !== 'ok-1', 'identifiant en double remplacé');
  eq(Object.keys(s.brokers), ['pimeyes']); eq(s.brokers.pimeyes, { status: 'found' });
  eq(s.log.length, 1); eq(s.log[0].kind, 'info');
  eq(s.lastBackupAt, null);
});

test('Chargement : une sauvegarde normale est conservée telle quelle', () => {
  const s = sampleState();
  eq(migrate(JSON.parse(JSON.stringify(s))), s);
});

test('Chiffrement : aller-retour, mauvais mot de passe refusé', async () => {
  const data = sampleState();
  const env = await Vault.envelope('mot-de-passe-test', data);
  ok(env.enc && env.salt && env.iv && env.ct, 'enveloppe incomplète');
  ok(!JSON.stringify(env).includes('Camille'), 'données en clair dans l’enveloppe');
  eq((await Vault.open('mot-de-passe-test', env)).data, data);
  let refused = false;
  try { await Vault.open('mauvais', env); } catch (e) { refused = true; }
  ok(refused, 'un mauvais mot de passe doit être refusé');
  const env2 = await Vault.envelope('mot-de-passe-test', data);
  ok(env2.iv !== env.iv && env2.salt !== env.salt, 'sel et IV doivent changer à chaque chiffrement');
});

test('Chiffrement : un nombre d’itérations absurde est borné', async () => {
  const env = await Vault.envelope('x', { a: 1 });
  const t = Date.now();
  try { await Vault.open('x', Object.assign({}, env, { iter: 1e12 })); } catch (e) { /* échec attendu */ }
  ok(Date.now() - t < 15000, 'l’ouverture ne doit pas bloquer');
});

/* ---------- Import depuis un gestionnaire de mots de passe ---------- */

test('CSV : guillemets, retours à la ligne, point-virgule', () => {
  eq(parseCSV('a,b\n"x, y","l1\nl2"\n'), [['a', 'b'], ['x, y', 'l1\nl2']]);
  eq(parseCSV('﻿a;b\r\n1;"2""3"\r\n'), [['a', 'b'], ['1', '2"3']]);
});

test('Domaines : sous-domaines et suffixes à deux niveaux', () => {
  eq(baseDomain('accounts.google.com'), 'google.com');
  eq(baseDomain('cfspart.impots.gouv.fr'), 'impots.gouv.fr');
  eq(baseDomain('www.bbc.co.uk'), 'bbc.co.uk');
});

test('Import : réutilisation, 2FA, fusion, notes ignorées, aucun mot de passe renvoyé', () => {
  const csv = 'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n'
    + ',,login,Gmail,,,0,https://mail.google.com,c@e.fr,Secret!1,\n'
    + ',,login,Google,,,0,https://accounts.google.com,c@e.fr,Autre!2,otpauth://totp/x\n'
    + ',,login,Leboncoin,,,0,https://www.leboncoin.fr,c@e.fr,Secret!1,\n'
    + ',,login,www.monsite.fr,,,0,https://www.monsite.fr/login,pseudo42,Unique!3,\n'
    + ',,note,Note perso,texte secret,,0,,,,\n';
  const r = analyzePasswordExport(csv);
  ok(!r.error, r.error);
  const by = Object.fromEntries(r.sites.map(x => [x.name, x]));
  eq(Object.keys(by).sort(), ['Google', 'Leboncoin', 'monsite.fr']);
  eq(by.Google.pwUnique, 'no'); ok(by.Google.otp, '2FA détectée');
  eq(by.Leboncoin.pwUnique, 'no'); eq(by['monsite.fr'].pwUnique, 'yes');
  const out = JSON.stringify(r);
  for (const pw of ['Secret!1', 'Autre!2', 'Unique!3', 'texte secret']) ok(!out.includes(pw), `« ${pw} » ne doit pas sortir de l’analyse`);
  ok(analyzePasswordExport('a,b\n1,2\n').error, 'un CSV sans colonne url ni name doit être refusé');
});

/* ---------- Analyse ---------- */

test('Indice : entre 0 et 100, et baisse quand on agit', () => {
  const s = sampleState();
  const a = Analysis.score(s);
  ok(a.total >= 0 && a.total <= 100, 'indice hors bornes');
  for (const it of allItems()) s.checklist[it.id] = { done: true };
  s.persons[0].status = 'revoked'; s.breaches[0].status = 'resolved';
  ok(Analysis.score(s).total < a.total, 'l’indice doit baisser');
  eq(Analysis.score(defaultState()).parts.length, 7);
});

test('Parcours guidé : 8 étapes, la première manquante est proposée', () => {
  const j = Analysis.journey(defaultState(), false);
  eq(j.steps.length, 8); eq(j.done, 0); eq(j.next.id, 'coffre');
  const j2 = Analysis.journey(sampleState(), true);
  ok(j2.steps.find(x => x.id === 'coffre').done && j2.steps.find(x => x.id === 'ids').done, 'étapes faites reconnues');
  for (const st of j2.steps) ok(st.short && st.title && st.why && st.view && st.info !== undefined, `étape ${st.id} incomplète`);
});

test('Meilleures actions : au plus 3, triées, et elles font vraiment baisser l’indice', () => {
  const s = sampleState();
  const before = JSON.stringify(s);
  const best = Analysis.bestActions(s, 3);
  ok(best.length > 0 && best.length <= 3, 'entre 1 et 3 actions');
  for (let i = 1; i < best.length; i++) ok(best[i - 1].gain >= best[i].gain, 'tri par gain décroissant');
  for (const b of best) ok(b.gain >= 1 && b.title && b.view, 'action incomplète');
  eq(JSON.stringify(s), before, 'la simulation ne doit pas modifier l’état');
});

test('Rappel de sauvegarde : jamais, récente, ancienne', () => {
  const s = sampleState();
  const backup = () => (Analysis.tasks(s).find(t => t.key === 'backup') || {}).title || '';
  ok(/première sauvegarde/.test(backup()), 'rappel si jamais sauvegardé');
  s.lastBackupAt = addDays(todayISO(), -10); eq(backup(), '', 'pas de rappel si récente');
  s.lastBackupAt = addDays(todayISO(), -40); ok(/40 jours/.test(backup()), 'rappel au-delà de 30 jours');
  eq((Analysis.tasks(defaultState()).find(t => t.key === 'backup') || null), null, 'pas de rappel sans données');
});

test('Rappels agenda (.ics) : format et échappement', () => {
  const s = sampleState();
  s.requests[0].org = 'Org, avec; virgule';
  const { text, count } = Analysis.ics(s);
  ok(text.startsWith('BEGIN:VCALENDAR') && text.trim().endsWith('END:VCALENDAR'), 'calendrier mal formé');
  ok(count > 0, 'au moins un rappel daté');
  ok(text.includes('Org\\, avec\\; virgule'), 'virgules et points-virgules échappés');
});

test('Carte des accès : chaque lien relie deux éléments existants', () => {
  const filters = Object.fromEntries(['identifiers', 'accounts', 'devices', 'persons', 'brokers', 'findings', 'breaches'].map(k => [k, true]));
  const g = Analysis.graph(sampleState(), filters);
  const ids = new Set(g.nodes.map(n => n.id));
  ok(g.nodes.length > 5, 'graphe trop petit');
  for (const l of g.links) ok(ids.has(l.source) && ids.has(l.target), `lien orphelin ${l.source} → ${l.target}`);
});

/* ---------- Écrans ---------- */

test('Tous les écrans du menu s’affichent sans erreur, vides ou remplis', () => {
  for (const state of [defaultState(), sampleState()]) {
    Store.state = state; Store.status = 'ready'; Store.encrypted = false; Store.ui = {};
    for (const [id, v] of Object.entries(Views)) {
      const html = v.render(state);
      ok(typeof html === 'string' && html.length > 100, `écran ${id} vide`);
      ok(!/undefined|\[object Object\]|NaN/.test(html.replace(/<[^>]*>/g, ' ')), `écran ${id} : valeur manquante affichée`);
    }
  }
  const navIds = NAV.filter(n => n.id).map(n => n.id);
  eq(Object.keys(Views).sort(), navIds.slice().sort(), 'chaque entrée du menu a son écran, et inversement');
});

test('Les données saisies sont échappées à l’affichage', () => {
  const s = sampleState();
  s.persons[0].name = '<img src=x onerror=alert(1)>';
  s.accounts[0].name = '"><script>alert(1)</script>';
  Store.state = s; Store.status = 'ready'; Store.ui = {};
  for (const id of ['personnes', 'comptes', 'dashboard', 'rapport']) {
    const html = Views[id].render(s);
    ok(!html.includes('<img src=x') && !html.includes('<script>alert'), `écran ${id} : donnée non échappée`);
  }
});

/* ---------- Cohérence des fichiers (Node uniquement) ---------- */

if (typeof TEST_FILES !== 'undefined') {
  test('La page de tests charge les mêmes scripts, dans le même ordre, que l’application', () => {
    const app = [...TEST_FILES['index.html'].matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
    const page = [...TEST_FILES['tests/index.html'].matchAll(/<script src="\.\.\/([^"?]+)/g)].map(m => m[1]);
    eq(page, app);
  });
  test('Version installable : le service worker garde tous les fichiers et suit la version d’index.html', () => {
    const sw = TEST_FILES['sw.js'], html = TEST_FILES['index.html'];
    for (const src of [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1])) ok(sw.includes(`'./${src}'`), `${src} absent de sw.js`);
    const files = [...sw.matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
    for (const f of files) ok(FILE_EXISTS(f), `sw.js cite un fichier absent : ${f}`);
    const versions = new Set([...html.matchAll(/\?v=(\d+)"/g)].map(m => m[1]));
    eq(versions.size, 1, 'toutes les ressources d’index.html doivent avoir le même ?v=');
    eq(sw.match(/const VERSION = '(\d+)'/)[1], [...versions][0], 'VERSION de sw.js ≠ ?v= d’index.html');
  });
  test('Version installable : manifeste valide et icônes présentes', () => {
    const m = JSON.parse(TEST_FILES['manifest.webmanifest']);
    ok(m.name && m.short_name && m.start_url && m.display === 'standalone', 'champs du manifeste');
    ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512') && m.icons.some(i => i.purpose === 'maskable'), 'icônes 192, 512 et maskable');
    for (const i of m.icons) ok(FILE_EXISTS(i.src), `icône absente : ${i.src}`);
    ok(/manifest-src 'self'/.test(TEST_FILES['index.html']) && /worker-src 'self'/.test(TEST_FILES['index.html']), 'politique de sécurité : manifest-src et worker-src');
  });
}

if (typeof TEST_FILES !== 'undefined' && TEST_FILES['js/compat.js']) {
  test('Navigateurs anciens : compat.js reste en JavaScript ancien et affiche un message', () => {
    const src = TEST_FILES['js/compat.js'].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/'[^'\n]*'/g, "''");
    ok(!/=>|\bconst\b|\blet\b|`|\bclass\b|\.\.\./.test(src), 'compat.js doit rester en ES5 (pas de =>, const, let, gabarits, classes)');
    const run = (globals, started) => {
      let onload = null;
      const app = { innerHTML: '' };
      RUN_ISOLATED(TEST_FILES['js/compat.js'], Object.assign({
        addEventListener: (ev, fn) => { if (ev === 'load') onload = fn; },
        setTimeout: fn => fn(),
        document: { getElementById: () => app, createElement: () => ({ noModule: false }) },
        OMBRE_STARTED: started,
      }, globals));
      onload();
      return app.innerHTML;
    };
    ok(/trop ancien/.test(run({}, false)), 'message « trop ancien » sans les fonctions nécessaires');
    const modern = { Promise, crypto: { subtle: {} }, TextEncoder, Object: { fromEntries: () => ({}) }, Array };
    ok(/n’a pas pu démarrer/.test(run(modern, false)), 'message d’erreur si l’application ne démarre pas');
    eq(run(modern, true), '', 'aucun message quand l’application a démarré');
  });
}

/* ---------- Mot de passe maître ---------- */

test('Solidité du mot de passe : les mots de passe courants sont refusés, les phrases acceptées', () => {
  for (const pw of ['azerty', 'Bonjour2024!', 'motdepasse123', 'camille1990']) ok(pwRejectReason(pw), `« ${pw} » devrait être refusé`);
  for (const pw of ['cheval correct agrafe batterie', 'Tr0ub4dor&3', 'test-ombre-789']) eq(pwRejectReason(pw), '', `« ${pw} » devrait être accepté`);
  ok(pwStrength('cheval correct agrafe batterie').score === 4, 'une phrase de quatre mots est très forte');
});

test('Coffre : 600 000 itérations, et un ancien coffre (310 000) est renforcé à l’ouverture', async () => {
  eq(PBKDF2_ITER, 600000);
  eq((await Vault.envelope('x', { a: 1 })).iter, 600000, 'nouvelle enveloppe');
  const data = sampleState();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await Vault.deriveKey('ancien-mot-de-passe', salt, 310000);
  const { iv, ct } = await Vault.encrypt(key, data);
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ enc: true, v: 1, salt: b64.enc(salt), iter: 310000, iv, ct }));
  Store.state = null; Store.key = null; Store.encrypted = false; Store.envelope = null;
  Store.init();
  eq(Store.status, 'locked');
  ok(await Store.unlock('ancien-mot-de-passe'), 'ouverture avec l’ancien réglage');
  await Store.saveNow();
  const env = JSON.parse(localStorage.getItem(STORAGE_KEY));
  eq(env.iter, 600000, 'le coffre doit être renforcé');
  eq((await Vault.open('ancien-mot-de-passe', env)).data.identifiers, data.identifiers, 'les données sont conservées');
  localStorage.removeItem(STORAGE_KEY);
  Store.state = null; Store.key = null; Store.encrypted = false; Store.envelope = null; Store.status = 'new';
});

test('Coffre : une modification est enregistrée tout de suite, et une rafale ne fait qu’un enregistrement', async () => {
  Store.wipe();
  const PW = 'phrase-de-test-ombre';
  Store.state = sampleState(); Store.demo = false; Store.encrypted = true; Store.status = 'ready';
  Store.salt = crypto.getRandomValues(new Uint8Array(16)); Store.iter = 1000;
  Store.key = await Vault.deriveKey(PW, Store.salt, 1000);
  const before = Store.state.identifiers.length, write = Store.writeRaw;
  let writes = 0;
  Store.writeRaw = function (s) { writes++; return write.call(this, s); };
  try {
    for (let i = 0; i < 20; i++) Store.upsert('identifiers', { type: 'pseudo', value: 'rafale-' + i }, 'rafale');
    await Store._chain; // aucune minuterie : l’enregistrement est déjà lancé
    const env = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    ok(env && env.enc && !localStorage.getItem(STORAGE_KEY).includes('rafale'), 'enregistré et chiffré sans attendre');
    eq((await Vault.decrypt(Store.key, b64.dec(env.iv), b64.dec(env.ct))).identifiers.length, before + 20, 'les 20 ajouts sont dans le coffre');
    eq(writes, 1, '20 modifications d’affilée : un seul enregistrement');
  } finally {
    Store.writeRaw = write;
    Store.wipe();
  }
});

/* Un deuxième onglet : mêmes fonctions, même stockage, mémoire séparée. */
const otherTab = () => { const t = Object.assign({}, Store, { ui: {}, _chain: Promise.resolve(), _queued: false, onExternal: null }); t.init(); return t; };
const values = t => t.state.identifiers.map(x => x.value).sort();
const addId = (t, value) => t.upsert('identifiers', { type: 'pseudo', value }, value);

test('Deux onglets : un onglet ancien ne réécrit rien s’il n’a rien changé, et chacun garde les ajouts de l’autre', async () => {
  for (const pw of ['phrase-de-test-ombre', '']) {
    Store.wipe();
    await Store.start(pw);
    addId(Store, 'commun'); await Store._chain;
    const B = otherTab();
    if (pw) ok(await B.unlock(pw), 'deuxième onglet déverrouillé');
    addId(Store, 'ajout A'); await Store._chain;
    const raw = localStorage.getItem(STORAGE_KEY);
    await B.saveNow(); // onglet B masqué ou fermé
    eq(localStorage.getItem(STORAGE_KEY), raw, 'B n’a rien changé : il ne doit rien écrire');
    eq(values(B), ['ajout A', 'commun'], 'B a repris l’ajout de A');
    // Les deux modifient en même temps, sans s’être vus
    addId(Store, 'A2'); addId(B, 'B2');
    const common = B.state.identifiers.find(x => x.value === 'commun');
    B.upsert('identifiers', Object.assign({}, common, { note: 'note de B' }));
    await Promise.all([Store._chain, B._chain]); await Store.sync(); await B.sync();
    eq(values(Store), ['A2', 'B2', 'ajout A', 'commun'], 'A a tout');
    eq(values(B), values(Store), 'B a tout');
    eq(Store.state.identifiers.find(x => x.value === 'commun').note, 'note de B', 'la modification de B est gardée');
    Store.remove('identifiers', common.id, 'commun'); await Store._chain; await B.saveNow();
    ok(!values(B).includes('commun'), 'une suppression est suivie, elle ne revient pas');
    const C = otherTab(); if (pw) await C.unlock(pw);
    eq(values(C), ['A2', 'B2', 'ajout A'], 'contenu réel du coffre');
    const ats = C.state.log.map(e => e.at); eq(ats, ats.slice().sort().reverse(), 'journal dans l’ordre');
  }
  Store.wipe();
});

test('Deux onglets : un onglet resté verrouillé ouvre la version à jour', async () => {
  Store.wipe();
  await Store.start('phrase-de-test-ombre');
  const B = otherTab(); // verrouillé, avec l’ancienne version en mémoire
  addId(Store, 'ajout A'); await Store._chain;
  ok(await B.unlock('phrase-de-test-ombre'));
  eq(values(B), ['ajout A']);
  Store.wipe();
});

test('Deux onglets : mot de passe changé, retiré ou données effacées dans l’autre onglet', async () => {
  Store.wipe();
  await Store.start('phrase-de-test-ombre');
  const B = otherTab(); await B.unlock('phrase-de-test-ombre');
  const told = []; B.onExternal = (kind, unsaved) => told.push(kind + (unsaved ? ' non enregistré' : ''));
  addId(Store, 'secret A'); await Store.setPassword('nouvelle-phrase-ombre');
  addId(B, 'perdu'); await B._chain;
  eq(B.status, 'locked', 'sans la nouvelle clé, B se verrouille');
  eq([B.state, B.key, B._saved, B._savedKey], [null, null, null, null], 'plus rien de lisible en mémoire');
  ok(!(await B.unlock('phrase-de-test-ombre')), 'l’ancien mot de passe ne marche plus');
  ok(await B.unlock('nouvelle-phrase-ombre'), 'le nouveau marche');
  eq(values(B), ['secret A'], 'les données de A sont intactes');
  // B change le mot de passe alors que A vient d’ajouter une fiche : les deux sont gardés
  addId(Store, 'pendant'); await Store._chain;
  await B.setPassword('troisieme-phrase-ombre');
  const C = otherTab(); ok(await C.unlock('troisieme-phrase-ombre')); eq(values(C), ['pendant', 'secret A']);
  // Chiffrement retiré dans C : B suit
  await C.removePassword(); await B.sync();
  eq([B.status, B.encrypted, B.key], ['ready', false, null]);
  // Tout effacé dans C : B ne réécrit rien, même avec une modification en cours
  C.wipe(); addId(B, 'fantôme'); await B.saveNow();
  eq(localStorage.getItem(STORAGE_KEY), null, 'les données effacées ne reviennent pas');
  eq([B.status, B.state], ['new', null]);
  eq(told, ['locked non enregistré', 'data non enregistré', 'data', 'new']);
  Store.wipe();
});

test('Coffre : effacer pendant un enregistrement, et stockage plein', async () => {
  Store.wipe();
  await Store.start('phrase-de-test-ombre');
  addId(Store, 'en cours'); await Promise.resolve(); Store.wipe(); await Store._chain;
  eq(localStorage.getItem(STORAGE_KEY), null, 'l’enregistrement en cours ne recrée pas le coffre');
  await Store.start('phrase-de-test-ombre');
  const write = Store.writeRaw;
  Store.writeRaw = function () { this.storageOk = false; return false; };
  try { addId(Store, 'non écrit'); await Store.lock(); } finally { Store.writeRaw = write; }
  ok(await Store.unlock('phrase-de-test-ombre'));
  eq(values(Store), ['non écrit'], 'verrouiller ne perd pas ce qui n’a pas pu être écrit');
  await Store.saveNow();
  const B = otherTab(); await B.unlock('phrase-de-test-ombre'); eq(values(B), ['non écrit'], 'écrit dès que c’est possible');
  Store.wipe();
});

/* ---------- Mode démo ---------- */

test('Démo : données fictives cohérentes et sans adresse réelle', () => {
  const s = demoState();
  eq(migrate(JSON.parse(JSON.stringify(s))), s, 'la démo passe le nettoyage sans perte');
  const ids = coll => new Set(s[coll].map(x => x.id));
  const I = ids('identifiers'), A = ids('accounts'), D = ids('devices');
  for (const a of s.accounts) ok(!a.login || I.has(a.login), `compte ${a.name} : identifiant inconnu`);
  for (const p of s.persons) { for (const x of p.accounts) ok(A.has(x), `${p.name} : compte inconnu`); for (const x of p.devices) ok(D.has(x), `${p.name} : appareil inconnu`); }
  for (const f of s.findings) ok(I.has(f.identifierId), `trouvaille ${f.id} : identifiant inconnu`);
  const brokers = new Set(CATALOG.brokers.map(b => b.id));
  for (const id of Object.keys(s.brokers)) ok(brokers.has(id), `courtier inconnu : ${id}`);
  const items = new Set(allItems().map(i => i.id));
  for (const id of Object.keys(s.checklist)) ok(items.has(id), `réglage inconnu : ${id}`);
  const json = JSON.stringify(s);
  for (const m of json.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || []) ok(/@example\.(com|org|net)$/.test(m), `adresse non fictive : ${m}`);
  for (const u of json.match(/https?:\/\/[^"\s]+/g) || []) ok(/^https:\/\/([\w-]+\.)*example\.(com|org|net)(\/|$)/.test(u), `lien non fictif : ${u}`);
});

test('Démo : rien n’est jamais écrit dans le stockage', async () => {
  localStorage.removeItem(STORAGE_KEY);
  Store.startDemo();
  Store.log('test', 'ok');
  await Store.saveNow();
  eq(localStorage.getItem(STORAGE_KEY), null, 'la démo ne doit rien enregistrer');
  for (const [id, v] of Object.entries(Views)) {
    const html = v.render(Store.state);
    ok(!/undefined|\[object Object\]|NaN/.test(html.replace(/<[^>]*>/g, ' ')), `écran ${id} en démo : valeur manquante`);
  }
  ok(Analysis.score(Store.state).total > 0 && Analysis.bestActions(Store.state, 3).length === 3, 'indice et actions en démo');
  Store.demo = false; Store.state = null; Store.status = 'new';
});

/* ---------- Historique de l’indice ---------- */

test('Historique : une valeur par jour, mise à jour le jour même, données invalides retirées', () => {
  const s = defaultState();
  ok(Analysis.recordHistory(s, 60), 'premier enregistrement');
  ok(!Analysis.recordHistory(s, 60), 'même valeur le même jour : rien ne change');
  ok(Analysis.recordHistory(s, 55), 'nouvelle valeur le même jour');
  eq(s.history, [{ d: todayISO(), v: 55 }]);
  const m = migrate({ history: [{ d: '2026-01-02', v: 40 }, { d: '2026-01-01', v: 50 }, { d: '2026-01-01', v: 99 }, { d: 'x', v: 1 }, { d: '2026-01-03', v: 140 }, { d: '2026-01-04', v: '3' }, null] });
  eq(m.history, [{ d: '2026-01-01', v: 50 }, { d: '2026-01-02', v: 40 }]);
});

/* ---------- Nettoyeur de photos ---------- */

/* Fabrique un bloc TIFF (EXIF) en petit-boutiste : [IFD0, IFD Exif, IFD GPS]. */
function tiffLE(groups) {
  const size = es => 2 + es.length * 12 + 4 + es.reduce((t, e) => t + (e.data.length > 4 ? e.data.length + (e.data.length % 2) : 0), 0);
  const offs = [];
  let o = 8;
  for (const g of groups) { offs.push(o); o += size(g); }
  const le32 = v => new Uint8Array([v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]);
  for (const e of groups[0]) { if (e.tag === 0x8769) e.data = le32(offs[1]); if (e.tag === 0x8825) e.data = le32(offs[2]); }
  const out = new Uint8Array(o), dv = new DataView(out.buffer);
  out.set([0x49, 0x49, 0x2A, 0, 8, 0, 0, 0]);
  groups.forEach((g, gi) => {
    let p = offs[gi], data = p + 2 + g.length * 12 + 4;
    dv.setUint16(p, g.length, true); p += 2;
    for (const e of g) {
      dv.setUint16(p, e.tag, true); dv.setUint16(p + 2, e.type, true); dv.setUint32(p + 4, e.count, true);
      if (e.data.length <= 4) out.set(e.data, p + 8);
      else { dv.setUint32(p + 8, data, true); out.set(e.data, data); data += e.data.length + (e.data.length % 2); }
      p += 12;
    }
  });
  return out;
}
const tAscii = (tag, s) => { const d = new TextEncoder().encode(s + '\0'); return { tag, type: 2, count: d.length, data: d }; };
const tRat = (tag, pairs) => { const d = new Uint8Array(pairs.length * 8), v = new DataView(d.buffer); pairs.forEach(([n, q], i) => { v.setUint32(i * 8, n, true); v.setUint32(i * 8 + 4, q, true); }); return { tag, type: 5, count: pairs.length, data: d }; };
const tPtr = tag => ({ tag, type: 4, count: 1, data: new Uint8Array(4) });
function exifJpeg() {
  const tiff = tiffLE([
    [tAscii(0x010F, 'Exemple'), tAscii(0x0110, 'Téléphone 1'), tPtr(0x8769), tPtr(0x8825)],
    [tAscii(0x9003, '2026:01:02 10:11:12'), tAscii(0xA431, 'SN-123456')],
    [tAscii(1, 'N'), tRat(2, [[48, 1], [51, 1], [29600, 1000]]), tAscii(3, 'E'), tRat(4, [[2, 1], [17, 1], [40200, 1000]])],
  ]);
  const len = 2 + 6 + tiff.length;
  return new Uint8Array([0xFF, 0xD8, 0xFF, 0xE1, len >> 8, len & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xFF, 0xD9]);
}

test('Photos : position GPS, appareil, date et numéro de série lus dans un JPEG', () => {
  const m = readPhotoMeta(exifJpeg());
  eq(m.format, 'JPEG');
  ok(m.gps && Math.abs(m.gps.lat - 48.858222) < 1e-5 && Math.abs(m.gps.lon - 2.2945) < 1e-5, 'position GPS : ' + JSON.stringify(m.gps));
  const get = l => (m.fields.find(f => f.label === l) || {}).value;
  eq(get('Marque de l’appareil'), 'Exemple'); eq(get('Modèle de l’appareil'), 'Téléphone 1');
  eq(get('Date de prise de vue'), '2026-01-02 10:11:12'); eq(get('Numéro de série de l’appareil'), 'SN-123456');
});

test('Photos : textes PNG, HEIC reconnu, fichier sans métadonnée', () => {
  const enc = s => [...new TextEncoder().encode(s)];
  const chunk = (type, data) => { const n = data.length; return [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255, ...enc(type), ...data, 0, 0, 0, 0]; };
  const png = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, ...chunk('IHDR', new Array(13).fill(0)), ...chunk('tEXt', enc('Author\0Camille Martin')), ...chunk('IEND', [])]);
  const p = readPhotoMeta(png);
  eq(p.format, 'PNG'); ok(p.fields.some(f => f.value === 'Camille Martin'), 'texte PNG lu');
  const heic = new Uint8Array([0, 0, 0, 24, ...enc('ftypheic'), 0, 0, 0, 0, ...enc('mif1heic')]);
  const h = readPhotoMeta(heic);
  eq(h.format, 'HEIC'); ok(h.opaque, 'HEIC signalé comme non lisible ici');
  const bare = readPhotoMeta(new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9]));
  ok(!bare.gps && !bare.fields.length && !bare.extras.length, 'JPEG sans métadonnée');
});

test('Photos : un fichier abîmé ou piégé ne fait jamais planter la lecture', () => {
  const base = exifJpeg();
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 300; i++) {
    const b = base.slice(0, 4 + Math.floor(rnd() * base.length));
    for (let k = 0; k < 6; k++) b[4 + Math.floor(rnd() * (b.length - 4))] = Math.floor(rnd() * 256);
    readPhotoMeta(b); // ne doit jamais lever d’exception
  }
  const random = new Uint8Array(4096).map(() => Math.floor(rnd() * 256));
  random[0] = 0xFF; random[1] = 0xD8;
  readPhotoMeta(random);
});

/* ---------- Alias et spam ---------- */

test('Alias : spams comptés par alias, tâche tant qu’aucune demande n’est faite', () => {
  const s = demoState();
  const st = Analysis.aliasStats(s)['demo-al2'];
  eq(st.count, 2); eq([...st.senders].sort(), ['Assurances Exemple', 'Promo Exemple SARL']);
  ok(st.first <= st.last, 'premier et dernier spam');
  const has = () => Analysis.tasks(s).some(t => t.key === 'spdemo-sp1');
  ok(has(), 'tâche « d’où vient ton adresse »');
  s.spam[0].requestId = 'demo-r1';
  ok(!has(), 'plus de tâche une fois la demande faite');
  for (const m of s.spam) ok(s.aliases.some(a => a.id === m.aliasId), 'spam relié à un alias existant');
});

test('Alias : le courrier cite seulement l’alias, ni l’adresse principale ni l’adresse postale', () => {
  Store.state = demoState(); Store.status = 'ready';
  const L = buildLetter({ org: 'Promo Exemple SARL', kind: 'origine', aliasId: 'demo-al2', idents: [], details: 'Message reçu', contact: '' }, 'origine');
  ok(L.text.includes('concours-zp@example.org'), 'l’alias est cité');
  ok(!L.text.includes('camille.martin@example.com'), 'adresse principale absente');
  ok(!L.text.includes('rue des Lilas'), 'adresse postale absente');
  ok(/source exacte/.test(L.text) && /21\.2/.test(L.text), 'demande de source et opposition à la prospection');
  const N = buildLetter({ org: 'X', kind: 'acces', idents: [], details: '', contact: '' }, 'acces');
  ok(N.text.includes('camille.martin@example.com'), 'sans alias, le courrier normal reste inchangé');
  Store.state = null; Store.status = 'new';
});

/* ---------- Nettoyeur de liens ---------- */

test('Liens : traceurs retirés, redirections déballées, liens utiles conservés', () => {
  const c = u => cleanLink(u).clean;
  eq(c('https://www.exemple.fr/article?id=42&utm_source=newsletter&fbclid=IwAR1'), 'https://www.exemple.fr/article?id=42');
  eq(c('https://www.google.com/url?q=https://site.example/page?utm_campaign=x&sa=D'), 'https://site.example/page');
  eq(c('https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2F%3Ffbclid%3Dabc&h=AT0'), 'https://example.com/');
  eq(c('https://nam12.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.org%2F&data=05'), 'https://example.org/');
  eq(c('https://youtu.be/abc?si=xyz'), 'https://youtu.be/abc');
  eq(c('https://www.youtube.com/watch?v=abc&feature=share'), 'https://www.youtube.com/watch?v=abc');
  eq(c('https://www.amazon.fr/dp/B0ABC/ref=sr_1_3?keywords=x&qid=1&th=1'), 'https://www.amazon.fr/dp/B0ABC?th=1');
  eq(c('https://example.com/?client=abc&page=2'), 'https://example.com/?client=abc&page=2', 'paramètre utile ailleurs que sur Google');
  eq(c('https://example.com/page#:~:text=bonjour'), 'https://example.com/page');
  ok(cleanLink('https://bit.ly/3abc').note, 'lien raccourci signalé');
  ok(cleanLink('javascript:alert(1)').error, 'lien javascript refusé');
  eq(cleanTextLinks('Lis ça : https://example.com/a?utm_source=x, merci'), 'Lis ça : https://example.com/a, merci');
});

/* ---------- Analyseur d’e-mails ---------- */

const MAIL_PHISHING = ['Received: from vps1.example.com (vps1.example.com [198.51.100.7]) by mx.example.org; Tue, 24 Nov 2026 03:00:00 +0000',
  'Authentication-Results: mx.example.org; spf=fail smtp.mailfrom=x@banque.example; dkim=none; dmarc=fail header.from=banque.example',
  'From: "service@banque.example" <securite@banque-exemple.example>', 'Reply-To: support@autre.example', 'To: camille.martin@example.com',
  'Subject: =?UTF-8?Q?Urgent_=3A_compte_suspendu?=', 'Date: Tue, 24 Nov 2026 04:00:00 +0100', 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="zz"', '',
  '--zz', 'Content-Type: text/html; charset=iso-8859-1', 'Content-Transfer-Encoding: quoted-printable', '',
  '<p>V=E9rifiez votre identit=E9 :</p><a href=3D"http://192.0.2.10/login">https://www.banque.example/connexion</a>',
  '<img src=3D"https://track.example.net/open/abc" width=3D"1" height=3D"1">', '--zz',
  'Content-Type: application/octet-stream; name="facture.html"', 'Content-Disposition: attachment; filename="facture.html"', 'Content-Transfer-Encoding: base64', '', 'PGh0bWw+PC9odG1sPg==', '--zz--', ''].join('\r\n');

test('E-mails : hameçonnage, pixel espion, lien trompeur, pièce jointe dangereuse', () => {
  const r = analyzeEmail(MAIL_PHISHING);
  eq(r.level, 'bad'); eq(r.subject, 'Urgent : compte suspendu'); eq(r.from.email, 'securite@banque-exemple.example');
  eq(r.auth, { spf: 'fail', dkim: 'none', dmarc: 'fail' });
  eq(r.ips, ['198.51.100.7']); eq(r.pixels.length, 1); eq(r.attachments[0].name, 'facture.html');
  const txt = r.signals.map(s => s.text).join(' ');
  for (const w of ['DMARC', 'Nom affiché trompeur', 'mène ailleurs', 'adresse IP', 'Pièce jointe dangereuse', 'Les réponses partent']) ok(txt.includes(w), `signal attendu : ${w}`);
  ok(analyzeEmail('bonjour').error, 'texte sans en-têtes refusé');
});

/* ---------- ZIP ---------- */

test('ZIP : écriture puis lecture, noms accentués, fichier non compressé', async () => {
  const enc = new TextEncoder();
  const blob = await zipWrite([{ name: 'mimetype', data: enc.encode('application/test'), store: true }, { name: 'dossier/éàü.txt', data: enc.encode('contenu '.repeat(200)) }]);
  const z = await zipOpen(blob);
  eq(z.entries.map(e => [e.name, e.method]), [['mimetype', 0], ['dossier/éàü.txt', typeof CompressionStream === 'function' ? 8 : 0]]);
  eq(await zipText(z, z.entries[1]), 'contenu '.repeat(200));
  let refused = false;
  try { await zipOpen(new Blob([enc.encode('pas un zip')])); } catch (e) { refused = true; }
  ok(refused, 'fichier qui n’est pas un ZIP refusé');
});

/* ---------- Nettoyeur de documents ---------- */

async function fakeDocx() {
  const e = s => new TextEncoder().encode(s);
  return zipWrite([
    { name: '[Content_Types].xml', data: e('<?xml version="1.0"?><Types/>') },
    { name: '_rels/.rels', data: e('<Relationships/>') },
    { name: 'docProps/core.xml', data: e('<cp:coreProperties xmlns:cp="c" xmlns:dc="d"><dc:creator>Camille Martin</dc:creator><cp:lastModifiedBy>Camille M.</cp:lastModifiedBy><dc:title>Budget 2027</dc:title><cp:revision>12</cp:revision></cp:coreProperties>') },
    { name: 'docProps/app.xml', data: e('<Properties><Company>Entreprise Exemple</Company><Manager>Sam Dupont</Manager><TotalTime>340</TotalTime></Properties>') },
    { name: 'docProps/custom.xml', data: e('<Properties><property name="Client" fmtid="x" pid="2"><vt:lpwstr>Dossier confidentiel</vt:lpwstr></property></Properties>') },
    { name: 'word/document.xml', data: e('<w:document><w:body><w:p><w:ins w:id="1" w:author="Camille Martin" w:date="2026-01-01T10:00:00Z"><w:r><w:t>ajout</w:t></w:r></w:ins><w:del w:id="2" w:author="Sam Dupont"><w:r><w:delText>supprimé</w:delText></w:r></w:del></w:p></w:body></w:document>') },
    { name: 'word/comments.xml', data: e('<w:comments><w:comment w:id="0" w:author="Sam Dupont" w:initials="SD"><w:p/></w:comment></w:comments>') },
    { name: 'word/_rels/settings.xml.rels', data: e('<Relationships><Relationship Id="r1" Type="attachedTemplate" Target="file:///C:\\Users\\camille\\AppData\\Roaming\\Microsoft\\Templates\\Normal.dotm" TargetMode="External"/></Relationships>') },
    { name: 'word/media/image1.jpeg', data: exifJpeg() },
  ]);
}

test('Documents Word : auteur, entreprise, chemin, auteurs des modifications et photo GPS retirés', async () => {
  const r = await readDocMeta(await fakeDocx());
  eq(r.kind, 'docx');
  const v = l => (r.fields.find(f => f.label === l) || {}).value;
  eq(v('Auteur'), 'Camille Martin'); eq(v('Entreprise'), 'Entreprise Exemple'); eq(v('Responsable'), 'Sam Dupont'); eq(v('Propriété « Client »'), 'Dossier confidentiel');
  const f = r.findings.map(x => x.text).join(' ');
  for (const w of ['C:\\Users\\camille', 'Modifications suivies', '1 commentaire', 'Camille Martin', 'position GPS']) ok(f.includes(w), `trouvé : ${w}`);
  const clean = await cleanZipDoc(r);
  const a = await readDocMeta(clean);
  eq(a.fields.filter(x => x.level === 'bad'), [], 'plus d’auteur ni d’entreprise');
  eq(a.authors, ['Auteur']);
  ok(!a.findings.some(x => /Users|position GPS/.test(x.text)), 'plus de chemin ni de photo géolocalisée');
  ok(!a.fields.some(x => x.label.startsWith('Propriété')), 'propriétés personnalisées retirées');
});

test('Documents PDF : auteur, titre, XMP et annotations effacés sans changer la taille', () => {
  const pdf = ['%PDF-1.4', '1 0 obj << /Type /Catalog >> endobj', '2 0 obj << /Author (Camille \\(CM\\) Martin) /Title <FEFF004200750064006700650074> /Producer (Exemple PDF) >> endobj',
    '3 0 obj << /Type /Annot /Subtype /Text /T (Sam Dupont) /Contents (Note) >> endobj',
    '4 0 obj << /Type /Metadata >> stream', '<x:xmpmeta><rdf:RDF><rdf:Description xmp:CreatorTool="Outil Exemple"><dc:creator><rdf:Seq><rdf:li>Camille Martin</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta>', 'endstream endobj',
    'trailer << /Info 2 0 R >>', '%%EOF'].join('\n');
  const bytes = new TextEncoder().encode(pdf);
  const r = readPdf(bytes);
  const v = l => (r.fields.find(f => f.label === l) || {}).value;
  eq(v('Auteur'), 'Camille (CM) Martin'); eq(v('Titre'), 'Budget'); ok(r.authors.includes('Sam Dupont'), 'auteur d’annotation');
  const out = cleanPdfBytes(bytes);
  eq(out.length, bytes.length, 'même taille : la structure du PDF reste valide');
  const a = readPdf(out);
  eq(a.fields.filter(f => !/Créé|Modifié/.test(f.label)), [], 'plus rien après nettoyage');
  eq(a.authors, []);
  ok(!latin1Text(out).includes('Camille'), 'le nom n’apparaît plus nulle part');
});

test('Documents LibreOffice : métadonnées retirées, « mimetype » en premier et non compressé', async () => {
  const e = s => new TextEncoder().encode(s);
  const odt = await zipWrite([{ name: 'mimetype', data: e('application/vnd.oasis.opendocument.text'), store: true },
    { name: 'meta.xml', data: e('<office:meta><meta:initial-creator>Camille Martin</meta:initial-creator><dc:creator>Camille</dc:creator><meta:printed-by>Camille</meta:printed-by><meta:editing-duration>PT5H</meta:editing-duration></office:meta>') },
    { name: 'content.xml', data: e('<office:text><office:annotation><dc:creator>Sam Dupont</dc:creator></office:annotation></office:text>') }]);
  const r = await readDocMeta(odt);
  eq(r.kind, 'odt'); ok(r.fields.some(f => f.value === 'Camille Martin'), 'auteur lu');
  const z = await zipOpen(await cleanZipDoc(r));
  eq([z.entries[0].name, z.entries[0].method], ['mimetype', 0]);
  const a = await readDocMeta(z.blob);
  eq(a.fields.filter(f => f.level === 'bad'), []); eq(a.authors, ['Auteur']);
});

/* ---------- Import des archives ---------- */

async function fakeZip(name, files) {
  const enc = new TextEncoder();
  return new File([await zipWrite(Object.entries(files).map(([n, v]) => ({ name: n, data: enc.encode(typeof v === 'string' ? v : JSON.stringify(v)) })))], name);
}

test('Archives Facebook : sessions, applications, entreprises, annonceurs, intérêts (accents réparés)', async () => {
  const zip = await fakeZip('facebook-camille.zip', {
    "security_and_login_information/where_you're_logged_in.json": { active_sessions_v2: [{ created_timestamp: 1700000000, ip_address: '203.0.113.9', user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1', location: 'Lyon, France' }] },
    'security_and_login_information/logins_and_logouts.json': [{ timestamp: 1701000000, label_values: [{ label: 'Adresse IP', value: '198.51.100.2' }, { label: 'Agent utilisateur', value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0' }, { label: 'Ville', value: 'Paris' }] }],
    'apps_and_websites_off_of_facebook/apps_and_websites.json': { installed_apps_v2: [{ name: 'Jeu Exemple', added_timestamp: 1600000000 }] },
    'apps_and_websites_off_of_facebook/your_off-facebook_activity.json': { off_facebook_activity_v2: [{ name: 'Boutique Exemple', events: [{ id: 1, type: 'PURCHASE', timestamp: 1690000000 }, { id: 2, type: 'PAGE_VIEW', timestamp: 1690000100 }] }] },
    'ads_information/advertisers_using_your_activity_or_information.json': { custom_audiences_all_types_v2: [{ advertiser_name: 'Assurances Exemple' }] },
    'ads_information/ads_interests.json': { topics_v2: ['Randonn\u00c3\u00a9e', 'Cuisine'] },
    'autre/illisible.json': '{pas du json',
  });
  const R = await analyzeArchive([zip]);
  eq(R.source, 'Facebook');
  eq(R.sessions.map(s => s.ip).sort(), ['198.51.100.2', '203.0.113.9']);
  ok(R.sessions.some(s => /Safari sur iPhone/.test(s.device) && s.place === 'Lyon, France'), 'appareil et lieu décrits');
  eq(R.apps.map(a => a.name), ['Jeu Exemple']); eq(R.companies, [{ name: 'Boutique Exemple', events: 2 }]);
  eq(R.advertisers, ['Assurances Exemple']); eq(R.interests, ['Randonnée', 'Cuisine']);
  eq(R.skipped, 1, 'fichier illisible ignoré sans planter');
  const kept = cleanImport(Object.assign({ id: 'imp1' }, R));
  eq(kept.companies, R.companies); eq(migrate({ imports: [kept] }).imports[0].sessions.length, 2);
});

test('Archives Google, Instagram et Apple : accès, positions, activité, appareils', async () => {
  const g = await fakeZip('takeout-1.zip', {
    'Takeout/Access Log Activity/Activities - A list of Google services accessed by.csv': 'Gaia ID,Activity Timestamp,IP Address,Activity Country,Activity City,User Agent String,Product Name\n1,2026-01-02 10:00:00 UTC,192.0.2.33,FR,Nantes,"Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120",Gmail\n',
    'Takeout/Location History (Timeline)/Records.json': { locations: [{ latitudeE7: 470000000, longitudeE7: -15000000, timestamp: '2025-03-01T10:00:00Z' }, { latitudeE7: 470000001, longitudeE7: -15000001, timestamp: '2026-01-05T10:00:00Z' }] },
    'Takeout/My Activity/YouTube/MyActivity.json': [{ header: 'YouTube', title: 'Vidéo regardée' }, { header: 'YouTube', title: 'Recherche' }],
    'Takeout/Android Device Configuration Service/Device-1.json': { manufacturer: 'Exemple', model: 'Téléphone X', deviceName: 'Téléphone de Camille' },
  });
  const R = await analyzeArchive([g]);
  eq(R.source, 'Google'); eq(R.sessions[0].ip, '192.0.2.33'); ok(/Chrome sur Android/.test(R.sessions[0].device), 'appareil décrit');
  eq(R.location, { count: 2, first: '2025-03-01', last: '2026-01-05' }); eq(R.activity, [{ product: 'YouTube', count: 2 }]);
  ok(R.devices.some(d => d.name === 'Téléphone de Camille'), 'appareil Android trouvé');
  const ig = await fakeZip('instagram.zip', { 'security_and_login_information/login_and_account_creation/login_activity.json': { account_history_login_history: [{ title: '2026-01-01', string_map_data: { 'IP Address': { value: '203.0.113.50' }, 'User Agent': { value: 'Instagram 300.0 Android (34/14; Pixel 8)' }, Time: { timestamp: 1704103200 } } }] }, 'your_instagram_activity/likes/liked_posts.json': [] });
  const I = await analyzeArchive([ig]);
  eq(I.source, 'Instagram'); eq(I.sessions[0].ip, '203.0.113.50');
  const ap = await fakeZip('apple.zip', { 'Apple ID account and device information/Apple ID Device Information.csv': 'Device Name,Device Model,Serial Number\niPhone de Camille,iPhone15,2,XXXX\n' });
  const A = await analyzeArchive([ap]);
  eq(A.source, 'Apple'); ok(A.devices.some(d => d.name === 'iPhone de Camille'), 'appareil Apple trouvé');
});

/* ---------- Journal de preuves ---------- */

test('Preuves : pièces jointes vérifiées au chargement, rien dans le journal d’activité', () => {
  const ok1 = 'data:image/jpeg;base64,' + 'A'.repeat(40);
  const ev = cleanEvidence({ id: 'e1', date: '2026-01-02T21:40', kind: 'message', title: 'Test', files: [
    { id: 'f1', name: 'capture.jpg', type: 'image/jpeg', size: 10, sha256: 'a'.repeat(64), data: ok1 },
    { id: 'f2', name: 'piege.svg', data: 'data:image/svg+xml;base64,PHN2Zz4=', sha256: 'zz' },
    'pas un objet'] });
  eq(ev.files.length, 2); eq(ev.files[0].data, ok1); eq(ev.files[1].data, '', 'image SVG refusée'); eq(ev.files[1].sha256, '');
  Store.state = demoState(); Store.status = 'ready'; Store.demo = false;
  const n = Store.state.log.length;
  Store.upsert('evidence', { date: '2026-01-03T10:00', kind: 'menace', title: 'Menace <script>alert(1)</script>', description: 'x', persons: [], place: '', witnesses: '', files: [] });
  eq(Store.state.log.length, n, 'aucune trace dans le journal d’activité');
  const html = evidenceDossier(false);
  ok(!html.includes('<script>alert') && html.includes('&lt;script&gt;'), 'dossier échappé');
  ok(/default-src 'none'/.test(html), 'dossier sans script ni ressource extérieure');
  ok(!Views.rapport.render(Store.state).includes('Menace') && !Views.dashboard.render(Store.state).includes('Menace'), 'absent du rapport et du tableau de bord');
  Store.state = null; Store.status = 'new';
});

/* ---------- Fuites connues (Have I Been Pwned) ---------- */

test('Fuites connues : liste compactée et vérifiée, comptes reconnus par site ou par nom', () => {
  const list = hibpCompact([
    { Name: 'LinkedIn', Title: 'LinkedIn', Domain: 'linkedin.com', BreachDate: '2012-05-05', DataClasses: ['Email addresses', 'Passwords'], PwnCount: 164611595, IsVerified: true },
    { Name: 'Canva', Title: 'Canva', Domain: 'canva.com', BreachDate: '2019-05-24', DataClasses: ['Email addresses', 'Names'], PwnCount: 137272116 },
    { Name: 'Fausse', Title: 'Fausse', Domain: 'faux.example', IsFabricated: true }, { pas: 'une fuite' }, 'texte',
  ]);
  eq(list.map(b => b.n), ['LinkedIn', 'Canva'], 'fuites fabriquées et entrées invalides retirées');
  const s = demoState();
  s.accounts.push({ id: 'acc-canva', name: 'Canva', category: 'autre', url: 'https://www.canva.com/', data: [], mfa: 'unknown', pwUnique: 'unknown', action: 'keep' });
  s.accounts.push({ id: 'acc-old', name: 'LinkedIn', category: 'travail', action: 'deleted' });
  const m = knownBreachMatches(s, list);
  eq(m.map(x => `${x.account.name}:${x.breach.n}`).sort(), ['Canva:Canva', 'LinkedIn:LinkedIn']);
  ok(!m.some(x => x.account.id === 'acc-old'), 'compte déjà supprimé ignoré');
  s.breaches.push({ id: 'b9', service: 'Canva', status: 'open' });
  ok(knownBreachMatches(s, list).find(x => x.breach.n === 'Canva').noted, 'fuite déjà notée reconnue');
  eq(hibpLabel('Passwords'), 'Mots de passe');
});

/* ---------- Courtiers à la chaîne et suppression de comptes ---------- */

test('Courtiers à la chaîne : non vérifiés, réapparus et à revérifier, dans l’ordre', () => {
  const s = defaultState();
  const all = brokerQueue(s).length;
  ok(all >= 25, 'tous les courtiers non vérifiés sont dans la file');
  s.brokers.pagesblanches = { status: 'notfound', checkedAt: todayISO() };
  s.brokers.pimeyes = { status: 'removed', removedAt: addDays(todayISO(), -200) };
  s.brokers.spokeo = { status: 'removed', removedAt: addDays(todayISO(), -5) };
  const q = brokerQueue(s).map(b => b.id);
  ok(!q.includes('pagesblanches'), 'courtier vérifié retiré de la file');
  ok(q.includes('pimeyes') && !q.includes('spokeo'), 'revérification seulement quand elle est due');
  eq(q[0], CATALOG.brokers.find(b => q.includes(b.id)).id, 'ordre de la liste conservé');
});

test('Suppression de comptes : liens contrôlés, services du pays, repli sans lien', () => {
  for (const [name, d] of Object.entries(Object.assign({}, DELETION, PAYS.suppression))) {
    ok(isHttps(d.url) && d.steps && /^\d{4}-\d{2}-\d{2}$/.test(d.checked), `${name} : lien en https, étapes et date de contrôle`);
  }
  eq(deletionInfo({ name: 'Snapchat' }).url, 'https://accounts.snapchat.com/accounts/delete_account');
  ok(deletionInfo({ name: 'Ameli' }).noDelete, 'compte qui ne se supprime pas signalé');
  eq(deletionInfo({ name: 'Mon réseau', url: 'https://www.linkedin.com/in/x' }).url, DELETION.LinkedIn.url, 'reconnu par le site');
  eq(deletionInfo({ name: 'Service inconnu' }), null);
  Store.state = demoState(); Store.status = 'ready';
  ok(Views.comptes.render(Store.state).includes('Assistant de suppression'), 'assistant affiché pour les comptes à supprimer');
  Store.state = null; Store.status = 'new';
});

/* ---------- Recherche globale ---------- */

test('Recherche globale : écrans, données, sans accents ni majuscules', () => {
  const s = demoState();
  Store.state = s; Store.status = 'ready';
  const items = paletteItems(s);
  const top = q => paletteSearch(items, q).map(x => x.kind + ':' + x.label);
  ok(top('cour')[0].startsWith('Écran:Courtiers'), 'les écrans d’abord');
  ok(top('ALEX').includes('Personne:Alex'), 'personne trouvée en majuscules');
  ok(top('telephone').some(x => x.startsWith('Appareil:Mon téléphone')), 'accents ignorés');
  ok(top('desactive localisation').length > 0, 'plusieurs mots');
  eq(top('zzzzzz'), []);
  s.settings.hideEvidence = true;
  ok(!paletteItems(s).some(x => x.kind === 'Incident' || x.label === 'Journal de preuves'), 'journal de preuves masqué aussi dans la recherche');
  Store.state = null; Store.status = 'new';
});

/* ---------- Ce que ton numéro révèle ---------- */

test('Mon numéro : comptes, e-mails et fuites reliés, sans jamais mettre le numéro dans un lien', () => {
  const s = sampleState();
  const tel = s.identifiers.find(i => i.type === 'telephone');
  s.accounts.push({ id: 'a4', name: 'Messagerie', category: 'messagerie', login: tel.id, data: ['contacts'], mfa: 'app', pwUnique: 'yes', action: 'keep' },
    { id: 'a5', name: 'Boutique', category: 'ecommerce', login: 'i2', data: ['telephone'], mfa: 'app', pwUnique: 'yes', action: 'keep' },
    { id: 'a6', name: 'Supprimé', category: 'autre', login: tel.id, data: ['telephone'], action: 'deleted' });
  s.breaches.push({ id: 'b2', service: 'Opérateur', identifierId: '', exposed: ['telephone'], status: 'resolved' });
  const l = phoneLinks(s, tel);
  eq([l.login, l.know, l.breaches].map(x => x.map(y => y.name || y.service)), [['Messagerie'], ['Boutique'], ['Opérateur']]);
  eq(l.emails.map(i => i.value), ['camille@exemple.fr'], 'adresse reliée par un compte qui connaît le numéro');
  const prev = Store.state; Store.state = s;
  const html = Views.numero.render(s); Store.state = prev;
  ok(html.includes('Boutique') && html.includes('camille@exemple.fr') && !html.includes('Supprimé'), 'écran');
  const digits = tel.value.replace(/\D/g, '').slice(1);
  for (const m of html.match(/href="[^"]*"/g)) ok(!m.replace(/\D/g, '').includes(digits), 'numéro dans un lien : ' + m);
  ok(Views.numero.render(defaultState()).includes('add-phone'), 'sans numéro : propose d’en ajouter un');
});

test('Mon numéro : indice, tâches, rappel, suppression et sauvegarde', () => {
  for (const c of CATALOG.phoneChecks) ok(/^[a-z]+$/.test(c.id) && c.name && c.shows && c.hide && (!c.url || /^https:/.test(c.url)), `fiche ${c.id}`);
  eq(new Set(CATALOG.phoneChecks.map(c => c.id)).size, CATALOG.phoneChecks.length, 'identifiants uniques');
  const s = sampleState(), tel = s.identifiers.find(i => i.type === 'telephone'), n = CATALOG.phoneChecks.length;
  eq(Analysis.phoneProgress(s, s.identifiers[0]).total, 0, 'seulement les numéros');
  eq(Analysis.phoneProgress(s, tel), { total: n, done: 0, visible: 0, oldest: null });
  const raw = () => Analysis.score(s).raw, todo = raw();
  const all = (status, at) => { for (const c of CATALOG.phoneChecks) s.phoneChecks[`${tel.id}:${c.id}`] = { status, checkedAt: at }; };
  const tasks = () => Analysis.tasks(s).filter(t => t.view === 'numero');
  eq(tasks().map(t => t.title), [`Vérifier ce que révèle le ${tel.value}`]);
  all('visible', todayISO()); const visible = raw();
  eq(tasks().length, n, 'une tâche par service où il est visible');
  all('hidden', todayISO()); const hidden = raw();
  ok(hidden < todo && hidden < visible, 'cacher son numéro fait baisser l’indice');
  eq(tasks().length, 0, 'rien à faire juste après');
  all('hidden', addDays(todayISO(), -200));
  eq(tasks().map(t => t.due), [addDays(todayISO(), -20)], 'rappel au bout de 180 jours');
  s.phoneChecks[`${tel.id}:signal`] = { status: 'inconnu' };
  eq(Analysis.phoneProgress(s, tel).done, n - 1, 'un statut inconnu compte comme à vérifier');
  eq(Object.keys(migrate(JSON.parse(JSON.stringify(s))).phoneChecks).length, n, 'gardé dans une sauvegarde');
  eq(migrate({ identifiers: [] }).phoneChecks, {}, 'ancien coffre sans cette rubrique');
  const refresh = App.refresh; App.refresh = () => {};
  Store.state = s; Store.status = 'ready'; Store.demo = true;
  deleteWithUndo('identifiers', tel.id, 'numéro');
  eq(Object.keys(s.phoneChecks), [], 'résultats effacés avec le numéro');
  lastUndo.run();
  eq(Object.keys(s.phoneChecks).length, n, 'et rétablis avec lui');
  Store.demo = false; Store.state = null; Store.status = 'new'; App.refresh = refresh;
});

/* ---------- Plan d’urgence ---------- */

test('Plan d’urgence : étapes complètes, uniques, liens et numéros valides', () => {
  const ids = new Set(), views = Object.keys(Views), kinds = ['prio', 'sms', 'reused', 'recovery', 'phones', 'persons'];
  for (const id of Object.keys(PAYS.urgence.etapes)) ok(CATALOG.urgences.some(u => u.id === id), `étapes du pays pour une situation inconnue : ${id}`);
  for (const u of CATALOG.urgences) {
    const groups = urgenceSteps(u), steps = groups.flatMap(g => g.steps);
    eq(steps.length, u.steps.length + (PAYS.urgence.etapes[u.id] || []).length, `${u.id} : toutes les étapes ont un moment connu`);
    ok(groups[0].when === 'now' && u.name && u.hint && u.lead, `${u.id} : commence par « Tout de suite »`);
    ok(urgenceNumbers(u.id).length, `${u.id} : au moins un numéro utile`);
    for (const x of steps) {
      ok(!ids.has(x.id) && KEY_RE.test(x.id) && x.t && x.w, `étape ${x.id}`); ids.add(x.id);
      ok(!x.list || kinds.includes(x.list), `${x.id} : liste inconnue`);
      ok(!x.info || CATALOG.urgenceInfos.some(i => i[0] === x.info), `${x.id} : ligne de fiche inconnue`);
      for (const [, l] of x.links || []) ok(/^https:\/\//.test(l) || (l.startsWith('#/') && views.includes(l.slice(2))), `${x.id} : lien ${l}`);
    }
  }
  for (const n of PAYS.urgence.numeros) ok(n.url ? /^https:/.test(n.url) : n.tel === n.n.split(' ou ')[0].replace(/ /g, ''), `numéro ${n.n}`);
  for (const name of Object.keys(CATALOG.recuperation)) ok(CATALOG.accountPresets.some(p => p[0] === name), `récupération : ${name}`);
  eq(CATALOG.urgenceInfos.map(i => i[0]).sort(), Object.keys(defaultState().emergency).sort(), 'fiche et coffre');
});

test('Plan d’urgence : mes comptes dans le bon ordre, et la fiche imprimée reste discrète', () => {
  const s = sampleState(), prev = Store.state;
  s.accounts.push({ id: 'b1', name: 'Ma banque', category: 'banque', login: 'i2', data: ['bancaire'], mfa: 'sms', pwUnique: 'yes', action: 'keep' },
    { id: 'b2', name: 'Ancien', category: 'email', login: 'i2', data: [], mfa: 'sms', pwUnique: 'no', action: 'deleted' });
  eq(urgenceList(s, 'prio').slice(0, 2).map(x => [x.t, x.w]), [['Google', 'permet de reprendre 2 autres comptes'], ['Ma banque', '']], 'messagerie, puis banque');
  eq(urgenceList(s, 'sms').map(x => x.t), ['Ma banque'], 'un compte supprimé n’apparaît pas');
  eq(urgenceList(s, 'recovery').map(x => x.t), ['Google', 'Instagram'], 'pages de récupération de mes comptes');
  eq(urgenceList(defaultState(), 'recovery').length, Object.keys(CATALOG.recuperation).length, 'coffre vide : toutes');
  s.devices[0].serial = '490154203237518';
  s.emergency.banque = '<b>01 99 00 11 22</b>';
  const d = migrate(JSON.parse(JSON.stringify(Object.assign(s, { plans: { tel1: { done: true, at: '2026-12-14' }, harc1: { done: true, at: '2026-12-14' } } }))));
  eq([d.emergency.banque, d.devices[0].serial, Object.keys(d.plans)], ['<b>01 99 00 11 22</b>', '490154203237518', ['tel1', 'harc1']], 'gardé dans une sauvegarde');
  eq(migrate({ emergency: { banque: 5, autre: 'x' }, plans: 'x' }).emergency, defaultState().emergency, 'fiche piégée ignorée');
  Store.state = d;
  const sheet = urgenceSheet(d);
  ok(sheet.includes('490154203237518') && sheet.includes('&lt;b&gt;01 99 00') && !sheet.includes('<b>01'), 'IMEI et numéro sur la fiche, texte neutralisé');
  const secret = CATALOG.urgences.find(u => u.discret);
  const tasks = Analysis.tasks(d).map(t => t.title).join(' | ');
  ok(tasks.includes('Téléphone perdu ou volé') && !tasks.includes(secret.name), 'tâche pour le plan commencé, jamais pour le plan discret');
  ok(!/: *(<|Liste)/.test(sheet.replace(/<strong>[^<]*<\/strong>/g, '')), 'aucune phrase de la fiche n’annonce une liste absente');
  for (const w of [secret.name, '3919', '3018', 'Alex', 'arcèlement']) ok(!sheet.includes(w), `la fiche ne doit pas citer « ${w} »`);
  ok(!Views.rapport.render(d).includes(secret.name) && !Views.dashboard.render(d).includes(secret.name), 'absent du rapport et du tableau de bord');
  for (const u of CATALOG.urgences) {
    Store.ui.urgence = u.id;
    const html = Views.urgence.render(d);
    ok(html.includes('id="plan"') && !/undefined|\[object Object\]|NaN/.test(html), `écran ${u.id}`);
    ok(!u.discret || (html.includes('tel:3919') && !html.includes('2 étapes sur')), 'plan discret');
  }
  d.settings.hideEvidence = true; Store.ui.urgence = secret.id;
  ok(!Views.urgence.render(d).includes('#/preuves'), 'journal de preuves masqué : pas de lien vers lui');
  delete Store.ui.urgence; Store.state = prev;
});

/* ---------- Annuler une suppression ---------- */

test('Annuler : l’élément revient à sa place, avec son avancement', () => {
  const refresh = App.refresh; App.refresh = () => {}; // pas de page à redessiner pendant ce test
  Store.state = demoState(); Store.status = 'ready'; Store.demo = true;
  const ids = Store.state.identifiers.map(i => i.id);
  const target = Store.state.identifiers[1];
  Store.state.searches[`${target.id}:0`] = { status: 'found' };
  ok(deleteWithUndo('identifiers', target.id, 'identifiant test'), 'supprimé');
  ok(!Store.get('identifiers', target.id) && !Store.state.searches[`${target.id}:0`], 'élément et avancement retirés');
  ok(lastUndo && typeof lastUndo.run === 'function', 'annulation proposée');
  lastUndo.run();
  eq(Store.state.identifiers.map(i => i.id), ids, 'remis à la même place');
  eq(Store.state.searches[`${target.id}:0`], { status: 'found' }, 'avancement restauré');
  const n = Store.state.log.length;
  deleteWithUndo('evidence', 'demo-ev1', 'incident', true);
  eq(Store.state.log.length, n, 'suppression d’un incident absente du journal d’activité');
  Store.demo = false; Store.state = null; Store.status = 'new'; App.refresh = refresh;
});

/* ---------- Depuis ta dernière visite ---------- */

test('Dernière visite : rien avant 12 heures, puis échéances et évolution de l’indice', () => {
  const s = demoState();
  eq(Analysis.sinceLastVisit(s, new Date().toISOString()), null, 'visite récente : rien');
  eq(Analysis.sinceLastVisit(s, null), null);
  const r = Analysis.sinceLastVisit(s, new Date(Date.now() - 6 * 86400000).toISOString());
  eq(r.days, 6);
  ok(r.from !== null && typeof r.to === 'number', 'indice avant et maintenant');
  ok(Array.isArray(r.newlyDue) && Array.isArray(r.upcoming), 'échéances');
});

/* ---------- Robustesse : fichiers piégés ---------- */

/* Chaque lecture doit finir vite : une recherche au coût quadratique prendrait ici plusieurs dizaines de secondes. */
async function timed(label, fn, ms = 4000) {
  const t = Date.now();
  const r = await fn();
  const d = Date.now() - t;
  ok(d < ms, `${label} : ${d} ms (limite ${ms} ms)`);
  return r;
}

test('Robustesse : e-mails, CSV, liens et PDF piégés sont lus rapidement', async () => {
  await timed('e-mail, liens jamais fermés', () => analyzeEmail('From: a@example.com\nContent-Type: text/html\n\n' + '<a href="https://x.example/">t'.repeat(50000)));
  await timed('e-mail, images jamais fermées', () => analyzeEmail('From: a@example.com\nContent-Type: text/html\n\n' + '<img src="https://x.example/p.gif" '.repeat(50000)));
  await timed('e-mail, en-tête énorme', () => analyzeEmail('Subject: ' + '=?utf-8?B?QUJD?= '.repeat(30000) + '\nFrom: a@example.com\n\nx'));
  await timed('CSV, guillemets jamais fermés', () => parseCSV('a,b\n"' + 'x,"y'.repeat(200000)));
  await timed('liens, adresse immense', () => cleanLink('https://example.com/?' + 'a=1&'.repeat(50000)));
  const enc = s => new TextEncoder().encode(s);
  await timed('PDF, chaînes jamais fermées', () => { const b = enc('%PDF-1.4\n' + '/Author ('.repeat(50000)); readPdf(b); cleanPdfBytes(b); });
  await timed('PDF, chaînes imbriquées', () => { const b = enc('%PDF-1.4\n' + '/Author ('.repeat(50000) + ')'.repeat(50000)); readPdf(b); cleanPdfBytes(b); });
  await timed('PDF, objets jamais fermés', () => readPdf(enc('%PDF-1.4\n' + '1 0 obj << /Annot /T (a) '.repeat(50000))));
  const out = cleanPdfBytes(enc('%PDF-1.4\n1 0 obj << /Author (' + 'N'.repeat(50000) + ') >> endobj'));
  ok(!latin1Text(out).includes('NNNN'), 'un auteur très long est quand même effacé');
});

test('Robustesse : documents et archives piégés, valeurs longues quand même retirées', async () => {
  const enc = s => new TextEncoder().encode(s);
  const long = 'N'.repeat(50000);
  const docx = await zipWrite([{ name: '[Content_Types].xml', data: enc('<Types/>') },
    { name: 'docProps/core.xml', data: enc(`<cp:coreProperties><dc:creator>${long}</dc:creator><dc:title xml:lang="fr">Titre</dc:title>${'<dc:subject '.repeat(50000)}</cp:coreProperties>`) },
    { name: 'docProps/custom.xml', data: enc(`<Properties><property name="Client" pid="2"><vt:lpwstr>${long}</vt:lpwstr></property></Properties>`) },
    { name: 'word/document.xml', data: enc('<w:document>' + '<author>x'.repeat(30000) + '<x15ac:absPath '.repeat(30000) + '<mc:AlternateContent '.repeat(30000) + '</w:document>') }]);
  const r = await timed('Word piégé, lecture', () => readDocMeta(docx));
  const z = await zipOpen(await timed('Word piégé, nettoyage', () => cleanZipDoc(r)));
  for (const n of ['docProps/core.xml', 'docProps/custom.xml']) ok(!(await zipText(z, z.entries.find(e => e.name === n))).includes('NNNN'), `valeur très longue retirée de ${n}`);
  ok((await zipText(z, z.entries.find(e => e.name === 'docProps/core.xml'))).includes('<dc:title xml:lang="fr"></dc:title>'), 'balise avec attribut vidée, sans casser le XML');
  const odt = await zipWrite([{ name: 'mimetype', data: enc('application/vnd.oasis.opendocument.text'), store: true },
    { name: 'meta.xml', data: enc('<office:meta>' + '<meta:user-defined meta:name="a">'.repeat(50000) + '</office:meta>') }, { name: 'content.xml', data: enc('<dc:creator>'.repeat(50000)) }]);
  await timed('LibreOffice piégé', async () => cleanZipDoc(await readDocMeta(odt)));
  // Fichier dont la taille annoncée ment : la lecture s’arrête à la limite
  const zeros = await zipWrite([{ name: 'a.json', data: new Uint8Array(200000) }]);
  const zz = await zipOpen(zeros);
  zz.entries[0].size = 10;
  let stopped = false;
  try { await zipRead(zz, zz.entries[0], 1000); } catch (e) { stopped = true; }
  ok(stopped, 'décompression arrêtée à la limite, même si la taille annoncée est fausse');
  const deep = await fakeZip('facebook.zip', { 'ads_information/ads_interests.json': '['.repeat(50000) + ']'.repeat(50000) });
  await timed('archive, JSON très imbriqué', () => analyzeArchive([deep]));
});

test('Documents Excel : emplacement du fichier et feuilles masquées, emplacement retiré', async () => {
  const e = s => new TextEncoder().encode(s);
  const xlsx = await zipWrite([{ name: '[Content_Types].xml', data: e('<Types/>') },
    { name: 'xl/workbook.xml', data: e('<workbook><mc:AlternateContent xmlns:mc="m"><mc:Choice Requires="x15"><x15ac:absPath url="C:\\Users\\camille\\Documents\\" xmlns:x15ac="x"/></mc:Choice></mc:AlternateContent><sheets><sheet name="A" sheetId="1" r:id="rId1"/><sheet name="B" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>') }]);
  const r = await readDocMeta(xlsx);
  eq(r.kind, 'xlsx');
  const f = r.findings.map(x => x.text).join(' ');
  ok(f.includes('Emplacement du fichier') && f.includes('1 feuille masquée'), 'emplacement et feuille masquée signalés');
  const z = await zipOpen(await cleanZipDoc(r));
  const wb = await zipText(z, z.entries.find(x => x.name === 'xl/workbook.xml'));
  ok(!/absPath|AlternateContent|camille/.test(wb), 'emplacement retiré avec son enveloppe');
  ok(wb.includes('<sheet name="B" sheetId="2" state="hidden" r:id="rId2"/>'), 'feuilles conservées');
});
