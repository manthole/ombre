'use strict';
/* Lance les tests dans le navigateur et affiche le résultat. */
(async () => {
  const list = document.getElementById('results');
  const summary = document.getElementById('summary');
  let failed = 0;
  for (const t of TESTS) {
    const li = document.createElement('li');
    li.textContent = t.name;
    try {
      await t.fn();
      li.className = 'ok';
    } catch (e) {
      failed++;
      li.className = 'bad';
      const small = document.createElement('small');
      small.textContent = e && e.message ? e.message : String(e);
      li.appendChild(small);
    }
    list.appendChild(li);
  }
  summary.textContent = `${TESTS.length - failed}/${TESTS.length} tests réussis`;
  summary.className = failed ? 'bad' : 'ok';
  document.title = `${failed ? '✗' : '✓'} Tests · Ombre`;
})();
