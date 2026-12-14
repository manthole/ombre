'use strict';
/* Ombre — stockage local, chiffrement AES-GCM (clé dérivée par PBKDF2), export / import. Rien ne quitte l’appareil. */

const STORAGE_KEY = 'ombre.v1';
const THEME_KEY = 'ombre.theme.v2';
const OMBRE_VERSION = '1.0.0';
const PBKDF2_ITER = 600000; // recommandation OWASP pour PBKDF2-HMAC-SHA256

const b64 = {
  enc(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },
  dec(str) {
    const s = atob(str);
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  },
};

const Vault = {
  available() { return !!(window.crypto && crypto.subtle); },
  async deriveKey(pw, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },
  async encrypt(key, obj, json = JSON.stringify(obj)) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json));
    return { iv: b64.enc(iv), ct: b64.enc(ct) };
  },
  async decrypt(key, iv, ct) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return JSON.parse(new TextDecoder().decode(pt));
  },
  async envelope(pw, obj) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await this.deriveKey(pw, salt, PBKDF2_ITER);
    const { iv, ct } = await this.encrypt(key, obj);
    return { enc: true, v: 1, salt: b64.enc(salt), iter: PBKDF2_ITER, iv, ct };
  },
  async open(pw, env) {
    // Nombre d’itérations borné : un fichier piégé ne doit pas pouvoir bloquer le navigateur.
    const iter = Math.min(Math.max(Number(env.iter) || PBKDF2_ITER, 100000), 2000000);
    const key = await this.deriveKey(pw, b64.dec(env.salt), iter);
    return { key, data: await this.decrypt(key, b64.dec(env.iv), b64.dec(env.ct)) };
  },
};

function defaultState() {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    settings: { engine: 'google', theme: 'dark', autolockMin: 15, recheckDays: 90, showJourney: true, hideEvidence: false },
    profile: { firstName: '', lastName: '', email: '', phone: '', address: '', city: '' },
    identifiers: [], searches: {}, phoneChecks: {}, findings: [],
    brokers: {}, customBrokers: [],
    accounts: [], persons: [], devices: [], breaches: [], requests: [],
    aliases: [], spam: [], imports: [], evidence: [],
    checklist: {}, plans: {}, log: [],
    emergency: { banque: '', operateur: '', assurance: '', contact: '', codes: '' },
    lastBackupAt: null,
    lastVisit: null,
    history: [],
  };
}

/* Résultats rangés par identifiant (clé « id:élément ») : ils suivent l’identifiant quand on le supprime ou le rétablit. */
const BY_IDENT = ['searches', 'phoneChecks'];

/* Nettoyage des données chargées ou importées : une sauvegarde modifiée à la main ou piégée
   ne doit ni casser l'affichage, ni introduire de clés spéciales (__proto__…), ni d'objets inattendus. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const ID_RE = /^[\w-]{1,64}$/;
const KEY_RE = /^[\w:.-]{1,128}$/;

function cleanFlat(o, numbersAsText) {
  const out = {};
  if (!isObj(o)) return out;
  for (const k of Object.keys(o)) {
    if (BAD_KEYS.has(k) || !KEY_RE.test(k)) continue;
    const v = o[k];
    if (typeof v === 'string' || typeof v === 'boolean' || v === null) out[k] = v;
    else if (typeof v === 'number' && isFinite(v)) out[k] = numbersAsText ? String(v) : v;
    else if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string');
  }
  return out;
}

function migrate(data) {
  const d = defaultState();
  const src = isObj(data) ? data : {};
  if (typeof src.createdAt === 'string') d.createdAt = src.createdAt;
  if (typeof src.lastVisit === 'string' && !isNaN(Date.parse(src.lastVisit))) d.lastVisit = src.lastVisit.slice(0, 40);
  if (typeof src.lastBackupAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(src.lastBackupAt)) d.lastBackupAt = src.lastBackupAt;
  const set = isObj(src.settings) ? src.settings : {};
  for (const k of Object.keys(d.settings)) if (typeof set[k] === typeof d.settings[k]) d.settings[k] = set[k];
  if (!CATALOG.engines[d.settings.engine]) d.settings.engine = 'google';
  const prof = isObj(src.profile) ? src.profile : {};
  for (const k of Object.keys(d.profile)) if (typeof prof[k] === 'string') d.profile[k] = prof[k];
  const em = isObj(src.emergency) ? src.emergency : {};
  for (const k of Object.keys(d.emergency)) if (typeof em[k] === 'string') d.emergency[k] = em[k].slice(0, 200);
  for (const k of ['identifiers', 'findings', 'customBrokers', 'accounts', 'persons', 'devices', 'breaches', 'requests', 'aliases', 'spam']) {
    const seen = new Set();
    d[k] = (Array.isArray(src[k]) ? src[k] : []).filter(isObj).map(x => {
      const item = cleanFlat(x, true);
      if (!ID_RE.test(item.id || '') || seen.has(item.id)) item.id = newId();
      seen.add(item.id);
      return item;
    });
  }
  for (const k of ['searches', 'phoneChecks', 'brokers', 'checklist', 'plans']) {
    const m = isObj(src[k]) ? src[k] : {};
    for (const key of Object.keys(m)) if (!BAD_KEYS.has(key) && KEY_RE.test(key) && isObj(m[key])) d[k][key] = cleanFlat(m[key], false);
  }
  d.imports = (Array.isArray(src.imports) ? src.imports : []).map(x => cleanImport(x)).filter(Boolean).slice(0, 20);
  d.evidence = (Array.isArray(src.evidence) ? src.evidence : []).map(x => cleanEvidence(x)).filter(Boolean).slice(0, 2000);
  const seenDays = new Set();
  d.history = (Array.isArray(src.history) ? src.history : [])
    .filter(h => isObj(h) && typeof h.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.d) && typeof h.v === 'number' && h.v >= 0 && h.v <= 100 && !seenDays.has(h.d) && seenDays.add(h.d))
    .map(h => ({ d: h.d, v: Math.round(h.v) })).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(-400);
  d.log = (Array.isArray(src.log) ? src.log : []).filter(e => isObj(e) && typeof e.msg === 'string').slice(0, 1000)
    .map(e => ({ at: typeof e.at === 'string' ? e.at : new Date().toISOString(), msg: e.msg, kind: typeof e.kind === 'string' && /^\w{1,12}$/.test(e.kind) ? e.kind : 'info' }));
  return d;
}

/* Réunit deux versions du coffre modifiées chacune de leur côté, à partir de leur dernière version commune (base).
   Chaque fiche, et chaque champ, garde la version qui a changé. Les deux ont changé : « mine » l’emporte.
   Une fiche supprimée d’un côté et modifiée de l’autre est gardée : on ne perd jamais une saisie. */
function merge3(base, mine, theirs) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (same(mine, base) || same(mine, theirs)) return theirs;
  if (same(theirs, base)) return mine;
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = merge3(b[k], mine[k], theirs[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const index = a => new Map((Array.isArray(a) ? a : []).map(x => [(isObj(x) && (x.id || x.d)) || JSON.stringify(x), x]));
    const b = index(base), m = index(mine), t = index(theirs);
    return [...new Set([...t.keys(), ...m.keys()])].map(k => merge3(b.get(k), m.get(k), t.get(k))).filter(x => x !== undefined);
  }
  return mine === undefined ? theirs : mine;
}

const Store = {
  state: null,
  status: 'new', // new | locked | ready
  encrypted: false,
  key: null, salt: null, iter: PBKDF2_ITER,
  envelope: null,
  storageOk: true,
  ui: {},
  demo: false, // mode démo : données fictives en mémoire, jamais enregistrées
  onExternal: null, // prévient l’application quand un autre onglet a changé le coffre : 'data', 'locked' ou 'new'
  _queued: false, _chain: Promise.resolve(),
  // Dernière version du coffre lue ou écrite par cet onglet : texte stocké, contenu et clé. Sert à savoir si l’onglet a
  // quelque chose à enregistrer, et si un autre onglet a écrit entre-temps.
  _raw: null, _saved: null, _savedKey: null, _gen: 0,

  readRaw() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { this.storageOk = false; return null; }
  },
  writeRaw(str) {
    try { localStorage.setItem(STORAGE_KEY, str); this.storageOk = true; return true; } catch (e) { this.storageOk = false; return false; }
  },

  init() {
    const raw = this.readRaw();
    this.forget();
    this.encrypted = false; this.envelope = null; this._raw = raw;
    if (!raw) { this.status = 'new'; return; }
    let obj;
    try { obj = JSON.parse(raw); } catch (e) {
      try { localStorage.setItem(STORAGE_KEY + '.corrompu', raw); } catch (_) { /* rien */ }
      this.status = 'new';
      return;
    }
    if (obj && obj.enc) { this.encrypted = true; this.envelope = obj; this.status = 'locked'; }
    else { this.state = migrate(obj && obj.data); this._saved = JSON.stringify(this.state); this.status = 'ready'; }
  },

  /* Retire de la mémoire tout ce qui est lisible. */
  forget() { this.state = null; this.key = null; this._saved = null; this._savedKey = null; },

  async start(pw) {
    this.state = defaultState();
    this.status = 'ready';
    this.log('Coffre créé sur cet appareil', 'ok');
    if (pw) await this.setPassword(pw);
    else await this.saveNow();
  },

  async unlock(pw) {
    try {
      await this.sync(); // un autre onglet a pu modifier le coffre depuis le verrouillage
      if (this.status !== 'locked') return true;
      const env = this.envelope;
      const { key, data } = await Vault.open(pw, env);
      this.key = key; this.salt = b64.dec(env.salt); this.iter = Math.min(Math.max(Number(env.iter) || PBKDF2_ITER, 100000), 2000000);
      this.state = migrate(data);
      this._saved = this.storageOk ? JSON.stringify(this.state) : null; this._savedKey = key;
      this.status = 'ready';
      if (this.iter < PBKDF2_ITER) {
        // Coffre créé avec moins d’itérations : nouvelle clé, plus résistante, avec le même mot de passe.
        await this.newKey(pw);
        this.log('Chiffrement renforcé (600 000 itérations)', 'ok');
        await this.saveNow();
      }
      return true;
    } catch (e) { return false; }
  },

  startDemo() {
    this.state = migrate(demoState());
    this.status = 'ready'; this.encrypted = false; this.key = null; this.demo = true; this.ui = {};
  },

  /* Clé, sel et itérations changent ensemble : un enregistrement pendant le calcul de la clé ne doit pas mélanger les deux. */
  async newKey(pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await Vault.deriveKey(pw, salt, PBKDF2_ITER);
    this.salt = salt; this.iter = PBKDF2_ITER; this.key = key;
  },

  async setPassword(pw) {
    await this.newKey(pw);
    this.encrypted = true;
    this.log('Mot de passe maître défini : données chiffrées', 'ok');
    await this.saveNow();
  },

  async removePassword() {
    this.key = null; this.salt = null; this.encrypted = false; this.envelope = null;
    this.log('Chiffrement désactivé', 'warn');
    await this.saveNow();
  },

  async lock() {
    if (!this.encrypted) return;
    await this.saveNow();
    if (this.status !== 'ready') return; // verrouillé ou effacé entre-temps par un autre onglet
    this.forget(); this.status = 'locked';
  },

  /* Enregistre tout de suite, chiffrement compris, sans attendre : un chiffrement lancé pendant la fermeture
     de la page n’aboutit pas toujours (Firefox, Safari), donc une modification ne doit jamais rester en attente.
     Les demandes rapprochées sont regroupées : au plus un enregistrement en cours et un en attente. */
  save() {
    if (this._queued) return this._chain;
    this._queued = true;
    return this.saveNow();
  },

  /* N’écrit que si cet onglet a vraiment changé quelque chose, et jamais par-dessus une version écrite par un autre onglet. */
  saveNow() {
    this._chain = this._chain.then(async () => {
      this._queued = false;
      for (;;) {
        await this._pull();
        if (!this.state || this.demo) return;
        const json = JSON.stringify(this.state), key = this.key, gen = this._gen;
        if (json === this._saved && key === this._savedKey) return;
        let env = { enc: false, v: 1, data: this.state };
        if (this.encrypted && key) {
          const salt = b64.enc(this.salt), iter = this.iter;
          const { iv, ct } = await Vault.encrypt(key, null, json);
          if (gen !== this._gen) return; // tout a été effacé pendant le chiffrement
          env = { enc: true, v: 1, salt, iter, iv, ct };
        }
        if (this._changed() !== undefined) continue; // un autre onglet vient d’écrire : on reprend avec sa version
        if (env.enc) this.envelope = env;
        const raw = JSON.stringify(env);
        if (this.writeRaw(raw)) { this._raw = raw; if (this.state) { this._saved = json; this._savedKey = key; } }
        else if (typeof toast === 'function') toast('Enregistrement impossible : le stockage du navigateur est bloqué ou plein. Exporte une sauvegarde.', 'err');
        return;
      }
    }).catch(err => { console.error(err); });
    return this._chain;
  },

  /* Reprend les changements faits dans un autre onglet. */
  sync() {
    this._chain = this._chain.then(() => this._pull()).catch(err => { console.error(err); });
    return this._chain;
  },

  /* Texte écrit par un autre onglet depuis notre dernière lecture (null : effacé), sinon undefined. */
  _changed() {
    try { const raw = localStorage.getItem(STORAGE_KEY); return raw === this._raw ? undefined : raw; } catch (e) { return undefined; }
  },

  async _pull() {
    const raw = this.demo ? undefined : this._changed();
    if (raw === undefined) return;
    const tell = (kind, unsaved) => { if (this.onExternal) this.onExternal(kind, !!unsaved); };
    if (this.status !== 'ready') {
      const before = this.status;
      this.init();
      if (this.status !== before) tell(this.status === 'ready' ? 'data' : this.status);
      return;
    }
    if (raw === null) { this.wipe(); return tell('new'); }
    let env = null;
    try { env = JSON.parse(raw); } catch (e) { /* illisible */ }
    if (!isObj(env)) { this._raw = raw; this._saved = null; return; } // contenu abîmé : notre version, saine, le remplacera
    let data = env.data;
    if (env.enc) {
      try { data = await Vault.decrypt(this._savedKey, b64.dec(env.iv), b64.dec(env.ct)); } catch (e) { data = null; }
    }
    if (!this.state) return;
    const unsaved = JSON.stringify(this.state) !== this._saved;
    this._raw = raw;
    if (env.enc && !data) { // mot de passe changé ailleurs : sans la nouvelle clé, cet onglet ne peut plus rien lire ni écrire
      this.forget(); this.encrypted = true; this.envelope = env; this.status = 'locked';
      return tell('locked', unsaved);
    }
    const theirs = migrate(data);
    let next = theirs;
    if (unsaved) {
      next = merge3(this._saved ? JSON.parse(this._saved) : null, this.state, theirs);
      next.log.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
      next = migrate(next);
    }
    Object.assign(this.state, next); // même objet : les fenêtres ouvertes gardent une référence valable
    this._saved = JSON.stringify(unsaved ? theirs : this.state);
    if (this.key === this._savedKey) { // sauf si cet onglet est lui-même en train de changer le mot de passe
      if (env.enc) this.envelope = env;
      else { this.key = null; this.salt = null; this.encrypted = false; this.envelope = null; }
    }
    if (!env.enc) this._savedKey = null;
    tell('data', unsaved);
  },

  wipe() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* rien */ }
    this._gen++; this._raw = null;
    this.forget(); this.encrypted = false; this.envelope = null; this.status = 'new'; this.ui = {};
  },

  log(msg, kind = 'info') {
    if (!this.state) return;
    this.state.log.unshift({ at: new Date().toISOString(), msg, kind });
    if (this.state.log.length > 1000) this.state.log.length = 1000;
  },

  list(coll) { return (this.state && this.state[coll]) || []; },
  get(coll, id) { return this.list(coll).find(x => x.id === id); },
  upsert(coll, item, label) {
    const arr = this.state[coll];
    const i = arr.findIndex(x => x.id === item.id);
    const now = new Date().toISOString();
    if (i >= 0) { arr[i] = Object.assign({}, item, { updatedAt: now }); if (label) this.log(`Modifié : ${label}`); }
    else { item.id = item.id || uid(); item.createdAt = now; arr.push(item); if (label) this.log(`Ajouté : ${label}`, 'ok'); }
    this.save();
    return item;
  },
  remove(coll, id, label) {
    this.state[coll] = this.state[coll].filter(x => x.id !== id);
    if (coll === 'identifiers') {
      for (const m of BY_IDENT) for (const k of Object.keys(this.state[m])) if (k.startsWith(id + ':')) delete this.state[m][k];
    }
    if (label) this.log(`Supprimé : ${label}`, 'warn');
    this.save();
  },

  async exportPlain() {
    await this.saveNow();
    return JSON.stringify({ app: 'ombre', format: 1, exportedAt: new Date().toISOString(), data: this.state }, null, 2);
  },
  async exportEncrypted(pw) {
    await this.saveNow();
    const env = await Vault.envelope(pw, this.state);
    return JSON.stringify(Object.assign({ app: 'ombre', format: 1, exportedAt: new Date().toISOString() }, env), null, 2);
  },
};
