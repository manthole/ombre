'use strict';
/* Page de tests : remplace le stockage du navigateur par un stockage en mémoire, pour que les tests
   ne lisent ni n’écrivent jamais les vraies données d’Ombre (ouvertes depuis un fichier, elles peuvent partager le même stockage). */
(function () {
  const mem = new Map();
  const fake = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: k => { mem.delete(k); },
    clear: () => mem.clear(),
    key: i => [...mem.keys()][i] || null,
    get length() { return mem.size; },
  };
  Object.defineProperty(window, 'localStorage', { value: fake, configurable: true });
})();
