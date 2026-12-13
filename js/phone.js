'use strict';
/* Ombre — « Ce que ton numéro révèle » : ce qu’on peut relier à un numéro de téléphone, à partir du coffre,
   puis une vérification guidée, service par service. Volontairement sans recherche automatique : rien n’est envoyé,
   le numéro n’est jamais mis dans un lien, et l’écran ne sert qu’à tes propres numéros (pas à retrouver quelqu’un). */

/* Ce que le coffre rattache à un numéro. */
function phoneLinks(s, ident) {
  const live = s.accounts.filter(a => a.action !== 'deleted');
  const login = live.filter(a => a.login === ident.id);
  const know = live.filter(a => a.login !== ident.id && (a.data || []).includes('telephone'));
  const mails = new Set(login.concat(know).map(a => a.login));
  return {
    login, know,
    emails: s.identifiers.filter(i => i.type === 'email' && mails.has(i.id)),
    breaches: s.breaches.filter(b => b.identifierId === ident.id || (b.exposed || []).includes('telephone')),
    findings: s.findings.filter(f => f.identifierId === ident.id && f.status !== 'removed'),
  };
}

/* Texte sans coupure en fin de ligne autour des guillemets et avant : ; ? !, ni au milieu d’un numéro. */
const nbText = v => esc(v).replace(/« /g, '«\u00a0').replace(/ ([»:;?!])/g, '\u00a0$1');
const nbPhone = v => esc(v).replace(/ /g, '\u00a0');

Views.numero = {
  title: 'Ce que ton numéro révèle',
  render(s) {
    const phones = s.identifiers.filter(i => i.type === 'telephone');
    const cur = phones.find(i => i.id === Store.ui.phoneId) || phones[0];
    const head = pageHead('Ce que ton numéro révèle', 'Ton numéro relie tes comptes entre eux. Vois ce qu’il permet de retrouver sur toi, puis cache ce qui peut l’être.',
      btn(icon('plus') + 'Ajouter un numéro', 'add-phone', '', cur ? 'ghost' : 'primary'));
    if (!cur) return head + `<section class="card">${emptyState('Ajoute ton numéro de téléphone, et les anciens si tu en as eu. Il reste sur cet appareil.')}</section>`;

    const tabs = phones.length < 2 ? '' : `<div class="tabs" role="tablist">${phones.map(i => {
      const p = Analysis.phoneProgress(s, i);
      return `<button type="button" role="tab" aria-selected="${i.id === cur.id}" class="tab ${i.id === cur.id ? 'on' : ''}" data-act="pick-phone" data-id="${esc(i.id)}"><span>${esc(i.value)}</span><small>${p.done}/${p.total}</small></button>`;
    }).join('')}</div>`;

    const l = phoneLinks(s, cur);
    const group = (title, why, items, view) => (items.length ? `<h3>${title} <span class="muted">(${items.length})</span></h3><p class="muted small">${why}</p>
      <div class="chips">${items.map(x => `<a class="chip" href="#/${view}">${esc(x)}</a>`).join('')}</div>` : '');
    const groups = group('Comptes ouverts avec ce numéro', 'Ton numéro y sert d’identifiant.', l.login.map(a => a.name), 'comptes') +
      group('Comptes qui connaissent un de tes numéros', 'D’après les données que tu as cochées pour chaque compte.', l.know.map(a => a.name), 'comptes') +
      group('Adresses e-mail qu’on peut relier à ton numéro', 'Ces comptes connaissent à la fois l’adresse et un numéro. Une fuite chez un seul d’entre eux suffit à faire le lien.', l.emails.map(i => i.value), 'identite') +
      group('Fuites où figure un numéro', 'Ce qui a fuité reste en circulation, même après un changement de mot de passe.', l.breaches.map(b => b.service), 'fuites') +
      group('Trouvailles sur ce numéro', 'Ce que tu as noté pendant tes recherches.', l.findings.map(f => f.title), 'recherche');

    const pr = Analysis.phoneProgress(s, cur);
    const rows = CATALOG.phoneChecks.map(c => {
      const key = `${cur.id}:${c.id}`, st = Analysis.phoneState(s, cur, c);
      return `<li class="dork ph-${st.status}">
        <div class="dork-main">
          <h3 class="dork-label">${esc(c.name)}${st.checkedAt ? `<span class="muted small"> · vérifié le ${fmtDate(st.checkedAt)}</span>` : ''}</h3>
          <p class="small">${nbText(c.shows)}</p>
          <p class="small"><strong>Pour le cacher :</strong> ${nbText(c.hide)}</p>
          ${c.url ? `<p class="muted small">${extLink(c.url, c.link || 'Aide officielle')} · ${c.checked ? `lien contrôlé le ${fmtDate(c.checked)}` : 'lien pas encore contrôlé'}</p>` : ''}
        </div>
        <div class="dork-actions">${selectHtml(CATALOG.phoneStatuses, st.status, `data-change="phone-status" data-key="${esc(key)}" aria-label="Résultat pour ${esc(c.name)}" class="st-sel"`)}</div>
      </li>`;
    }).join('');
    const tools = (CATALOG.tools.telephone || []).map(([n, u]) => extLink(u, n, 'tool')).join('');

    return head + tabs + `
    <section class="card">
      <div class="card-head"><div><h2>Ce que ton coffre relie à ${nbPhone(cur.value)}</h2><span class="muted small">Calculé sur ton appareil, à partir de ce que tu as noté dans Ombre.</span></div></div>
      ${groups || emptyState('Rien pour l’instant. Ajoute tes comptes et coche « Téléphone » pour ceux qui connaissent ton numéro.', '<a class="btn ghost" href="#/comptes">Mes comptes</a>')}
    </section>
    <section class="card">
      <div class="card-head"><div><h2>Ce que voit quelqu’un qui a ton numéro</h2><span class="muted small">${pr.done}/${pr.total} vérifiés${pr.visible ? ` · visible sur ${plural(pr.visible, 'service')}` : ''}</span></div></div>
      ${progress(pr.done, pr.total)}
      <p class="small notice">Le plus fiable : demande à une personne de confiance, qui n’a pas encore ton numéro, de l’ajouter à ses contacts et de te montrer ce qu’elle voit. Note ensuite le résultat ici.</p>
      <ul class="dorks">${rows}</ul>
    </section>
    <section class="card">
      <h2>Aller plus loin</h2>
      <ul class="bullets">
        <li>Cherche ton numéro sur le web, dans toutes ses écritures : ${btn('Recherches préparées', 'search-id', `data-id="${esc(cur.id)}"`, 'ghost sm')}</li>
        <li>Tu as changé de numéro ? L’opérateur peut redonner l’ancien à quelqu’un d’autre. Retire-le de tous tes comptes, surtout là où il sert à récupérer un mot de passe.</li>
        <li>Pour les petites annonces et les livraisons, donne un deuxième numéro plutôt que le tien, et note-le dans ${'<a href="#/alias">Alias et spam</a>'}.</li>
      </ul>
      ${tools ? `<h3>Outils spécialisés</h3><p class="muted small">Ces sites reçoivent le numéro que tu y tapes. Ombre ne le leur transmet pas.</p><div class="tools">${tools}</div>` : ''}
      <p class="muted small">Cet écran sert à vérifier tes propres numéros. Ombre ne cherche pas à qui appartient un numéro.</p>
    </section>`;
  },
};
