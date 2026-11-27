'use strict';
/* Ombre — import des archives de données (Facebook, Instagram, Google, Apple). L’archive est lue sur l’appareil,
   fichier par fichier, sans jamais être envoyée. Ombre en tire les sessions et appareils connectés, les applications
   reliées, les entreprises qui transmettent tes données, les annonceurs qui ont ta liste et tes centres d’intérêt.
   Les formats changent souvent : la lecture repose sur des indices (noms de fichiers et de champs), pas sur un format figé. */

const ARCH_LIMIT = 40 * 1024 * 1024; // taille maximale d’un fichier JSON ou CSV analysé
const ARCH_SOURCES = {
  Facebook: { security: 'https://accountscenter.facebook.com/password_and_security', apps: 'https://www.facebook.com/settings?tab=applications', ads: 'https://accountscenter.facebook.com/ad_preferences' },
  Instagram: { security: 'https://accountscenter.instagram.com/password_and_security', apps: 'https://accountscenter.instagram.com/', ads: 'https://accountscenter.instagram.com/ad_preferences' },
  Google: { security: 'https://myaccount.google.com/device-activity', apps: 'https://myaccount.google.com/connections', ads: 'https://myadcenter.google.com', location: 'https://myaccount.google.com/activitycontrols' },
  Apple: { security: 'https://account.apple.com', apps: 'https://account.apple.com', ads: '' },
};

/* Meta encode l’UTF-8 octet par octet (« RandonnÃ©e ») : on répare. */
function fixMojibake(s) {
  if (typeof s !== 'string' || !/[\u0080-ÿ]/.test(s) || /[^\u0000-ÿ]/.test(s)) return s;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0))); } catch (e) { return s; }
}
function deepFix(v, depth = 0) {
  if (depth > 40) return v;
  if (typeof v === 'string') return fixMojibake(v);
  if (Array.isArray(v)) return v.map(x => deepFix(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[fixMojibake(k)] = deepFix(v[k], depth + 1); return o; }
  return v;
}

/* Aplati un enregistrement : champs simples, « label_values » (Facebook récent) et « string_map_data » (Instagram). */
function flatRecord(o) {
  const f = {};
  const put = (k, v) => { if (v === null || v === undefined || typeof v === 'object') return; const key = String(k).toLowerCase().trim(); if (!(key in f)) f[key] = v; };
  for (const [k, v] of Object.entries(o)) {
    if (k === 'label_values' && Array.isArray(v)) {
      for (const lv of v) if (lv && lv.label) put(lv.label, lv.value !== undefined ? lv.value : lv.timestamp_value !== undefined ? lv.timestamp_value : Array.isArray(lv.vec) ? lv.vec.length : lv.href);
    } else if (k === 'string_map_data' && v && typeof v === 'object') {
      for (const [lk, lv] of Object.entries(v)) if (lv && typeof lv === 'object') put(lk, lv.value !== undefined && lv.value !== '' ? lv.value : lv.timestamp);
    } else if (v && typeof v !== 'object') put(k, v);
  }
  return f;
}
const pick = (f, re) => { for (const k of Object.keys(f)) if (re.test(k) && f[k] !== '' && f[k] !== null) return f[k]; return ''; };
function toDate(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (typeof v === 'number' || /^\d{9,13}$/.test(String(v))) { const n = Number(v); const d = new Date(n < 1e11 ? n * 1000 : n); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
  const d = new Date(String(v)); return isNaN(d) ? (String(v).match(/\d{4}-\d{2}-\d{2}/) || [''])[0] : d.toISOString().slice(0, 10);
}
/* Description lisible d’un « user agent ». */
function describeUA(ua) {
  const s = String(ua || '');
  if (!s) return '';
  if (!/mozilla|applewebkit|dalvik|cfnetwork|okhttp|\(.*;.*\)/i.test(s)) return s.slice(0, 80);
  const os = /iPhone/.test(s) ? 'iPhone' : /iPad/.test(s) ? 'iPad' : /Android/.test(s) ? 'Android' : /Windows/.test(s) ? 'Windows' : /Mac OS X|Macintosh/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : /CrOS/.test(s) ? 'ChromeOS' : 'appareil inconnu';
  const app = /FBAN|FBAV|FB_IAB/.test(s) ? 'Application Facebook' : /Instagram/.test(s) ? 'Application Instagram' : /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'Application';
  return `${app} sur ${os}`;
}
const deviceTypeOf = s => /iphone|android|pixel|galaxy|smartphone|phone/i.test(s) ? 'smartphone' : /ipad|tablet|tab /i.test(s) ? 'tablette' : /watch/i.test(s) ? 'montre' : /windows|mac|linux|chromeos|ordinateur|laptop|desktop/i.test(s) ? 'ordinateur' : 'autre';

/* ---------- Fichiers de l’archive (ZIP, dossier ou fichiers isolés) ---------- */

async function archiveFiles(list) {
  const out = [];
  for (const f of list) {
    const path = (f.webkitRelativePath || f.name || '').replace(/\\/g, '/');
    if (/\.zip$/i.test(f.name) || (await f.slice(0, 2).arrayBuffer().then(b => new Uint8Array(b)).then(b => b[0] === 0x50 && b[1] === 0x4B))) {
      if (!zipSupported()) throw new Error('Ce navigateur ne sait pas ouvrir les archives ZIP : mets-le à jour, ou décompresse l’archive et choisis le dossier.');
      const zip = await zipOpen(f);
      for (const e of zip.entries) out.push({ path: e.name, size: e.size, read: lim => zipRead(zip, e, lim), stream: () => zipEntryStream(zip, e) });
    } else out.push({ path, size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()), stream: async () => f.stream() });
  }
  return out;
}

/* Compte des points de position dans un très gros fichier, en flux, sans le charger en entier. */
async function scanLocations(file) {
  const reader = (await file.stream()).getReader();
  const dec = new TextDecoder('utf-8');
  let count = 0, first = '', last = '', carry = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const txt = carry + dec.decode(value, { stream: true });
    count += (txt.match(/"(latitudeE7|latE7|placeLocation|point|latLng)"/g) || []).length;
    for (const m of txt.match(/"(timestamp|timestampMs|startTime|time)"\s*:\s*"?(\d{4}-\d{2}-\d{2}|\d{12,13})/g) || []) {
      const v = m.match(/(\d{4}-\d{2}-\d{2}|\d{12,13})$/)[1];
      const d = /^\d+$/.test(v) ? toDate(Number(v)) : v;
      if (!first || d < first) first = d;
      if (!last || d > last) last = d;
    }
    carry = txt.slice(-40);
  }
  return { count, first, last };
}

/* ---------- Analyse ---------- */

async function analyzeArchive(fileList) {
  const files = await archiveFiles(fileList);
  const paths = files.map(f => f.path.toLowerCase());
  const has = re => paths.some(p => re.test(p));
  const source = has(/(^|\/)takeout\//) ? 'Google'
    : has(/apple media services|apple id account|icloud|apple_id|apple id device/) ? 'Apple'
      : has(/your_instagram_activity|instagram|ig_/) ? 'Instagram'
        : has(/your_facebook_activity|apps_and_websites_off_of_facebook|security_and_login_information|ads_information|facebook/) ? 'Facebook' : 'Inconnue';
  const R = { source, date: todayISO(), files: files.length, used: 0, sessions: [], devices: [], apps: [], companies: [], advertisers: [], interests: [], location: null, activity: [], skipped: 0 };
  const seen = { s: new Set(), d: new Set(), a: new Set(), c: new Map(), adv: new Set(), i: new Set() };
  const act = new Map();
  const addSession = (f, path) => {
    const ip = String(pick(f, /^(ip|ip ?address|ip_address|adresse ip|ipaddress|ip_addr|last heartbeat ip|ip de connexion)$/i) || pick(f, /(^|[\s_])ip([\s_]|$)|adresse ip/i));
    const uaRaw = String(pick(f, /user.?agent|agent utilisateur|navigateur|browser/i) || '');
    const dev = String(pick(f, /^(device|appareil|device name|nom de l.appareil|device_name|app|application|os|platform|plateforme)$/i) || '');
    const place = String(pick(f, /^(location|lieu|city|ville|activity city|area|zone|estimated location|emplacement|country|pays|activity country)$/i) || '');
    const when = toDate(pick(f, /^(updated_timestamp|created_timestamp|timestamp|time|date|activity timestamp|heure|login time|creation_time|time_)/i));
    if (!ip && !uaRaw && !dev) return;
    const device = [dev, describeUA(uaRaw)].filter(Boolean).join(' · ').slice(0, 120);
    const key = `${ip}|${device}|${place}`;
    if (seen.s.has(key)) return;
    seen.s.add(key);
    R.sessions.push({ when, ip: ip.slice(0, 64), device, place: place.slice(0, 80) });
  };
  const addName = (set, list, v, max = 500) => { const s = String(v || '').trim(); if (s && s.length < 200 && !set.has(s.toLowerCase()) && list.length < max) { set.add(s.toLowerCase()); list.push(s); } };

  let parsed = 0, bytes = 0;
  for (const file of files) {
    const p = file.path.toLowerCase();
    const isJson = /\.json$/.test(p), isCsv = /\.csv$/.test(p);
    if (!isJson && !isCsv) continue;
    if (/records\.json$|location history|historique des positions|semantic location|timeline\/|\/timeline/.test(p) && isJson) {
      try { const l = await scanLocations(file); if (l.count) { R.location = R.location ? { count: R.location.count + l.count, first: [R.location.first, l.first].filter(Boolean).sort()[0] || '', last: [R.location.last, l.last].filter(Boolean).sort().pop() || '' } : l; R.used++; } } catch (e) { R.skipped++; }
      continue;
    }
    if (file.size > ARCH_LIMIT || parsed >= 5000 || bytes > 600 * 1024 * 1024) { R.skipped++; continue; }
    let data;
    try {
      const raw = await file.read(ARCH_LIMIT);
      parsed++; bytes += raw.length;
      const txt = new TextDecoder('utf-8').decode(raw);
      data = isJson ? JSON.parse(txt) : parseCSV(txt);
    } catch (e) { R.skipped++; continue; }
    if (source === 'Facebook' || source === 'Instagram') data = deepFix(data);
    let used = false;
    if (isCsv) {
      const rows = data;
      if (rows.length < 2) continue;
      const head = rows[0].map(h => h.trim());
      const recs = rows.slice(1, 5001).map(r => Object.fromEntries(head.map((h, i) => [h.toLowerCase(), r[i]])));
      const H = head.join('|').toLowerCase();
      if (/ip/.test(H) && /(user agent|agent|device|appareil)/.test(H)) { recs.forEach(f => addSession(f, p)); used = true; }
      if (/(device name|nom de l.appareil|serial|numéro de série|device model)/.test(H)) {
        for (const f of recs) { const name = pick(f, /^(device name|nom de l.appareil|name)$/i), model = pick(f, /^(device model|model|modèle|product type)$/i); const k = `${name}|${model}`.toLowerCase(); if ((name || model) && !seen.d.has(k)) { seen.d.add(k); R.devices.push({ name: String(name || model).slice(0, 80), model: String(model || '').slice(0, 80) }); } }
        used = true;
      }
      if (/my activity|mon activité|myactivity/.test(p)) { act.set('Activité', (act.get('Activité') || 0) + recs.length); used = true; }
    } else {
      const fileName = p.split('/').pop();
      const records = [];
      // Tous les objets du fichier (dans des listes ou non), profondeur et nombre limités.
      const walk = (v, depth) => { if (depth > 6 || records.length > 20000) return; if (Array.isArray(v)) v.forEach(x => walk(x, depth + 1)); else if (v && typeof v === 'object') { records.push(v); for (const x of Object.values(v)) if (x && typeof x === 'object') walk(x, depth + 1); } };
      walk(data, 0);
      if (/off.?facebook|off_meta|off-meta|activity_off_meta/.test(p)) {
        for (const r of records) {
          const f = flatRecord(r);
          const name = r.name || pick(f, /^(name|nom|title|titre|entreprise|business)$/i) || r.title;
          const events = Array.isArray(r.events) ? r.events.length : Number(pick(f, /(events|événements|evenements|interactions)/i)) || 0;
          if (name && typeof name === 'string' && (events || Array.isArray(r.events) || r.label_values)) { const k = name.toLowerCase(); seen.c.set(k, { name: name.slice(0, 120), events: (seen.c.get(k) || { events: 0 }).events + events }); }
        }
        used = true;
      } else if (/advertisers|custom_audiences|annonceurs/.test(p)) {
        for (const r of records) { const f = flatRecord(r); addName(seen.adv, R.advertisers, r.advertiser_name || pick(f, /^(advertiser_name|advertiser|annonceur|name|nom|value)$/i) || r.title); }
        if (Array.isArray(data) && data.every(x => typeof x === 'string')) data.forEach(x => addName(seen.adv, R.advertisers, x));
        used = true;
      } else if (/(ads_interests|other_categories_used_to_reach_you|ad_preferences|your_topics|recommended_topics|interests|centres_d|categories_used)/.test(p)) {
        const strings = [];
        const collect = (v, depth) => { if (depth > 6) return; if (typeof v === 'string') strings.push(v); else if (Array.isArray(v)) v.forEach(x => collect(x, depth + 1)); else if (v && typeof v === 'object') { const f = flatRecord(v); const n = v.name || pick(f, /^(name|nom|interest|intérêt|interet|value|topic|sujet|catégorie|category)$/i); if (typeof n === 'string' && n) strings.push(n); else Object.values(v).forEach(x => collect(x, depth + 1)); } };
        collect(data, 0);
        strings.forEach(s => addName(seen.i, R.interests, s, 300));
        used = true;
      } else if (/(connected_apps|apps_and_websites|active_apps|installed_apps|your_apps|apps_and_web|applications_connect|third_party|applications)/.test(p) && !/off/.test(fileName)) {
        for (const r of records) {
          const f = flatRecord(r);
          const name = r.name || pick(f, /^(name|nom|app|application|app name|nom de l.application|title|titre)$/i);
          if (name && typeof name === 'string') addName(seen.a, R.apps, name.slice(0, 120));
        }
        used = true;
      }
      if (/(logged|login|logins|session|account_activity|ip_address|recognized_devices|devices|appareils|account_history|access)/.test(p) || records.some(r => { const f = flatRecord(r); return pick(f, /ip/i) && pick(f, /agent|device|appareil/i); })) {
        for (const r of records) addSession(flatRecord(r), p);
        used = true;
      }
      for (const r of records) {
        const f = flatRecord(r);
        const model = pick(f, /^(model|modèle|devicemodel|device_model|product)$/i), brand = pick(f, /^(manufacturer|brand|fabricant|marque)$/i), name = pick(f, /^(devicename|device_name|displayname|device display name|nom de l.appareil)$/i);
        if ((model && brand) || (name && (model || brand))) { const k = `${name}|${brand}|${model}`.toLowerCase(); if (!seen.d.has(k) && R.devices.length < 200) { seen.d.add(k); R.devices.push({ name: String(name || `${brand} ${model}`).slice(0, 80), model: [brand, model].filter(Boolean).join(' ').slice(0, 80) }); used = true; } }
      }
      if (source === 'Google' && /(my activity|mon activité|myactivity|monactivit)/.test(p) && Array.isArray(data)) {
        for (const r of data) { const prod = (r && (r.header || (Array.isArray(r.products) && r.products[0]))) || p.split('/').slice(-2, -1)[0] || 'Autre'; act.set(prod, (act.get(prod) || 0) + 1); }
        used = true;
      }
    }
    if (used) R.used++;
  }
  R.apps = R.apps.map(n => (typeof n === 'string' ? { name: n, when: '' } : n));
  R.companies = [...seen.c.values()].sort((a, b) => b.events - a.events).slice(0, 500);
  R.activity = [...act.entries()].map(([product, count]) => ({ product: String(product).slice(0, 80), count })).sort((a, b) => b.count - a.count).slice(0, 40);
  R.sessions.sort((a, b) => (b.when || '').localeCompare(a.when || ''));
  R.sessions = R.sessions.slice(0, 500);
  return R;
}

/* Résumé gardé dans le coffre (chiffré si un mot de passe est défini). */
function cleanImport(x) {
  if (!isObj(x)) return null;
  const str = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : typeof v === 'number' ? String(v) : '');
  const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  const id = typeof x.id === 'string' && /^[\w-]{1,64}$/.test(x.id) ? x.id : newId();
  return {
    id, source: str(x.source, 30) || 'Inconnue', date: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : '', files: Number(x.files) || 0, used: Number(x.used) || 0,
    sessions: arr(x.sessions, 500).filter(isObj).map(s => ({ when: str(s.when, 10), ip: str(s.ip, 64), device: str(s.device, 120), place: str(s.place, 80) })),
    devices: arr(x.devices, 200).filter(isObj).map(d => ({ name: str(d.name, 80), model: str(d.model, 80) })),
    apps: arr(x.apps, 500).filter(isObj).map(a => ({ name: str(a.name, 120), when: str(a.when, 10) })),
    companies: arr(x.companies, 500).filter(isObj).map(c => ({ name: str(c.name, 120), events: Number(c.events) || 0 })),
    advertisers: arr(x.advertisers, 500).map(a => str(a, 200)).filter(Boolean),
    interests: arr(x.interests, 300).map(a => str(a, 200)).filter(Boolean),
    location: isObj(x.location) && Number(x.location.count) ? { count: Number(x.location.count), first: str(x.location.first, 10), last: str(x.location.last, 10) } : null,
    activity: arr(x.activity, 40).filter(isObj).map(a => ({ product: str(a.product, 80), count: Number(a.count) || 0 })),
  };
}

/* ---------- Écran ---------- */

function importBody(R, saved, impId) {
  const links = ARCH_SOURCES[R.source] || {};
  const n = (v, one, many) => plural(v, one, many);
  const sec = [];
  if (R.sessions.length) sec.push(`<details class="arch-sec" open><summary><h3 class="h4">Sessions et appareils connectés (${R.sessions.length})</h3></summary>
    <p class="small">Si tu ne reconnais pas un appareil, un lieu ou une adresse IP, déconnecte la session et change ton mot de passe. ${links.security ? extLink(links.security, 'Ouvrir la page de sécurité') : ''}</p>
    <div class="table-wrap"><table class="table small"><thead><tr><th>Date</th><th>Appareil</th><th>Lieu</th><th>Adresse IP</th></tr></thead><tbody>${R.sessions.slice(0, 60).map(s => `<tr><td>${s.when ? fmtDate(s.when) : '—'}</td><td>${esc(s.device || '—')}</td><td>${esc(s.place || '—')}</td><td><code>${esc(s.ip || '—')}</code></td></tr>`).join('')}</tbody></table></div>
    ${R.sessions.length > 60 ? `<p class="muted small">+ ${R.sessions.length - 60} autres.</p>` : ''}</details>`);
  if (R.devices.length) sec.push(`<details class="arch-sec" open><summary><h3 class="h4">Appareils (${R.devices.length})</h3></summary><ul class="bullets small">${R.devices.slice(0, 40).map(d => `<li>${esc(d.name)}${d.model && d.model !== d.name ? ` <span class="muted">${esc(d.model)}</span>` : ''}</li>`).join('')}</ul>${saved ? '' : btn(icon('plus') + 'Ajouter à mes appareils', 'arch-devices', '', 'ghost sm')}</details>`);
  if (R.apps.length) sec.push(`<details class="arch-sec" open><summary><h3 class="h4">Applications et sites reliés à ton compte (${R.apps.length})</h3></summary><p class="small">Ils peuvent lire certaines de tes informations. Retire ceux que tu n’utilises plus. ${links.apps ? extLink(links.apps, 'Gérer les applications') : ''}</p><div class="chips">${R.apps.slice(0, 80).map(a => `<span class="chip">${esc(a.name)}</span>`).join('')}</div></details>`);
  const orgs = R.companies.map(c => ({ name: c.name, why: `${n(c.events, 'interaction transmise', 'interactions transmises')} à ${R.source === 'Instagram' ? 'Meta' : R.source}` })).concat(R.advertisers.map(a => ({ name: a, why: 'a utilisé une liste contenant tes coordonnées' })));
  if (orgs.length) sec.push(`<details class="arch-sec" open><summary><h3 class="h4">Entreprises qui ont tes données (${orgs.length})</h3></summary>
    <p class="small">Ces entreprises ont transmis des informations sur toi, ou utilisé une liste qui contient tes coordonnées. Tu peux leur demander d’où elles tiennent tes données et t’opposer à leur utilisation.</p>
    <div class="import-list">${orgs.slice(0, 300).map((o, i) => `<label class="pick-row"><input type="checkbox" class="arch-org" value="${i}"><span class="strong">${esc(o.name)}</span><span class="muted small">${esc(o.why)}</span></label>`).join('')}</div>
    <div class="row-wrap">${btn('Préparer les demandes « d’où tenez-vous mes données ? »', 'arch-requests', `data-imp="${esc(impId || 'cur')}"`, 'ghost sm')}</div></details>`);
  if (R.interests.length) sec.push(`<details class="arch-sec"><summary><h3 class="h4">Centres d’intérêt publicitaires (${R.interests.length})</h3></summary><p class="small">Ce que ${esc(R.source)} pense savoir de toi pour te cibler. ${links.ads ? extLink(links.ads, 'Préférences publicitaires') : ''}</p><div class="chips">${R.interests.slice(0, 120).map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div></details>`);
  if (R.location) sec.push(`<div class="notice bad small"><strong>Historique de tes déplacements :</strong> ${R.location.count.toLocaleString('fr-FR')} positions enregistrées${R.location.first ? ` du ${fmtDate(R.location.first)} au ${fmtDate(R.location.last)}` : ''}. Supprime-le et désactive l’historique des positions si tu n’en as pas besoin. ${links.location ? extLink(links.location, 'Commandes relatives à l’activité') : ''}</div>`);
  if (R.activity.length) sec.push(`<details class="arch-sec"><summary><h3 class="h4">Activité enregistrée (${R.activity.reduce((t, a) => t + a.count, 0).toLocaleString('fr-FR')} éléments)</h3></summary><ul class="bullets small">${R.activity.slice(0, 20).map(a => `<li>${esc(a.product)} : ${a.count.toLocaleString('fr-FR')}</li>`).join('')}</ul></details>`);
  if (!sec.length) sec.push('<p class="notice warn small">Rien de reconnu dans ces fichiers. Les formats changent souvent : vérifie que tu as demandé l’archive au format JSON (pas HTML), ou choisis directement le dossier décompressé.</p>');
  return sec.join('');
}

Views.archives = {
  title: 'Mes archives',
  render(s) {
    const cur = Store.ui.archive;
    const busy = Store.ui.archiveBusy;
    return pageHead('Mes archives', 'Facebook, Instagram, Google et Apple te donnent sur demande une copie de tout ce qu’ils savent de toi. Ombre la lit sur ton appareil et en tire l’essentiel.') + `
    <section class="card">
      <div class="dropzone" id="arch-drop">
        <p><strong>Dépose ton archive ici</strong> (fichier .zip, plusieurs parties possibles) ou</p>
        <div class="row-wrap" style="justify-content:center"><button type="button" class="btn primary" id="arch-pick">${icon('upload')}Choisir l’archive</button><button type="button" class="btn ghost" id="arch-pick-dir">Choisir le dossier décompressé</button></div>
        <input type="file" id="arch-input" accept=".zip,.json,.csv" multiple hidden>
        <input type="file" id="arch-dir" webkitdirectory multiple hidden>
        <p class="muted small">L’archive est lue sur ton appareil, fichier par fichier : elle n’est envoyée nulle part. Seul le résumé est gardé, dans ton coffre.</p>
      </div>
      ${busy ? '<p class="notice small">Lecture de l’archive en cours…</p>' : ''}
      <details class="small"><summary>Comment obtenir ton archive</summary><ul class="bullets">
        <li><strong>Facebook et Instagram :</strong> Espace Comptes › Vos informations et autorisations › Exporter vos informations. Choisis le format <strong>JSON</strong>.</li>
        <li><strong>Google :</strong> ${extLink('https://takeout.google.com', 'Google Takeout')}. Coche au moins « Journal d’activité d’accès », « Mon activité », « Appareils Android » et l’historique des positions s’il existe.</li>
        <li><strong>Apple :</strong> ${extLink('https://privacy.apple.com', 'Données et confidentialité')} › Obtenir une copie de vos données.</li>
        <li>L’archive arrive en général sous quelques heures à quelques jours, par e-mail.</li>
      </ul></details>
    </section>
    ${cur && cur.error ? `<p class="notice warn">${esc(cur.error)}</p>` : ''}
    ${cur && !cur.error ? `<section class="card">
      <div class="card-head"><h2>Archive ${esc(cur.source)}</h2><span class="muted small">${plural(cur.used, 'fichier utile', 'fichiers utiles')} sur ${cur.files}${cur.skipped ? ` · ${cur.skipped} ignoré${cur.skipped > 1 ? 's' : ''}` : ''}</span></div>
      ${importBody(cur, false)}
      <div class="row-wrap">${btn(icon('check') + 'Garder ce résumé dans mon coffre', 'arch-save', '', 'primary')}${btn('Fermer', 'arch-close', '', 'ghost')}</div>
      <p class="muted small">Les formats des archives changent souvent : si une rubrique manque, c’est peut-être que ton archive n’a pas été reconnue entièrement.</p>
    </section>` : ''}
    ${s.imports.length ? `<section class="card"><h2>Archives gardées (${s.imports.length})</h2>${s.imports.map(im => `<details class="arch-saved"><summary><strong>${esc(im.source)}</strong> · ${im.date ? fmtDate(im.date) : ''} · ${plural(im.sessions.length, 'session')}, ${plural(im.apps.length, 'application')}, ${plural(im.companies.length + im.advertisers.length, 'entreprise')}</summary>${importBody(im, true, im.id)}<div class="row-end">${btn(icon('trash') + 'Supprimer ce résumé', 'arch-delete', `data-id="${esc(im.id)}"`, 'ghost sm')}</div></details>`).join('')}</section>` : ''}`;
  },
  mount(el) {
    const input = $('#arch-input', el), dir = $('#arch-dir', el), drop = $('#arch-drop', el);
    if (!input) return;
    const run = async files => {
      if (!files || !files.length) return;
      Store.ui.archiveBusy = true; Store.ui.archive = null; App.renderView(false);
      try { Store.ui.archive = await analyzeArchive(files); } catch (e) { Store.ui.archive = { error: e.message || 'Archive illisible.' }; }
      Store.ui.archiveBusy = false; App.renderView(false);
    };
    $('#arch-pick', el).addEventListener('click', () => input.click());
    $('#arch-pick-dir', el).addEventListener('click', () => dir.click());
    input.addEventListener('change', () => run([...input.files]));
    dir.addEventListener('change', () => run([...dir.files]));
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer) run([...e.dataTransfer.files]); });
  },
};
