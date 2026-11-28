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
  async encrypt(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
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
    identifiers: [], searches: {}, findings: [],
    brokers: {}, customBrokers: [],
    accounts: [], persons: [], devices: [], breaches: [], requests: [],
    aliases: [], spam: [], imports: [], evidence: [],
    checklist: {}, log: [],
    lastBackupAt: null,
    lastVisit: null,
    history: [],
  };
}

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
  for (const k of ['identifiers', 'findings', 'customBrokers', 'accounts', 'persons', 'devices', 'breaches', 'requests', 'aliases', 'spam']) {
    const seen = new Set();
    d[k] = (Array.isArray(src[k]) ? src[k] : []).filter(isObj).map(x => {
      const item = cleanFlat(x, true);
      if (!ID_RE.test(item.id || '') || seen.has(item.id)) item.id = newId();
      seen.add(item.id);
      return item;
    });
  }
  for (const k of ['searches', 'brokers', 'checklist']) {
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

const Store = {
  state: null,
  status: 'new', // new | locked | ready
  encrypted: false,
  key: null, salt: null, iter: PBKDF2_ITER,
  envelope: null,
  storageOk: true,
  ui: {},
  demo: false, // mode démo : données fictives en mémoire, jamais enregistrées
  _queued: false, _chain: Promise.resolve(),

  readRaw() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { this.storageOk = false; return null; }
  },
  writeRaw(str) {
    try { localStorage.setItem(STORAGE_KEY, str); this.storageOk = true; return true; } catch (e) { this.storageOk = false; return false; }
  },

  init() {
    const raw = this.readRaw();
    if (!raw) { this.status = 'new'; return; }
    let obj;
    try { obj = JSON.parse(raw); } catch (e) {
      try { localStorage.setItem(STORAGE_KEY + '.corrompu', raw); } catch (_) { /* rien */ }
      this.status = 'new';
      return;
    }
    if (obj && obj.enc) { this.encrypted = true; this.envelope = obj; this.status = 'locked'; }
    else { this.state = migrate(obj && obj.data); this.status = 'ready'; }
  },

  async start(pw) {
    this.state = defaultState();
    this.status = 'ready';
    this.log('Coffre créé sur cet appareil', 'ok');
    if (pw) await this.setPassword(pw);
    else await this.saveNow();
  },

  async unlock(pw) {
    try {
      const env = this.envelope;
      const { key, data } = await Vault.open(pw, env);
      this.key = key; this.salt = b64.dec(env.salt); this.iter = Math.min(Math.max(Number(env.iter) || PBKDF2_ITER, 100000), 2000000);
      this.state = migrate(data);
      this.status = 'ready';
      if (this.iter < PBKDF2_ITER) {
        // Coffre créé avec moins d’itérations : nouvelle clé, plus résistante, avec le même mot de passe.
        this.salt = crypto.getRandomValues(new Uint8Array(16));
        this.iter = PBKDF2_ITER;
        this.key = await Vault.deriveKey(pw, this.salt, this.iter);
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

  async setPassword(pw) {
    this.salt = crypto.getRandomValues(new Uint8Array(16));
    this.iter = PBKDF2_ITER;
    this.key = await Vault.deriveKey(pw, this.salt, this.iter);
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
    this.state = null; this.key = null; this.status = 'locked';
  },

  /* Enregistre tout de suite, chiffrement compris, sans attendre : un chiffrement lancé pendant la fermeture
     de la page n’aboutit pas toujours (Firefox, Safari), donc une modification ne doit jamais rester en attente.
     Les demandes rapprochées sont regroupées : au plus un enregistrement en cours et un en attente. */
  save() {
    if (this._queued) return this._chain;
    this._queued = true;
    return this.saveNow();
  },

  saveNow() {
    this._chain = this._chain.then(async () => {
      this._queued = false;
      if (!this.state || this.demo) return;
      let env;
      if (this.encrypted && this.key) {
        const { iv, ct } = await Vault.encrypt(this.key, this.state);
        env = { enc: true, v: 1, salt: b64.enc(this.salt), iter: this.iter, iv, ct };
        this.envelope = env;
      } else {
        env = { enc: false, v: 1, data: this.state };
      }
      if (!this.writeRaw(JSON.stringify(env)) && typeof toast === 'function') toast('Enregistrement impossible : le stockage du navigateur est bloqué ou plein. Exporte une sauvegarde.', 'err');
    }).catch(err => { console.error(err); });
    return this._chain;
  },

  wipe() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* rien */ }
    this.state = null; this.key = null; this.encrypted = false; this.envelope = null; this.status = 'new'; this.ui = {};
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
      for (const k of Object.keys(this.state.searches)) if (k.startsWith(id + ':')) delete this.state.searches[k];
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
