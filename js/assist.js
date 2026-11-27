'use strict';
/* Ombre — assistants : vérification des courtiers à la chaîne, et suppression des comptes. */

/* ---------- Vérification des courtiers à la chaîne ---------- */

/* File d’attente : jamais vérifiés, réapparus, ou à revérifier après un retrait (dans l’ordre de la liste : France d’abord). */
function brokerQueue(s) {
  const recheck = Number(s.settings.recheckDays) || 90;
  return Analysis.brokerList(s).filter(b => {
    const st = Analysis.brokerState(s, b.id);
    if (b.info || (!b.search && !b.optout)) return false; // fiches d’information : rien à chercher
    return st.status === 'unknown' || st.status === 'reappeared' || (st.status === 'removed' && st.removedAt && daysUntil(addDays(st.removedAt, recheck)) <= 0);
  });
}

function brokerChain() {
  const queue = brokerQueue(Store.state);
  if (!queue.length) return toast('Tous les courtiers sont vérifiés. Ombre te rappellera de revérifier ceux qui ont retiré ta fiche.', 'info');
  let i = 0, found = 0, clean = 0;
  openModal({
    title: 'Vérification à la chaîne',
    wide: true,
    body: '<div id="chain"></div>',
    footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Arrêter</button>',
    onMount(m, close) {
      const box = m.querySelector('#chain');
      const show = () => {
        if (i >= queue.length) {
          box.innerHTML = `<p class="strong">Terminé : ${plural(clean, 'site sans fiche', 'sites sans fiche')}, ${plural(found, 'site qui t’affiche', 'sites qui t’affichent')}.</p>${found ? '<p class="small">Les retraits à demander sont dans « Prochaines actions » et dans la liste des courtiers.</p>' : ''}`;
          m.querySelector('[data-close]').textContent = 'Fermer';
          return;
        }
        const b = queue[i];
        box.innerHTML = `${progress(i, queue.length)}<p class="muted small">${i + 1} sur ${queue.length}</p>
          <h3>${esc(b.name)}</h3><p class="muted small">${esc(b.kind || '')} · ${esc(optLabel(CATALOG.regions, b.region))}</p>
          ${b.note ? `<p class="small">${esc(b.note)}</p>` : ''}
          <div class="row-wrap">${extLink(b.search || b.optout, 'Ouvrir la recherche', 'btn primary')}${b.optout && b.optout !== b.search ? extLink(b.optout, 'Page de retrait', 'btn ghost') : ''}</div>
          <p class="small">Cherche ton nom, ton e-mail ou ton numéro sur ce site, puis indique le résultat :</p>
          <div class="row-wrap chain-answers">
            <button type="button" class="btn" data-r="notfound">${icon('check')}Je n’y suis pas <kbd>1</kbd></button>
            <button type="button" class="btn danger" data-r="found">J’y figure <kbd>2</kbd></button>
            <button type="button" class="btn ghost" data-r="skip">Passer <kbd>3</kbd></button>
          </div>`;
      };
      const answer = r => {
        const b = queue[i];
        if (!b) return;
        if (r !== 'skip') {
          const prev = Store.state.brokers[b.id] || {};
          Store.state.brokers[b.id] = Object.assign({}, prev, { status: r, checkedAt: todayISO() });
          Store.log(`${b.name} : ${optLabel(CATALOG.brokerStatuses, r).toLowerCase()}`, r === 'found' ? 'warn' : 'ok');
          if (r === 'found') found++; else clean++;
          Store.save();
        }
        i++; show();
      };
      box.addEventListener('click', e => { const x = e.target.closest('[data-r]'); if (x) answer(x.dataset.r); });
      m.addEventListener('keydown', e => { if (e.target.closest('input, textarea')) return; const r = { 1: 'notfound', 2: 'found', 3: 'skip' }[e.key]; if (r && i < queue.length) { e.preventDefault(); answer(r); } });
      show();
    },
    onClose() { App.refresh(); },
  });
}

/* ---------- Assistant de suppression de comptes ---------- */

/* Liens contrôlés : services courants (ici) et services du pays (PAYS.suppression). */
const DELETION = {
  'Google': { url: 'https://myaccount.google.com/delete-services-or-account', steps: 'Connecte-toi, puis « Supprimer votre compte Google ». Télécharge d’abord tes données si tu veux les garder (Google Takeout).', checked: '2026-11-27' },
  'Apple': { url: 'https://privacy.apple.com/', steps: '« Demander la suppression de votre compte ». Apple vérifie ta demande pendant quelques jours.', checked: '2026-11-27' },
  'Microsoft': { url: 'https://account.live.com/closeaccount.aspx', steps: 'Connecte-toi et suis les étapes. Le compte reste récupérable 30 ou 60 jours, puis il est supprimé.', checked: '2026-11-27' },
  'Facebook': { url: 'https://www.facebook.com/help/224562897555674', steps: 'Espace Comptes › Informations personnelles › Propriété et contrôle du compte › Désactivation ou suppression. Suppression définitive après 30 jours.', checked: '2026-11-27' },
  'Instagram': { url: 'https://help.instagram.com/139886812848894', steps: 'Espace Comptes › Informations personnelles › Propriété et contrôle du compte › Désactivation ou suppression.', checked: '2026-11-27' },
  'WhatsApp': { url: 'https://faq.whatsapp.com/2138577903196467', steps: 'Dans l’application : Paramètres › Compte › Supprimer mon compte.', checked: '2026-11-27' },
  'Snapchat': { url: 'https://accounts.snapchat.com/accounts/delete_account', steps: 'Connecte-toi sur cette page. Le compte est désactivé 30 jours, puis supprimé.', checked: '2026-11-27' },
  'TikTok': { url: 'https://support.tiktok.com/fr/account-and-privacy/deleting-an-account', steps: 'Dans l’application : Profil › menu › Paramètres et confidentialité › Compte › Désactiver ou supprimer le compte.', checked: '2026-11-27' },
  'X (Twitter)': { url: 'https://x.com/settings/deactivate', steps: 'Désactive le compte : il est supprimé définitivement après 30 jours sans connexion.', checked: '2026-11-27' },
  'LinkedIn': { url: 'https://www.linkedin.com/mypreferences/d/close-account', steps: 'Connecte-toi : Préférences › Gestion du compte › Fermer le compte.', checked: '2026-11-27' },
  'Telegram': { url: 'https://my.telegram.org/delete', steps: 'Connecte-toi avec ton numéro, puis « Delete account ». Ou règle l’autodestruction du compte dans Paramètres › Confidentialité.', checked: '2026-11-27' },
  'Discord': { url: 'https://support.discord.com/hc/fr/articles/212500837', steps: 'Paramètres utilisateur › Mon compte › Supprimer le compte. Quitte ou transfère d’abord les serveurs dont tu es propriétaire.', checked: '2026-11-27' },
  'Amazon': { url: 'https://www.amazon.fr/privacy/data-deletion', steps: 'Connecte-toi et demande la fermeture du compte. Les achats numériques (livres, vidéos) seront perdus.', checked: '2026-11-27' },
  'PayPal': { url: 'https://www.paypal.com/myaccount/settings/', steps: 'Paramètres › Compte › Fermer votre compte. Vide d’abord ton solde.', checked: '2026-11-27' },
  'Uber / VTC': { url: 'https://myprivacy.uber.com/privacy/deleteyouraccount', steps: 'Connecte-toi et suis les étapes. Le compte est supprimé après 30 jours.', checked: '2026-11-27' },
  'Netflix': { url: 'https://www.netflix.com/cancelplan', steps: 'Annule l’abonnement. Pour faire effacer tes données ensuite, écris au service de protection des données (courrier RGPD ci-dessous).', checked: '2026-11-27' },
  'Spotify': { url: 'https://support.spotify.com/fr/article/how-can-i-close-my-spotify-account/', steps: 'Résilie d’abord l’abonnement Premium, puis suis la procédure de fermeture.', checked: '2026-11-27' },
  'Steam / jeux': { url: 'https://help.steampowered.com/fr/wizard/HelpDeleteAccount', steps: 'Connecte-toi à l’aide Steam : la suppression passe par une demande au support. Les jeux achetés seront perdus.', checked: '2026-11-27' },
};
function deletionInfo(a) {
  const all = Object.assign({}, DELETION, PAYS.suppression || {});
  if (all[a.name]) return all[a.name];
  const host = baseDomain(safeHost(a.url || ''));
  if (host && typeof DOMAIN_PRESETS === 'object' && all[DOMAIN_PRESETS[host]]) return all[DOMAIN_PRESETS[host]];
  return null;
}

function deletionCard(s) {
  const list = s.accounts.filter(a => a.action === 'delete');
  if (!list.length) return '';
  return `<section class="card">
    <div class="card-head"><h2>Assistant de suppression</h2><span class="muted small">${plural(list.length, 'compte à supprimer', 'comptes à supprimer')}</span></div>
    <ol class="del-list">${list.map(a => {
      const d = deletionInfo(a);
      return `<li class="del-item">
        <div class="card-head"><strong>${esc(a.name)}</strong>${btn(icon('check') + 'C’est fait', 'del-done', `data-id="${esc(a.id)}"`, 'ghost sm')}</div>
        ${d ? `${d.noDelete ? `<p class="small notice warn">${esc(d.steps)}</p>` : `<p class="small">${esc(d.steps)}</p>`}
          <div class="row-wrap">${d.url ? extLink(d.url, d.noDelete ? 'Ouvrir le service' : 'Ouvrir la page de suppression', 'btn primary sm') : ''}${btn('Demander l’effacement par courrier', 'del-letter', `data-id="${esc(a.id)}"`, 'ghost sm')}</div>
          ${d.checked ? `<p class="muted small">Lien contrôlé le ${fmtDate(d.checked)}.</p>` : ''}`
        : `<p class="small">Cherche « supprimer mon compte » dans les paramètres du service. ${a.url ? extLink(a.url, 'Ouvrir le site') + ' · ' : ''}${extLink('https://justdeleteme.xyz/fr', 'Annuaire JustDeleteMe')}</p>
          <div class="row-wrap">${btn('Demander l’effacement par courrier', 'del-letter', `data-id="${esc(a.id)}"`, 'ghost sm')}</div>`}
      </li>`;
    }).join('')}</ol>
    <p class="muted small">Avant de supprimer : récupère les données que tu veux garder, retire ta carte bancaire et note les comptes qui se connectaient avec celui-ci (« Se connecter avec Google / Facebook »).</p>
  </section>`;
}
