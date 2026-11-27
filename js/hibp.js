'use strict';
/* Ombre — comptes touchés par une fuite connue. La liste publique des fuites de Have I Been Pwned est téléchargée
   en entier, seulement si tu le demandes, puis comparée à tes comptes sur ton appareil : rien de toi n’est envoyé.
   Données : Have I Been Pwned (haveibeenpwned.com), licence Creative Commons Attribution 4.0. */

const HIBP_URL = 'https://haveibeenpwned.com/api/v3/breaches';
const HIBP_KEY = 'ombre.hibp.v1';
const HIBP_DATA = { 'Email addresses': ['Adresses e-mail', 'email'], 'Passwords': ['Mots de passe', 'mdp'], 'Usernames': ['Noms d’utilisateur', 'autre'], 'Names': ['Noms', 'autre'],
  'Phone numbers': ['Numéros de téléphone', 'telephone'], 'Physical addresses': ['Adresses postales', 'adresse'], 'Dates of birth': ['Dates de naissance', 'naissance'], 'IP addresses': ['Adresses IP', 'ip'],
  'Genders': ['Genre', 'autre'], 'Geographic locations': ['Lieux', 'adresse'], 'Credit cards': ['Cartes bancaires', 'bancaire'], 'Partial credit card data': ['Données de carte bancaire', 'bancaire'],
  'Bank account numbers': ['Numéros de compte bancaire', 'bancaire'], 'Security questions and answers': ['Questions de sécurité', 'mdp'], 'Password hints': ['Indices de mot de passe', 'mdp'],
  'Government issued IDs': ['Pièces d’identité', 'piece'], 'Health insurance information': ['Assurance santé', 'sante'], 'Social media profiles': ['Profils de réseaux sociaux', 'autre'],
  'Job titles': ['Postes', 'autre'], 'Employers': ['Employeurs', 'autre'], 'Private messages': ['Messages privés', 'autre'], 'Auth tokens': ['Jetons de connexion', 'mdp'], 'Device information': ['Informations sur l’appareil', 'autre'] };
const hibpLabel = d => (HIBP_DATA[d] ? HIBP_DATA[d][0] : d);

let hibpCache;
/* Liste gardée sur cet appareil (données publiques, hors du coffre) : format compact et vérifié. */
function hibpList() {
  if (hibpCache !== undefined) return hibpCache;
  try { const o = JSON.parse(localStorage.getItem(HIBP_KEY) || 'null'); hibpCache = o && Array.isArray(o.list) ? o : null; } catch (e) { hibpCache = null; }
  return hibpCache;
}
function hibpCompact(raw) {
  if (!Array.isArray(raw)) throw new Error('Réponse inattendue');
  const s = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  return raw.filter(b => b && typeof b === 'object' && typeof b.Name === 'string' && !b.IsFabricated).slice(0, 5000).map(b => ({
    n: s(b.Name, 80), t: s(b.Title, 120) || s(b.Name, 80), d: s(b.Domain, 120).toLowerCase(), bd: /^\d{4}-\d{2}-\d{2}$/.test(b.BreachDate) ? b.BreachDate : '',
    dc: (Array.isArray(b.DataClasses) ? b.DataClasses : []).filter(x => typeof x === 'string').slice(0, 30).map(x => x.slice(0, 60)),
    c: Number(b.PwnCount) || 0, v: !!b.IsVerified, sp: !!b.IsSpamList,
  }));
}
async function hibpDownload() {
  const res = await fetch(HIBP_URL, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!res.ok) throw new Error(`Le site a répondu ${res.status}.`);
  const list = hibpCompact(await res.json());
  const o = { fetchedAt: todayISO(), list };
  hibpCache = o;
  try { localStorage.setItem(HIBP_KEY, JSON.stringify(o)); } catch (e) { /* liste gardée pour cette session seulement */ }
  return o;
}

const normName = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
/* Domaines connus d’un compte : son lien, puis les domaines du service (import des gestionnaires de mots de passe). */
function accountDomains(a) {
  const out = new Set();
  const host = typeof safeHost === 'function' ? safeHost(a.url || '') : '';
  if (host) out.add(baseDomain(host));
  if (typeof DOMAIN_PRESETS === 'object') for (const [dom, name] of Object.entries(DOMAIN_PRESETS)) if (name === a.name) out.add(dom);
  return out;
}
/* Associe tes comptes aux fuites connues : par domaine, ou par nom exact du service. */
function knownBreachMatches(s, list) {
  const L = list || (hibpList() || {}).list;
  if (!L || !L.length) return [];
  const byDomain = new Map(), byName = new Map();
  for (const b of L) {
    if (b.d) { const k = baseDomain(b.d); if (!byDomain.has(k)) byDomain.set(k, []); byDomain.get(k).push(b); }
    for (const k of new Set([normName(b.n), normName(b.t)])) if (k.length >= 4) { if (!byName.has(k)) byName.set(k, []); byName.get(k).push(b); }
  }
  const noted = new Set(s.breaches.map(b => normName(b.service)));
  const out = [];
  for (const a of s.accounts) {
    if (a.action === 'deleted') continue;
    const found = new Map();
    for (const d of accountDomains(a)) for (const b of byDomain.get(d) || []) found.set(b.n, b);
    const nn = normName(a.name);
    if (nn.length >= 4) for (const b of byName.get(nn) || []) found.set(b.n, b);
    for (const b of found.values()) out.push({ account: a, breach: b, noted: noted.has(normName(b.t)) || noted.has(normName(b.n)) });
  }
  return out.sort((x, y) => (y.breach.bd || '').localeCompare(x.breach.bd || ''));
}

function hibpCard(s) {
  const o = hibpList();
  const src = `<p class="muted small">Source : ${extLink('https://haveibeenpwned.com', 'Have I Been Pwned')}, licence ${extLink('https://creativecommons.org/licenses/by/4.0/deed.fr', 'CC BY 4.0')}.</p>`;
  if (!o) return `<section class="card">
    <h2>Tes comptes dans les fuites connues</h2>
    <p class="small">Ombre peut télécharger la liste publique des fuites de données connues (plus de 1 000 services, environ 1 Mo), puis la comparer à tes comptes <strong>sur ton appareil</strong>. Rien de toi n’est envoyé : c’est la liste entière qui est téléchargée. Comme pour toute visite, le site voit ton adresse IP.</p>
    <div class="row-wrap">${btn(icon('download') + 'Télécharger la liste des fuites connues', 'hibp-load', '', 'primary')}</div>${src}</section>`;
  const m = knownBreachMatches(s);
  const accounts = new Set(m.map(x => x.account.id)).size;
  const live = s.accounts.filter(a => a.action !== 'deleted').length;
  return `<section class="card">
    <div class="card-head"><h2>Tes comptes dans les fuites connues</h2><span class="muted small">Liste du ${fmtDate(o.fetchedAt)} · ${o.list.length.toLocaleString('fr-FR')} fuites</span></div>
    <p>${accounts ? `<strong class="bad-t">${plural(accounts, 'de tes comptes', 'de tes comptes')}</strong> sur ${live} ${accounts > 1 ? 'apparaissent' : 'apparaît'} dans une fuite connue.` : `Aucun de tes ${plural(live, 'compte')} n’apparaît dans une fuite connue.`}</p>
    ${m.length ? `<div class="table-wrap"><table class="table small"><thead><tr><th>Compte</th><th>Fuite</th><th>Données exposées</th><th></th></tr></thead><tbody>${m.map((x, i) => `<tr>
      <td class="strong">${esc(x.account.name)}</td>
      <td>${esc(x.breach.t)}<div class="muted">${x.breach.bd ? fmtDate(x.breach.bd) : ''}${x.breach.c ? ` · ${x.breach.c.toLocaleString('fr-FR')} comptes` : ''}${x.breach.sp ? ' · liste de spam' : ''}</div></td>
      <td>${x.breach.dc.slice(0, 6).map(d => `<span class="chip">${esc(hibpLabel(d))}</span>`).join(' ')}</td>
      <td class="row-actions">${x.noted ? badge('Notée', 'ok') : btn('Noter cette fuite', 'hibp-note', `data-i="${i}"`, 'ghost sm')}</td></tr>`).join('')}</tbody></table></div>
      <p class="small">Pour chaque fuite : change le mot de passe de ce compte et de tous ceux qui utilisaient le même, puis active la double authentification. Une fuite ancienne reste dangereuse si le mot de passe n’a jamais changé.</p>` : ''}
    <p class="muted small">La comparaison se fait par nom de service et par site : un compte au nom différent peut échapper à la recherche.</p>
    <div class="row-wrap">${btn('Mettre à jour la liste', 'hibp-load', '', 'ghost sm')}${btn('Effacer la liste de cet appareil', 'hibp-clear', '', 'ghost sm')}</div>${src}</section>`;
}
