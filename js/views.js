'use strict';
/* Ombre — les vues. Chaque vue renvoie du HTML ; toute donnée saisie est échappée avec esc(). */

const Views = {};
let currentGraph = null;

/* ---------- Composants partagés ---------- */

function gaugeSvg(v, tone) {
  return `<svg class="gauge ${tone}" viewBox="0 0 200 118" role="img" aria-label="Indice d’exposition : ${v} sur 100">
    <path class="g-track" d="M20 100 A80 80 0 0 1 180 100" pathLength="100"/>
    <path class="g-val" d="M20 100 A80 80 0 0 1 180 100" pathLength="100" stroke-dasharray="${Math.max(v, 0.5)} 100"/>
    <text x="100" y="90" text-anchor="middle" class="g-num">${v}</text>
    <text x="100" y="112" text-anchor="middle" class="g-of">sur 100</text>
  </svg>`;
}

function dueLabel(due) {
  if (!due) return '';
  const d = daysUntil(due);
  if (d < 0) return `<span class="due late">en retard · ${fmtDate(due)}</span>`;
  if (d === 0) return `<span class="due soon">aujourd’hui</span>`;
  return `<span class="due ${d <= 7 ? 'soon' : ''}">dans ${plural(d, 'jour')}</span>`;
}

function taskList(tasks, limit = 50) {
  if (!tasks.length) return emptyState('Rien d’urgent. Continue la checklist ou refais une recherche dans quelques semaines.');
  const more = tasks.length > limit ? `<p class="muted small">+ ${tasks.length - limit} autres actions</p>` : '';
  return `<ul class="tasks">${tasks.slice(0, limit).map(t => `<li><a href="#/${t.view}" class="task"><span class="pdot p${t.prio}" title="Priorité ${t.prio === 3 ? 'haute' : t.prio === 2 ? 'moyenne' : 'basse'}"></span><span class="t-title">${esc(t.title)}</span>${dueLabel(t.due)}</a></li>`).join('')}</ul>${more}`;
}

function logList(entries) {
  if (!entries.length) return emptyState('Aucune activité pour l’instant.');
  return `<ul class="log">${entries.map(e => `<li class="lg-${e.kind}"><span class="lg-dot"></span><span class="lg-msg">${esc(e.msg)}</span><time>${fmtDateTime(e.at)}</time></li>`).join('')}</ul>`;
}

const riskBadge = level => badge(level === 'high' ? 'Élevé' : level === 'medium' ? 'Moyen' : 'Faible', toneFor[level]);
const table = (head, rows) => `<div class="table-wrap"><table class="table"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
const editBtn = (coll, id) => btn(icon('edit'), 'edit', `data-coll="${coll}" data-id="${esc(id)}" aria-label="Modifier" title="Modifier"`, 'icon-btn');
const chipsLimited = (values, opts, n = 4) => {
  const v = values || [];
  return chips(v.slice(0, n), opts) + (v.length > n ? `<span class="chip more">+${v.length - n}</span>` : '');
};

/* ---------- Tableau de bord ---------- */

/* Courbe de l’indice : une seule série, ligne de 2 px, aire à 10 %, dernier point étiqueté, survol et clavier. */
function historySummary(h) {
  if (!h || h.length < 2) return 'Une valeur par jour d’ouverture';
  const a = h[0], b = h[h.length - 1], diff = b.v - a.v;
  return `${diff < 0 ? '−' + Math.abs(diff) : diff > 0 ? '+' + diff : '±0'} depuis le ${fmtDate(a.d)}`;
}
function historyTable(h) {
  if (!h || h.length < 2) return '';
  return `<details class="hist-table small"><summary>Voir les valeurs</summary><div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Indice</th></tr></thead><tbody>${h.slice().reverse().map(p => `<tr><td>${fmtDate(p.d)}</td><td>${p.v}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function drawHistory(box, hist) {
  if (!box) return;
  const pts = (hist || []).slice(-180);
  if (pts.length < 2) {
    box.innerHTML = '<p class="muted small">La courbe apparaîtra dès ta prochaine visite : Ombre note ton indice chaque jour où tu l’ouvres. Il peut monter quand tu ajoutes des informations, car il mesure ce que tu sais de ton exposition.</p>';
    return;
  }
  const W = Math.max(box.clientWidth || 600, 260), H = 190, m = { l: 30, r: 34, t: 14, b: 26 };
  const t0 = Date.parse(pts[0].d), t1 = Date.parse(pts[pts.length - 1].d), span = Math.max(t1 - t0, 86400000);
  const X = d => m.l + (Date.parse(d) - t0) / span * (W - m.l - m.r);
  // Axe vertical resserré sur les valeurs (lisibilité d’une tendance) ; l’aire n’est dessinée que si l’axe part de 0.
  const vals = pts.map(p => p.v);
  let lo = Math.max(0, Math.floor((Math.min.apply(null, vals) - 5) / 10) * 10), hi = Math.min(100, Math.ceil((Math.max.apply(null, vals) + 5) / 10) * 10);
  if (hi - lo < 20) { if (hi + 10 <= 100) hi += 10; if (hi - lo < 20) lo = Math.max(0, hi - 20); }
  const Y = v => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const xy = pts.map(p => [X(p.d), Y(p.v)]);
  const line = xy.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)},${q[1].toFixed(1)}`).join('');
  const area = lo === 0 ? `${line}L${xy[xy.length - 1][0].toFixed(1)},${Y(0)}L${xy[0][0].toFixed(1)},${Y(0)}Z` : '';
  const last = pts[pts.length - 1], lq = xy[xy.length - 1];
  const grid = [lo, Math.round((lo + hi) / 2), hi].map(v => `<line class="h-grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="h-axis" x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const first = pts[0], a = pts[0].v, b = last.v;
  box.innerHTML = `<svg class="h-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Indice d’exposition : ${a} le ${esc(fmtDate(first.d))}, ${b} le ${esc(fmtDate(last.d))}. Valeurs détaillées dans le tableau ci-dessous. Flèches gauche et droite pour parcourir.">
    ${grid}
    <text class="h-axis" x="${m.l}" y="${H - 6}">${esc(fmtDate(first.d))}</text>
    <text class="h-axis" x="${W - m.r}" y="${H - 6}" text-anchor="end">${esc(fmtDate(last.d))}</text>
    ${area ? `<path class="h-area" d="${area}"/>` : ''}
    <path class="h-line" d="${line}"/>
    <line class="h-cross" y1="${m.t}" y2="${H - m.b}" x1="0" x2="0" visibility="hidden"/>
    <circle class="h-dot" cx="${lq[0]}" cy="${lq[1]}" r="4"/>
    <circle class="h-dot h-focus" r="4" cx="0" cy="0" visibility="hidden"/>
    <text class="h-val" x="${lq[0] + 8}" y="${lq[1] + 4}">${b}</text>
  </svg><div class="h-tip" hidden><strong></strong><span></span></div>`;
  const svg = box.querySelector('svg'), cross = svg.querySelector('.h-cross'), dot = svg.querySelector('.h-focus'), tip = box.querySelector('.h-tip');
  let cur = -1;
  const show = i => {
    cur = Math.max(0, Math.min(pts.length - 1, i));
    const [px, py] = xy[cur];
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', px); dot.setAttribute('cy', py); dot.setAttribute('visibility', 'visible');
    tip.querySelector('strong').textContent = String(pts[cur].v);
    tip.querySelector('span').textContent = fmtDate(pts[cur].d);
    tip.hidden = false;
    const tw = tip.offsetWidth || 90;
    tip.style.left = `${Math.min(Math.max(px - tw / 2, 0), W - tw)}px`;
    tip.style.top = `${Math.max(py - 52, 0)}px`;
  };
  const hide = () => { cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip.hidden = true; cur = -1; };
  const nearest = clientX => {
    const r = svg.getBoundingClientRect(), x = (clientX - r.left) * (W / r.width);
    let best = 0;
    xy.forEach((q, i) => { if (Math.abs(q[0] - x) < Math.abs(xy[best][0] - x)) best = i; });
    return best;
  };
  svg.addEventListener('pointermove', e => show(nearest(e.clientX)));
  svg.addEventListener('pointerleave', () => { if (document.activeElement !== svg) hide(); });
  svg.addEventListener('focus', () => show(pts.length - 1));
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show((cur < 0 ? pts.length - 1 : cur) + (e.key === 'ArrowLeft' ? -1 : 1)); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(pts.length - 1); }
  });
}
let histResizeT = null;
window.addEventListener('resize', () => {
  clearTimeout(histResizeT);
  histResizeT = setTimeout(() => { const b = document.getElementById('hist'); if (b && Store.state) drawHistory(b, Store.state.history); }, 150);
});

Views.dashboard = {
  title: 'Tableau de bord',
  mount(el, s) { drawHistory($('#hist', el), s.history); },
  render(s) {
    const sc = Analysis.score(s), k = Analysis.kpis(s), tasks = Analysis.tasks(s);
    const kpi = (label, val, view, tone = '') => `<a class="kpi ${tone}" href="#/${view}"><span class="kpi-v">${val}</span><span class="kpi-l">${label}</span></a>`;
    const jr = Analysis.journey(s, Store.encrypted || Store.demo);
    const showJourney = !!(jr.next && s.settings.showJourney);
    const start = showJourney ? (() => {
      const n = jr.next, idx = jr.steps.indexOf(n) + 1;
      const go = n.act ? btn(`Le faire maintenant →`, n.act, '', 'primary') : `<a class="btn primary" href="#/${n.view}">C’est parti →</a>`;
      return `<section class="card journey">
      <div class="card-head"><h2>Ton parcours</h2><span class="muted small">${jr.done}/${jr.steps.length} étapes · <button type="button" class="link-btn" data-act="journey-hide">Masquer</button></span></div>
      ${progress(jr.done, jr.steps.length)}
      <div class="jcur"><span class="jn">${idx}</span><div class="jt"><strong>${esc(n.title)}</strong><span>${esc(n.why)}</span></div>${go}</div>
      <ol class="jchips">${jr.steps.map((st, i) => `<li><a class="jchip ${st.done ? 'done' : st === n ? 'cur' : ''}" href="#/${st.view}" title="${esc(st.title + ' — ' + st.info)}"><span class="jn">${st.done ? '✓' : i + 1}</span>${esc(st.short)}</a></li>`).join('')}</ol>
    </section>`;
    })() : '';
    const best = Analysis.bestActions(s, 3);
    const lv = Store.ui.visitDismissed ? null : Analysis.sinceLastVisit(s, Store.ui.prevVisit);
    const visit = lv && !lv.quiet ? `<section class="card visit-card">
      <div class="card-head"><h2>Depuis ta dernière visite</h2><span class="muted small">il y a ${plural(lv.days, 'jour')} · <button type="button" class="link-btn" data-act="visit-dismiss">Masquer</button></span></div>
      <ul class="bullets small">
        ${lv.from !== null && lv.from !== lv.to ? `<li>Ton indice est passé de <strong>${lv.from}</strong> à <strong>${lv.to}</strong>${lv.to < lv.from ? ' : bravo.' : '.'}</li>` : ''}
        ${lv.newlyDue.length ? `<li><strong>${plural(lv.newlyDue.length, 'échéance arrivée', 'échéances arrivées')}</strong> entre-temps : ${lv.newlyDue.slice(0, 3).map(t => `<a href="#/${t.view}">${esc(t.title)}</a>`).join(' · ')}${lv.newlyDue.length > 3 ? '…' : ''}</li>` : ''}
        ${lv.upcoming.length ? `<li><strong>Dans les 7 prochains jours :</strong> ${lv.upcoming.slice(0, 3).map(t => `<a href="#/${t.view}">${esc(t.title)}</a> (${fmtDate(t.due)})`).join(' · ')}</li>` : ''}
      </ul>
    </section>` : '';
    const plain = Store.encrypted || Store.demo || (showJourney && jr.next.id === 'coffre') ? '' : `<div class="notice warn notice-action"><span><strong>Tes données ne sont pas chiffrées.</strong> Toute personne qui utilise cet ordinateur peut les lire.</span>${btn(icon('lock') + 'Définir un mot de passe', 'set-pw', '', 'primary')}</div>`;
    return pageHead('Tableau de bord', 'Ce que l’on peut savoir sur toi, qui y a accès, et ce qu’il reste à faire.',
      btn(icon('calendar') + 'Rappels .ics', 'export-ics', '', 'ghost') + `<a class="btn ghost" href="#/rapport">${icon('report')}Rapport</a>`) + plain + visit + start + `
    <div class="grid dash">
      <section class="card gauge-card">
        <h2>Indice d’exposition</h2>
        ${gaugeSvg(sc.total, sc.level.tone)}
        <div class="level ${sc.level.tone}">${sc.level.label}</div>
        <p class="muted small">0 = presque invisible, 100 = très exposé. Ce que tu n’as pas encore vérifié compte comme un risque : l’indice baisse à chaque vérification.</p>
        ${best.length ? `<div class="best"><h3>Ce qui le fera le plus baisser</h3><ul>${best.map(x => `<li><a href="#/${x.view}"><span>${esc(x.title)}</span><span class="badge ok" title="Gain estimé sur l’indice">−${x.gain}</span></a></li>`).join('')}</ul></div>` : ''}
      </section>
      <section class="card">
        <h2>Détail par domaine</h2>
        <ul class="bars">${sc.parts.map(p => {
          const r = p.v / p.max;
          return `<li><a href="#/${p.view}"><span class="b-l">${esc(p.label)}</span><span class="b-v">${Math.round(p.v)}<small> / ${p.max}</small></span></a>${progress(p.v, p.max, r > 0.6 ? 'bad' : r > 0.3 ? 'warn' : 'ok')}</li>`;
        }).join('')}</ul>
      </section>
      <section class="card kpi-card">
        <h2>En chiffres</h2>
        <div class="kpis">
          ${kpi('Identifiants suivis', k.identifiers, 'identite')}
          ${kpi('Trouvailles à traiter', k.findingsOpen, 'recherche', k.findingsOpen ? 'bad' : '')}
          ${kpi('Courtiers qui t’affichent', k.brokersFound, 'courtiers', k.brokersFound ? 'bad' : '')}
          ${kpi('Fiches retirées', k.brokersRemoved, 'courtiers', k.brokersRemoved ? 'ok' : '')}
          ${kpi('Comptes à risque élevé', `${k.accountsRisky}<small>/${k.accounts}</small>`, 'comptes', k.accountsRisky ? 'warn' : '')}
          ${kpi('Accès à révoquer', k.personsToRevoke, 'personnes', k.personsToRevoke ? 'bad' : '')}
          ${kpi('Fuites à sécuriser', k.breachesOpen, 'fuites', k.breachesOpen ? 'bad' : '')}
          ${kpi('Demandes RGPD en cours', k.requestsOpen, 'demandes')}
          ${kpi('Checklist', `${k.checklist.done}<small>/${k.checklist.total}</small>`, 'checklist')}
        </div>
      </section>
      <section class="card span2 history-card">
        <div class="card-head"><h2>Évolution de l’indice</h2><span class="muted small">${historySummary(s.history)}</span></div>
        <div class="hist" id="hist"></div>
        ${historyTable(s.history)}
      </section>
      <section class="card span2">
        <div class="card-head"><h2>Prochaines actions</h2><span class="muted small">${plural(tasks.length, 'action')}</span></div>
        ${taskList(tasks, 12)}
      </section>
      <section class="card log-card">
        <div class="card-head"><h2>Activité récente</h2><a class="small" href="#/journal">Tout voir</a></div>
        ${logList(s.log.slice(0, 7))}
      </section>
    </div>`;
  },
};

/* ---------- Carte des accès ---------- */

const GRAPH_TYPES = [['identifiers', 'Identifiants', 'identifier'], ['accounts', 'Comptes', 'account'], ['devices', 'Appareils', 'device'], ['persons', 'Personnes', 'person'], ['brokers', 'Courtiers', 'broker'], ['findings', 'Trouvailles', 'finding'], ['breaches', 'Fuites', 'breach']];
function graphFilters() {
  if (!Store.ui.graphFilters) Store.ui.graphFilters = Object.fromEntries(GRAPH_TYPES.map(t => [t[0], true]));
  return Store.ui.graphFilters;
}

const NODE_VIEW = { identifier: 'identite', account: 'comptes', device: 'appareils', person: 'personnes', broker: 'courtiers', finding: 'recherche', breach: 'fuites' };

function showNodeDetail(n, neighbors) {
  const box = $('#graph-detail');
  if (!box) return;
  if (!n) { box.innerHTML = graphLegend(); return; }
  const riskTxt = { high: 'Risque élevé', medium: 'Risque moyen', low: 'Risque faible', none: 'Accès coupé' }[n.risk] || '';
  const detail = n.ref ? Store.get(n.ref[0], n.ref[1]) : null;
  let extra = '';
  if (detail && n.type === 'person') extra = `<div class="chips">${chips(detail.access, CATALOG.accessTypes)}</div>`;
  if (detail && n.type === 'account') extra = `<div class="chips">${chips(detail.data, CATALOG.dataCats)}</div><p class="small">Double authentification : <strong>${esc(optLabel(CATALOG.mfa, detail.mfa))}</strong></p>`;
  if (detail && n.type === 'finding' && safeUrl(detail.url)) extra = `<p>${extLink(detail.url, 'Ouvrir la page')}</p>`;
  box.innerHTML = `<div class="gd-type"><span class="gdot ${NODE_TYPES[n.type].cls}"></span>${NODE_TYPES[n.type].label}${n.sub ? ' · ' + esc(n.sub) : ''}</div>
    <h2 class="h3">${esc(n.label)}</h2>
    ${riskTxt ? badge(riskTxt, toneFor[n.risk] || 'muted') : ''}
    ${extra}
    <h3 class="h4">Relié à (${neighbors.length})</h3>
    <ul class="gd-list">${neighbors.map(m => `<li><span class="gdot ${NODE_TYPES[m.type].cls}"></span>${esc(m.label)}</li>`).join('') || '<li class="muted">Rien</li>'}</ul>
    <div class="row-end">${n.ref ? btn(icon('edit') + 'Modifier', 'edit', `data-coll="${n.ref[0]}" data-id="${esc(n.ref[1])}"`, 'ghost sm') : ''}${NODE_VIEW[n.type] ? `<a class="btn ghost sm" href="#/${NODE_VIEW[n.type]}">Ouvrir l’onglet</a>` : ''}</div>`;
}

/* La carte sous forme de liste : chaque élément et ce qui y est relié. */
function graphAsList(g) {
  if (g.nodes.length <= 1) return '';
  const byId = new Map(g.nodes.map(n => [n.id, n]));
  const links = new Map(g.nodes.map(n => [n.id, []]));
  for (const l of g.links) { links.get(l.source).push(l.target); links.get(l.target).push(l.source); }
  const groups = Object.keys(NODE_TYPES).filter(t => t !== 'me').map(t => [t, g.nodes.filter(n => n.type === t)]).filter(([, ns]) => ns.length);
  return `<details class="card graph-list"><summary><h2 class="h3">La carte sous forme de liste</h2></summary>
    ${groups.map(([t, ns]) => `<h3 class="h4">${esc(NODE_TYPES[t].label)} (${ns.length})</h3><ul class="bullets small">${ns.map(n => {
      const rel = links.get(n.id).map(id => byId.get(id)).filter(x => x && x.type !== 'me').map(x => esc(x.label));
      return `<li><strong>${esc(n.label)}</strong>${n.sub ? ` <span class="muted">(${esc(n.sub)})</span>` : ''}${rel.length ? ` — relié à : ${rel.join(', ')}` : ''}</li>`;
    }).join('')}</ul>`).join('')}
  </details>`;
}

function graphLegend() {
  return `<p class="muted">Clique sur un élément pour voir ce qui y est relié. Double-clique pour le détacher.</p>
  <h2 class="h4">Liens</h2>
  <ul class="legend">
    <li><span class="lk"></span>Lien entre toi et tes comptes, appareils, identifiants</li>
    <li><span class="lk access"></span>Accès d’une personne</li>
    <li><span class="lk direct"></span>Accès direct à toi (position, code, clés…)</li>
    <li><span class="lk exposure"></span>Exposition publique ou fuite</li>
    <li><span class="lk revoked"></span>Accès révoqué</li>
  </ul>
  <h2 class="h4">Contour</h2>
  <ul class="legend">
    <li><span class="ring high"></span>Risque élevé</li>
    <li><span class="ring medium"></span>Risque moyen</li>
    <li><span class="ring low"></span>Risque faible</li>
  </ul>`;
}

Views.carte = {
  title: 'Carte des accès',
  render(s) {
    const f = graphFilters();
    const count = Analysis.graph(s, f).nodes.length;
    return pageHead('Carte des accès', 'Toi au centre, et tout ce qui te relie au monde. Glisse les éléments, zoome à la molette, clique pour voir les liens.',
      btn('−', 'graph-zoom', 'data-f="0.8" aria-label="Dézoomer"', 'ghost sm') + btn('+', 'graph-zoom', 'data-f="1.25" aria-label="Zoomer"', 'ghost sm') + btn('Réorganiser', 'graph-reset', '', 'ghost sm')) +
      `<div class="graph-filters">${GRAPH_TYPES.map(([k, l, t]) => `<label class="gf"><input type="checkbox" data-change="graph-filter" data-k="${k}"${f[k] ? ' checked' : ''}><span class="gdot ${NODE_TYPES[t].cls}"></span>${l}</label>`).join('')}</div>
      ${count <= 1 ? `<div class="notice">La carte est vide pour l’instant. Ajoute des <a href="#/identite">identifiants</a>, des <a href="#/comptes">comptes</a>, des <a href="#/appareils">appareils</a> et des <a href="#/personnes">personnes</a> pour la voir se remplir.</div>` : ''}
      <div class="graph-wrap"><svg id="graph" class="graph" role="img" aria-label="Carte des accès. La même information est disponible sous forme de liste juste en dessous."></svg><aside id="graph-detail" class="graph-detail">${graphLegend()}</aside></div>
      ${graphAsList(Analysis.graph(s, f))}`;
  },
  mount(el, s) {
    const svg = $('#graph', el);
    currentGraph = new ForceGraph(svg, Analysis.graph(s, graphFilters()), { onSelect: showNodeDetail });
  },
};

/* ---------- Mon identité ---------- */

Views.identite = {
  title: 'Mon identité',
  render(s) {
    const p = s.profile;
    const f = (k, l, type = 'text', ph = '') => `<label class="field"><span>${l}</span><input type="${type}" name="${k}" value="${esc(p[k])}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
    const rows = s.identifiers.map(i => {
      const pr = Analysis.searchProgress(s, i);
      const nf = s.findings.filter(x => x.identifierId === i.id && x.status === 'open').length;
      return `<tr>
        <td>${badge(optLabel(CATALOG.idTypes, i.type))}</td>
        <td><div class="strong">${esc(i.value)}</div>${i.note ? `<div class="muted small">${esc(i.note)}</div>` : ''}</td>
        <td class="nowrap">${pr.total ? `<span class="small">${pr.done}/${pr.total}</span>${progress(pr.done, pr.total)}` : '<span class="muted small">outils manuels</span>'}</td>
        <td>${nf ? badge(`${nf} à traiter`, 'bad') : '<span class="muted">0</span>'}</td>
        <td class="row-actions">${btn(icon('search') + 'Rechercher', 'search-id', `data-id="${esc(i.id)}"`, 'ghost sm')}${editBtn('identifiers', i.id)}</td>
      </tr>`;
    }).join('');
    return pageHead('Mon identité', 'Tout ce qui permet de te retrouver. Ces données restent sur cet appareil.', btn(icon('plus') + 'Ajouter un identifiant', 'add', 'data-coll="identifiers"', 'primary')) + `
    <div class="grid two">
      <section class="card">
        <h2>Profil</h2>
        <p class="muted small">Sert à pré-remplir les courriers RGPD et à affiner les recherches.</p>
        <form class="form grid2" id="profile-form" autocomplete="off">
          ${f('firstName', 'Prénom')}${f('lastName', 'Nom')}${f('email', 'E-mail principal', 'email')}${f('phone', 'Téléphone', 'tel')}${f('address', 'Adresse postale', 'text', 'N°, rue, code postal')}${f('city', 'Ville')}
        </form>
        <div class="row-end">${btn('Créer les identifiants à partir du profil', 'profile-to-ids', '', 'ghost')}${btn('Enregistrer', 'save-profile', '', 'primary')}</div>
      </section>
      <section class="card">
        <h2>Ce qu’il faut lister</h2>
        <ul class="bullets">
          <li>Ton nom complet, et ses variantes : nom d’usage, nom de naissance, surnom, orthographe sans accent.</li>
          <li>Toutes tes adresses e-mail, <em>surtout les anciennes</em> : ce sont elles qui apparaissent dans les fuites.</li>
          <li>Tes numéros de téléphone actuels et passés.</li>
          <li>Tes pseudos de jeux, de forums, de réseaux sociaux.</li>
          <li>Ton adresse actuelle et les précédentes.</li>
          <li>Une photo de profil que tu utilises souvent (pour la recherche d’image inversée).</li>
        </ul>
        <p class="muted small">Plus la liste est complète, plus la recherche ressemble à ce que ferait quelqu’un qui te cherche vraiment.</p>
      </section>
    </div>
    <section class="card">
      <div class="card-head"><h2>Mes identifiants</h2><span class="muted small">${plural(s.identifiers.length, 'identifiant')}</span></div>
      ${s.identifiers.length ? table(['Type', 'Valeur', 'Recherches', 'Trouvailles', ''], rows) : emptyState('Aucun identifiant. Commence par ton nom complet et ton e-mail principal.', btn(icon('plus') + 'Ajouter', 'add', 'data-coll="identifiers"', 'primary'))}
    </section>`;
  },
};

/* ---------- Recherche ---------- */

Views.recherche = {
  title: 'Recherche',
  render(s) {
    const ids = s.identifiers;
    const cur = ids.find(i => i.id === Store.ui.searchId) || ids[0];
    const engineOrder = Object.entries(CATALOG.engines).sort((a, b) => (a[0] === s.settings.engine ? -1 : b[0] === s.settings.engine ? 1 : 0));
    let body;
    if (!cur) {
      body = `<section class="card">${emptyState('Ajoute d’abord tes identifiants dans « Mon identité ».', '<a class="btn primary" href="#/identite">Mon identité</a>')}</section>`;
    } else {
      const dorks = Analysis.dorksFor(s, cur);
      const pr = Analysis.searchProgress(s, cur);
      const rows = dorks.map((d, i) => {
        const key = `${cur.id}:${i}`;
        const st = s.searches[key] || { status: 'todo' };
        return `<li class="dork st-${st.status}">
          <div class="dork-main">
            <div class="dork-label">${esc(d.label)}${st.checkedAt ? `<span class="muted small"> · vérifié le ${fmtDate(st.checkedAt)}</span>` : ''}</div>
            <code class="dork-q">${esc(d.q)}</code>
          </div>
          <div class="dork-actions">
            <div class="engines">${engineOrder.map(([, e]) => `<a class="eng" href="${esc(e.url(d.q))}" target="_blank" rel="noopener noreferrer" title="Chercher sur ${e.label}">${e.short}</a>`).join('')}<button type="button" class="eng" data-act="copy" data-text="${esc(d.q)}" title="Copier la requête" aria-label="Copier la requête">${icon('copy')}</button></div>
            ${selectHtml(CATALOG.searchStatuses, st.status, `data-change="search-status" data-key="${esc(key)}" aria-label="Résultat de la recherche" class="st-sel"`)}
          </div>
        </li>`;
      }).join('');
      const tools = (CATALOG.tools[cur.type] || []).map(([l, u]) => extLink(u, l, 'tool')).join('');
      body = `<section class="card">
        <div class="card-head"><div><h2>${esc(cur.value)}</h2><span class="muted small">${esc(optLabel(CATALOG.idTypes, cur.type))}${pr.total ? ` · ${pr.done}/${pr.total} recherches faites · ${plural(pr.found, 'résultat')} trouvé${pr.found > 1 ? 's' : ''}` : ''}</span></div>
          ${btn(icon('plus') + 'Noter une trouvaille', 'add-finding', `data-id="${esc(cur.id)}"`, 'primary')}</div>
        ${pr.total ? progress(pr.done, pr.total) : ''}
        ${dorks.length ? `<ul class="dorks">${rows}</ul>` : '<p class="muted">Pas de requête automatique pour ce type : utilise les outils ci-dessous.</p>'}
        ${tools ? `<h3>Outils spécialisés</h3><div class="tools">${tools}</div>` : ''}
        ${cur.type === 'photo' ? '<p class="small notice">Les moteurs par visage (PimEyes…) conservent les images que tu leur envoies. Préfère d’abord Google Lens, Bing et TinEye.</p>' : ''}
        <p class="muted small">Fais ces recherches dans une fenêtre de navigation privée, déconnecté·e de tes comptes : tu verras ce que voit un inconnu. G = Google, B = Bing, D = DuckDuckGo, Y = Yandex.</p>
      </section>`;
    }
    const tabs = ids.length ? `<div class="tabs" role="tablist">${ids.map(i => {
      const pr = Analysis.searchProgress(s, i);
      return `<button type="button" role="tab" aria-selected="${cur && i.id === cur.id}" class="tab ${cur && i.id === cur.id ? 'on' : ''}" data-act="pick-id" data-id="${esc(i.id)}"><span>${esc(i.value)}</span><small>${pr.total ? pr.done + '/' + pr.total : esc(optLabel(CATALOG.idTypes, i.type))}</small></button>`;
    }).join('')}</div>` : '';

    const fRows = s.findings.slice().sort((a, b) => (a.status === 'open' ? -1 : 1) - (b.status === 'open' ? -1 : 1)).map(f => {
      const ident = Store.get('identifiers', f.identifierId);
      return `<tr>
        <td><div class="strong">${esc(f.title)}</div>${safeUrl(f.url) ? `<div class="small">${extLink(f.url, f.url.replace(/^https?:\/\//, '').slice(0, 60))}</div>` : ''}${f.note ? `<div class="muted small">${esc(f.note)}</div>` : ''}</td>
        <td class="small">${ident ? esc(ident.value) : '—'}</td>
        <td class="small">${esc(optLabel(CATALOG.findingSources, f.source))}</td>
        <td>${badge(optLabel(CATALOG.severities, f.severity), toneFor[f.severity])}</td>
        <td>${selectHtml(CATALOG.findingStatuses, f.status, `data-change="finding-status" data-id="${esc(f.id)}" aria-label="Statut" class="st-sel"`)}</td>
        <td class="row-actions">${f.status === 'open' ? btn('Demande RGPD', 'request-from-finding', `data-id="${esc(f.id)}"`, 'ghost sm') : ''}${editBtn('findings', f.id)}</td>
      </tr>`;
    }).join('');

    return pageHead('Recherche', 'Cherche-toi comme le ferait quelqu’un qui veut te trouver. Chaque requête s’ouvre dans un nouvel onglet ; note ensuite ce que tu as vu.') +
      tabs + body + `<section class="card">
        <div class="card-head"><h2>Trouvailles</h2>${btn(icon('plus') + 'Ajouter', 'add', 'data-coll="findings"', 'ghost sm')}</div>
        ${s.findings.length ? table(['Ce qui est exposé', 'Identifiant', 'Source', 'Gravité', 'Statut', ''], fRows) : emptyState('Quand une recherche donne un résultat gênant, note-le ici pour suivre son retrait.')}
      </section>`;
  },
};

/* ---------- Courtiers ---------- */

Views.courtiers = {
  title: 'Courtiers et annuaires',
  render(s) {
    const f = Store.ui.brokerFilter || (Store.ui.brokerFilter = { region: 'all', status: 'all' });
    const all = Analysis.brokerList(s);
    const list = all.filter(b => (f.region === 'all' || b.region === f.region) && (f.status === 'all' || Analysis.brokerState(s, b.id).status === f.status));
    const checked = all.filter(b => Analysis.brokerState(s, b.id).status !== 'unknown').length;
    const recheck = Number(s.settings.recheckDays) || 90;
    const rows = list.map(b => {
      const st = Analysis.brokerState(s, b.id);
      let info = '';
      if (st.status === 'requested' && st.requestedAt) info = `<div class="muted small">demandé le ${fmtDate(st.requestedAt)}</div>`;
      if (st.status === 'removed' && st.removedAt) {
        const due = addDays(st.removedAt, recheck);
        info = `<div class="muted small">retiré le ${fmtDate(st.removedAt)}</div>${daysUntil(due) <= 0 ? badge('À revérifier', 'warn') : ''}`;
      }
      if (st.checkedAt && !info) info = `<div class="muted small">vérifié le ${fmtDate(st.checkedAt)}</div>`;
      return `<tr data-q="${esc((b.name + ' ' + (b.kind || '') + ' ' + b.region).toLowerCase())}">
        <td><div class="strong">${esc(b.name)}</div><div class="muted small">${esc(b.kind || '')}${b.custom ? ' · ajouté par toi' : ''}</div>${b.note ? `<div class="small note">${esc(b.note)}</div>` : ''}${st.note ? `<div class="small user-note">Note : ${esc(st.note)}</div>` : ''}${b.custom ? '' : b.checked ? `<div class="muted small">Lien contrôlé le ${fmtDate(b.checked)}</div>` : '<div class="muted small">Lien non contrôlé : ce site bloque les vérifications automatiques</div>'}</td>
        <td>${badge(optLabel(CATALOG.regions, b.region))}</td>
        <td class="small"><div>${esc(b.method || '—')}</div><div class="diff" title="Difficulté">${'●'.repeat(b.diff || 2)}${'○'.repeat(3 - (b.diff || 2))}</div></td>
        <td>${selectHtml(CATALOG.brokerStatuses, st.status, `data-change="broker-status" data-id="${esc(b.id)}" aria-label="Statut" class="st-sel bst-${st.status}"`)}${info}</td>
        <td class="row-actions">${extLink(b.search, 'Chercher', 'btn ghost sm')}${extLink(b.optout, 'Retrait', 'btn ghost sm')}${btn('RGPD', 'broker-request', `data-id="${esc(b.id)}" title="Préparer une demande RGPD"`, 'ghost sm')}${b.custom ? editBtn('customBrokers', b.id) : btn(icon('edit'), 'broker-note', `data-id="${esc(b.id)}" aria-label="Ajouter une note" title="Note"`, 'icon-btn')}</td>
      </tr>`;
    }).join('');
    return pageHead('Courtiers et annuaires', 'Les sites qui collectent et affichent des informations sur les gens. Vérifie si tu y es, demande le retrait, puis revérifie : les fiches réapparaissent souvent.',
      btn(icon('plus') + 'Ajouter un site', 'add', 'data-coll="customBrokers"', 'ghost') + btn(icon('check') + 'Vérifier à la chaîne', 'broker-chain', '', 'primary')) + `
    <section class="card">
      <div class="card-head"><div><h2>${checked} / ${all.length} sites vérifiés</h2><span class="muted small">Revérification conseillée tous les ${recheck} jours après un retrait.</span></div></div>
      ${progress(checked, all.length)}
      <div class="filters">
        <label class="field inline"><span>Région</span>${selectHtml([['all', 'Toutes']].concat(CATALOG.regions), f.region, 'data-change="broker-filter" data-k="region"')}</label>
        <label class="field inline"><span>Statut</span>${selectHtml([['all', 'Tous']].concat(CATALOG.brokerStatuses), f.status, 'data-change="broker-filter" data-k="status"')}</label>
        <label class="field inline grow"><span>Filtrer</span><input type="search" data-filter="#brokers-table" placeholder="Nom, type…"></label>
      </div>
      <div id="brokers-table">${list.length ? table(['Site', 'Région', 'Méthode', 'Statut', ''], rows) : emptyState('Aucun site pour ces filtres.')}</div>
    </section>
    <section class="card">
      <h2>Comment s’y prendre</h2>
      <ol class="bullets">
        <li>Clique sur « Chercher » et cherche ton nom. Mets « Absent » ou « Présent ».</li>
        <li>Si tu es présent·e, clique sur « Retrait » et suis la procédure. Mets « Retrait demandé ».</li>
        <li>Si le site ne propose rien, clique sur « RGPD » : un courrier d’effacement est préparé pour toi.</li>
        <li>Utilise un alias e-mail pour ces démarches : certains sites revendent l’adresse que tu leur donnes.</li>
        <li>Ne donne jamais plus d’informations que ce que le site affiche déjà sur toi.</li>
      </ol>
      <p class="muted small">Les liens changent souvent. Si l’un ne marche plus, cherche « nom du site + opt out » ou « suppression de données ». Des services payants (Incogni, DeleteMe, Optery) automatisent ces demandes.</p>
    </section>`;
  },
};

/* ---------- Comptes ---------- */

Views.comptes = {
  title: 'Comptes',
  render(s) {
    const list = s.accounts.slice().sort((a, b) => Analysis.accountRisk(b) - Analysis.accountRisk(a));
    const lv = { high: 0, medium: 0, low: 0 };
    list.forEach(a => { if (a.action !== 'deleted') lv[Analysis.riskLevel(Analysis.accountRisk(a))]++; });
    const mfaTone = { unknown: 'muted', none: 'bad', sms: 'warn', app: 'ok', key: 'ok' };
    const rows = list.map(a => {
      const ident = Store.get('identifiers', a.login);
      const r = Analysis.accountRisk(a);
      const deleted = a.action === 'deleted';
      return `<tr class="${deleted ? 'is-off' : ''}">
        <td><div class="strong">${esc(a.name)}</div><div class="muted small">${esc(optLabel(CATALOG.accountCats, a.category))}${a.lastReview ? ` · revu le ${fmtDate(a.lastReview)}` : ''}</div></td>
        <td class="small">${ident ? esc(ident.value) : '—'}</td>
        <td><div class="chips">${chipsLimited(a.data, CATALOG.dataCats)}</div></td>
        <td>${badge(optLabel(CATALOG.mfa, a.mfa || 'none'), mfaTone[a.mfa || 'none'])}</td>
        <td>${badge(optLabel(CATALOG.pwUnique, a.pwUnique || 'unknown'), a.pwUnique === 'no' ? 'bad' : a.pwUnique === 'yes' ? 'ok' : 'muted')}</td>
        <td>${badge(optLabel(CATALOG.accountActions, a.action || 'keep'), a.action === 'delete' ? 'warn' : a.action === 'deleted' ? 'muted' : '')}</td>
        <td>${deleted ? '<span class="muted">—</span>' : riskBadge(Analysis.riskLevel(r))}</td>
        <td class="row-actions">${extLink(a.url, 'Ouvrir', 'btn ghost sm')}${editBtn('accounts', a.id)}</td>
      </tr>`;
    }).join('');
    return pageHead('Comptes', 'Chaque compte est une porte d’entrée vers toi. Note ce que chacun sait, comment il est protégé, et ce que tu décides d’en faire.',
      btn(icon('upload') + 'Importer', 'import-passwords', 'title="Depuis un gestionnaire de mots de passe"', 'ghost') + btn(icon('zap') + 'Ajout rapide', 'quick-accounts', '', 'ghost') + btn(icon('plus') + 'Ajouter', 'add', 'data-coll="accounts"', 'primary')) + `
    <div class="kpis inline-kpis">
      <div class="kpi bad"><span class="kpi-v">${lv.high}</span><span class="kpi-l">Risque élevé</span></div>
      <div class="kpi warn"><span class="kpi-v">${lv.medium}</span><span class="kpi-l">Risque moyen</span></div>
      <div class="kpi ok"><span class="kpi-v">${lv.low}</span><span class="kpi-l">Risque faible</span></div>
      <div class="kpi"><span class="kpi-v">${s.accounts.filter(a => (!a.mfa || a.mfa === 'none') && a.action !== 'deleted').length}</span><span class="kpi-l">Sans double authentification</span></div>
    </div>
    <section class="card">
      ${list.length ? table(['Service', 'Identifiant', 'Données détenues', '2FA', 'Mot de passe', 'Décision', 'Risque', ''], rows) : emptyState('Aucun compte. Importe-les depuis ton gestionnaire de mots de passe, ou coche les services courants.', btn(icon('upload') + 'Importer depuis un gestionnaire', 'import-passwords', '', 'primary') + ' ' + btn(icon('zap') + 'Ajout rapide', 'quick-accounts', '', 'ghost'))}
    </section>
    ${deletionCard(s)}
    <section class="card">
      <h2>Pour aller plus loin</h2>
      <ul class="bullets">
        <li>Retrouve tes comptes oubliés en cherchant « bienvenue », « confirmez votre inscription » ou « votre compte » dans ta boîte mail.</li>
        <li>Ton gestionnaire de mots de passe liste déjà la plupart de tes comptes.</li>
        <li>Pour supprimer un compte, ${extLink('https://justdeleteme.xyz/fr', 'JustDeleteMe')} indique la marche à suivre pour des centaines de sites.</li>
        <li>Demande une copie de tes données (bouton « Télécharger mes données » ou demande d’accès RGPD) pour savoir ce qu’un service sait vraiment.</li>
      </ul>
    </section>`;
  },
};

/* ---------- Personnes ---------- */

Views.personnes = {
  title: 'Qui a accès à moi',
  render(s) {
    const cards = s.persons.map(p => {
      const accs = (p.accounts || []).map(id => Store.get('accounts', id)).filter(Boolean);
      const devs = (p.devices || []).map(id => Store.get('devices', id)).filter(Boolean);
      return `<article class="pcard st-${p.status}">
        <div class="pcard-head"><div><h2 class="h3">${esc(p.name)}</h2><span class="muted small">${esc(optLabel(CATALOG.relations, p.relation))} · ${esc(optLabel(CATALOG.trust, p.trust))}</span></div>
          ${selectHtml(CATALOG.personStatuses, p.status, `data-change="person-status" data-id="${esc(p.id)}" aria-label="Décision" class="st-sel pst-${p.status}"`)}</div>
        ${(p.access || []).length ? `<div class="chips">${chips(p.access, CATALOG.accessTypes)}</div>` : '<p class="muted small">Aucun accès noté.</p>'}
        ${accs.length ? `<p class="small"><strong>Comptes :</strong> ${accs.map(a => esc(a.name)).join(', ')}</p>` : ''}
        ${devs.length ? `<p class="small"><strong>Appareils :</strong> ${devs.map(d => esc(d.name)).join(', ')}</p>` : ''}
        ${p.note ? `<p class="muted small">${esc(p.note)}</p>` : ''}
        <div class="row-end">${btn(icon('edit') + 'Modifier', 'edit', `data-coll="persons" data-id="${esc(p.id)}"`, 'ghost sm')}</div>
      </article>`;
    }).join('');
    const matrix = s.persons.length ? `<section class="card">
      <h2>Matrice des accès</h2>
      <p class="muted small">Coche ce à quoi chaque personne a accès. La couleur indique la gravité : bleu faible, orange moyenne, rouge forte.</p>
      <div class="table-wrap"><table class="table matrix"><thead><tr><th>Personne</th>${CATALOG.accessTypes.map(a => `<th class="w${a[2]}"><span>${esc(a[1])}</span></th>`).join('')}</tr></thead><tbody>
      ${s.persons.map(p => `<tr class="${p.status === 'revoked' ? 'is-off' : ''}"><td class="strong">${esc(p.name)}</td>${CATALOG.accessTypes.map(a => {
        const on = (p.access || []).includes(a[0]);
        return `<td class="mx${on ? ' on w' + a[2] : ''}"><input type="checkbox" data-change="person-access" data-id="${esc(p.id)}" data-k="${esc(a[0])}"${on ? ' checked' : ''} aria-label="${esc(p.name)} : ${esc(a[1])}"></td>`;
      }).join('')}</tr>`).join('')}
      </tbody></table></div></section>` : '';
    return pageHead('Qui a accès à moi', 'Les personnes qui peuvent voir ta position, entrer dans tes comptes ou tes appareils, ou savent où tu vis.',
      btn(icon('zap') + 'Ajout rapide', 'quick-persons', '', 'ghost') + btn(icon('plus') + 'Ajouter une personne', 'add', 'data-coll="persons"', 'primary')) + `
    <div class="notice warn">
      <strong>Si quelqu’un te surveille ou te contrôle</strong>, couper un accès d’un coup peut l’alerter. Prépare-toi d’abord : garde des preuves, utilise un appareil sûr, et fais-toi accompagner. ${esc(PAYS.aide)}
    </div>
    ${s.persons.length ? `<div class="pgrid">${cards}</div>` : `<section class="card">${emptyState('Pense à : conjoint·e et ex, famille, colocataires, ami·es qui ont connu tes codes, employeur (téléphone pro, compte Google Workspace), réparateur qui a eu ton téléphone.', btn(icon('zap') + 'Ajout rapide', 'quick-persons', '', 'primary'))}</section>`}
    ${matrix}
    <section class="card">
      <h2>Couper un accès proprement</h2>
      <ol class="bullets">
        <li>Change le code du téléphone, puis le mot de passe de ton e-mail principal et de ton compte Apple/Google.</li>
        <li>Déconnecte toutes les autres sessions (option « Se déconnecter partout »).</li>
        <li>Vérifie l’e-mail et le numéro de récupération de chaque compte important.</li>
        <li>Arrête les partages de position, d’albums et le partage familial.</li>
        <li>Supprime les appareils inconnus et les applis tierces connectées.</li>
        <li>Si la ligne téléphonique est au nom de l’autre personne, prends un forfait à ton nom.</li>
      </ol>
    </section>`;
  },
};

/* ---------- Appareils ---------- */

Views.appareils = {
  title: 'Appareils',
  render(s) {
    const lockTone = { none: 'bad', weak: 'warn', strong: 'ok', bio: 'ok' };
    const ynTone = { yes: 'ok', no: 'bad', unknown: 'muted' };
    const rows = s.devices.map(d => {
      const who = s.persons.filter(p => (p.devices || []).includes(d.id) && p.status !== 'revoked');
      const r = Analysis.deviceRisk(d) * 1.4;
      return `<tr>
        <td><div class="strong">${esc(d.name)}</div><div class="muted small">${esc(optLabel(CATALOG.deviceTypes, d.type))}</div></td>
        <td>${badge(optLabel(CATALOG.locks, d.lock), lockTone[d.lock])}</td>
        <td>${badge(optLabel(CATALOG.yesNoUnknown, d.encrypted), ynTone[d.encrypted])}</td>
        <td>${badge(optLabel(CATALOG.yesNoUnknown, d.updates), ynTone[d.updates])}</td>
        <td>${badge(optLabel(CATALOG.locationModes, d.location), d.location === 'shared' ? 'warn' : '')}</td>
        <td class="small">${who.length ? who.map(p => esc(p.name)).join(', ') : '<span class="muted">Personne</span>'}</td>
        <td class="small">${d.spyCheck ? fmtDate(d.spyCheck) : '<span class="muted">jamais</span>'}</td>
        <td>${riskBadge(Analysis.riskLevel(r))}</td>
        <td class="row-actions">${editBtn('devices', d.id)}</td>
      </tr>`;
    }).join('');
    return pageHead('Appareils', 'Téléphones, ordinateurs, montres, voitures et objets connectés : qui peut y accéder et comment ils sont protégés.',
      btn(icon('zap') + 'Ajout rapide', 'quick-devices', '', 'ghost') + btn(icon('plus') + 'Ajouter un appareil', 'add', 'data-coll="devices"', 'primary')) + `
    <section class="card">
      ${s.devices.length ? table(['Appareil', 'Verrouillage', 'Chiffré', 'Mises à jour', 'Localisation', 'Autres personnes', 'Vérif. anti-espion', 'Risque', ''], rows) : emptyState('Aucun appareil. Commence par ton téléphone et ton ordinateur.', btn(icon('zap') + 'Ajout rapide', 'quick-devices', '', 'primary'))}
    </section>
    <section class="card">
      <h2>Signes qu’un appareil est surveillé</h2>
      <ul class="bullets">
        <li>Batterie qui se vide ou appareil qui chauffe sans raison.</li>
        <li>Applis inconnues, ou icônes qui disparaissent.</li>
        <li>Un « profil de configuration » ou une gestion d’appareil (MDM) que tu n’as pas installé·e (iPhone : Réglages › Général › VPN et gestion de l’appareil).</li>
        <li>Quelqu’un connaît des choses que tu n’as dites que par message.</li>
        <li>Android : une appli a les droits d’« accessibilité » ou d’« administration de l’appareil » sans raison.</li>
      </ul>
      <p class="muted small">Ressources : ${extLink('https://stopstalkerware.org/fr/', 'Coalition Against Stalkerware')}. Une réinitialisation complète supprime la plupart des logiciels espions, mais elle efface aussi les preuves : sauvegarde-les d’abord.</p>
    </section>`;
  },
};

/* ---------- Fuites ---------- */

Views.fuites = {
  title: 'Fuites de données',
  render(s) {
    const rows = s.breaches.slice().sort((a, b) => (a.status === 'resolved') - (b.status === 'resolved')).map(b => {
      const ident = Store.get('identifiers', b.identifierId);
      return `<tr class="${b.status === 'resolved' ? 'is-off' : ''}">
        <td><div class="strong">${esc(b.service)}</div><div class="muted small">${b.date ? fmtDate(b.date) : 'date inconnue'}</div></td>
        <td class="small">${ident ? esc(ident.value) : '—'}</td>
        <td><div class="chips">${chipsLimited(b.exposed, CATALOG.breachData, 5)}</div></td>
        <td class="small">${b.pwChanged ? '✓ mot de passe changé' : '<span class="bad-t">mot de passe à changer</span>'}<br>${b.mfaOn ? '✓ 2FA active' : '<span class="muted">2FA à activer</span>'}</td>
        <td>${badge(optLabel(CATALOG.breachStatuses, b.status), b.status === 'resolved' ? 'ok' : 'bad')}</td>
        <td class="row-actions">${editBtn('breaches', b.id)}</td>
      </tr>`;
    }).join('');
    return pageHead('Fuites de données', 'Quand un site se fait pirater, tes informations circulent. Note chaque fuite et sécurise ce qui doit l’être.',
      btn(icon('plus') + 'Ajouter une fuite', 'add', 'data-coll="breaches"', 'primary')) + `
    <div class="grid two">
      <section class="card">
        <h2>Ce mot de passe a-t-il fuité ?</h2>
        <p class="small">Ombre calcule l’empreinte SHA-1 du mot de passe sur ton appareil et n’envoie que <strong>ses 5 premiers caractères</strong> au service Pwned Passwords. Le mot de passe ne quitte jamais cet écran et n’est pas enregistré.</p>
        <form class="form" id="pw-form" autocomplete="off">
          <label class="field"><span>Mot de passe à tester</span><input type="password" name="pw" autocomplete="off" spellcheck="false"></label>
          <label class="field check"><input type="checkbox" name="consent"><span>J’accepte l’envoi de ces 5 caractères à api.pwnedpasswords.com</span></label>
          <div class="row-end">${btn('Vérifier', 'pw-check', '', 'primary')}</div>
        </form>
        <div id="pw-result" aria-live="polite"></div>
      </section>
      <section class="card">
        <h2>Vérifier tes adresses</h2>
        <p class="small">Ces services te disent dans quelles fuites apparaissent tes e-mails. Note ensuite chaque fuite ici.</p>
        <div class="tools">${extLink('https://haveibeenpwned.com', 'Have I Been Pwned')}${extLink('https://monitor.mozilla.org', 'Mozilla Monitor')}</div>
        <h3>Après une fuite</h3>
        <ol class="bullets">
          <li>Change le mot de passe du site, et partout où tu l’as réutilisé.</li>
          <li>Active la double authentification.</li>
          <li>Méfie-toi des e-mails et SMS qui citent tes vraies informations : c’est la suite classique d’une fuite.</li>
          <li>Si des données bancaires ont fuité, fais opposition ou surveille tes relevés.</li>
          <li>Si une pièce d’identité a fuité, reste vigilant·e aux usurpations et porte plainte en cas d’abus.</li>
        </ol>
      </section>
    </div>
    ${hibpCard(s)}
    <section class="card">
      <div class="card-head"><h2>Fuites connues</h2><span class="muted small">${plural(s.breaches.filter(b => b.status !== 'resolved').length, 'fuite')} à sécuriser</span></div>
      ${s.breaches.length ? table(['Service', 'Identifiant', 'Données exposées', 'Mesures', 'Statut', ''], rows) : emptyState('Aucune fuite notée. Vérifie tes adresses sur Have I Been Pwned.')}
    </section>`;
  },
};

/* ---------- Demandes RGPD ---------- */

Views.demandes = {
  title: 'Demandes RGPD',
  render(s) {
    const rows = s.requests.slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).map(r => {
      const due = r.sentAt && ['sent', 'refused'].includes(r.status) ? addDays(r.sentAt, 30) : null;
      return `<tr class="${r.status === 'done' ? 'is-off' : ''}">
        <td><div class="strong">${esc(r.org)}</div>${r.contact ? `<div class="muted small">${esc(r.contact)}</div>` : ''}</td>
        <td class="small">${esc(optLabel(CATALOG.requestKinds, r.kind))}</td>
        <td class="small">${r.sentAt ? fmtDate(r.sentAt) : '—'}</td>
        <td class="small">${due ? dueLabel(due) : '—'}</td>
        <td>${selectHtml(CATALOG.requestStatuses, r.status, `data-change="request-status" data-id="${esc(r.id)}" aria-label="Statut" class="st-sel rst-${r.status}"`)}</td>
        <td class="row-actions">${btn(icon('letter') + 'Courrier', 'letter', `data-id="${esc(r.id)}"`, 'ghost sm')}${r.status === 'sent' || r.status === 'refused' ? btn('Relance', 'letter', `data-id="${esc(r.id)}" data-kind="relance"`, 'ghost sm') : ''}${r.status === 'refused' ? btn(esc(PAYS.autorite.nom), 'letter', `data-id="${esc(r.id)}" data-kind="cnil"`, 'ghost sm') : ''}${editBtn('requests', r.id)}</td>
      </tr>`;
    }).join('');
    return pageHead('Demandes RGPD', 'Le RGPD t’autorise à savoir ce qu’une organisation sait de toi et à exiger l’effacement. Elle a un mois pour répondre.',
      btn(icon('plus') + 'Nouvelle demande', 'add', 'data-coll="requests"', 'primary')) + `
    <section class="card">
      ${s.requests.length ? table(['Organisme', 'Type', 'Envoyée le', 'Échéance', 'Statut', ''], rows) : emptyState('Aucune demande. Crée-en une ici, ou depuis un courtier ou une trouvaille.', btn(icon('plus') + 'Nouvelle demande', 'add', 'data-coll="requests"', 'primary'))}
    </section>
    <div class="grid two">
      <section class="card">
        <h2>Tes droits</h2>
        <ul class="bullets">
          <li><strong>Accès (art. 15)</strong> : obtenir une copie de tout ce qu’ils ont, d’où ça vient, et à qui ils l’ont transmis.</li>
          <li><strong>Effacement (art. 17)</strong> : faire supprimer tes données, et faire prévenir ceux à qui elles ont été transmises.</li>
          <li><strong>Opposition (art. 21)</strong> : refuser la prospection et la revente. Pour la prospection, ce droit est absolu.</li>
          <li><strong>Rectification (art. 16)</strong> : faire corriger une information fausse.</li>
          <li><strong>Déréférencement</strong> : faire retirer des résultats d’un moteur de recherche les pages associées à ton nom.</li>
        </ul>
      </section>
      <section class="card">
        <h2>Bonnes pratiques</h2>
        <ul class="bullets">
          <li>Écris au délégué à la protection des données (DPO) : son contact figure dans la politique de confidentialité.</li>
          <li>Garde une preuve d’envoi : e-mail, capture du formulaire ou lettre recommandée avec accusé de réception.</li>
          <li>N’envoie pas de pièce d’identité sauf doute raisonnable sur ton identité ; masque alors les informations inutiles.</li>
          <li>Sans réponse après un mois : relance. Toujours rien ou refus : ${extLink(PAYS.autorite.plainte, 'plainte auprès de ' + PAYS.autorite.article)}.</li>
        </ul>
        <p class="muted small">${PAYS.autorite.modeles ? `Modèles officiels : ${extLink(PAYS.autorite.modeles, 'courriers types de ' + PAYS.autorite.article)}.` : ''} Ces informations sont générales et ne remplacent pas l’avis d’un juriste.</p>
      </section>
    </div>`;
  },
};

/* ---------- Checklist ---------- */

Views.checklist = {
  title: 'Checklist',
  render(s) {
    const hide = !!Store.ui.hideDone;
    const all = Analysis.checklistProgress(s);
    const groups = CATALOG.checklist.map(g => {
      const pr = Analysis.checklistProgress(s, g.id);
      const items = g.items.filter(it => !hide || !((s.checklist[it.id] || {}).done || (s.checklist[it.id] || {}).na)).map(it => {
        const st = s.checklist[it.id] || {};
        return `<li class="ck ${st.done ? 'done' : ''} ${st.na ? 'na' : ''}">
          <label class="ck-main"><input type="checkbox" data-change="check" data-id="${it.id}"${st.done ? ' checked' : ''}${st.na ? ' disabled' : ''}><span class="ck-t">${esc(it.t)}</span></label>
          <div class="ck-side">${it.prio === 3 ? badge('Essentiel', 'bad') : it.prio === 2 ? badge('Important', 'warn') : badge('Bonus', 'muted')}<button type="button" class="link-btn" data-act="check-na" data-id="${it.id}">${st.na ? 'Me concerne' : 'Pas concerné·e'}</button></div>
          ${it.w || it.l ? `<div class="ck-why">${it.w ? esc(it.w) : ''} ${it.l ? extLink(it.l, 'Ouvrir') : ''}</div>` : ''}
          ${st.done && st.at ? `<div class="muted small">Fait le ${fmtDate(st.at)}</div>` : ''}
        </li>`;
      }).join('');
      return `<details class="card ck-group" open>
        <summary><h2>${esc(g.title)}</h2><span class="muted small">${pr.done}/${pr.total}</span>${progress(pr.done, pr.total, pr.done === pr.total ? 'ok' : '')}</summary>
        ${items ? `<ul class="cklist">${items}</ul>` : '<p class="muted small">Tout est fait ici.</p>'}
      </details>`;
    }).join('');
    return pageHead('Checklist', `${all.done} sur ${all.total} mesures appliquées. Les mesures essentielles comptent davantage dans l’indice.`,
      `<label class="field check inline"><input type="checkbox" data-change="hide-done"${hide ? ' checked' : ''}><span>Masquer ce qui est fait</span></label>`) +
      `<div class="card slim">${progress(all.done, all.total, 'ok')}</div>${groups}`;
  },
};

/* ---------- Navigateur ---------- */

Views.navigateur = {
  title: 'Mon navigateur',
  render() {
    return pageHead('Ce que ton navigateur révèle', 'N’importe quel site peut lire ces informations sans te demander. Combinées, elles forment une « empreinte » qui te suit même sans cookies.',
      btn('Relancer l’analyse', 'run-fp', '', 'ghost')) + `
    <div id="fp-out"><section class="card"><p class="muted">Analyse en cours…</p></section></div>
    <section class="card">
      <h2>Réduire ton empreinte</h2>
      <ul class="bullets">
        <li>Firefox avec la protection renforcée « Stricte » et l’option <code>privacy.resistFingerprinting</code>, ou Brave, ou Tor Browser pour l’anonymat fort.</li>
        <li>Moins d’extensions : chacune te rend plus reconnaissable (sauf un bloqueur comme uBlock Origin).</li>
        <li>Un VPN masque ton adresse IP mais pas ton fuseau horaire, ta langue ni ton empreinte.</li>
        <li>Sépare tes usages : un navigateur pour tes comptes personnels, un autre pour le reste.</li>
      </ul>
      <h3>Tests en ligne (ils voient aussi ton adresse IP)</h3>
      <div class="tools">${extLink('https://coveryourtracks.eff.org', 'Cover Your Tracks (EFF)')}${extLink('https://amiunique.org', 'Am I Unique?')}${extLink('https://browserleaks.com', 'BrowserLeaks')}</div>
    </section>`;
  },
  async mount(el) {
    const out = $('#fp-out', el);
    try {
      const fp = Store.ui.fp || (Store.ui.fp = await collectFingerprint());
      if (!out.isConnected) return;
      const cats = [...new Set(fp.items.map(i => i.cat))];
      out.innerHTML = `<div class="grid two">
        <section class="card"><h2>Signature de ce navigateur</h2><code class="sig">${esc(fp.signature)}</code><p class="small">${plural(fp.highs, 'élément')} très identifiant${fp.highs > 1 ? 's' : ''}. Si cette signature reste la même d’un site à l’autre, ils peuvent te reconnaître sans cookie.</p><p class="muted small">Calculée sur ton appareil, rien n’a été envoyé.</p></section>
        <section class="card"><h2>Ce qu’un site ne voit pas ici</h2><p class="small">Ton adresse IP (et donc ta ville approximative) est visible par chaque site que tu visites. Ombre ne la connaît pas, car elle ne contacte aucun serveur. Les tests en ligne ci-dessous te la montrent.</p></section>
      </div>
      ${cats.map(c => `<section class="card"><h2>${esc(c)}</h2><dl class="fp">${fp.items.filter(i => i.cat === c).map(i => `<div class="fp-row lvl-${i.level}"><dt>${esc(i.label)}</dt><dd><span class="fp-v">${esc(i.value)}</span>${i.why ? `<span class="muted small">${esc(i.why)}</span>` : ''}</dd></div>`).join('')}</dl></section>`).join('')}`;
    } catch (e) {
      out.innerHTML = `<section class="card"><p class="bad-t">Analyse impossible : ${esc(e.message)}</p></section>`;
    }
  },
};

/* ---------- Journal ---------- */

Views.journal = {
  title: 'Journal',
  render(s) {
    return pageHead('Journal', 'Historique de tes démarches, utile comme preuve et pour savoir où tu en es.',
      btn(icon('trash') + 'Vider le journal', 'clear-log', '', 'ghost')) +
      `<section class="card"><label class="field inline grow"><span>Filtrer</span><input type="search" data-filter="#log-list" placeholder="Mot-clé…"></label>
      <div id="log-list">${s.log.length ? `<ul class="log big">${s.log.map(e => `<li class="lg-${e.kind}" data-q="${esc(e.msg.toLowerCase())}"><span class="lg-dot"></span><span class="lg-msg">${esc(e.msg)}</span><time>${fmtDateTime(e.at)}</time></li>`).join('')}</ul>` : emptyState('Le journal est vide.')}</div></section>`;
  },
};

/* ---------- Rapport ---------- */

Views.rapport = {
  title: 'Rapport',
  render(s) {
    const sc = Analysis.score(s), k = Analysis.kpis(s), tasks = Analysis.tasks(s);
    const name = [s.profile.firstName, s.profile.lastName].filter(Boolean).join(' ');
    const brokers = Analysis.brokerList(s).map(b => ({ b, st: Analysis.brokerState(s, b.id) })).filter(x => x.st.status !== 'unknown' && x.st.status !== 'notfound');
    const section = (title, content) => `<section class="card"><h2>${title}</h2>${content}</section>`;
    const ul = items => items.length ? `<ul class="bullets">${items.join('')}</ul>` : '<p class="muted">Rien à signaler.</p>';
    return pageHead('Rapport', 'Synthèse imprimable. Elle contient des données personnelles : garde le fichier ou le papier en lieu sûr.', btn(icon('print') + 'Imprimer / PDF', 'print', '', 'primary')) + `
    <div class="report">
      <section class="card">
        <h2>Rapport de confidentialité${name ? ' — ' + esc(name) : ''}</h2>
        <p class="muted">Établi le ${fmtDate(todayISO())}</p>
        <div class="report-score"><div class="rs-v ${sc.level.tone}">${sc.total}<small>/100</small></div><div><strong>Indice d’exposition : ${sc.level.label}</strong><ul class="bars compact">${sc.parts.map(p => `<li><span class="b-l">${esc(p.label)}</span><span class="b-v">${Math.round(p.v)} / ${p.max}</span>${progress(p.v, p.max)}</li>`).join('')}</ul></div></div>
      </section>
      ${section('Actions prioritaires', taskList(tasks, 20))}
      ${section(`Ce qu’on trouve sur toi (${k.findingsOpen} à traiter)`, ul(s.findings.filter(f => f.status !== 'accepted').map(f => `<li><strong>${esc(f.title)}</strong> — ${esc(optLabel(CATALOG.findingStatuses, f.status))}, gravité ${esc(optLabel(CATALOG.severities, f.severity).toLowerCase())}${f.url ? ` <span class="muted small">${esc(f.url)}</span>` : ''}</li>`)))}
      ${section('Courtiers et annuaires', ul(brokers.map(x => `<li><strong>${esc(x.b.name)}</strong> — ${esc(optLabel(CATALOG.brokerStatuses, x.st.status))}${x.st.requestedAt ? `, demandé le ${fmtDate(x.st.requestedAt)}` : ''}${x.st.removedAt ? `, retiré le ${fmtDate(x.st.removedAt)}` : ''}</li>`)))}
      ${section('Personnes ayant accès à toi', ul(s.persons.map(p => `<li><strong>${esc(p.name)}</strong> (${esc(optLabel(CATALOG.relations, p.relation))}) — ${esc(optLabel(CATALOG.personStatuses, p.status))}${(p.access || []).length ? ' : ' + (p.access || []).map(a => esc(optLabel(CATALOG.accessTypes, a).toLowerCase())).join(', ') : ''}</li>`)))}
      ${section('Comptes à risque', ul(s.accounts.filter(a => a.action !== 'deleted' && Analysis.riskLevel(Analysis.accountRisk(a)) !== 'low').map(a => `<li><strong>${esc(a.name)}</strong> — risque ${Analysis.riskLevel(Analysis.accountRisk(a)) === 'high' ? 'élevé' : 'moyen'}, 2FA : ${esc(optLabel(CATALOG.mfa, a.mfa || 'none').toLowerCase())}, mot de passe : ${esc(optLabel(CATALOG.pwUnique, a.pwUnique || 'unknown').toLowerCase())}</li>`)))}
      ${section('Appareils', ul(s.devices.map(d => `<li><strong>${esc(d.name)}</strong> — verrouillage : ${esc(optLabel(CATALOG.locks, d.lock).toLowerCase())}, localisation : ${esc(optLabel(CATALOG.locationModes, d.location).toLowerCase())}</li>`)))}
      ${section('Fuites de données', ul(s.breaches.map(b => `<li><strong>${esc(b.service)}</strong> — ${esc(optLabel(CATALOG.breachStatuses, b.status))}${(b.exposed || []).length ? ' (' + (b.exposed || []).map(x => esc(optLabel(CATALOG.breachData, x).toLowerCase())).join(', ') + ')' : ''}</li>`)))}
      ${section('Demandes RGPD', ul(s.requests.map(r => `<li><strong>${esc(r.org)}</strong> — ${esc(optLabel(CATALOG.requestKinds, r.kind))}, ${esc(optLabel(CATALOG.requestStatuses, r.status).toLowerCase())}${r.sentAt ? `, envoyée le ${fmtDate(r.sentAt)}` : ''}</li>`)))}
      ${section('Checklist', `<p>${k.checklist.done} mesures appliquées sur ${k.checklist.total}.</p>`)}
    </div>`;
  },
};

/* ---------- Réglages ---------- */

Views.reglages = {
  title: 'Réglages',
  render(s) {
    const st = s.settings;
    const enc = Store.encrypted;
    return pageHead('Réglages', 'Sécurité du coffre, préférences et sauvegardes.') + `
    <div class="grid two">
      <section class="card">
        <h2>${icon('lock')} Sécurité du coffre</h2>
        <p>${enc ? badge('Chiffré', 'ok') + ' Tes données sont chiffrées (AES-256-GCM, clé dérivée de ton mot de passe).' : badge('Non chiffré', 'warn') + ' Tes données sont lisibles par toute personne qui utilise ce navigateur.'}</p>
        <div class="row-wrap">
          ${enc ? btn('Changer le mot de passe', 'set-pw', '', 'ghost') + btn('Verrouiller maintenant', 'lock', '', 'ghost') + btn('Retirer le chiffrement', 'remove-pw', '', 'ghost danger') : btn(icon('lock') + 'Définir un mot de passe maître', 'set-pw', '', 'primary')}
        </div>
        <label class="field"><span>Verrouillage automatique après inactivité</span>${selectHtml([['5', '5 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 heure'], ['0', 'Jamais']], String(st.autolockMin), 'data-change="setting" data-k="autolockMin"' + (enc ? '' : ' disabled'))}</label>
        <p class="muted small">Sans mot de passe, impossible de récupérer les données chiffrées. Garde aussi une sauvegarde.</p>
      </section>
      <section class="card">
        <h2>${icon('settings')} Préférences</h2>
        <label class="field"><span>Moteur de recherche en premier</span>${selectHtml(Object.entries(CATALOG.engines).map(([k, e]) => [k, e.label]), st.engine, 'data-change="setting" data-k="engine"')}</label>
        <label class="field"><span>Revérifier les courtiers après un retrait</span>${selectHtml([['30', 'tous les 30 jours'], ['60', 'tous les 60 jours'], ['90', 'tous les 90 jours'], ['180', 'tous les 6 mois']], String(st.recheckDays), 'data-change="setting" data-k="recheckDays"')}</label>
        <label class="check-line"><input type="checkbox" data-change="setting" data-k="showJourney"${st.showJourney ? ' checked' : ''}> Afficher le parcours guidé sur le tableau de bord</label>
        <label class="field"><span>Thème</span>${selectHtml([['auto', 'Comme le système'], ['light', 'Clair'], ['dark', 'Sombre']], readThemePref(), 'data-change="setting" data-k="theme"')}</label>
      </section>
      <section class="card">
        <h2>${icon('download')} Sauvegardes</h2>
        <p class="small">Les données ne vivent que dans ce navigateur. Effacer les données du site les supprime. Exporte régulièrement.</p>
        <p class="small">Dernière sauvegarde : ${s.lastBackupAt ? `<strong>${fmtDate(s.lastBackupAt)}</strong>${-daysUntil(s.lastBackupAt) >= 30 ? ' <span class="badge warn">à refaire</span>' : ''}` : '<strong>jamais</strong> <span class="badge warn">à faire</span>'}</p>
        <div class="row-wrap">
          ${btn(icon('lock') + 'Exporter (chiffré)', 'export-enc', '', 'primary')}
          ${btn(icon('download') + 'Exporter (lisible)', 'export-json', '', 'ghost')}
          ${btn(icon('upload') + 'Importer', 'import', '', 'ghost')}
          ${btn(icon('calendar') + 'Rappels .ics', 'export-ics', '', 'ghost')}
        </div>
      </section>
      <section class="card">
        <h2>${icon('exit')} Discrétion</h2>
        ${(() => { const p = privacyPrefs(); return `<form class="form" id="discretion-form">
          <p class="small"><strong>Sortie rapide :</strong> le bouton ${icon('exit')} ou <kbd>Échap</kbd> trois fois de suite enregistrent, verrouillent Ombre et ouvrent aussitôt un site neutre. Le bouton Retour du navigateur peut ramener à Ombre : ferme l’onglet dès que possible.</p>
          <label class="field"><span>Site ouvert par la sortie rapide</span><input type="url" name="sortie" value="${esc(p.sortie)}" placeholder="https://…"></label>
          <label class="check-line"><input type="checkbox" name="discret"${p.discret ? ' checked' : ''}> Mode discret : nom d’onglet et icône neutres, y compris sur l’écran de verrouillage</label>
          <label class="field"><span>Nom affiché dans l’onglet en mode discret</span><input type="text" name="titre" value="${esc(p.titre)}" maxlength="40"></label>
          <div class="row-wrap">${btn('Enregistrer', 'save-discretion', '', 'primary')}${btn('Tester le site', 'test-exit-url', '', 'ghost')}</div>
          <p class="muted small">Le nom du dossier et du fichier restent visibles dans l’historique : renomme-les si besoin (par exemple « notes »).</p>
        </form>`; })()}
        <label class="check-line"><input type="checkbox" data-change="setting" data-k="hideEvidence"${st.hideEvidence ? ' checked' : ''}> Masquer le journal de preuves dans le menu</label>
        <p class="small"><a href="#/preuves">Ouvrir le journal de preuves</a></p>
      </section>
      <section class="card">
        <h2>${icon('shield')} Confidentialité d’Ombre</h2>
        <ul class="bullets small">
          <li>Aucun serveur, aucun compte, aucun traceur. L’application fonctionne hors ligne.</li>
          <li>Une politique de sécurité interdit à la page de contacter un autre serveur, sauf api.pwnedpasswords.com pour le test de mot de passe, et seulement si tu le lances.</li>
          <li>Les liens externes s’ouvrent sans transmettre l’adresse d’origine.</li>
        </ul>
        <div class="row-wrap">${btn(icon('trash') + 'Tout effacer', 'wipe', '', 'danger')}</div>
        <p class="muted small">Ombre ${OMBRE_VERSION} · logiciel libre sous licence MIT, fourni sans garantie. Les informations juridiques sont générales et ne remplacent pas l’avis d’un juriste.</p>
      </section>
    </div>`;
  },
};
