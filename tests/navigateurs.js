'use strict';
/* Tests d’Ombre dans de vrais navigateurs (moteurs de Chrome, Firefox et Safari) avec Playwright.
   Sur GitHub, ils tournent tout seuls : voir .github/workflows/navigateurs.yml.
   Sur ton ordinateur :
     npm install --no-save playwright@1.62.1
     npx playwright install chromium firefox webkit
     node tests/navigateurs.js                 (les trois moteurs)
     node tests/navigateurs.js firefox         (un seul)
   OMBRE_CANAL=chrome (ou msedge) utilise le Chrome ou l’Edge déjà installé au lieu du Chromium de Playwright.
   En cas d’échec, une capture d’écran est enregistrée dans tests/captures/. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const playwright = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'captures');
const APP = pathToFileURL(path.join(ROOT, 'index.html')).href;
const SUITE = pathToFileURL(path.join(ROOT, 'tests', 'index.html')).href;
const PW = 'phrase-de-test-navigateur-2027';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

/* Petit serveur local (127.0.0.1 seulement) pour tester la version installable : manifeste et service worker. */
function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      let rel = decodeURIComponent(new URL(req.url, 'http://local').pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(ROOT, path.normalize(rel));
      if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(data);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

let failures = 0, engine = '';
async function step(label, page, fn) {
  let ok = false, detail = '';
  // Chaque vérification repart d’un écran propre : une fenêtre restée ouverte après un échec ne doit pas faire échouer les suivantes.
  try { for (let i = 0; i < 3 && await page.locator('.modal').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } } catch (e) { /* page fermée */ }
  try {
    const r = await fn();
    ok = r === undefined || r === true || (Array.isArray(r) && r[0]);
    if (Array.isArray(r) && !r[0]) detail = r[1];
  } catch (e) { detail = String(e && e.message || e).split('\n')[0]; }
  console.log(`  ${ok ? '✓' : '✗'} ${label}${ok || !detail ? '' : ' — ' + String(detail).slice(0, 400)}`);
  if (!ok) {
    failures++;
    // Sur GitHub, l’échec devient une annotation : lisible sur la page du contrôle, même sans être connecté.
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${engine} : ${label.replace(/[:,\r\n]/g, ' ')}::${String(detail || 'échec').slice(0, 400).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
    try { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, `${engine.replace(/[^a-z0-9]+/gi, "-")}-${label.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.png`) }); } catch (e) { /* page fermée */ }
  }
  return ok;
}

/* Erreurs JavaScript et blocages par la politique de sécurité (CSP), relevés sur toutes les pages. */
async function watch(context) {
  const errors = [];
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  context.on('page', p => p.on('pageerror', e => errors.push(e.message)));
  return errors;
}
const csp = page => page.evaluate(() => window.__csp || []);
const go = (page, screen) => page.evaluate(v => { location.hash = '#/' + v; }, screen).then(() => page.waitForTimeout(250));
const main = page => page.locator('#main').innerText();

async function run(name) {
  engine = name + (name === 'chromium' && process.env.OMBRE_CANAL ? ` (${process.env.OMBRE_CANAL})` : '');
  const browser = await playwright[name].launch(name === 'chromium' && process.env.OMBRE_CANAL ? { channel: process.env.OMBRE_CANAL } : {});
  console.log(`\n${engine} ${browser.version()}`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark', locale: 'fr-FR' });
  const errors = await watch(context);
  const srv = await serve();
  const HTTP = `http://127.0.0.1:${srv.address().port}`;

  /* 1. La suite de tests, ouverte comme un fichier puis par le serveur local. */
  const suite = await context.newPage();
  for (const [where, url] of [['fichier', SUITE], ['serveur local', HTTP + '/tests/index.html']]) {
    await step(`Suite de tests (${where})`, suite, async () => {
      await suite.goto(url);
      await suite.waitForFunction(() => /^[✓✗]/.test(document.title), null, { timeout: 240000 });
      const r = await suite.evaluate(() => ({ title: document.title, summary: document.getElementById('summary').textContent, failed: [...document.querySelectorAll('#results li.bad')].map(li => li.textContent) }));
      console.log(`    ${r.summary}`);
      return [r.title.startsWith('✓'), r.failed.join(' | ')];
    });
  }
  // Fichiers de test fabriqués par la page de tests : une vraie image JPEG (dessinée) avec position GPS, et un document Word
  const jpeg = Buffer.from(await suite.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 48;
    const g = c.getContext('2d'); g.fillStyle = '#3a6'; g.fillRect(0, 0, 64, 48);
    const real = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
    const exif = exifJpeg(), app1 = exif.subarray(2, exif.length - 2); // bloc EXIF seul, sans début ni fin d’image
    const out = new Uint8Array(real.length + app1.length);
    out.set(real.subarray(0, 2)); out.set(app1, 2); out.set(real.subarray(2), 2 + app1.length);
    return Array.from(out);
  }));
  const docx = Buffer.from(await suite.evaluate(async () => Array.from(new Uint8Array(await (await fakeDocx()).arrayBuffer()))));

  /* 2. L’application ouverte comme un fichier téléchargé (usage normal). */
  const page = await context.newPage();
  await page.goto(APP);
  await step('Écran d’accueil, thème sombre par défaut', page, async () => {
    await page.waitForSelector('#welcome-form', { timeout: 15000 });
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    return [theme === 'dark', theme];
  });
  await step('Création d’un coffre chiffré', page, async () => {
    await page.fill('#welcome-form input[name=pw]', PW);
    await page.fill('#welcome-form input[name=pw2]', PW);
    await page.click('#welcome-form button[type=submit]');
    await page.waitForSelector('.shell', { timeout: 60000 });
    const badge = await page.locator('.local-badge').innerText();
    return [badge.includes('Chiffré'), badge];
  });
  await step('Ajout d’un identifiant, rien en clair dans le stockage', page, async () => {
    await page.click('[data-act="add"][data-coll="identifiers"]');
    await page.fill('.modal input[name=f-value]', 'Camille Martin');
    await page.click('.modal [data-m=save]');
    await page.waitForFunction(() => document.querySelector('#main').innerText.includes('Camille Martin'), null, { timeout: 15000 });
    const raw = await page.evaluate(() => Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join(' '));
    return [!raw.includes('Camille') && raw.includes('ombre.v1'), 'données en clair ou absentes'];
  });
  await step('Rechargement : coffre verrouillé, mauvais mot de passe refusé, bon accepté', page, async () => {
    await page.goto(APP + '?r=1');
    await page.waitForSelector('#lock-form', { timeout: 15000 });
    await page.fill('#lock-form input[name=pw]', 'mauvais-mot-de-passe');
    await page.click('#lock-form button[type=submit]');
    await page.getByText('Mot de passe incorrect.').waitFor({ timeout: 60000 });
    await page.fill('#lock-form input[name=pw]', PW);
    await page.click('#lock-form button[type=submit]');
    await page.waitForSelector('.shell', { timeout: 60000 });
  });
  await step('Tous les écrans du menu s’affichent', page, async () => {
    const empty = [];
    for (const v of await page.evaluate(() => [...document.querySelectorAll('[data-nav]')].map(a => a.dataset.nav))) {
      await go(page, v);
      if (v === 'navigateur') await page.waitForTimeout(1500);
      if ((await main(page)).trim().length < 40) empty.push(v);
    }
    return [!empty.length, 'vides : ' + empty.join(', ')];
  });
  await step('Recherche globale (Ctrl K) : ouvre la fiche trouvée', page, async () => {
    await go(page, 'dashboard');
    await page.keyboard.press('Control+K');
    await page.fill('#pal-q', 'camille');
    await page.waitForSelector('#pal-list li[role=option]', { timeout: 5000 });
    await page.keyboard.press('Enter');
    const v = await page.inputValue('.modal input[name=f-value]', { timeout: 5000 });
    await page.click('.modal [data-close]');
    return [v === 'Camille Martin', v];
  });
  await step('Suppression puis « Annuler » : l’identifiant revient', page, async () => {
    await go(page, 'identite');
    await page.click('[data-act="edit"][data-coll="identifiers"]');
    await page.click('.modal [data-m=del]');
    await page.waitForFunction(() => !document.querySelector('#main').innerText.includes('Camille Martin'), null, { timeout: 5000 });
    await page.click('.toast-action button');
    await page.waitForFunction(() => document.querySelector('#main').innerText.includes('Camille Martin'), null, { timeout: 5000 });
  });
  await step('Deux onglets : rien ne se perd, l’écran suit', page, async () => {
    const second = await context.newPage();
    const add = async (p, v) => {
      await go(p, 'identite');
      await p.click('[data-act="add"][data-coll="identifiers"]');
      await p.fill('.modal input[name=f-value]', v);
      await p.click('.modal [data-m=save]');
    };
    const open = async p => {
      await p.goto(APP + '?onglet=' + Date.now());
      await p.fill('#lock-form input[name=pw]', PW);
      await p.click('#lock-form button[type=submit]');
      await p.waitForSelector('.shell', { timeout: 60000 });
    };
    try {
      await open(second);
      await add(page, 'Ajout onglet A');
      await add(second, 'Ajout onglet B');
      await second.evaluate(() => Store._chain.then(() => true));
      await page.evaluate(() => Store.sync().then(() => true));
      await page.waitForFunction(() => document.querySelector('#main').innerText.includes('Ajout onglet B'), null, { timeout: 5000 });
      await second.goto('about:blank');
      await open(second);
      const r = await second.evaluate(() => Store.state.identifiers.map(i => i.value).sort().join(', '));
      return [r === 'Ajout onglet A, Ajout onglet B, Camille Martin', r];
    } finally { await second.close(); }
  });
  await step('Verrouillage avec une fenêtre ouverte : le mot de passe reste accessible', page, async () => {
    await page.keyboard.press('Control+K');
    await page.waitForSelector('#pal-q');
    await page.evaluate(() => lockNow());
    await page.click('#lock-form input[name=pw]', { timeout: 5000 });
    await page.fill('#lock-form input[name=pw]', PW);
    await page.click('#lock-form button[type=submit]');
    await page.waitForSelector('.shell', { timeout: 60000 });
  });
  await step('Plan d’urgence : la fiche imprimée ne montre pas le plan « harcèlement »', page, async () => {
    await go(page, 'urgence');
    await page.click('[data-act=plan-pick][data-id=harcelement]');
    await page.click('input[data-id=harc1]');
    await page.emulateMedia({ media: 'print' });
    const r = await page.evaluate(() => ({ plan: document.getElementById('plan').getClientRects().length, fiche: document.getElementById('fiche').innerText }));
    await page.emulateMedia({ media: 'screen' });
    return [r.plan === 0 && r.fiche.includes('0 892 705 705') && !/harcèlement|3919/i.test(r.fiche), JSON.stringify(r).slice(0, 200)];
  });
  await step('Nettoyeur de photos : position trouvée, copie propre vérifiée', page, async () => {
    await go(page, 'photos');
    await page.setInputFiles('#photo-input', { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await page.waitForSelector('.photo-card p.ok-t, .photo-card p.bad-t', { timeout: 20000 });
    const t = await page.locator('.photo-card').first().innerText();
    return [/révèle où elle a été prise/.test(t) && /aucune métadonnée/.test(t) && await page.locator('.photo-card a[download]').count() > 0, t.slice(0, 200)];
  });
  await step('Nettoyeur de documents : Word nettoyé et vérifié', page, async () => {
    await go(page, 'documents');
    await page.setInputFiles('#doc-input', { name: 'budget.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx });
    await page.waitForSelector('.photo-card .ok-t, .photo-card .bad-t', { timeout: 20000 });
    const t = await page.locator('.photo-card').first().innerText();
    return [t.includes('Copie vérifiée'), t.slice(0, 200)];
  });
  await step('Nettoyeur de liens', page, async () => {
    await go(page, 'liens');
    await page.fill('#link-input', 'https://www.exemple.fr/a?id=1&utm_source=x&fbclid=y');
    await page.waitForFunction(() => (document.querySelector('.link-clean code') || {}).textContent === 'https://www.exemple.fr/a?id=1', null, { timeout: 5000 });
  });
  await step('Analyseur d’e-mails : hameçonnage repéré', page, async () => {
    await go(page, 'email');
    await page.fill('#mail-input', 'Authentication-Results: mx.example.org; spf=fail; dkim=none; dmarc=fail\nFrom: "service@banque.example" <x@autre.example>\nTo: a@example.com\nSubject: Urgent\nContent-Type: text/html\n\n<a href="http://192.0.2.1/">https://www.banque.example/</a><img src="https://t.example.net/open" width="1" height="1">');
    await page.waitForFunction(() => document.querySelectorAll('.signals li').length >= 4, null, { timeout: 5000 });
    const verdict = await page.locator('.card-head .badge').first().innerText();
    return [/hameçonnage/i.test(verdict), verdict];
  });
  await step('Mode démo : données fictives affichées, rien d’écrit', page, async () => {
    await page.goto(APP + '?demo');
    await page.waitForSelector('.demo-banner', { timeout: 15000 });
    const before = await page.evaluate(() => localStorage.getItem('ombre.v1'));
    const chart = await page.locator('.h-svg').count();
    await go(page, 'identite');
    await page.click('[data-act="add"][data-coll="identifiers"]');
    await page.fill('.modal input[name=f-value]', 'Ajout pendant la démo');
    await page.click('.modal [data-m=save]');
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => localStorage.getItem('ombre.v1'));
    return [chart > 0 && before === after, `courbe ${chart}, stockage ${before === after ? 'inchangé' : 'modifié'}`];
  });
  await step('Aucun blocage par la politique de sécurité (fichier)', page, async () => { const v = await csp(page); return [!v.length, v.join(' | ')]; });

  /* 3. Téléphone : aucun écran ne déborde sur le côté. */
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, colorScheme: 'dark', locale: 'fr-FR' });
  const phoneErrors = await watch(phone);
  const mobile = await phone.newPage();
  await step('Téléphone (375 px) : aucun écran ne déborde', mobile, async () => {
    await mobile.goto(APP + '?demo');
    await mobile.waitForSelector('.demo-banner', { timeout: 15000 });
    const wide = [];
    for (const v of await mobile.evaluate(() => [...document.querySelectorAll('[data-nav]')].map(a => a.dataset.nav))) {
      await go(mobile, v);
      const over = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 1) wide.push(`${v} (+${over} px)`);
    }
    return [!wide.length, wide.join(', ')];
  });

  /* 4. Version installable, servie par le serveur local : manifeste et service worker. */
  const web = await context.newPage();
  await step('Version installable : manifeste et service worker', web, async () => {
    await web.goto(HTTP + '/index.html?demo');
    await web.waitForSelector('.demo-banner', { timeout: 15000 });
    const r = await web.evaluate(async () => {
      const manifest = !!document.querySelector('link[rel=manifest]');
      if (!('serviceWorker' in navigator)) return { manifest, sw: 'non pris en charge' };
      const ready = await Promise.race([navigator.serviceWorker.ready.then(() => 'actif'), new Promise(r => setTimeout(() => r('absent'), 15000))]);
      return { manifest, sw: ready };
    });
    if (r.sw === 'non pris en charge') console.log('    (service worker non pris en charge par ce moteur de test)');
    return [r.manifest && r.sw !== 'absent', JSON.stringify(r)];
  });
  await step('Aucun blocage par la politique de sécurité (serveur local)', web, async () => { const v = await csp(web); return [!v.length, v.join(' | ')]; });
  await step('Aucune erreur JavaScript', page, () => { const all = errors.concat(phoneErrors); return [!all.length, all.slice(0, 5).join(' | ')]; });

  srv.close();
  await browser.close();
}

(async () => {
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'firefox', 'webkit'];
  for (const name of wanted) {
    if (!['chromium', 'firefox', 'webkit'].includes(name)) { console.error(`Moteur inconnu : ${name} (chromium, firefox ou webkit)`); process.exit(2); }
    try { await run(name); } catch (e) { failures++; console.log(`  ✗ ${name} n’a pas pu être lancé — ${String(e.message).split('\n')[0]}`); }
  }
  console.log(failures ? `\n${failures} vérification${failures > 1 ? 's' : ''} en échec` : '\nTout est bon.');
  process.exit(failures ? 1 : 0);
})();
