'use strict';
/* Ombre — « Plan d’urgence » : quoi faire, dans quel ordre, le jour où ça arrive. Les situations et leurs étapes sont
   dans CATALOG.urgences (générales) et PAYS.urgence (numéros et démarches du pays) ; les comptes viennent du coffre.
   Le plan « harcèlement » n’est jamais imprimé, ni cité ailleurs dans Ombre : il pourrait alerter la personne en cause. */

/* Étapes d’une situation : les générales, puis celles du pays, rangées par moment. */
function urgenceSteps(u) {
  const all = u.steps.concat((PAYS.urgence && PAYS.urgence.etapes[u.id]) || []);
  return CATALOG.urgenceMoments.map(([when, label]) => ({ when, label, steps: all.filter(x => x.when === when) })).filter(g => g.steps.length);
}
function urgenceNumbers(id) { return ((PAYS.urgence && PAYS.urgence.numeros) || []).filter(n => n.pour.includes(id)); }
function urgenceProgress(s, u) {
  const steps = urgenceSteps(u).flatMap(g => g.steps);
  return { total: steps.length, done: steps.filter(x => (s.plans[x.id] || {}).done).length };
}

/* Ce que le coffre ajoute à une étape : les comptes, appareils ou personnes concernés. */
function urgenceList(s, kind) {
  const live = s.accounts.filter(a => a.action !== 'deleted');
  const acc = (a, w) => ({ t: a.name, w: w || '', url: CATALOG.recuperation[a.name] || '' });
  if (kind === 'prio') {
    // La messagerie d’abord (elle réinitialise les autres), puis le compte de l’appareil, l’opérateur, la banque et les paiements.
    const order = ['email', 'cloud', 'telecom', 'banque', 'paiement'];
    const rank = a => (order.includes(a.category) ? order.indexOf(a.category) : order.length);
    const mail = a => (a.category === 'email' && s.identifiers.some(i => i.id === a.login && i.type === 'email') ? live.filter(x => x !== a && x.login === a.login).length : 0);
    return live.map(a => ({ a, r: rank(a), n: mail(a) })).sort((x, y) => x.r - y.r || y.n - x.n || Analysis.accountRisk(y.a) - Analysis.accountRisk(x.a)).slice(0, 8)
      .map(x => acc(x.a, x.n ? `permet de reprendre ${plural(x.n, 'autre compte', 'autres comptes')}` : ''));
  }
  if (kind === 'sms') return live.filter(a => a.mfa === 'sms').map(a => acc(a));
  if (kind === 'reused') return live.filter(a => a.pwUnique === 'no').map(a => acc(a));
  if (kind === 'recovery') {
    const mine = live.filter(a => CATALOG.recuperation[a.name]).map(a => acc(a));
    return mine.length ? mine : Object.entries(CATALOG.recuperation).map(([t, url]) => ({ t, w: '', url }));
  }
  if (kind === 'phones') return s.devices.filter(d => d.type === 'smartphone' || d.type === 'tablette').map(d => ({ t: d.name, w: d.serial ? 'IMEI ' + d.serial : 'IMEI pas encore noté', url: '' }));
  if (kind === 'persons') return s.persons.filter(p => p.status !== 'revoked' && ((p.access || []).length || (p.accounts || []).length || (p.devices || []).length)).map(p => ({ t: p.name, w: optLabel(CATALOG.personStatuses, p.status).toLowerCase(), url: '' }));
  return [];
}

/* Fiche à imprimer : utile quand le téléphone ou l’ordinateur n’est plus là. Sans le plan « harcèlement ». */
function urgenceSheet(s) {
  const list = (title, items) => (items.length ? `<h3>${title}</h3><ul>${items.map(x => `<li><strong>${esc(x.t)}</strong>${x.w ? ' — ' + esc(x.w) : ''}</li>`).join('')}</ul>` : '');
  const infos = CATALOG.urgenceInfos.map(([k, l]) => `<li><strong>${esc(l)} :</strong> ${s.emergency[k] ? esc(s.emergency[k]) : '<span class="fiche-blank"></span>'}</li>`).join('');
  const plans = CATALOG.urgences.filter(u => !u.discret);
  const nums = ((PAYS.urgence && PAYS.urgence.numeros) || []).filter(n => n.pour.some(id => plans.some(u => u.id === id)));
  const short = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  return `<h1>Fiche d’urgence</h1>
    <p class="small">Imprimée le ${fmtDate(todayISO())}. Garde-la comme un papier d’identité, hors de ton sac et de ton téléphone. N’y écris ni mot de passe ni code.</p>
    <div class="fiche-cols">
      <section><h2>Mes numéros</h2><ul>${infos}</ul></section>
      <section><h2>Numéros utiles</h2><ul>${nums.map(n => `<li><strong>${esc(n.n)}</strong> — ${esc(n.t)}. ${esc(n.w)}</li>`).join('')}</ul></section>
      <section>${list('Mes téléphones et tablettes', urgenceList(s, 'phones'))}${list('Comptes à protéger d’abord', urgenceList(s, 'prio'))}${list('Comptes qui m’envoient un code par SMS', urgenceList(s, 'sms'))}${list('Comptes au mot de passe réutilisé', urgenceList(s, 'reused'))}</section>
    </div>
    ${plans.map(u => `<section class="fiche-plan"><h2>${esc(u.name)}</h2><p class="small">${nbText(u.lead)}</p>${urgenceSteps(u).map(g => `<h3>${esc(g.label)}</h3><ul class="fiche-steps">${g.steps.map(x =>
      `<li><strong>${nbText(x.t)}.</strong> ${nbText(x.w || '')}${['prio', 'sms', 'reused', 'phones'].includes(x.list) && urgenceList(s, x.list).length ? ' Liste en première page.' : ''}${(x.links || []).filter(l => safeUrl(l[1])).map(l => ` <span class="fiche-url">${esc(short(l[1]))}</span>`).join('')}</li>`).join('')}</ul>`).join('')}</section>`).join('')}`;
}

Views.urgence = {
  title: 'Plan d’urgence',
  render(s) {
    const cur = CATALOG.urgences.find(u => u.id === Store.ui.urgence);
    const filled = CATALOG.urgenceInfos.filter(([k]) => s.emergency[k]).length;
    const cards = CATALOG.urgences.map(u => {
      const p = urgenceProgress(s, u);
      return `<button type="button" class="plan-card ${cur === u ? 'on' : ''}" data-act="plan-pick" data-id="${u.id}" aria-pressed="${cur === u}">${icon(u.icon)}<strong>${esc(u.name)}</strong><span class="muted small">${p.done && !u.discret ? `${p.done} étape${p.done > 1 ? 's' : ''} sur ${p.total}` : esc(u.hint)}</span></button>`;
    }).join('');

    let plan = '';
    if (cur) {
      const pr = urgenceProgress(s, cur);
      const step = x => {
        const items = x.list ? urgenceList(s, x.list) : [];
        const links = (x.links || []).filter(l => safeUrl(l[1]) || !(s.settings.hideEvidence && l[1] === '#/preuves'))
          .map(([t, u]) => (safeUrl(u) ? extLink(u, t) : `<a href="${esc(u)}">${esc(t)}</a>`)).join(' · ');
        const st = s.plans[x.id] || {};
        return `<li class="ck ${st.done ? 'done' : ''}">
          <label class="ck-main"><input type="checkbox" data-change="plan-step" data-id="${x.id}"${st.done ? ' checked' : ''}><span class="ck-t">${nbText(x.t)}</span></label>
          <div class="ck-why">
            ${x.w ? `<p>${nbText(x.w)}</p>` : ''}
            ${x.info ? `<p class="plan-info">${esc(CATALOG.urgenceInfos.find(i => i[0] === x.info)[1])} : ${s.emergency[x.info] ? `<strong>${esc(s.emergency[x.info])}</strong>` : 'pas noté dans ta fiche'}</p>` : ''}
            ${items.length && x.avant ? `<p>${nbText(x.avant)}</p>` : ''}${items.length ? `<ul class="plan-list">${items.map(i => `<li><strong>${esc(i.t)}</strong>${i.w ? ` <span>${esc(i.w)}</span>` : ''}${i.url ? ' ' + extLink(i.url, 'Récupérer') : ''}</li>`).join('')}</ul>` : ''}
            ${links ? `<p>${links}</p>` : ''}
          </div>
        </li>`;
      };
      const nums = urgenceNumbers(cur.id);
      plan = `<section class="card" id="plan">
        <div class="card-head"><div><h2>${esc(cur.name)}</h2><span class="muted small">${pr.done}/${pr.total} étapes faites</span></div>${pr.done ? btn('Recommencer', 'plan-reset', `data-id="${cur.id}"`, 'ghost sm') : ''}</div>
        <p class="notice ${cur.discret ? 'warn' : ''}">${nbText(cur.lead)}</p>
        ${nums.length ? `<div class="plan-nums">${nums.map(n => (n.url ? `<a class="plan-num" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">` : `<a class="plan-num" href="tel:${n.tel}">`) + `<strong>${esc(n.n)}</strong><span>${esc(n.t)}</span><span class="muted small">${esc(n.w)}</span></a>`).join('')}</div>` : ''}
        ${progress(pr.done, pr.total, pr.done === pr.total ? 'ok' : '')}
        ${urgenceSteps(cur).map(g => `<h3 class="plan-when">${esc(g.label)}</h3><ul class="cklist">${g.steps.map(step).join('')}</ul>`).join('')}
      </section>`;
    }

    return `<div class="screen-only">` + pageHead('Plan d’urgence', 'Que t’arrive-t-il ? Choisis la situation : Ombre te donne les étapes dans l’ordre, avec tes propres comptes.',
      btn(icon('print') + 'Imprimer ma fiche', 'print-sheet', '', 'ghost')) + `
      <div class="plan-cards">${cards}</div>
      ${plan}
      <section class="card">
        <div class="card-head"><div><h2>Prépare ta fiche maintenant</h2><span class="muted small">${filled}/${CATALOG.urgenceInfos.length} renseignés</span></div></div>
        <p class="small">Le jour où ton téléphone disparaît, Ombre a peut-être disparu avec lui. Remplis ces lignes au calme, puis imprime la fiche et garde-la chez toi ou chez quelqu’un de confiance.</p>
        <div class="form grid2" id="emergency-form">${CATALOG.urgenceInfos.map(([k, l, ph]) => `<label class="field"><span>${esc(l)}</span><input type="text" maxlength="200" autocomplete="off" data-change="emergency" data-k="${k}" value="${esc(s.emergency[k])}" placeholder="${esc(ph)}"></label>`).join('')}</div>
        <ul class="bullets small">
          <li>N’écris ici ni mot de passe, ni code secret, ni code de secours : seulement où ils sont rangés.</li>
          <li>Note le numéro IMEI de ton téléphone dans <a href="#/appareils">Appareils</a> : compose <kbd>*#06#</kbd> pour l’afficher. Sans lui, un téléphone volé ne peut pas être bloqué.</li>
          <li>Le plan « Harcèlement ou menaces » n’est jamais imprimé, pour ne pas alerter quelqu’un qui trouverait la feuille.</li>
        </ul>
      </section>
    </div>
    <div class="print-only fiche" id="fiche">${urgenceSheet(s)}</div>`;
  },
};
