'use strict';
/* Vérifie les liens d’Ombre : node tests/liens.js
   Ouvre une fois chaque lien de retrait chez les courtiers, de suppression de compte, des outils et de l’autorité du pays,
   sans cookie ni donnée personnelle, et range le résultat en trois groupes :
   - cassé : page absente (404, 410), site disparu (adresse introuvable), ou page précise qui renvoie vers la page d’accueil ;
   - à vérifier à la main : le site bloque les robots, ne répond pas ou refuse la connexion sécurisée ;
   - bon.
   Options : --rapport fichier.md écrit le rapport en Markdown (utilisé pour le ticket GitHub) ;
             --essai vérifie le script lui-même sur un faux serveur local, sans ouvrir aucun site.
   Sans dépendance (Node 18 ou plus). Sur GitHub : .github/workflows/liens.yml, une fois par mois. */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const root = path.join(__dirname, '..');
const AGENT = 'Mozilla/5.0 (compatible; Ombre, verification des liens)';
const OPTIONS = { delai: 20000, pause: 5000, parallele: 6 };

/* ---------- Liens : lus dans les données d’Ombre, dans l’ordre d’index.html ---------- */

function dataScripts() {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  return [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]).filter(s => /^js\/(pays\/[^/]+|catalog|assist)\.js$/.test(s));
}

function collect() {
  const files = dataScripts();
  const ctx = vm.createContext({ console, URL });
  ctx.window = ctx;
  const texts = {};
  for (const f of files) {
    texts[f] = fs.readFileSync(path.join(root, f), 'utf8');
    vm.runInContext(texts[f], ctx, { filename: f });
  }
  const d = vm.runInContext('({ pays: PAYS, courtiers: CATALOG.brokers, outils: CATALOG.tools, numero: CATALOG.phoneChecks, urgences: CATALOG.urgences, recuperation: CATALOG.recuperation, suppression: Object.assign({}, DELETION, PAYS.suppression || {}) })', ctx);

  const byUrl = new Map();
  const add = (groupe, nom, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//.test(url)) return;
    if (!byUrl.has(url)) byUrl.set(url, { url, usages: [], source: where(texts, url) });
    const u = byUrl.get(url).usages;
    if (!u.some(x => x.groupe === groupe && x.nom === nom)) u.push({ groupe, nom });
  };
  for (const c of d.courtiers) { add('Courtiers', c.name + ' (retrait)', c.optout); add('Courtiers', c.name + ' (recherche)', c.search); }
  for (const [nom, s] of Object.entries(d.suppression)) add('Suppression de comptes', nom, s.url);
  for (const list of Object.values(d.outils)) for (const [nom, url] of list) add('Outils', nom, url);
  for (const c of d.numero) add('Ce que ton numéro révèle', c.name, c.url);
  for (const [nom, url] of Object.entries(d.recuperation)) add('Récupération de compte', nom, url);
  const national = d.pays.urgence || { numeros: [], etapes: {} };
  for (const n of national.numeros) add('Plan d’urgence', n.t, n.url);
  for (const u of d.urgences) for (const x of u.steps.concat(national.etapes[u.id] || [])) for (const [nom, url] of x.links || []) add('Plan d’urgence', `${u.name} (${nom})`, url);
  /* Tout autre lien des données du pays (autorité, sortie rapide…), pour qu’un pays ajouté soit couvert sans rien changer ici. */
  (function walk(v, chemin) {
    if (typeof v === 'string') { if (!byUrl.has(v)) add('Pays', chemin, v); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, chemin + '[' + i + ']'));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, chemin + '.' + k);
  })(d.pays, 'PAYS');
  return [...byUrl.values()];
}

/* Fichier et ligne où le lien est écrit, pour le corriger directement. */
function where(texts, url) {
  for (const [f, t] of Object.entries(texts)) {
    const i = t.indexOf("'" + url + "'");
    if (i >= 0) return { fichier: f, ligne: t.slice(0, i).split('\n').length };
  }
  return null;
}

/* ---------- Vérification d’un lien ---------- */

const RESEAU = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET', 'TimeoutError']);

/* Lien vers une page précise qui finit sur la page d’accueil (ou /fr/, /en-gb/…) : la page a sans doute disparu. */
function homeRedirect(from, to) {
  try {
    const a = new URL(from), b = new URL(to);
    const home = p => /^\/([a-z]{2}([-_][a-z]{2})?\/?)?$/i.test(p);
    return !home(a.pathname) && home(b.pathname) && !b.search;
  } catch (e) { return false; }
}

async function once(url, o) {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(o.delai), headers: { 'User-Agent': AGENT, Accept: 'text/html,*/*;q=0.8', 'Accept-Language': 'fr,en;q=0.8' } });
    if (res.body) res.body.cancel().catch(() => {});
    const s = res.status, fin = res.url || url;
    if (s === 404 || s === 410) return { etat: 'casse', raison: `page absente (${s})` };
    if (s >= 200 && s < 400) {
      if (homeRedirect(url, fin)) return { etat: 'casse', raison: `renvoie vers la page d’accueil (${fin}) : la page a sans doute disparu` };
      return { etat: 'bon', raison: String(s) };
    }
    if (s >= 500) return { etat: 'verifier', raison: `erreur du site (${s})`, encore: true };
    if ([401, 403, 405, 406, 429, 451, 999].includes(s)) return { etat: 'verifier', raison: `bloque les robots (${s})` };
    return { etat: 'verifier', raison: `réponse inattendue (${s})` };
  } catch (e) {
    const code = (e.cause && e.cause.code) || e.name || 'erreur';
    if (code === 'ENOTFOUND') return { etat: 'casse', raison: 'site disparu (adresse introuvable)', reseau: true, encore: true };
    if (code === 'TimeoutError' || code === 'UND_ERR_CONNECT_TIMEOUT') return { etat: 'verifier', raison: `ne répond pas en ${Math.round(o.delai / 1000)} s`, reseau: true, encore: true };
    if (/CERT|SSL|TLS|SIGNATURE/i.test(code)) return { etat: 'verifier', raison: `connexion sécurisée refusée (${code})` };
    if (/redirect/i.test(String(e.cause && e.cause.message))) return { etat: 'verifier', raison: 'trop de redirections' };
    return { etat: 'verifier', raison: `injoignable (${code})`, reseau: RESEAU.has(code), encore: true };
  }
}

/* Une erreur passagère (site en panne, délai, réseau) est retentée une fois après une pause. */
async function check(url, o = OPTIONS) {
  let r = await once(url, o);
  if (r.encore) { await new Promise(ok => setTimeout(ok, o.pause)); r = await once(url, o); }
  delete r.encore;
  return r;
}

async function checkAll(list, o = OPTIONS, onEach = () => {}) {
  const out = new Array(list.length);
  let next = 0;
  const worker = async () => { while (next < list.length) { const i = next++; out[i] = Object.assign({}, list[i], await check(list[i].url, o)); onEach(out[i]); } };
  await Promise.all(Array.from({ length: Math.min(o.parallele, list.length) }, worker));
  return out;
}

/* Si la plupart des liens échouent au niveau du réseau, c’est la connexion qui manque, pas les sites. */
const offline = results => { const n = results.filter(r => r.reseau).length; return n >= 3 && n >= results.length / 2; };

/* ---------- Rapport ---------- */

function report(results, date) {
  const base = process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_SHA
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/blob/${process.env.GITHUB_SHA}/` : '';
  const cell = s => String(s).replace(/\|/g, '\\|');
  const src = r => !r.source ? '—' : base ? `[${r.source.fichier}:${r.source.ligne}](${base}${r.source.fichier}#L${r.source.ligne})` : `${r.source.fichier}:${r.source.ligne}`;
  const table = rows => ['| Lien | Utilisé dans | Problème | Fichier |', '|---|---|---|---|']
    .concat(rows.map(r => `| ${cell(r.url)} | ${cell(r.usages.map(u => u.groupe + ' › ' + u.nom).join(' ; '))} | ${cell(r.raison)} | ${src(r)} |`)).join('\n');
  /* Liens de retrait et de suppression d’abord : ce sont eux qu’on suit pour faire disparaître ses données. */
  const important = r => r.usages.some(u => u.groupe === 'Suppression de comptes' || / \(retrait\)$/.test(u.nom)) ? 0 : 1;
  const casses = results.filter(r => r.etat === 'casse'), verifier = results.filter(r => r.etat === 'verifier').sort((a, b) => important(a) - important(b));
  const out = [`Contrôle du ${date} : ${results.length} liens, **${casses.length} cassé${casses.length > 1 ? 's' : ''}**, ${verifier.length} à vérifier à la main, ${results.length - casses.length - verifier.length} bons.`, ''];
  if (casses.length) out.push('## Cassés', '', 'Trouve la nouvelle page sur le site, remplace le lien dans le fichier indiqué et mets à jour sa date `checked`.', '', table(casses), '');
  if (verifier.length) out.push(`<details><summary>À vérifier à la main (${verifier.length})</summary>`, '', 'Ces sites bloquent les robots ou n’ont pas répondu normalement : ouvre chaque lien dans ton navigateur. S’il marche, rien à faire. Les liens de retrait et de suppression sont en premier.', '', table(verifier), '', '</details>', '');
  if (!casses.length && !verifier.length) out.push('Tous les liens répondent.', '');
  out.push('_Contrôle fait par `.github/workflows/liens.yml` une fois par mois. Le ticket « Liens à vérifier » s’ouvre quand un lien est cassé et se ferme tout seul quand il n’y en a plus._');
  return { texte: out.join('\n'), casses: casses.length, verifier: verifier.length };
}

/* ---------- Essai du script sur un faux serveur local ---------- */

async function essai() {
  const assert = require('assert');
  const list = collect();
  assert(list.length >= 40, 'trop peu de liens trouvés : ' + list.length);
  for (const l of list) {
    assert(/^https:\/\//.test(l.url) || /^http:\/\//.test(l.url), 'lien invalide : ' + l.url);
    assert(l.source, 'lien introuvable dans les fichiers : ' + l.url);
  }
  assert(list.some(l => l.usages.some(u => u.groupe === 'Courtiers')) && list.some(l => l.usages.some(u => u.groupe === 'Suppression de comptes')), 'courtiers ou suppressions absents');

  const server = http.createServer((req, res) => {
    const route = {
      '/bon': () => { res.writeHead(200); res.end('ok'); },
      '/absent': () => { res.writeHead(404); res.end(); },
      '/parti': () => { res.writeHead(410); res.end(); },
      '/robots': () => { res.writeHead(403); res.end(); },
      '/trop': () => { res.writeHead(429); res.end(); },
      '/panne': () => { res.writeHead(503); res.end(); },
      '/lent': () => setTimeout(() => { res.writeHead(200); res.end(); }, 1500),
      '/demenage': () => { res.writeHead(301, { Location: '/nouvelle-page' }); res.end(); },
      '/nouvelle-page': () => { res.writeHead(200); res.end(); },
      '/supprime': () => { res.writeHead(302, { Location: '/fr/' }); res.end(); },
      '/fr/': () => { res.writeHead(200); res.end(); },
      '/boucle': () => { res.writeHead(302, { Location: '/boucle' }); res.end(); },
    }[req.url];
    if (route) route(); else { res.writeHead(404); res.end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const o = { delai: 500, pause: 10, parallele: 4 };
  const u = p => `http://127.0.0.1:${server.address().port}${p}`;
  const expect = {
    '/bon': 'bon', '/absent': 'casse', '/parti': 'casse', '/robots': 'verifier', '/trop': 'verifier', '/panne': 'verifier',
    '/lent': 'verifier', '/demenage': 'bon', '/supprime': 'casse', '/boucle': 'verifier',
  };
  const results = await checkAll(Object.keys(expect).map(p => ({ url: u(p), usages: [{ groupe: 'Essai', nom: p }], source: null })), o);
  server.close();
  for (const r of results) assert.strictEqual(r.etat, expect[new URL(r.url).pathname], r.url + ' : ' + r.raison);
  const dead = await check('https://ombre-essai.invalid/page', o);
  assert.strictEqual(dead.etat, 'casse', 'site disparu : ' + dead.raison);
  assert(offline([dead, dead, dead, results[0]]) && !offline(results), 'détection de connexion absente');
  const rep = report(results.concat([Object.assign({ url: 'https://ombre-essai.invalid/page', usages: [{ groupe: 'Essai', nom: 'a | b' }], source: { fichier: 'js/x.js', ligne: 3 } }, dead)]), '2026-01-01');
  assert.strictEqual(rep.casses, 4);
  assert.strictEqual(rep.verifier, 5);
  assert(rep.texte.includes('a \\| b') && rep.texte.includes('js/x.js:3'), 'rapport mal formé');
  console.log(`✓ essai du contrôle des liens : ${list.length} liens trouvés dans les données, ${results.length + 1} cas vérifiés`);
}

/* ---------- Lancement ---------- */

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--essai')) return essai();
  const list = collect();
  console.log(`${list.length} liens à vérifier…`);
  const results = await checkAll(list, OPTIONS, r => { if (r.etat !== 'bon') console.log(`  ${r.etat === 'casse' ? '✗' : '?'} ${r.url} — ${r.raison}`); });
  if (offline(results)) {
    console.error('La plupart des liens sont injoignables : pas de connexion à Internet ? Aucun rapport écrit.');
    process.exitCode = 2;
    return;
  }
  const rep = report(results, new Date().toISOString().slice(0, 10));
  const i = args.indexOf('--rapport');
  if (i >= 0 && args[i + 1]) fs.writeFileSync(args[i + 1], rep.texte + '\n');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `casses=${rep.casses}\nverifier=${rep.verifier}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '# Liens d’Ombre\n\n' + rep.texte + '\n');
  console.log('\n' + rep.texte);
}

main().then(() => process.exit(), e => { console.error(e); process.exit(2); });
