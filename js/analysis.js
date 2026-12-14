'use strict';
/* Ombre — calculs : indice d’exposition, risques, actions à mener, données du graphe, calendrier. */

const Analysis = {
  dorksFor(s, ident) {
    const gen = CATALOG.dorks[ident.type] || CATALOG.dorks.autre;
    return gen(ident.value, { city: s.profile.city });
  },

  searchProgress(s, ident) {
    const dorks = this.dorksFor(s, ident);
    let done = 0, found = 0;
    dorks.forEach((d, i) => {
      const st = (s.searches[`${ident.id}:${i}`] || {}).status;
      if (st && st !== 'todo') done++;
      if (st === 'found') found++;
    });
    return { total: dorks.length, done, found };
  },

  /* Écran « Ce que ton numéro révèle ». */
  phoneState(s, ident, check) {
    const st = s.phoneChecks[`${ident.id}:${check.id}`] || {};
    return CATALOG.phoneStatuses.some(x => x[0] === st.status) ? st : { status: 'todo' };
  },
  phoneProgress(s, ident) {
    const states = ident.type === 'telephone' ? CATALOG.phoneChecks.map(c => this.phoneState(s, ident, c)) : [];
    const hidden = states.filter(x => x.status === 'hidden' && x.checkedAt).map(x => x.checkedAt).sort();
    return { total: states.length, done: states.filter(x => x.status !== 'todo').length, visible: states.filter(x => x.status === 'visible').length, oldest: hidden[0] || null };
  },

  brokerList(s) {
    return CATALOG.brokers.map(b => Object.assign({ custom: false }, b))
      .concat(s.customBrokers.map(b => Object.assign({ custom: true, diff: 2 }, b)));
  },
  brokerState(s, id) { return s.brokers[id] || { status: 'unknown' }; },

  dataWeight(k) { const c = CATALOG.dataCats.find(x => x[0] === k); return c ? c[2] : 0; },
  accessWeight(k) { const c = CATALOG.accessTypes.find(x => x[0] === k); return c ? c[2] : 1; },

  accountRisk(a) {
    if (a.action === 'deleted') return 0;
    // Sensibilité des données (0 à 4) + faiblesses de protection.
    const sens = Math.min((a.data || []).reduce((t, k) => t + this.dataWeight(k), 0), 8) / 2;
    let r = sens;
    if (!a.mfa || a.mfa === 'none') r += sens >= 1.5 ? 4 : 2;
    else if (a.mfa === 'unknown') r += sens >= 1.5 ? 2 : 1;
    else if (a.mfa === 'sms') r += 1;
    if (a.pwUnique === 'no') r += 4; else if (a.pwUnique !== 'yes') r += 1.5;
    if (a.thirdParty) r += 1;
    return r;
  },
  riskLevel(r) { return r >= 7 ? 'high' : r >= 4 ? 'medium' : 'low'; },

  personRisk(p) {
    if (p.status === 'revoked') return 0;
    const base = (p.access || []).reduce((t, k) => t + this.accessWeight(k), 0) + (p.accounts || []).length * 2 + (p.devices || []).length * 2;
    const f = p.status === 'ok' ? (p.trust === 'low' ? 0.6 : 0.2) : p.status === 'revoke' ? 1 : 0.7;
    return base * f;
  },

  deviceRisk(d) {
    let r = 0;
    if (d.lock === 'none') r += 5; else if (d.lock === 'weak') r += 2;
    if (d.encrypted === 'no') r += 2; else if (d.encrypted !== 'yes') r += 1;
    if (d.updates === 'no') r += 2; else if (d.updates !== 'yes') r += 0.5;
    if (d.location === 'shared') r += 2;
    return r;
  },

  checklistProgress(s, groupId) {
    let total = 0, done = 0, weighted = 0, weightedDone = 0;
    for (const g of CATALOG.checklist) {
      if (groupId && g.id !== groupId) continue;
      for (const it of g.items) {
        const st = s.checklist[it.id] || {};
        if (st.na) continue;
        total++; weighted += it.prio;
        if (st.done) { done++; weightedDone += it.prio; }
      }
    }
    return { total, done, ratio: weighted ? weightedDone / weighted : 1 };
  },

  score(s) {
    const parts = [];
    // Exposition publique
    let expo = 0;
    for (const f of s.findings) {
      const w = f.severity === 'high' ? 8 : f.severity === 'low' ? 1 : 4;
      if (f.status === 'open') expo += w; else if (f.status === 'requested') expo += w / 2;
    }
    let dTotal = 0, dDone = 0, visible = 0;
    for (const id of s.identifiers) for (const p of [this.searchProgress(s, id), this.phoneProgress(s, id)]) { dTotal += p.total; dDone += p.done; visible += p.visible || 0; }
    expo += Math.min(visible * 2, 10);
    expo += (dTotal ? 1 - dDone / dTotal : 1) * 6;
    parts.push({ k: 'expo', label: 'Ce qu’on trouve sur toi', v: Math.min(expo, 25), max: 25, view: 'recherche' });

    // Courtiers
    let br = 0, checked = 0, relevant = 0;
    for (const b of this.brokerList(s)) {
      const st = this.brokerState(s, b.id).status;
      if (b.region !== 'US') { relevant++; if (st !== 'unknown') checked++; }
      if (st === 'found' || st === 'reappeared') br += 5; else if (st === 'requested') br += 2;
    }
    br += (relevant ? 1 - checked / relevant : 1) * 6;
    parts.push({ k: 'brokers', label: 'Courtiers et annuaires', v: Math.min(br, 20), max: 20, view: 'courtiers' });

    // Comptes
    const acc = s.accounts.reduce((t, a) => t + Math.max(0, this.accountRisk(a) - 2), 0) / 2.5;
    parts.push({ k: 'accounts', label: 'Comptes en ligne', v: Math.min(acc, 20), max: 20, view: 'comptes' });

    // Personnes
    const pers = s.persons.reduce((t, p) => t + this.personRisk(p), 0) / 1.5;
    parts.push({ k: 'persons', label: 'Accès des personnes', v: Math.min(pers, 15), max: 15, view: 'personnes' });

    // Appareils
    const dev = s.devices.reduce((t, d) => t + this.deviceRisk(d), 0) / 1.5;
    parts.push({ k: 'devices', label: 'Appareils', v: Math.min(dev, 10), max: 10, view: 'appareils' });

    // Fuites
    const leaks = s.breaches.filter(b => b.status !== 'resolved').length * 4;
    parts.push({ k: 'breaches', label: 'Fuites non sécurisées', v: Math.min(leaks, 10), max: 10, view: 'fuites' });

    // Hygiène
    const cp = this.checklistProgress(s);
    parts.push({ k: 'hygiene', label: 'Réglages de confidentialité', v: (1 - cp.ratio) * 20, max: 20, view: 'checklist' });

    const sum = parts.reduce((t, p) => t + p.v, 0);
    const max = parts.reduce((t, p) => t + p.max, 0);
    const total = Math.round(sum / max * 100);
    const level = total < 20 ? { label: 'Faible', tone: 'ok' } : total < 40 ? { label: 'Modéré', tone: 'info' } : total < 65 ? { label: 'Élevé', tone: 'warn' } : { label: 'Critique', tone: 'bad' };
    return { total, level, parts, raw: sum / max * 100 };
  },

  /* Depuis la dernière visite : échéances passées entre-temps, échéances proches, évolution de l’indice. */
  sinceLastVisit(s, prevISO) {
    if (!prevISO) return null;
    const prev = new Date(prevISO);
    if (isNaN(prev) || Date.now() - prev < 12 * 3600 * 1000) return null;
    const prevDay = prev.toISOString().slice(0, 10), today = todayISO();
    const tasks = this.tasks(s).filter(t => t.due);
    const newlyDue = tasks.filter(t => t.due > prevDay && t.due <= today);
    const upcoming = tasks.filter(t => t.due > today && daysUntil(t.due) <= 7);
    const before = (s.history || []).filter(h => h.d <= prevDay).pop();
    const now = this.score(s).total;
    const days = Math.max(1, Math.round((Date.now() - prev) / 86400000));
    if (!newlyDue.length && !upcoming.length && (!before || before.v === now)) return { days, prev: prevDay, newlyDue, upcoming, from: before ? before.v : null, to: now, quiet: true };
    return { days, prev: prevDay, newlyDue, upcoming, from: before ? before.v : null, to: now };
  },

  /* Alias : nombre de spams, premier et dernier, expéditeurs. */
  aliasStats(s) {
    const out = {};
    for (const m of s.spam || []) {
      if (!m.aliasId) continue;
      const o = out[m.aliasId] || (out[m.aliasId] = { count: 0, first: null, last: null, senders: new Set() });
      o.count++;
      if (m.date && (!o.first || m.date < o.first)) o.first = m.date;
      if (m.date && (!o.last || m.date > o.last)) o.last = m.date;
      if (m.sender) o.senders.add(m.sender);
    }
    return out;
  },

  /* Historique de l’indice : une valeur par jour où Ombre est ouverte. Renvoie true si l’état a changé. */
  recordHistory(s, total) {
    if (!Array.isArray(s.history)) s.history = [];
    const day = todayISO(), last = s.history[s.history.length - 1];
    if (last && last.d === day) { if (last.v === total) return false; last.v = total; return true; }
    s.history.push({ d: day, v: total });
    if (s.history.length > 400) s.history.splice(0, s.history.length - 400);
    return true;
  },

  /* Parcours guidé : les grandes étapes, dans l’ordre, avec leur état. */
  journey(s, encrypted) {
    let dTotal = 0, dDone = 0;
    for (const id of s.identifiers) { const p = this.searchProgress(s, id); dTotal += p.total; dDone += p.done; }
    const near = this.brokerList(s).filter(b => !b.custom && (b.region === PAYS.code || b.region === 'EU'));
    const nearDone = near.filter(b => this.brokerState(s, b.id).status !== 'unknown').length;
    const ess = CATALOG.checklist.flatMap(g => g.items).filter(i => i.prio === 3);
    const essDone = ess.filter(i => { const st = s.checklist[i.id] || {}; return st.done || st.na; }).length;
    const accGroup = CATALOG.checklist.find(g => g.id === 'acces');
    const accDone = accGroup ? accGroup.items.filter(i => (s.checklist[i.id] || {}).done).length : 0;
    const steps = [
      { id: 'coffre', short: 'Coffre chiffré', title: 'Protège tes données', why: 'Un mot de passe maître chiffre tout ce que tu notes ici.', view: 'reglages', act: 'set-pw',
        done: !!encrypted, info: encrypted ? 'Coffre chiffré' : 'Non chiffré' },
      { id: 'ids', short: 'Identifiants', title: 'Liste tes identifiants', why: 'Ton nom, tes e-mails, numéros et pseudos : tout le reste part de là.', view: 'identite',
        done: s.identifiers.length >= 2, info: plural(s.identifiers.length, 'identifiant') },
      { id: 'recherche', short: 'Recherches', title: 'Cherche-toi comme un inconnu', why: 'Lance au moins la moitié des recherches préparées et note ce que tu trouves.', view: 'recherche',
        done: dTotal > 0 && dDone / dTotal >= 0.5, info: dTotal ? `${dDone}/${dTotal} recherches` : 'Après tes identifiants' },
      { id: 'courtiers', short: 'Annuaires', title: 'Vérifie les annuaires', why: `Les ${near.length} sites français et européens affichent souvent nom, adresse et téléphone.`, view: 'courtiers',
        done: near.length > 0 && nearDone === near.length, info: `${nearDone}/${near.length} vérifiés` },
      { id: 'acces', short: 'Qui a accès', title: 'Fais le point sur qui a accès à toi', why: 'Position partagée, codes connus, comptes partagés : coche-les dans la matrice.', view: 'personnes',
        done: s.persons.length > 0 || accDone >= 3, info: s.persons.length ? plural(s.persons.length, 'personne') : 'Personne pour l’instant' },
      { id: 'comptes', short: 'Comptes', title: 'Liste tes comptes en ligne', why: 'L’ajout rapide ou l’import depuis ton gestionnaire de mots de passe prend deux minutes.', view: 'comptes',
        done: s.accounts.length >= 3, info: plural(s.accounts.length, 'compte') },
      { id: 'essentiels', short: 'Réglages essentiels', title: 'Fais les réglages essentiels', why: `Les ${ess.length} mesures marquées « Essentiel » dans la checklist.`, view: 'checklist',
        done: essDone === ess.length, info: `${essDone}/${ess.length} faits` },
      { id: 'sauvegarde', short: 'Sauvegarde', title: 'Fais une sauvegarde chiffrée', why: 'Vider le navigateur effacerait tout. Garde la sauvegarde hors de cet ordinateur.', view: 'reglages',
        done: !!s.lastBackupAt, info: s.lastBackupAt ? 'Faite le ' + fmtDate(s.lastBackupAt) : 'Jamais' },
    ];
    return { steps, done: steps.filter(x => x.done).length, next: steps.find(x => !x.done) || null };
  },

  /* Les actions qui feraient le plus baisser l’indice : on simule chacune et on mesure l’écart. */
  bestActions(s, n = 3) {
    const base = this.score(s).raw;
    const snapshot = JSON.stringify(Object.assign({}, s, { log: [] }));
    const cands = [];
    const add = (title, view, mutate) => cands.push({ title, view, mutate });

    for (const id of s.identifiers) {
      const pr = this.searchProgress(s, id);
      if (pr.done < pr.total) add(`Termine les recherches sur « ${id.value} »`, 'recherche', c => {
        this.dorksFor(c, id).forEach((d, i) => { const k = `${id.id}:${i}`; if (!c.searches[k] || c.searches[k].status === 'todo') c.searches[k] = { status: 'clean' }; });
      });
    }
    for (const id of s.identifiers) {
      const set = (c, from, to) => CATALOG.phoneChecks.forEach(k => { if (this.phoneState(c, id, k).status === from) c.phoneChecks[`${id.id}:${k.id}`] = { status: to }; });
      const pp = this.phoneProgress(s, id);
      if (pp.visible) add(`Cache le ${id.value} là où il est visible (${plural(pp.visible, 'service')})`, 'numero', c => set(c, 'visible', 'hidden'));
      if (pp.done < pp.total) add(`Vérifie ce que révèle le ${id.value}`, 'numero', c => set(c, 'todo', 'hidden'));
    }
    for (const f of s.findings) if (f.status === 'open') add(`Demande le retrait : ${f.title}`, 'recherche', c => { c.findings.find(x => x.id === f.id).status = 'requested'; });
    const unchecked = [];
    for (const b of this.brokerList(s)) {
      const st = this.brokerState(s, b.id).status;
      if (st === 'found' || st === 'reappeared') add(`Demande le retrait chez ${b.name}`, 'courtiers', c => { c.brokers[b.id] = Object.assign({}, c.brokers[b.id], { status: 'requested' }); });
      if (st === 'unknown' && b.region !== 'US') unchecked.push(b.id);
    }
    if (unchecked.length) add(`Vérifie si tu figures dans ${plural(unchecked.length, 'annuaire')} non contrôlé${unchecked.length > 1 ? 's' : ''}`, 'courtiers', c => {
      for (const id of unchecked) c.brokers[id] = Object.assign({}, c.brokers[id], { status: 'notfound' });
    });
    for (const a of s.accounts) {
      if (a.action === 'deleted' || this.accountRisk(a) <= 2) continue;
      const needMfa = !a.mfa || a.mfa === 'none' || a.mfa === 'unknown' || a.mfa === 'sms', needPw = a.pwUnique !== 'yes';
      if (!needMfa && !needPw) continue;
      const what = needMfa && needPw ? 'double authentification et mot de passe unique' : needMfa ? 'active la double authentification' : 'mets un mot de passe unique';
      add(`${a.name} : ${what}`, 'comptes', c => { const x = c.accounts.find(y => y.id === a.id); if (needMfa) x.mfa = 'app'; if (needPw) x.pwUnique = 'yes'; });
    }
    for (const p of s.persons) {
      if (p.status === 'revoke') add(`Coupe les accès de ${p.name}`, 'personnes', c => { c.persons.find(x => x.id === p.id).status = 'revoked'; });
      else if (p.status === 'review') add(`Vérifie les accès de ${p.name}`, 'personnes', c => { c.persons.find(x => x.id === p.id).status = 'ok'; });
    }
    for (const d of s.devices) add(`Sécurise « ${d.name} »`, 'appareils', c => {
      const x = c.devices.find(y => y.id === d.id);
      Object.assign(x, { lock: x.lock === 'bio' ? 'bio' : 'strong', encrypted: 'yes', updates: 'yes' });
      if (x.location === 'shared') x.location = 'me';
    });
    for (const b of s.breaches) if (b.status !== 'resolved') add(`Sécurise tes comptes après la fuite « ${b.service} »`, 'fuites', c => { c.breaches.find(x => x.id === b.id).status = 'resolved'; });
    for (const g of CATALOG.checklist) {
      const left = g.items.filter(i => { const st = s.checklist[i.id] || {}; return !st.done && !st.na; });
      if (left.length) add(`Checklist « ${g.title} » : ${plural(left.length, 'réglage')} à faire`, 'checklist', c => {
        for (const i of left) c.checklist[i.id] = Object.assign({}, c.checklist[i.id], { done: true });
      });
    }

    return cands.map(x => {
      const c = JSON.parse(snapshot);
      x.mutate(c);
      return { title: x.title, view: x.view, gain: base - this.score(c).raw };
    }).filter(x => x.gain >= 0.5).sort((a, b) => b.gain - a.gain).slice(0, n)
      .map(x => Object.assign(x, { gain: Math.max(1, Math.round(x.gain)) }));
  },

  kpis(s) {
    const brokers = this.brokerList(s);
    const bStates = brokers.map(b => this.brokerState(s, b.id).status);
    return {
      identifiers: s.identifiers.length,
      findingsOpen: s.findings.filter(f => f.status === 'open').length,
      brokersFound: bStates.filter(x => x === 'found' || x === 'reappeared').length,
      brokersRemoved: bStates.filter(x => x === 'removed').length,
      accountsRisky: s.accounts.filter(a => this.riskLevel(this.accountRisk(a)) === 'high').length,
      accounts: s.accounts.filter(a => a.action !== 'deleted').length,
      personsToRevoke: s.persons.filter(p => p.status === 'revoke').length,
      persons: s.persons.length,
      breachesOpen: s.breaches.filter(b => b.status !== 'resolved').length,
      requestsOpen: s.requests.filter(r => ['sent', 'refused'].includes(r.status)).length,
      checklist: this.checklistProgress(s),
    };
  },

  /* Liste d’actions concrètes, triées par urgence. */
  tasks(s) {
    const t = [];
    const today = todayISO();
    const recheck = Number(s.settings.recheckDays) || 90;
    const add = (title, view, prio, due, key) => t.push({ title, view, prio, due, key: key || title });

    if (!s.identifiers.length) add('Ajoute tes identifiants (nom, e-mails, téléphones, pseudos)', 'identite', 3, null);
    if (!s.profile.lastName && !s.profile.email) add('Remplis ton profil pour pré-remplir les courriers', 'identite', 1, null);
    const hasData = s.identifiers.length + s.accounts.length + s.persons.length + s.devices.length + s.findings.length + s.requests.length > 0;
    const sinceBackup = s.lastBackupAt ? -daysUntil(s.lastBackupAt) : null;
    if (hasData && sinceBackup === null) add('Fais une première sauvegarde chiffrée : vider le navigateur effacerait tout', 'reglages', 3, null, 'backup');
    else if (hasData && sinceBackup >= 30) add(`Refais une sauvegarde chiffrée : la dernière date de ${sinceBackup} jours`, 'reglages', 2, null, 'backup');

    if (typeof urgenceProgress === 'function') {
      for (const u of CATALOG.urgences) {
        const p = u.discret ? { done: 0 } : urgenceProgress(s, u); // le plan « harcèlement » n’apparaît nulle part ailleurs
        if (p.done && p.done < p.total) add(`Finir le plan « ${u.name} » : ${plural(p.total - p.done, 'étape')}`, 'urgence', 3, null, 'pl' + u.id);
      }
      if (hasData && !Object.values(s.emergency).some(Boolean)) add('Préparer ta fiche d’urgence, au cas où ton téléphone disparaît', 'urgence', 1, null, 'fiche');
    }

    for (const p of s.persons) {
      if (p.status === 'revoke') add(`Révoquer les accès de ${p.name}`, 'personnes', 3, null, 'p' + p.id);
      else if (p.status === 'review') add(`Vérifier les accès de ${p.name}`, 'personnes', 2, null, 'p' + p.id);
    }
    for (const d of s.devices) {
      if (d.lock === 'none') add(`Mettre un code de verrouillage sur « ${d.name} »`, 'appareils', 3, null, 'd' + d.id);
      if (d.location === 'shared') add(`Vérifier avec qui « ${d.name} » partage ta position`, 'appareils', 2, null, 'dl' + d.id);
    }
    for (const b of s.breaches) if (b.status !== 'resolved') add(`Sécuriser après la fuite « ${b.service} »`, 'fuites', 3, null, 'b' + b.id);

    for (const id of s.identifiers) {
      const pp = this.phoneProgress(s, id);
      if (!pp.total) continue;
      for (const c of CATALOG.phoneChecks) if (this.phoneState(s, id, c).status === 'visible') add(`Cacher le ${id.value} sur ${c.name}`, 'numero', 2, null, 'ph' + id.id + c.id);
      if (pp.done < pp.total) add(`Vérifier ce que révèle le ${id.value}`, 'numero', 2, null, 'pht' + id.id);
      else if (pp.oldest) { // les réglages de ces services changent : à revoir deux fois par an
        const due = addDays(pp.oldest, 180);
        if (daysUntil(due) <= 30) add(`Revérifier ce que révèle le ${id.value}`, 'numero', 1, due, 'phr' + id.id);
      }
    }

    for (const b of this.brokerList(s)) {
      const st = this.brokerState(s, b.id);
      if (st.status === 'found' || st.status === 'reappeared') add(`Demander le retrait chez ${b.name}`, 'courtiers', 3, null, 'br' + b.id);
      if (st.status === 'requested' && st.requestedAt) add(`Vérifier si ${b.name} a retiré ta fiche`, 'courtiers', 2, addDays(st.requestedAt, 30), 'brq' + b.id);
      if (st.status === 'removed' && st.removedAt) {
        const due = addDays(st.removedAt, recheck);
        if (daysUntil(due) <= 30) add(`Revérifier ${b.name} (les fiches réapparaissent souvent)`, 'courtiers', 1, due, 'brr' + b.id);
      }
    }

    for (const r of s.requests) {
      if (r.status === 'sent' && r.sentAt) {
        const due = addDays(r.sentAt, 30);
        if (daysUntil(due) < 0) add(`Relancer ${r.org} : délai d’un mois dépassé`, 'demandes', 3, due, 'r' + r.id);
        else add(`Réponse attendue de ${r.org}`, 'demandes', 1, due, 'r' + r.id);
      }
      if (r.status === 'refused') add(`Saisir ${PAYS.autorite.article} au sujet de ${r.org}`, 'demandes', 2, null, 'rc' + r.id);
      if (r.status === 'draft') add(`Envoyer la demande à ${r.org}`, 'demandes', 2, null, 'rd' + r.id);
    }

    if (typeof knownBreachMatches === 'function') for (const x of knownBreachMatches(s)) if (!x.noted) add(`Vérifie la fuite « ${x.breach.t} » (compte ${x.account.name})`, 'fuites', 2, null, 'kb' + x.account.id + x.breach.n);
    for (const m of s.spam || []) if (!m.requestId && m.sender) add(`Demander à ${m.sender} d’où vient ton adresse`, 'alias', 2, null, 'sp' + m.id);

    for (const f of s.findings) {
      if (f.status === 'open' && f.severity !== 'low') add(`Traiter : ${f.title}`, 'recherche', f.severity === 'high' ? 3 : 2, null, 'f' + f.id);
      if (f.status === 'requested' && f.updatedAt) add(`Vérifier le retrait : ${f.title}`, 'recherche', 1, addDays(f.updatedAt.slice(0, 10), 30), 'fr' + f.id);
    }

    for (const a of s.accounts) {
      if (a.action === 'delete') add(`Supprimer le compte ${a.name}`, 'comptes', 2, null, 'a' + a.id);
      else if (a.action !== 'deleted' && (!a.mfa || a.mfa === 'none') && this.accountRisk(a) >= 7) add(`Activer la double authentification sur ${a.name}`, 'comptes', 3, null, 'am' + a.id);
      else if (a.action !== 'deleted' && a.pwUnique === 'no') add(`Changer le mot de passe réutilisé de ${a.name}`, 'comptes', 2, null, 'ap' + a.id);
      if (a.action !== 'deleted' && a.lastReview && daysUntil(addDays(a.lastReview, 365)) <= 0) add(`Revoir les réglages de ${a.name} (vérifiés il y a plus d’un an)`, 'comptes', 1, addDays(a.lastReview, 365), 'ar' + a.id);
    }

    let n = 0;
    for (const g of CATALOG.checklist) for (const it of g.items) {
      const st = s.checklist[it.id] || {};
      if (!st.done && !st.na && it.prio === 3 && n < 4) { add(it.t, 'checklist', 2, null, 'c' + it.id); n++; }
    }

    let unsearched = 0;
    for (const id of s.identifiers) { const p = this.searchProgress(s, id); if (p.done < p.total) unsearched++; }
    if (unsearched) add(`Terminer les recherches sur ${plural(unsearched, 'identifiant')}`, 'recherche', 2, null, 'search');

    return t.sort((a, b) => {
      const ao = a.due && a.due < today ? 1 : 0, bo = b.due && b.due < today ? 1 : 0;
      if (ao !== bo) return bo - ao;
      if (a.prio !== b.prio) return b.prio - a.prio;
      if (a.due && b.due) return a.due < b.due ? -1 : 1;
      return a.due ? 1 : b.due ? -1 : 0;
    });
  },

  ics(s) {
    const tasks = this.tasks(s).filter(t => t.due);
    const today = todayISO();
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const icsEsc = v => String(v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ombre//Confidentialite//FR', 'CALSCALE:GREGORIAN'];
    for (const tk of tasks) {
      const day = tk.due < today ? today : tk.due;
      lines.push('BEGIN:VEVENT', `UID:${tk.key.replace(/[^\w-]/g, '')}-${day}@ombre.local`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${day.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(day, 1).replace(/-/g, '')}`,
        `SUMMARY:${icsEsc('Ombre — ' + tk.title)}`, 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return { text: lines.join('\r\n'), count: tasks.length };
  },

  /* Données de la carte des accès. */
  graph(s, filters) {
    const nodes = [], links = [];
    const has = id => nodes.some(n => n.id === id);
    const meLabel = [s.profile.firstName, s.profile.lastName].filter(Boolean).join(' ') || 'Moi';
    nodes.push({ id: 'me', label: meLabel, type: 'me', r: 22 });

    if (filters.identifiers) for (const i of s.identifiers) {
      nodes.push({ id: 'i:' + i.id, label: i.value, type: 'identifier', sub: optLabel(CATALOG.idTypes, i.type), ref: ['identifiers', i.id], r: 9 });
      links.push({ source: 'me', target: 'i:' + i.id, len: 80 });
    }
    if (filters.accounts) for (const a of s.accounts) {
      if (a.action === 'deleted') continue;
      const risk = this.riskLevel(this.accountRisk(a));
      nodes.push({ id: 'a:' + a.id, label: a.name, type: 'account', sub: optLabel(CATALOG.accountCats, a.category), risk, ref: ['accounts', a.id], r: 8 + Math.min((a.data || []).length, 8) });
      const src = a.login && filters.identifiers && has('i:' + a.login) ? 'i:' + a.login : 'me';
      links.push({ source: src, target: 'a:' + a.id, len: src === 'me' ? 130 : 70 });
    }
    if (filters.devices) for (const d of s.devices) {
      const risk = this.riskLevel(this.deviceRisk(d) * 1.4);
      nodes.push({ id: 'd:' + d.id, label: d.name, type: 'device', sub: optLabel(CATALOG.deviceTypes, d.type), risk, ref: ['devices', d.id], r: 10 });
      links.push({ source: 'me', target: 'd:' + d.id, len: 90 });
    }
    if (filters.persons) for (const p of s.persons) {
      const risk = p.status === 'revoke' ? 'high' : p.status === 'review' ? 'medium' : p.status === 'revoked' ? 'none' : 'low';
      nodes.push({ id: 'p:' + p.id, label: p.name, type: 'person', sub: optLabel(CATALOG.relations, p.relation), risk, ref: ['persons', p.id], r: 12 });
      let linked = false;
      const kind = p.status === 'revoked' ? 'revoked' : 'access';
      for (const aid of p.accounts || []) if (has('a:' + aid)) { links.push({ source: 'p:' + p.id, target: 'a:' + aid, kind, len: 110 }); linked = true; }
      for (const did of p.devices || []) if (has('d:' + did)) { links.push({ source: 'p:' + p.id, target: 'd:' + did, kind, len: 110 }); linked = true; }
      const direct = (p.access || []).filter(k => ['localisation', 'code_tel', 'domicile', 'cles', 'banque', 'ligne', 'email_recup'].includes(k));
      if (direct.length || !linked) links.push({ source: 'p:' + p.id, target: 'me', kind: kind === 'revoked' ? 'revoked' : 'direct', len: 170, label: direct.map(k => optLabel(CATALOG.accessTypes, k)).join(', ') });
    }
    if (filters.brokers) for (const b of this.brokerList(s)) {
      const st = this.brokerState(s, b.id).status;
      if (!['found', 'reappeared', 'requested'].includes(st)) continue;
      nodes.push({ id: 'b:' + b.id, label: b.name, type: 'broker', sub: optLabel(CATALOG.brokerStatuses, st), risk: st === 'requested' ? 'medium' : 'high', r: 9, view: 'courtiers' });
      links.push({ source: 'b:' + b.id, target: 'me', kind: 'exposure', len: 160 });
    }
    if (filters.findings) for (const f of s.findings) {
      if (f.status === 'removed' || f.status === 'accepted') continue;
      nodes.push({ id: 'f:' + f.id, label: f.title, type: 'finding', sub: optLabel(CATALOG.findingSources, f.source), risk: f.severity, ref: ['findings', f.id], r: 7 });
      const src = f.identifierId && filters.identifiers && has('i:' + f.identifierId) ? 'i:' + f.identifierId : 'me';
      links.push({ source: 'f:' + f.id, target: src, kind: 'exposure', len: 70 });
    }
    if (filters.breaches) for (const b of s.breaches) {
      if (b.status === 'resolved') continue;
      nodes.push({ id: 'x:' + b.id, label: b.service, type: 'breach', sub: 'Fuite', risk: 'high', ref: ['breaches', b.id], r: 8 });
      const src = b.identifierId && filters.identifiers && has('i:' + b.identifierId) ? 'i:' + b.identifierId : 'me';
      links.push({ source: 'x:' + b.id, target: src, kind: 'exposure', len: 70 });
    }
    return { nodes, links };
  },
};
