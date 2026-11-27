'use strict';
/* Ombre — ajouts rapides : import des comptes depuis un export de gestionnaire de mots de passe (CSV),
   appareils et personnes courants. Tout est lu et traité sur l’appareil ; aucun mot de passe n’est enregistré. */

/* Lecture d’un CSV (guillemets, retours à la ligne dans les champs, séparateur , ou ;). */
function parseCSV(text) {
  text = String(text || '').replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(x => x !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(x => x !== '')) rows.push(row);
  return rows;
}

/* Domaine principal : accounts.google.com → google.com, impots.gouv.fr reste tel quel. */
const SECOND_LEVEL = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'co.nz', 'co.jp', 'com.br', 'com.tr', 'co.in', 'gouv.fr', 'asso.fr', 'com.mx', 'co.za']);
function baseDomain(host) {
  const parts = String(host || '').toLowerCase().replace(/\.$/, '').split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const last2 = parts.slice(-2).join('.');
  return SECOND_LEVEL.has(last2) ? parts.slice(-3).join('.') : last2;
}

/* Domaines reconnus → services de l’ajout rapide (catégorie et données pré-remplies). */
const DOMAIN_PRESETS = {
  'google.com': 'Google', 'gmail.com': 'Google', 'youtube.com': 'Google', 'apple.com': 'Apple', 'icloud.com': 'Apple',
  'microsoft.com': 'Microsoft', 'live.com': 'Microsoft', 'outlook.com': 'Microsoft', 'xbox.com': 'Microsoft',
  'facebook.com': 'Facebook', 'instagram.com': 'Instagram', 'whatsapp.com': 'WhatsApp', 'snapchat.com': 'Snapchat',
  'tiktok.com': 'TikTok', 'x.com': 'X (Twitter)', 'twitter.com': 'X (Twitter)', 'linkedin.com': 'LinkedIn',
  'telegram.org': 'Telegram', 'discord.com': 'Discord', 'amazon.fr': 'Amazon', 'amazon.com': 'Amazon',
  'paypal.com': 'PayPal', 'uber.com': 'Uber / VTC', 'netflix.com': 'Netflix', 'spotify.com': 'Spotify', 'steampowered.com': 'Steam / jeux', 'steamcommunity.com': 'Steam / jeux',
};

Object.assign(DOMAIN_PRESETS, PAYS.domaines || {});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Analyse l’export : regroupe par site, repère les mots de passe réutilisés et les codes 2FA enregistrés.
   Renvoie uniquement des noms de sites et des identifiants : les mots de passe ne sortent pas de cette fonction. */
function analyzePasswordExport(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) return { error: 'Le fichier est vide ou n’est pas un CSV.' };
  const head = rows[0].map(h => h.trim().toLowerCase());
  const col = names => head.findIndex(h => names.includes(h));
  const cUrl = col(['url', 'login_uri', 'web site', 'website', 'uri', 'urls', 'login url', 'site', 'adresse web']);
  const cName = col(['name', 'title', 'account', 'nom', 'titre']);
  const cUser = col(['username', 'login_username', 'login name', 'user name', 'login', 'identifiant', 'user', 'nom d’utilisateur', "nom d'utilisateur"]);
  const cMail = col(['email', 'e-mail', 'mail']);
  const cPass = col(['password', 'login_password', 'mot de passe']);
  const cOtp = col(['otpauth', 'login_totp', 'totp', 'otpsecret', 'otp', 'one-time password', 'code à usage unique']);
  const cType = col(['type']);
  if (cUrl < 0 && cName < 0) return { error: 'Format non reconnu : il faut au moins une colonne « url » ou « name ».' };

  const sites = new Map();
  const pwSites = new Map();
  for (const r of rows.slice(1)) {
    const get = i => (i >= 0 && r[i] != null ? String(r[i]).trim() : '');
    let host = '';
    const rawUrl = get(cUrl);
    if (rawUrl) {
      try {
        const u = new URL(/^[a-z][\w+.-]*:\/\//i.test(rawUrl) ? rawUrl : 'https://' + rawUrl);
        if (u.protocol === 'http:' || u.protocol === 'https:') host = u.hostname;
      } catch (e) { host = ''; }
    }
    const domain = baseDomain(host);
    const type = get(cType).toLowerCase();
    if (type && type !== 'login') continue; // notes sécurisées, cartes, identités…
    let title = get(cName);
    if (/^[\w.-]+\.[a-z]{2,}$/i.test(title)) title = ''; // un nom qui n’est qu’une adresse : on prendra le domaine
    const user0 = get(cUser) || get(cMail), pw0 = get(cPass);
    if (!host && !user0 && !pw0) continue;
    const key = domain || title.toLowerCase();
    if (!key) continue;
    const site = sites.get(key) || { key, domain, title: '', users: new Set(), hasPw: false, otp: false };
    if (!site.title && title && !/^https?:\/\//i.test(title)) site.title = title;
    const user = get(cUser) || get(cMail);
    if (user) site.users.add(user);
    const pw = get(cPass);
    if (pw) {
      site.hasPw = true;
      if (!pwSites.has(pw)) pwSites.set(pw, new Set());
      pwSites.get(pw).add(key);
    }
    if (get(cOtp)) site.otp = true;
    sites.set(key, site);
  }
  const reusedKeys = new Set();
  for (const keys of pwSites.values()) if (keys.size > 1) for (const k of keys) reusedKeys.add(k);
  pwSites.clear();

  const presets = new Map(CATALOG.accountPresets.map(p => [p[0], p]));
  const list = [...sites.values()].map(x => {
    const preset = presets.get(DOMAIN_PRESETS[x.domain]);
    return {
      key: x.key, domain: x.domain,
      name: preset ? preset[0] : (x.title || x.domain),
      category: preset ? preset[1] : 'autre',
      data: preset ? preset[2].slice() : ['email'],
      users: [...x.users],
      reused: reusedKeys.has(x.key),
      pwUnique: reusedKeys.has(x.key) ? 'no' : x.hasPw ? 'yes' : 'unknown',
      otp: x.otp,
    };
  });
  // Plusieurs domaines peuvent correspondre au même service (gmail.com et google.com) : on fusionne.
  const merged = new Map();
  for (const x of list) {
    const k = x.name.toLowerCase();
    const m = merged.get(k);
    if (!m) { merged.set(k, x); continue; }
    m.users = [...new Set(m.users.concat(x.users))];
    m.reused = m.reused || x.reused;
    m.pwUnique = m.reused ? 'no' : (m.pwUnique === 'yes' || x.pwUnique === 'yes') ? 'yes' : 'unknown';
    m.otp = m.otp || x.otp;
  }
  return { sites: [...merged.values()].sort((a, b) => (b.reused - a.reused) || a.name.localeCompare(b.name, 'fr')) };
}

function importPasswordsDialog() {
  openModal({
    title: 'Importer tes comptes depuis un gestionnaire de mots de passe',
    wide: true,
    body: `<p>Ton gestionnaire de mots de passe (ou ton navigateur) connaît déjà la liste de tes comptes. Exporte-la en <strong>CSV</strong>, puis choisis le fichier ici.</p>
      <ul class="bullets small">
        <li><strong>Ce qu’Ombre garde :</strong> le nom de chaque site et l’identifiant utilisé.</li>
        <li><strong>Ce qu’Ombre n’enregistre jamais :</strong> les mots de passe. Ils servent seulement, sur ton appareil, à repérer ceux que tu réutilises sur plusieurs sites.</li>
        <li>La double authentification n’est détectée que si ton gestionnaire stocke aussi le code : vérifie les autres comptes.</li>
      </ul>
      <details class="small"><summary>Comment exporter</summary>
        <ul class="bullets">
          <li><strong>Chrome / Edge :</strong> Gestionnaire de mots de passe › Paramètres › Exporter les mots de passe.</li>
          <li><strong>Firefox :</strong> about:logins › menu ⋯ › Exporter les identifiants.</li>
          <li><strong>Safari / Mots de passe (Mac) :</strong> app Mots de passe › Fichier › Exporter tous les mots de passe.</li>
          <li><strong>Bitwarden, 1Password, KeePass, Dashlane, Proton Pass :</strong> cherche « Exporter » et choisis le format CSV.</li>
        </ul>
      </details>
      <p class="notice warn small">Ce fichier contient tous tes mots de passe en clair. Dès l’import terminé, <strong>supprime-le et vide la corbeille</strong>.</p>`,
    footer: `<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="pick">${icon('upload')}Choisir le fichier CSV</button>`,
    onMount(m, close) {
      m.querySelector('[data-m=pick]').onclick = async () => {
        const text = await readFileText('.csv,text/csv,text/plain');
        if (!text) return;
        const res = analyzePasswordExport(text);
        if (res.error) return toast(res.error, 'err');
        close();
        importPreview(res.sites);
      };
    },
  });
}

function importPreview(sites) {
  const st = Store.state;
  const norm = v => String(v || '').trim().toLowerCase();
  const findExisting = x => st.accounts.find(a => norm(a.name) === norm(x.name) || (x.domain && a.url && baseDomain(safeHost(a.url)) === x.domain));
  const known = new Set(st.identifiers.map(i => norm(i.value)));
  const emails = [...new Set(sites.flatMap(x => x.users).filter(u => EMAIL_RE.test(u)).map(norm))].filter(e => !known.has(e));
  const pseudos = [...new Set(sites.flatMap(x => x.users).filter(u => !EMAIL_RE.test(u) && /^[^\s]{3,40}$/.test(u)).map(norm))].filter(e => !known.has(e));
  const fresh = sites.filter(x => !findExisting(x));
  const reused = sites.filter(x => x.reused).length;
  const otp = sites.filter(x => x.otp).length;
  if (!sites.length) return toast('Aucun compte trouvé dans ce fichier.', 'info');

  openModal({
    title: 'Comptes trouvés',
    wide: true,
    body: `<p><strong>${plural(sites.length, 'site')}</strong> dans le fichier, dont ${sites.length - fresh.length} déjà dans Ombre.
        ${reused ? `<strong class="bad-t">${plural(reused, 'compte')} ${reused > 1 ? 'partagent' : 'partage'} un mot de passe avec un autre site.</strong>` : 'Aucun mot de passe réutilisé : bravo.'}
        ${otp ? `${plural(otp, 'compte')} avec un code de double authentification dans ton gestionnaire.` : ''}</p>
      ${emails.length ? `<label class="check-line"><input type="checkbox" data-m="emails" checked> Ajouter ${plural(emails.length, 'adresse e-mail', 'adresses e-mail')} à mes identifiants (pour les recherches)</label>` : ''}
      ${pseudos.length ? `<label class="check-line"><input type="checkbox" data-m="pseudos"> Ajouter aussi ${plural(pseudos.length, 'pseudo')} ou numéro${pseudos.length > 1 ? 's' : ''} utilisé${pseudos.length > 1 ? 's' : ''} comme identifiant</label>` : ''}
      ${fresh.length ? `<div class="row-wrap small"><button type="button" class="link-btn" data-m="all">Tout cocher</button><button type="button" class="link-btn" data-m="none">Tout décocher</button></div>
      <div class="import-list">${fresh.map((x, i) => `<label class="pick-row"><input type="checkbox" value="${i}" checked><span class="strong">${esc(x.name)}</span><span class="muted small">${esc(x.domain || '')}</span>${x.reused ? '<span class="badge bad">réutilisé</span>' : x.pwUnique === 'yes' ? '<span class="badge ok">unique</span>' : ''}${x.otp ? '<span class="badge info">2FA</span>' : ''}</label>`).join('')}</div>` : '<p class="muted">Tous ces comptes sont déjà dans Ombre : seules les informations manquantes seront complétées.</p>'}
      <p class="notice warn small">N’oublie pas : supprime le fichier exporté et vide la corbeille.</p>`,
    footer: `<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="ok">Importer</button>`,
    onMount(m, close) {
      const boxes = () => $$('.import-list input[type=checkbox]', m);
      const all = m.querySelector('[data-m=all]'), none = m.querySelector('[data-m=none]');
      if (all) all.onclick = () => boxes().forEach(b => { b.checked = true; });
      if (none) none.onclick = () => boxes().forEach(b => { b.checked = false; });
      m.querySelector('[data-m=ok]').onclick = () => {
        const addIdent = (type, value) => {
          const ex = st.identifiers.find(i => norm(i.value) === norm(value));
          return ex || Store.upsert('identifiers', { type, value, note: 'Trouvé dans l’export du gestionnaire de mots de passe' });
        };
        const emailBox = m.querySelector('[data-m=emails]'), pseudoBox = m.querySelector('[data-m=pseudos]');
        let nIds = 0;
        if (emailBox && emailBox.checked) for (const e of emails) { addIdent('email', e); nIds++; }
        if (pseudoBox && pseudoBox.checked) for (const p of pseudos) { addIdent(/^\+?[\d\s.-]{8,}$/.test(p) ? 'telephone' : 'pseudo', p); nIds++; }
        const loginFor = x => {
          for (const u of x.users) { const i = st.identifiers.find(y => norm(y.value) === norm(u)); if (i) return i.id; }
          return '';
        };
        const picked = new Set(boxes().filter(b => b.checked).map(b => Number(b.value)));
        let added = 0, updated = 0;
        fresh.forEach((x, i) => {
          if (!picked.has(i)) return;
          Store.upsert('accounts', { name: x.name, category: x.category, data: x.data, mfa: x.otp ? 'app' : 'unknown', pwUnique: x.pwUnique,
            action: 'keep', login: loginFor(x), thirdParty: false, url: x.domain ? 'https://' + x.domain : '', note: '', lastReview: '' });
          added++;
        });
        for (const x of sites) {
          const a = findExisting(x);
          if (!a || fresh.includes(x)) continue;
          let ch = false;
          if ((!a.pwUnique || a.pwUnique === 'unknown') && x.pwUnique !== 'unknown') { a.pwUnique = x.pwUnique; ch = true; }
          if (x.reused && a.pwUnique === 'yes') { a.pwUnique = 'no'; ch = true; }
          if (x.otp && (!a.mfa || a.mfa === 'none' || a.mfa === 'unknown')) { a.mfa = 'app'; ch = true; }
          if (!a.login) { const l = loginFor(x); if (l) { a.login = l; ch = true; } }
          if (ch) updated++;
        }
        Store.log(`Import du gestionnaire de mots de passe : ${plural(added, 'compte')} ajouté${added > 1 ? 's' : ''}, ${updated} mis à jour, ${plural(nIds, 'identifiant')}`, 'ok');
        close(); App.refresh();
        toast(`${plural(added, 'compte')} ajouté${added > 1 ? 's' : ''}${updated ? `, ${updated} mis à jour` : ''}. Pense à supprimer le fichier exporté.`);
      };
    },
  });
}

function safeHost(url) { try { return new URL(url).hostname; } catch (e) { return ''; } }

/* Appareils courants. */
const DEVICE_PRESETS = [
  ['Mon téléphone', 'smartphone'], ['Mon ordinateur', 'ordinateur'], ['Ordinateur du travail', 'ordinateur'], ['Tablette', 'tablette'],
  ['Montre connectée', 'montre'], ['Enceinte connectée', 'enceinte'], ['TV ou box TV', 'tv'], ['Box internet', 'routeur'],
  ['Voiture connectée', 'voiture'], ['Caméra de surveillance', 'camera'],
];

function quickDevicesDialog() {
  const existing = new Set(Store.state.devices.map(d => d.name.toLowerCase()));
  openModal({
    title: 'Ajout rapide d’appareils',
    wide: true,
    body: `<p class="muted small">Coche les appareils que tu utilises. Tu préciseras ensuite le verrouillage, le chiffrement et qui y a accès.</p>
      <div class="chip-picks big">${DEVICE_PRESETS.map((p, i) => `<label class="pick"><input type="checkbox" value="${i}"${existing.has(p[0].toLowerCase()) ? ' disabled' : ''}><span>${esc(p[0])}${existing.has(p[0].toLowerCase()) ? ' ✓' : ''}</span></label>`).join('')}</div>`,
    footer: `<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="ok">Ajouter la sélection</button>`,
    onMount(m, close) {
      m.querySelector('[data-m=ok]').onclick = () => {
        const picks = $$('input:checked:not(:disabled)', m).map(i => DEVICE_PRESETS[Number(i.value)]);
        for (const [name, type] of picks) Store.upsert('devices', { name, type, lock: 'strong', encrypted: 'unknown', updates: 'unknown', location: 'me', spyCheck: '', note: '' });
        if (picks.length) Store.log(`${plural(picks.length, 'appareil')} ajouté${picks.length > 1 ? 's' : ''} : ${picks.map(p => p[0]).join(', ')}`, 'ok');
        close(); App.refresh();
        if (picks.length) toast('Précise maintenant le verrouillage et le chiffrement de chacun.');
      };
    },
  });
}

/* Personnes courantes : une ligne par relation, le prénom est facultatif. */
const PERSON_PRESETS = ['conjoint', 'ex', 'famille', 'ami', 'colocataire', 'employeur', 'collegue', 'prestataire'];

function quickPersonsDialog() {
  const rel = id => optLabel(CATALOG.relations, id);
  openModal({
    title: 'Ajout rapide de personnes',
    wide: true,
    body: `<p class="muted small">Coche les personnes qui ont, ou ont eu, accès à quelque chose : ton téléphone, ta position, un compte, tes clés. Le prénom est facultatif. Tu cocheras ensuite leurs accès dans la matrice.</p>
      <div class="person-picks">${PERSON_PRESETS.map((r, i) => `<div class="pp-row"><label class="check-line"><input type="checkbox" value="${i}"> ${esc(rel(r))}</label><input type="text" data-i="${i}" placeholder="Prénom ou surnom (facultatif)" autocomplete="off"></div>`).join('')}</div>`,
    footer: `<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="ok">Ajouter la sélection</button>`,
    onMount(m, close) {
      for (const inp of $$('input[type=text]', m)) inp.addEventListener('input', () => { if (inp.value.trim()) m.querySelector(`input[type=checkbox][value="${inp.dataset.i}"]`).checked = true; });
      m.querySelector('[data-m=ok]').onclick = () => {
        const picks = $$('input[type=checkbox]:checked', m).map(c => {
          const i = Number(c.value), r = PERSON_PRESETS[i];
          const name = (m.querySelector(`input[type=text][data-i="${i}"]`).value || '').trim() || rel(r);
          return { name, relation: r };
        });
        for (const p of picks) Store.upsert('persons', { name: p.name, relation: p.relation, trust: p.relation === 'ex' ? 'low' : 'neutral', access: [], accounts: [], devices: [], status: 'review', note: '' });
        if (picks.length) Store.log(`${plural(picks.length, 'personne')} ajoutée${picks.length > 1 ? 's' : ''} : ${picks.map(p => p.name).join(', ')}`, 'ok');
        close(); App.refresh();
        if (picks.length) toast('Coche maintenant leurs accès dans la matrice.');
      };
    },
  });
}
