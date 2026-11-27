'use strict';
/* Lance les tests d’Ombre avec Node (18 ou plus), sans dépendance : node tests/run.js
   Les scripts de l’application sont chargés dans l’ordre d’index.html, avec un navigateur minimal simulé. */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);

const store = new Map();
const noop = () => {};
const el = () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop }, setAttribute: noop, getAttribute: () => null, removeAttribute: noop, remove: noop, appendChild: noop, append: noop, addEventListener: noop, querySelector: () => null, querySelectorAll: () => [] });
const ctx = {
  console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: noop, URL, TextEncoder, TextDecoder, btoa, atob,
  Blob, File, Response, ReadableStream, DecompressionStream, CompressionStream,
  crypto: globalThis.crypto,
  localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear(), key: i => [...store.keys()][i] || null, get length() { return store.size; } },
  navigator: { language: 'fr-FR', languages: ['fr-FR'] },
  location: { hash: '', protocol: 'file:', href: 'file:///index.html' },
  matchMedia: () => ({ matches: false, addEventListener: noop }),
  addEventListener: noop, removeEventListener: noop,
  document: { addEventListener: noop, createElement: el, createElementNS: el, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, body: el(), documentElement: el() },
};
ctx.window = ctx;
const read = f => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch (e) { return ''; } };
ctx.TEST_FILES = { 'index.html': html, 'tests/index.html': read('tests/index.html'), 'sw.js': read('sw.js'), 'manifest.webmanifest': read('manifest.webmanifest'), 'js/compat.js': read('js/compat.js') };
ctx.RUN_ISOLATED = (src, globals) => { const c = vm.createContext(Object.assign({}, globals)); c.window = c; vm.runInContext(src, c); return c; };
ctx.FILE_EXISTS = f => fs.existsSync(path.join(root, f));
vm.createContext(ctx);

for (const src of scripts.concat(['tests/tests.js'])) {
  vm.runInContext(fs.readFileSync(path.join(root, src), 'utf8'), ctx, { filename: src });
}

(async () => {
  const tests = vm.runInContext('TESTS', ctx);
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`  ✓ ${t.name}`);
    } catch (e) {
      failed++;
      console.log(`  ✗ ${t.name}\n      ${e && e.message ? e.message : e}`);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} tests réussis`);
  process.exit(failed ? 1 : 0);
})();
