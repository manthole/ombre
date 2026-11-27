'use strict';
/* Ombre — carnet d’alias et journal du spam. Une adresse (ou un numéro) différente par service :
   quand du spam arrive sur un alias, on sait quel service l’a vendu, partagé ou perdu. */

const ALIAS_TOOLS = [['Firefox Relay', 'https://relay.firefox.com'], ['SimpleLogin', 'https://simplelogin.io'], ['addy.io', 'https://addy.io']];

Views.alias = {
  title: 'Alias et spam',
  render(s) {
    const stats = Analysis.aliasStats(s);
    const leaks = s.aliases.filter(a => (stats[a.id] || {}).count);
    const aliasRows = s.aliases.map(a => {
      const st = stats[a.id] || { count: 0 };
      return `<tr data-q="${esc((a.value + ' ' + a.givenTo).toLowerCase())}">
        <td><div class="strong">${esc(a.value)}</div><div class="muted small">${esc(optLabel(CATALOG.aliasKinds, a.kind))}${a.date ? ' · créé le ' + fmtDate(a.date) : ''}</div></td>
        <td>${esc(a.givenTo || '—')}</td>
        <td>${st.count ? badge(plural(st.count, 'spam'), 'bad') : '<span class="muted">0</span>'}</td>
        <td>${st.count ? badge('Fuite probable', 'bad') : badge('Aucun spam', 'ok')}</td>
        <td class="row-actions">${btn('Noter un spam', 'add-spam', `data-alias="${esc(a.id)}"`, 'ghost sm')}${editBtn('aliases', a.id)}</td>
      </tr>`;
    }).join('');
    const spamRows = s.spam.slice().sort((x, y) => ((y.date || '') > (x.date || '') ? 1 : -1)).map(m => {
      const a = Store.get('aliases', m.aliasId);
      const req = m.requestId ? Store.get('requests', m.requestId) : null;
      return `<tr>
        <td>${m.date ? fmtDate(m.date) : '—'}</td>
        <td>${a ? esc(a.value) : '<span class="muted">—</span>'}${a && a.givenTo ? `<div class="muted small">donné à ${esc(a.givenTo)}</div>` : ''}</td>
        <td><div>${esc(m.sender || '—')}</div><div class="muted small">${esc(optLabel(CATALOG.spamChannels, m.channel))}${m.subject ? ' · ' + esc(m.subject) : ''}</div></td>
        <td>${req ? badge(optLabel(CATALOG.requestStatuses, req.status), toneFor[req.status] || 'info') : '<span class="muted">—</span>'}</td>
        <td class="row-actions">${req ? `<a class="btn ghost sm" href="#/demandes">Voir la demande</a>` : btn('D’où vient mon adresse ?', 'spam-origin', `data-id="${esc(m.id)}"`, 'ghost sm')}${editBtn('spam', m.id)}</td>
      </tr>`;
    }).join('');
    return pageHead('Alias et spam', 'Donne une adresse différente à chaque service. Quand du spam arrive sur l’une d’elles, tu sais qui l’a vendue, partagée ou perdue.',
      btn(icon('plus') + 'Noter un spam', 'add-spam', '', 'ghost') + btn(icon('plus') + 'Ajouter un alias', 'add', 'data-coll="aliases"', 'primary')) + `
    ${leaks.map(a => {
      const st = stats[a.id];
      return `<div class="notice bad notice-action"><span><strong>${esc(a.givenTo || 'Un service')}</strong> a probablement vendu, partagé ou perdu ${esc(a.value)} : ${plural(st.count, 'message indésirable', 'messages indésirables')} depuis le ${fmtDate(st.first)}, de ${[...st.senders].slice(0, 3).map(esc).join(', ')}.</span>${a.givenTo ? btn('Lui demander à qui il l’a transmise', 'alias-ask-service', `data-id="${esc(a.id)}"`, 'ghost sm') : ''}</div>`;
    }).join('')}
    <section class="card">
      <div class="card-head"><h2>Mes alias</h2><span class="muted small">${plural(s.aliases.length, 'alias', 'alias')}</span></div>
      ${s.aliases.length ? table(['Alias', 'Donné à', 'Spams', 'État', ''], aliasRows) : emptyState('Aucun alias. Crée une adresse par service (boutique, jeu-concours, newsletter) et note ici à qui tu l’as donnée.', btn(icon('plus') + 'Ajouter un alias', 'add', 'data-coll="aliases"', 'primary'))}
    </section>
    <section class="card">
      <div class="card-head"><h2>Journal du spam</h2><span class="muted small">${plural(s.spam.length, 'message')}</span></div>
      ${s.spam.length ? table(['Reçu le', 'Sur', 'Expéditeur', 'Demande', ''], spamRows) : emptyState('Rien de noté. Quand un message indésirable arrive sur un alias, note-le : Ombre prépare le courrier « d’où tenez-vous mes données ? ».')}
    </section>
    <section class="card">
      <h2>Créer des alias</h2>
      <ul class="bullets small">
        <li>Des services gratuits créent des adresses qui transfèrent vers ta vraie boîte : ${ALIAS_TOOLS.map(t => extLink(t[1], t[0])).join(', ')}. Certains gestionnaires de mots de passe et iCloud+ le proposent aussi.</li>
        <li>Plus simple mais moins discret : ajouter « +nomduservice » à ton adresse (camille+boutique@…). Les spammeurs savent retirer ce suffixe.</li>
        <li>Pour le téléphone, un second numéro (carte prépayée ou application de numéro virtuel) évite de donner ton vrai numéro aux annonces et aux jeux-concours.</li>
        <li>Le courrier « d’où tenez-vous mes données ? » n’indique que l’alias : ni ton adresse principale, ni ton adresse postale.</li>
      </ul>
    </section>`;
  },
};
