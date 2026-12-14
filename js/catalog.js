'use strict';
/* Ombre — catalogue de référence : types, courtiers, checklists, modèles de courriers.
   Les liens externes changent souvent : chaque entrée reste modifiable dans l’application. */

const CATALOG = {};

CATALOG.idTypes = [
  ['nom', 'Nom complet'],
  ['email', 'Adresse e-mail'],
  ['telephone', 'Téléphone'],
  ['pseudo', 'Pseudo'],
  ['adresse', 'Adresse postale'],
  ['photo', 'Photo'],
  ['entreprise', 'Entreprise / SIREN'],
  ['plaque', 'Plaque d’immatriculation'],
  ['autre', 'Autre'],
];

CATALOG.engines = {
  google: { label: 'Google', short: 'G', url: q => 'https://www.google.com/search?q=' + encodeURIComponent(q) },
  bing: { label: 'Bing', short: 'B', url: q => 'https://www.bing.com/search?q=' + encodeURIComponent(q) },
  ddg: { label: 'DuckDuckGo', short: 'D', url: q => 'https://duckduckgo.com/?q=' + encodeURIComponent(q) },
  yandex: { label: 'Yandex', short: 'Y', url: q => 'https://yandex.com/search/?text=' + encodeURIComponent(q) },
};

function phoneVariants(v) {
  const d = String(v).replace(/[^\d+]/g, '');
  let nat = d;
  if (d.startsWith('+33')) nat = '0' + d.slice(3);
  else if (d.startsWith('0033')) nat = '0' + d.slice(4);
  if (/^0\d{9}$/.test(nat)) {
    const pairs = s => s.replace(/(\d{2})(?=\d)/g, '$1 ');
    return [nat, pairs(nat), nat.replace(/(\d{2})(?=\d)/g, '$1.'), '+33' + nat.slice(1), '+33 ' + nat.slice(1, 2) + ' ' + pairs(nat.slice(2))];
  }
  return [String(v).trim()];
}

function reverseName(v) {
  const p = String(v).trim().split(/\s+/);
  return p.length > 1 ? [p[p.length - 1], ...p.slice(0, -1)].join(' ') : v;
}

/* Requêtes de recherche (« dorks ») générées pour chaque identifiant. */
/* « site:a OR site:b » ; une seule source donne « site:a » sans parenthèses. */
const sitesOr = list => (list.length === 1 ? `site:${list[0]}` : `(${list.map(s => 'site:' + s).join(' OR ')})`);

CATALOG.dorks = {
  nom: (v, ctx) => [
    { label: 'Nom exact', q: `"${v}"` },
    { label: 'Nom inversé', q: `"${reverseName(v)}"` },
    ...(ctx.city ? [{ label: 'Nom + ville', q: `"${v}" "${ctx.city}"` }] : []),
    { label: 'Documents PDF', q: `"${v}" filetype:pdf` },
    { label: 'Documents bureautiques', q: `"${v}" (filetype:doc OR filetype:docx OR filetype:xls OR filetype:xlsx OR filetype:csv)` },
    { label: 'CV en ligne', q: `"${v}" (CV OR "curriculum vitae")` },
    { label: 'LinkedIn', q: `"${v}" site:linkedin.com` },
    { label: 'Réseaux sociaux', q: `"${v}" (site:facebook.com OR site:instagram.com OR site:tiktok.com OR site:x.com OR site:twitter.com)` },
    { label: 'Registres d’entreprises', q: `"${v}" ${sitesOr(PAYS.sites.registresNom)}` },
    { label: 'Anciens camarades', q: `"${v}" ${sitesOr(PAYS.sites.camarades)}` },
    { label: PAYS.sites.journalOfficiel[0], q: `"${v}" ${sitesOr(PAYS.sites.journalOfficiel[1])}` },
    { label: 'Presse locale', q: `"${v}" ${sitesOr(PAYS.sites.presse)}` },
    { label: 'Résultats sportifs / courses', q: `"${v}" (résultats OR classement OR dossard)` },
  ],
  email: v => {
    const local = String(v).split('@')[0];
    return [
      { label: 'Adresse exacte', q: `"${v}"` },
      { label: 'Partie avant le @ (souvent un pseudo)', q: `"${local}"` },
      { label: 'Sites de copier-coller (fuites)', q: `"${v}" (site:pastebin.com OR site:justpaste.it OR site:controlc.com)` },
      { label: 'GitHub / code', q: `"${v}" (site:github.com OR site:gitlab.com)` },
      { label: 'Fichiers et listes', q: `"${v}" (filetype:pdf OR filetype:xls OR filetype:xlsx OR filetype:csv OR filetype:txt)` },
    ];
  },
  telephone: v => {
    const vars = phoneVariants(v);
    const any = vars.map(x => `"${x}"`).join(' OR ');
    return [
      { label: 'Toutes les écritures du numéro', q: any },
      { label: 'Annuaires', q: `(${any}) ${sitesOr(PAYS.sites.annuairesTel)}` },
      { label: 'Fichiers', q: `(${any}) (filetype:pdf OR filetype:xls OR filetype:csv)` },
      { label: 'Signalements de numéros', q: `(${any}) ${sitesOr(PAYS.sites.signalementsTel)}` },
    ];
  },
  pseudo: v => [
    { label: 'Pseudo exact', q: `"${v}"` },
    { label: 'Profils dans les URL', q: `inurl:${v}` },
    { label: 'Forums et communautés', q: `"${v}" ${sitesOr(['reddit.com'].concat(PAYS.sites.forums, ['discord.com'], PAYS.sites.forums2))}` },
    { label: 'Code et projets', q: `"${v}" (site:github.com OR site:gitlab.com OR site:stackoverflow.com)` },
    { label: 'Streaming et jeux', q: `"${v}" (site:twitch.tv OR site:youtube.com OR site:steamcommunity.com)` },
    { label: 'Sites de copier-coller', q: `"${v}" (site:pastebin.com OR site:justpaste.it)` },
  ],
  adresse: v => [
    { label: 'Adresse exacte', q: `"${v}"` },
    { label: 'Annuaires', q: `"${v}" ${sitesOr(PAYS.sites.annuairesAdresse)}` },
    { label: 'Annonces immobilières', q: `"${v}" ${sitesOr(PAYS.sites.immobilier)}` },
    { label: 'Entreprises domiciliées', q: `"${v}" ${sitesOr(PAYS.sites.domiciliation)}` },
  ],
  entreprise: v => [
    { label: 'Nom ou SIREN', q: `"${v}"` },
    { label: 'Registres', q: `"${v}" ${sitesOr(PAYS.sites.registresEntreprise)}` },
    { label: 'Avis clients', q: `"${v}" (avis OR site:google.com/maps OR site:trustpilot.com)` },
  ],
  plaque: v => [
    { label: 'Plaque exacte', q: `"${v}"` },
    { label: 'Plaque sans tirets', q: `"${String(v).replace(/[-\s]/g, '')}"` },
  ],
  photo: () => [],
  autre: v => [{ label: 'Valeur exacte', q: `"${v}"` }],
};

/* Outils spécialisés par type d’identifiant (ouverture manuelle). */
CATALOG.tools = {
  nom: [['Google Images', 'https://images.google.com']],
  email: [['Have I Been Pwned', 'https://haveibeenpwned.com'], ['Mozilla Monitor', 'https://monitor.mozilla.org'], ['Epieos (comptes liés à un e-mail)', 'https://epieos.com'], ['Gravatar', 'https://gravatar.com']],
  telephone: [['Have I Been Pwned', 'https://haveibeenpwned.com'], ['Epieos', 'https://epieos.com']],
  pseudo: [['WhatsMyName (600+ sites)', 'https://whatsmyname.app'], ['Namechk', 'https://namechk.com']],
  photo: [['Google Lens', 'https://lens.google.com'], ['Bing Visual Search', 'https://www.bing.com/visualsearch'], ['Yandex Images', 'https://yandex.com/images/'], ['TinEye', 'https://tineye.com'], ['PimEyes (reconnaissance faciale)', 'https://pimeyes.com']],
  adresse: [['Google Maps / Street View', 'https://www.google.com/maps']],
  entreprise: [],
  plaque: [],
  autre: [],
};
for (const [k, list] of Object.entries(PAYS.outils || {})) CATALOG.tools[k] = (CATALOG.tools[k] || []).concat(list);

/* « Ce que ton numéro révèle » : ce qu’un service montre à quelqu’un qui a ton numéro, et le réglage pour le cacher.
   Ne change jamais un id : il relie les résultats déjà notés. Les réglages viennent des aides officielles. */
CATALOG.phoneStatuses = [['todo', 'À vérifier'], ['hidden', 'Caché'], ['visible', 'Visible'], ['none', 'Pas de compte']];
CATALOG.phoneChecks = [
  { id: 'whatsapp', name: 'WhatsApp', shows: 'Par défaut, n’importe qui sur WhatsApp peut voir ta photo de profil et savoir quand tu es en ligne.', hide: 'Paramètres › Confidentialité : mets la photo de profil, les infos et la présence en ligne sur « Mes contacts » ou « Personne ».', url: 'https://faq.whatsapp.com/3307102709559968/', checked: '2026-12-14' },
  { id: 'telegram', name: 'Telegram', shows: 'Quelqu’un qui a ton numéro dans ses contacts peut tomber sur ton compte, avec ton nom et ta photo.', hide: 'Paramètres › Confidentialité et sécurité › Numéro de téléphone : choisis « Personne », puis mets « Qui peut me trouver par mon numéro ? » sur « Mes contacts ».', url: 'https://telegram.org/faq/fr', checked: '2026-12-14' },
  { id: 'signal', name: 'Signal', shows: 'Les personnes qui ont ton numéro peuvent voir que tu utilises Signal et t’écrire.', hide: 'Paramètres › Confidentialité › Numéro de téléphone : mets « Qui peut voir mon numéro », puis « Qui peut me trouver grâce à mon numéro », sur « Personne ». Tu ne seras alors joignable que par ton nom d’utilisateur.', url: 'https://support.signal.org/hc/fr/articles/6712070553754', checked: '2026-12-14' },
  { id: 'facebook', name: 'Facebook', shows: 'Par défaut, ton profil peut être suggéré aux gens qui ont importé ton numéro avec leurs contacts.', hide: 'Paramètres › « Comment les autres peuvent vous trouver et vous contacter » › « Personnes qui ont votre numéro de téléphone » : choisis « Personne ». Fais pareil pour l’adresse e-mail.', url: 'https://www.facebook.com/help/131297846947406', checked: '2026-12-14' },
  { id: 'instagram', name: 'Instagram', shows: 'Instagram utilise les contacts de ses membres pour leur recommander des comptes : le tien peut en faire partie.', hide: 'Sur ordinateur : Modifier le profil › désactive « Afficher les suggestions de compte sur les profils ». Retire aussi ton numéro s’il n’est pas utile.', url: 'https://help.instagram.com/530450580417848', checked: '2026-12-14' },
  { id: 'snapchat', name: 'Snapchat', shows: 'On peut te trouver avec ton numéro depuis la recherche d’amis.', hide: 'Réglages › Numéro de téléphone : désactive l’option qui permet de te trouver avec ce numéro.', url: 'https://help.snapchat.com/hc/fr-fr/articles/7012351597076', checked: '2026-12-14' },
  { id: 'tiktok', name: 'TikTok', shows: 'Ton compte peut être suggéré aux gens qui ont ton numéro dans leurs contacts. C’est activé par défaut pour les adultes.', hide: 'Paramètres et confidentialité › Confidentialité › « Suggérer ton compte à d’autres utilisateurs » : désactive « Contacts ».', url: 'https://support.tiktok.com/fr/account-and-privacy/account-privacy-settings/suggested-accounts', checked: '2026-12-14' },
  { id: 'x', name: 'X (Twitter)', shows: 'Les gens qui importent leurs contacts peuvent trouver ton compte, ou le voir dans leurs suggestions.', hide: 'Paramètres et confidentialité › Confidentialité et sécurité, rubrique des contacts : désactive la recherche par numéro et par e-mail. Fais-le pour chacun de tes comptes.', url: 'https://help.x.com/fr/safety-and-security/email-and-phone-discoverability-settings' },
  { id: 'linkedin', name: 'LinkedIn', shows: 'Ton nom, ton métier et ton employeur, si ton numéro est enregistré sur ton profil.', hide: 'Préférences et confidentialité › Visibilité › « Découverte du profil en utilisant le numéro de téléphone » : choisis « Personne ».', url: 'https://www.linkedin.com/help/linkedin/answer/a548106?lang=fr', checked: '2026-12-14' },
  { id: 'truecaller', name: 'Truecaller', shows: 'Cette application affiche un nom quand un numéro appelle. Le tien peut y être même si tu n’as pas de compte.', hide: 'Si tu as un compte, désactive-le d’abord dans l’application. Demande ensuite le retrait de ton numéro sur la page officielle, en commençant par +33.', url: 'https://www.truecaller.com/unlisting', link: 'Page de retrait', checked: '2026-12-14' },
  { id: 'recup', name: '« Mot de passe oublié »', shows: 'Sur certains sites, cette page confirme qu’un compte existe avec ton numéro et affiche un morceau de ton adresse e-mail. Regarde ce qu’elle montre pour tes propres comptes, et arrête-toi avant de demander un code.', hide: 'Retire ton numéro des comptes où il n’est pas obligatoire, et préfère une application d’authentification ou une clé de sécurité au code par SMS.' },
].concat(PAYS.numero || []);

/* « Plan d’urgence ». when : moment ; list : ce que le coffre ajoute (voir urgenceList), avant : phrase qui l’annonce ; info : ligne de la fiche.
   discret : jamais imprimé ni cité ailleurs. Ne change jamais un id : il relie les étapes déjà cochées. */
CATALOG.urgenceMoments = [['now', 'Tout de suite'], ['today', 'Dans la journée'], ['week', 'Dans la semaine']];
CATALOG.urgenceInfos = [
  ['banque', 'Opposition de ta banque', 'Numéro au dos de ta carte'],
  ['operateur', 'Urgence de ton opérateur', 'Numéro pour suspendre la ligne'],
  ['assurance', 'Assurance du téléphone', 'Téléphone et numéro de contrat'],
  ['contact', 'Personne de confiance', 'Nom et numéro'],
  ['codes', 'Où sont tes codes de secours', 'Ex. enveloppe dans le bureau'],
];
/* Pages officielles pour récupérer un compte (mêmes noms que CATALOG.accountPresets). */
CATALOG.recuperation = {
  'Google': 'https://accounts.google.com/signin/recovery',
  'Apple': 'https://iforgot.apple.com/',
  'Microsoft': 'https://account.live.com/acsr',
  'Facebook': 'https://www.facebook.com/hacked',
  'Instagram': 'https://www.instagram.com/hacked/',
  'WhatsApp': 'https://faq.whatsapp.com/1131652977717250/',
};
CATALOG.urgences = [
  { id: 'tel', name: 'Téléphone perdu ou volé', icon: 'device', hint: 'Le verrouiller, bloquer la ligne, sauver tes comptes', lead: 'Fais ces étapes depuis un autre appareil : celui d’un proche ou un ordinateur. Si tu l’empruntes, utilise une fenêtre de navigation privée et déconnecte-toi à la fin.', steps: [
    { id: 'tel1', when: 'now', t: 'Localise le téléphone et verrouille-le', w: 'iPhone : marque-le comme perdu, aucun code de vérification n’est demandé. Android : choisis « Signaler comme égaré ». S’il a été volé, ne va pas le chercher : donne sa position à la police.', links: [['Localiser un iPhone', 'https://www.icloud.com/find'], ['Localiser un Android', 'https://www.google.com/android/find']] },
    { id: 'tel2', when: 'now', t: 'Fais suspendre ta ligne par ton opérateur', w: 'Depuis ton espace client ou son numéro d’urgence. Les appels passés avant ta déclaration te seront facturés. Demande aussi une nouvelle carte SIM avec le même numéro.', info: 'operateur' },
    { id: 'tel3', when: 'now', t: 'Préviens ta banque', w: 'Fais bloquer le paiement par téléphone, et ta carte si elle était avec. Son numéro est au dos de la carte ou sur son site.', info: 'banque' },
    { id: 'tel4', when: 'now', t: 'Change tes mots de passe, en commençant par ta messagerie', w: 'Elle permet de réinitialiser tous les autres.', avant: 'Dans cet ordre :', list: 'prio' },
    { id: 'tel5', when: 'today', t: 'Déconnecte le téléphone de tes comptes', w: 'Dans chaque compte important, rubrique « Sécurité » ou « Appareils ». Mais ne retire pas un iPhone de « Localiser » : ça enlèverait le verrouillage qui empêche de le revendre.', links: [['Appareils Google', 'https://myaccount.google.com/device-activity'], ['Compte Apple', 'https://account.apple.com/']] },
    { id: 'tel6', when: 'today', t: 'Remets en marche tes codes de connexion', w: 'Les codes par SMS reviendront avec la nouvelle carte SIM. Pour une application d’authentification, utilise tes codes de secours.', info: 'codes', list: 'sms' },
    { id: 'tel7', when: 'today', t: 'Récupère WhatsApp avec ta nouvelle carte SIM', w: 'T’inscrire à nouveau avec le même numéro déconnecte l’ancien téléphone.', links: [['Aide WhatsApp', 'https://faq.whatsapp.com/1007324800132703/']] },
    { id: 'tel8', when: 'week', t: 'Méfie-toi des messages « ton téléphone a été retrouvé »', w: 'Un message qui demande ton code ou ton mot de passe pour le récupérer est une arnaque : le voleur veut le déverrouiller.' },
  ] },
  { id: 'compte', name: 'Compte piraté', icon: 'unlock', hint: 'Le reprendre et fermer la porte', lead: 'Utilise un appareil sûr, pas celui qui a pu être infecté. N’appelle aucun numéro trouvé dans un message ou une publicité.', steps: [
    { id: 'compte1', when: 'now', t: 'Reprends la main sur le compte', w: 'Change son mot de passe. Si tu ne peux plus te connecter, passe par la page officielle de récupération.', list: 'recovery' },
    { id: 'compte2', when: 'now', t: 'Protège ta messagerie, même si ce n’est pas elle', w: 'Avec elle, le pirate peut reprendre tout le reste. Change son mot de passe, puis celui de tes comptes importants.', avant: 'Dans cet ordre :', list: 'prio' },
    { id: 'compte3', when: 'now', t: 'Déconnecte les autres appareils', w: 'Fais d’abord une capture d’écran des appareils et des connexions que tu ne reconnais pas : c’est une preuve.' },
    { id: 'compte4', when: 'today', t: 'Défais ce que le pirate a pu changer', w: 'E-mail et numéro de récupération, double authentification, applications reliées. Dans ta messagerie, regarde aussi les règles de transfert et les filtres.' },
    { id: 'compte5', when: 'today', t: 'Change ce mot de passe partout où tu l’utilises aussi', w: 'Un mot de passe différent pour chaque compte.', avant: 'Ceux que tu as notés comme réutilisés :', list: 'reused' },
    { id: 'compte6', when: 'today', t: 'Active la double authentification', w: 'Avec une application ou une clé plutôt qu’un SMS, et range les codes de secours ailleurs que sur ton téléphone.', info: 'codes' },
    { id: 'compte7', when: 'today', t: 'Préviens tes contacts', w: 'Le pirate peut leur demander de l’argent ou un code à ta place. Préviens-les par un autre moyen que ce compte.' },
    { id: 'compte8', when: 'week', t: 'Surveille tes relevés bancaires', w: 'Si une carte ou un compte bancaire était enregistré, préviens ta banque dès aujourd’hui.', info: 'banque' },
  ] },
  { id: 'arnaque', name: 'J’ai donné mes codes ou ma carte', icon: 'zap', hint: 'Faux conseiller, faux colis, faux site', lead: 'Ça arrive à tout le monde, et chaque minute compte. Commence par la première étape.', steps: [
    { id: 'arnaque1', when: 'now', t: 'Coupe l’échange', w: 'Raccroche et ne réponds plus. Ne valide rien dans ton application bancaire, même pour « annuler » une opération, et ne remets ta carte à personne.' },
    { id: 'arnaque2', when: 'now', t: 'Appelle ta banque et fais opposition', w: 'Avec le numéro au dos de ta carte ou dans ton application, jamais celui d’un SMS ou d’un e-mail. Signale chaque opération frauduleuse et demande le blocage ou le retour des virements. Note le numéro d’opposition.', info: 'banque' },
    { id: 'arnaque3', when: 'now', t: 'Change les mots de passe que tu as donnés', w: 'D’abord celui de ta banque, puis partout où tu utilises le même.', list: 'reused' },
    { id: 'arnaque4', when: 'now', t: 'Si tu as installé une application ou laissé prendre la main', w: 'Coupe internet sur cet appareil et désinstalle l’application. Change tes mots de passe depuis un autre appareil.' },
    { id: 'arnaque5', when: 'today', t: 'Garde toutes les preuves', w: 'Messages, numéros, adresse du site, relevés. Ne supprime rien, même si c’est désagréable à voir.' },
    { id: 'arnaque6', when: 'week', t: 'Méfie-toi de la deuxième arnaque', w: 'Quelqu’un qui promet de récupérer ton argent contre des frais est un escroc, souvent le même.' },
  ] },
  { id: 'sim', name: 'Carte SIM détournée', icon: 'phone', hint: 'Plus de réseau sans raison, codes non demandés', lead: 'Le signe : ton téléphone perd le réseau sans raison. Quelqu’un a pu obtenir une carte SIM à ton numéro et reçoit tes appels et tes codes à ta place.', steps: [
    { id: 'sim1', when: 'now', t: 'Appelle ton opérateur depuis un autre téléphone', w: 'Demande si une nouvelle carte SIM ou un changement d’opérateur vient d’être demandé, et fais-le annuler.', info: 'operateur' },
    { id: 'sim2', when: 'now', t: 'Préviens ta banque', w: 'Dis-lui que ton numéro est détourné : elle doit cesser de lui envoyer des codes.', info: 'banque' },
    { id: 'sim3', when: 'now', t: 'Sécurise ta messagerie et tes comptes importants', w: 'Change le mot de passe et retire ton numéro comme moyen de récupération.', list: 'prio' },
    { id: 'sim4', when: 'today', t: 'Vérifie les comptes qui envoient un code par SMS', w: 'Cherche des connexions, des virements ou des bénéficiaires que tu ne reconnais pas.', list: 'sms' },
    { id: 'sim5', when: 'week', t: 'Remplace les codes par SMS', w: 'Une application d’authentification ou une clé ne peut pas être détournée avec ta carte SIM.' },
    { id: 'sim6', when: 'week', t: 'Demande à ton opérateur de mieux protéger ta ligne', w: 'Par exemple un mot de passe pour toute demande par téléphone, s’il le propose.' },
  ] },
  { id: 'identite', name: 'Usurpation d’identité', icon: 'id', hint: 'Quelqu’un utilise ton nom ou tes papiers', lead: 'Crédit, compte ou profil ouvert à ton nom : l’important est de laisser une trace écrite de chaque démarche.', steps: [
    { id: 'identite1', when: 'now', t: 'Rassemble les preuves', w: 'Courriers, relevés, captures des faux profils avec leur adresse et la date. Garde tout dans un seul dossier.' },
    { id: 'identite2', when: 'now', t: 'Préviens tes banques', w: 'Fais opposition si un moyen de paiement est utilisé, et demande-leur de surveiller toute nouvelle demande à ton nom.', info: 'banque' },
    { id: 'identite3', when: 'today', t: 'Fais fermer les faux comptes', w: 'Signale chaque faux profil au site. S’il ne répond pas, envoie-lui une demande d’effacement.', links: [['Préparer une demande', '#/demandes']] },
    { id: 'identite4', when: 'week', t: 'Réponds par écrit à ceux qui te réclament quelque chose', w: 'Joins une attestation sur l’honneur et une copie de ta plainte. Garde une copie de tout.' },
    { id: 'identite5', when: 'week', t: 'Cherche par où tes données sont parties', w: 'Une fuite, un CV en ligne, une copie de pièce d’identité envoyée par e-mail.', links: [['Fuites', '#/fuites'], ['Recherche', '#/recherche']] },
  ] },
  { id: 'harcelement', discret: true, name: 'Harcèlement ou menaces', icon: 'shield', hint: 'Te mettre à l’abri et garder les preuves', lead: 'Ta sécurité passe avant tes comptes. Si cette personne peut voir ton téléphone ou ton ordinateur, fais ces démarches depuis un appareil sûr. Échap trois fois ferme Ombre aussitôt.', steps: [
    { id: 'harc1', when: 'now', t: 'Mets-toi à l’abri', w: 'En danger immédiat, appelle les secours.' },
    { id: 'harc2', when: 'now', t: 'Parles-en à une personne de confiance', w: 'Tu n’as pas à gérer ça seul·e. Un appel reste visible dans l’historique de ton téléphone : efface-le, ou appelle depuis un autre.', info: 'contact' },
    { id: 'harc3', when: 'now', t: 'Ne réponds pas, et garde tout', w: 'Captures avec l’expéditeur, la date et l’heure. N’efface rien et ne modifie rien.', links: [['Journal de preuves', '#/preuves']] },
    { id: 'harc4', when: 'today', t: 'Signale les contenus, puis bloque les comptes', w: 'Fais les captures avant : un contenu signalé peut disparaître.' },
    { id: 'harc5', when: 'today', t: 'Regarde qui a accès à toi', w: 'Position partagée, codes connus, comptes communs. Couper un accès d’un coup peut alerter la personne : prépare-toi et fais-toi accompagner d’abord.', list: 'persons', links: [['Qui a accès à moi', '#/personnes']] },
    { id: 'harc6', when: 'week', t: 'Rends-toi plus difficile à retrouver', w: 'Retire ton adresse des annuaires et cache ton numéro sur les applications.', links: [['Courtiers', '#/courtiers'], ['Mon numéro', '#/numero']] },
  ] },
];

CATALOG.searchStatuses = [['todo', 'À faire'], ['clean', 'Rien trouvé'], ['found', 'Trouvé'], ['handled', 'Traité']];

CATALOG.findingSources = [['moteur', 'Moteur de recherche'], ['social', 'Réseau social'], ['courtier', 'Courtier / annuaire'], ['registre', 'Registre public'], ['presse', 'Presse'], ['forum', 'Forum'], ['image', 'Image'], ['document', 'Document'], ['fuite', 'Fuite de données'], ['autre', 'Autre']];
CATALOG.severities = [['low', 'Faible'], ['medium', 'Moyenne'], ['high', 'Élevée']];
CATALOG.findingStatuses = [['open', 'À traiter'], ['requested', 'Retrait demandé'], ['removed', 'Retiré'], ['accepted', 'Accepté (je laisse)']];

/* Courtiers en données, annuaires, moteurs. region : FR, EU, Monde, US. diff : 1 facile → 3 difficile. */
CATALOG.brokers = PAYS.courtiers.concat([
  { id: 'google-ray', name: 'Google — « Résultats vous concernant »', region: 'Monde', kind: 'Moteur de recherche', search: 'https://myactivity.google.com/results-about-you', optout: 'https://myactivity.google.com/results-about-you', method: 'Compte Google', diff: 1, note: 'Surveille et fait retirer les résultats qui contiennent ton téléphone, ton adresse ou ton e-mail.', checked: '2026-11-26' },
  { id: 'google-rtbf', name: 'Google — déréférencement (droit à l’oubli)', region: 'EU', kind: 'Moteur de recherche', search: 'https://www.google.com', optout: 'https://reportcontent.google.com/forms/rtbf', method: 'Formulaire', diff: 2, note: 'Pour faire disparaître des résultats associés à ton nom. Donne les URL exactes et explique pourquoi.', checked: '2026-11-26' },
  { id: 'bing', name: 'Bing — demande de déréférencement', region: 'EU', kind: 'Moteur de recherche', search: 'https://www.bing.com', optout: 'https://www.bing.com/webmaster/tools/eu-privacy-request', method: 'Formulaire', diff: 2, note: 'L’index de Bing alimente aussi en partie Qwant, Ecosia, DuckDuckGo et Yahoo.', checked: '2026-11-26' },
  { id: 'pimeyes', name: 'PimEyes', region: 'Monde', kind: 'Reconnaissance faciale', search: 'https://pimeyes.com', optout: 'https://pimeyes.com/en/opt-out', method: 'Formulaire', diff: 2, note: 'Moteur de recherche par visage. Demande l’exclusion de tes photos.', checked: '2026-11-26' },
  { id: 'clearview', name: 'Clearview AI', region: 'Monde', kind: 'Reconnaissance faciale', search: '', optout: 'https://www.clearview.ai/privacy-and-requests', method: 'Formulaire', diff: 3, note: 'Sanctionné par la CNIL en 2022. Fais une demande d’accès puis d’effacement.', checked: '2026-11-26' },
  { id: 'archive', name: 'Internet Archive (Wayback Machine)', region: 'Monde', kind: 'Archive web', search: 'https://web.archive.org', optout: 'https://help.archive.org/help/how-do-i-request-to-remove-something-from-archive-org/', method: 'E-mail', diff: 2, note: 'D’anciennes versions de pages te concernant peuvent y rester. Demande l’exclusion par e-mail en citant les URL.', checked: '2026-11-26' },
  { id: 'gravatar', name: 'Gravatar', region: 'Monde', kind: 'Profil public', search: 'https://gravatar.com', optout: 'https://gravatar.com', method: 'Compte', diff: 1, note: 'Une photo liée à ton e-mail peut s’afficher sur des milliers de sites.', checked: '2026-11-26' },
  { id: 'lusha', name: 'Lusha', region: 'Monde', kind: 'Données professionnelles', search: 'https://www.lusha.com', optout: 'https://docs.lusha.com/user-guide/privacy-and-compliance/how-to-remove-your-details-from-lusha', method: 'Formulaire', diff: 1, note: 'Revend des e-mails et téléphones professionnels.', checked: '2026-11-26' },
  { id: 'kaspr', name: 'Kaspr', region: 'EU', kind: 'Données professionnelles', search: 'https://www.kaspr.io', optout: 'https://kaspr.privacy.saymine.io/kaspr', method: 'Formulaire', diff: 2, note: 'Sanctionnée par la CNIL en 2024 pour avoir aspiré des coordonnées sur LinkedIn ; elle dit avoir effacé sa base. Fais quand même la demande si tu y apparais encore.', checked: '2026-11-26' },
  { id: 'zoominfo', name: 'ZoomInfo', region: 'Monde', kind: 'Données professionnelles', search: 'https://www.zoominfo.com', optout: 'https://www.zoominfo.com/trust-center/your-privacy', method: 'Formulaire', diff: 2, note: '', checked: '2026-11-26' },
  { id: 'apollo', name: 'Apollo.io', region: 'Monde', kind: 'Données professionnelles', search: 'https://www.apollo.io', optout: 'https://www.apollo.io/privacy-policy/remove', method: 'Formulaire (vérification par e-mail)', diff: 2, note: '', checked: '2026-11-26' },
  { id: 'rocketreach', name: 'RocketReach', region: 'Monde', kind: 'Données professionnelles', search: 'https://rocketreach.co', optout: 'https://rocketreach.co/remove-profile', method: 'Formulaire (vérification par e-mail)', diff: 2, note: '', checked: '2026-11-26' },
  { id: 'acxiom', name: 'Acxiom', region: 'Monde', kind: 'Courtier marketing', search: '', optout: 'https://www.acxiom.com/optout/', method: 'Formulaire / e-mail', diff: 2, note: 'Un des plus gros courtiers en données marketing au monde. Choisis « France » sur la page de retrait.', checked: '2026-11-26' },
  { id: 'pipl', name: 'Pipl', region: 'Monde', kind: 'Recherche de personnes', search: 'https://pipl.com', optout: 'https://pipl.com/personal-information-removal-request', method: 'Formulaire', diff: 2, note: '', checked: '2026-11-26' },
  { id: '192', name: '192.com', region: 'EU', kind: 'Recherche de personnes', search: 'https://www.192.com', optout: 'https://www.192.com/misc/privacy-policy/', method: 'Formulaire / e-mail', diff: 2, note: 'Royaume-Uni. Retrait gratuit, prioritaire si tu te sens en danger. Si tu as vécu au Royaume-Uni, sors aussi de l’« open register » auprès de ta mairie.', checked: '2026-11-26' },
  { id: 'whitepages', name: 'Whitepages', region: 'US', kind: 'Recherche de personnes', search: 'https://www.whitepages.com', optout: 'https://www.whitepages.com/suppression-requests', method: 'Formulaire', diff: 2, note: 'Utile surtout si tu as vécu, étudié ou travaillé aux États-Unis.' },
  { id: 'spokeo', name: 'Spokeo', region: 'US', kind: 'Recherche de personnes', search: 'https://www.spokeo.com', optout: 'https://www.spokeo.com/optout', method: 'Formulaire', diff: 1, note: '', checked: '2026-11-26' },
  { id: 'beenverified', name: 'BeenVerified', region: 'US', kind: 'Recherche de personnes', search: 'https://www.beenverified.com', optout: 'https://www.beenverified.com/svc/optout/search/', method: 'Formulaire', diff: 1, note: '' },
  { id: 'peopleconnect', name: 'PeopleConnect (Intelius, Instant Checkmate, TruthFinder…)', region: 'US', kind: 'Recherche de personnes', search: 'https://www.intelius.com', optout: 'https://suppression.peopleconnect.us/login', method: 'Formulaire', diff: 2, note: 'Une seule demande couvre plusieurs sites du groupe.', checked: '2026-11-26' },
  { id: 'radaris', name: 'Radaris', region: 'US', kind: 'Recherche de personnes', search: 'https://radaris.com', optout: 'https://radaris.com/control/privacy', method: 'Formulaire', diff: 3, note: '' },
  { id: 'fastpeoplesearch', name: 'FastPeopleSearch', region: 'US', kind: 'Recherche de personnes', search: 'https://www.fastpeoplesearch.com', optout: 'https://www.fastpeoplesearch.com/removal', method: 'Formulaire', diff: 1, note: '' },
  { id: 'truepeoplesearch', name: 'TruePeopleSearch', region: 'US', kind: 'Recherche de personnes', search: 'https://www.truepeoplesearch.com', optout: 'https://www.truepeoplesearch.com/removal', method: 'Formulaire', diff: 1, note: '' },
  { id: 'peoplefinders', name: 'PeopleFinders', region: 'US', kind: 'Recherche de personnes', search: 'https://www.peoplefinders.com', optout: 'https://www.peoplefinders.com/opt-out', method: 'Formulaire', diff: 1, note: '' },
  { id: 'thatsthem', name: 'That’s Them', region: 'US', kind: 'Recherche de personnes', search: 'https://thatsthem.com', optout: 'https://thatsthem.com/optout', method: 'Formulaire', diff: 1, note: '', checked: '2026-11-26' },
  { id: 'nuwber', name: 'Nuwber', region: 'US', kind: 'Recherche de personnes', search: 'https://nuwber.com', optout: 'https://nuwber.com/removal/link', method: 'Formulaire', diff: 1, note: '' },
]);

CATALOG.regions = [[PAYS.code, PAYS.nom], ['EU', 'Europe'], ['Monde', 'Monde'], ['US', 'États-Unis']];
CATALOG.brokerStatuses = [['unknown', 'Non vérifié'], ['notfound', 'Absent'], ['found', 'Présent'], ['requested', 'Retrait demandé'], ['removed', 'Retiré'], ['reappeared', 'Réapparu']];

/* Catégories de données détenues par un service, avec un poids de sensibilité. */
CATALOG.dataCats = [
  ['identite', 'Identité', 1], ['email', 'E-mail', 0], ['telephone', 'Téléphone', 1], ['adresse', 'Adresse', 1],
  ['naissance', 'Date de naissance', 1], ['photos', 'Photos', 1], ['localisation', 'Localisation', 2], ['contacts', 'Contacts', 1],
  ['messages', 'Messages', 2], ['bancaire', 'Bancaire', 2], ['piece', 'Pièce d’identité', 3], ['sante', 'Santé', 3],
  ['biometrie', 'Biométrie', 3], ['historique', 'Historique (achats, navigation)', 1], ['travail', 'Vie professionnelle', 1],
];

CATALOG.accountCats = [
  ['email', 'E-mail / compte principal'], ['social', 'Réseau social'], ['messagerie', 'Messagerie'], ['banque', 'Banque'], ['paiement', 'Paiement'],
  ['sante', 'Santé'], ['administration', 'Administration'], ['ecommerce', 'Achats / annonces'], ['cloud', 'Cloud / appareils'], ['travail', 'Travail'],
  ['telecom', 'Opérateur'], ['transport', 'Transport'], ['rencontre', 'Rencontre'], ['divertissement', 'Divertissement'], ['jeux', 'Jeux'], ['autre', 'Autre'],
];

CATALOG.mfa = [['unknown', 'Je ne sais pas'], ['none', 'Aucune'], ['sms', 'SMS'], ['app', 'Application'], ['key', 'Clé physique / passkey']];
CATALOG.pwUnique = [['unknown', 'Je ne sais pas'], ['yes', 'Unique'], ['no', 'Réutilisé']];
CATALOG.accountActions = [['keep', 'Garder'], ['clean', 'Nettoyer'], ['delete', 'À supprimer'], ['deleted', 'Supprimé']];

CATALOG.accountPresets = [
  ['Google', 'email', ['identite', 'email', 'telephone', 'localisation', 'contacts', 'photos', 'historique', 'messages']],
  ['Apple', 'cloud', ['identite', 'email', 'telephone', 'adresse', 'bancaire', 'photos', 'localisation', 'contacts']],
  ['Microsoft', 'email', ['identite', 'email', 'telephone', 'historique']],
  ['Facebook', 'social', ['identite', 'email', 'telephone', 'naissance', 'photos', 'localisation', 'contacts', 'messages']],
  ['Instagram', 'social', ['identite', 'email', 'telephone', 'photos', 'localisation', 'messages']],
  ['WhatsApp', 'messagerie', ['telephone', 'contacts', 'messages', 'photos']],
  ['Snapchat', 'social', ['telephone', 'naissance', 'photos', 'localisation', 'messages']],
  ['TikTok', 'social', ['email', 'telephone', 'naissance', 'photos', 'historique']],
  ['X (Twitter)', 'social', ['email', 'telephone', 'messages']],
  ['LinkedIn', 'travail', ['identite', 'email', 'telephone', 'travail', 'photos']],
  ['Telegram', 'messagerie', ['telephone', 'contacts', 'messages']],
  ['Discord', 'messagerie', ['email', 'messages']],
  ['Amazon', 'ecommerce', ['identite', 'adresse', 'telephone', 'bancaire', 'historique']],
  ['PayPal', 'paiement', ['identite', 'adresse', 'telephone', 'bancaire', 'piece']],
  ['Ma banque', 'banque', ['identite', 'adresse', 'telephone', 'naissance', 'bancaire', 'piece']],
  ...PAYS.comptes,
  ['Uber / VTC', 'transport', ['telephone', 'localisation', 'bancaire']],
  ['Netflix', 'divertissement', ['email', 'bancaire', 'historique']],
  ['Spotify', 'divertissement', ['email', 'historique']],
  ['Application de rencontre', 'rencontre', ['photos', 'localisation', 'messages', 'naissance']],
  ['Opérateur mobile', 'telecom', ['identite', 'adresse', 'telephone', 'bancaire', 'piece']],
  ['Steam / jeux', 'jeux', ['email', 'bancaire', 'messages']],
];

/* Ce qu’une personne peut avoir comme accès sur toi, avec un poids de risque. */
CATALOG.accessTypes = [
  ['localisation', 'Voit ma localisation', 3],
  ['code_tel', 'Connaît le code de mon téléphone', 3],
  ['mdp', 'Connaît un de mes mots de passe', 3],
  ['email_recup', 'Son e-mail ou numéro sert à récupérer un de mes comptes', 3],
  ['ligne', 'Ma ligne ou mon forfait est à son nom', 3],
  ['appareil', 'Accès physique à un de mes appareils', 2],
  ['compte_partage', 'Compte partagé ou commun', 2],
  ['banque', 'Compte bancaire joint ou procuration', 2],
  ['famille', 'Partage familial (Apple, Google Family Link)', 2],
  ['cles', 'A les clés de mon domicile', 2],
  ['vehicule', 'Accès à ma voiture ou à son appli', 2],
  ['domotique', 'Accès à mes caméras ou à ma domotique', 2],
  ['photos', 'Album ou cloud photos partagé', 1],
  ['domicile', 'Connaît mon adresse', 1],
  ['wifi', 'Connaît le mot de passe Wi‑Fi', 1],
];

CATALOG.relations = [['conjoint', 'Conjoint·e'], ['ex', 'Ex-conjoint·e'], ['famille', 'Famille'], ['ami', 'Ami·e'], ['colocataire', 'Colocataire'], ['employeur', 'Employeur'], ['collegue', 'Collègue'], ['prestataire', 'Prestataire / réparateur'], ['inconnu', 'Inconnu·e'], ['autre', 'Autre']];
CATALOG.trust = [['high', 'Confiance'], ['neutral', 'Neutre'], ['low', 'Méfiance']];
CATALOG.personStatuses = [['ok', 'Accès voulu'], ['review', 'À vérifier'], ['revoke', 'À révoquer'], ['revoked', 'Révoqué']];

CATALOG.deviceTypes = [['smartphone', 'Smartphone'], ['ordinateur', 'Ordinateur'], ['tablette', 'Tablette'], ['montre', 'Montre'], ['enceinte', 'Enceinte connectée'], ['tv', 'TV / box'], ['voiture', 'Voiture connectée'], ['camera', 'Caméra'], ['routeur', 'Routeur / box'], ['autre', 'Autre']];
CATALOG.locks = [['none', 'Aucun'], ['weak', 'Code court ou schéma'], ['strong', 'Code long'], ['bio', 'Code long + biométrie']];
CATALOG.yesNoUnknown = [['unknown', 'Je ne sais pas'], ['yes', 'Oui'], ['no', 'Non']];
CATALOG.locationModes = [['off', 'Désactivée'], ['me', 'Pour moi seulement'], ['shared', 'Partagée avec quelqu’un']];

CATALOG.breachData = [['email', 'E-mail'], ['mdp', 'Mot de passe'], ['telephone', 'Téléphone'], ['adresse', 'Adresse'], ['naissance', 'Date de naissance'], ['bancaire', 'Bancaire'], ['piece', 'Pièce d’identité'], ['sante', 'Santé'], ['ip', 'Adresse IP'], ['autre', 'Autre']];
CATALOG.breachStatuses = [['open', 'À sécuriser'], ['resolved', 'Sécurisé']];

CATALOG.requestKinds = [['acces', 'Accès (art. 15)'], ['effacement', 'Effacement (art. 17)'], ['opposition', 'Opposition (art. 21)'], ['rectification', 'Rectification (art. 16)'], ['dereferencement', 'Déréférencement'], ['origine', 'Origine des données (art. 15)'], ['relance', 'Relance'], ['cnil', `Plainte ${PAYS.autorite.nom}`]];
CATALOG.aliasKinds = [['email', 'Adresse e-mail'], ['telephone', 'Numéro de téléphone'], ['autre', 'Autre']];
CATALOG.spamChannels = [['email', 'E-mail'], ['sms', 'SMS'], ['appel', 'Appel'], ['courrier', 'Courrier'], ['autre', 'Autre']];
CATALOG.requestStatuses = [['draft', 'Brouillon'], ['sent', 'Envoyée'], ['answered', 'Réponse reçue'], ['refused', 'Refus / incomplet'], ['cnil', `${PAYS.autorite.nom} saisie`], ['done', 'Clôturée']];

/* Checklists d’hygiène numérique. prio : 3 = essentiel, 2 = important, 1 = bonus. */
CATALOG.checklist = [
  {
    id: 'acces', title: 'Qui a accès à toi', items: [
      { id: 'a1', prio: 3, t: 'Faire le « Contrôle de sécurité » de l’iPhone', w: 'Réglages › Confidentialité et sécurité › Contrôle de sécurité : voit et coupe en un geste les partages de localisation, de photos, de notes et les accès d’autres personnes.', l: 'https://support.apple.com/fr-fr/guide/personal-safety/welcome/web' },
      { id: 'a2', prio: 3, t: 'Vérifier qui voit ta position', w: 'Google Maps › ta photo › Partage de position ; app Localiser ; Snap Map ; Life360 ; Waze. Coupe tout partage que tu n’as pas décidé.' },
      { id: 'a3', prio: 3, t: 'Lister les appareils connectés à ton compte Google', w: 'Un appareil inconnu peut lire tes mails, tes photos et ta position.', l: 'https://myaccount.google.com/device-activity' },
      { id: 'a4', prio: 3, t: 'Lister les appareils liés à ton identifiant Apple', w: 'Retire tout appareil que tu ne reconnais pas, puis change ton mot de passe.', l: 'https://account.apple.com' },
      { id: 'a5', prio: 3, t: 'Vérifier les « Appareils connectés » de WhatsApp', w: 'WhatsApp › Réglages › Appareils connectés. Une session WhatsApp Web oubliée permet de lire tes messages en direct.' },
      { id: 'a6', prio: 3, t: 'Vérifier les règles de transfert et les filtres de ta boîte mail', w: 'Une règle de transfert discrète envoie une copie de tous tes mails à quelqu’un d’autre.', l: 'https://mail.google.com/mail/u/0/#settings/fwdandpop' },
      { id: 'a7', prio: 2, t: 'Vérifier les sessions actives Facebook et Instagram', w: 'Espace comptes › Mot de passe et sécurité › Où vous êtes connecté.', l: 'https://accountscenter.facebook.com/password_and_security' },
      { id: 'a8', prio: 2, t: 'Révoquer les applications tierces connectées à ton compte Google', w: 'Des applis peuvent garder l’accès à tes mails, ton agenda ou ton Drive.', l: 'https://myaccount.google.com/connections' },
      { id: 'a9', prio: 3, t: 'Changer le code du téléphone si quelqu’un le connaît', w: 'Le code du téléphone suffit souvent à réinitialiser le mot de passe Apple ou Google.' },
      { id: 'a10', prio: 2, t: 'Vérifier l’e-mail et le numéro de récupération de chaque compte important', w: 'Si l’e-mail ou le numéro de secours appartient à quelqu’un d’autre, cette personne peut prendre ton compte.' },
      { id: 'a11', prio: 2, t: 'Chercher des traceurs Bluetooth (AirTag, SmartTag, Tile)', w: 'L’iPhone alerte automatiquement. Sur Android : Paramètres › Sécurité et urgences › Alertes de traqueurs inconnus.' },
      { id: 'a12', prio: 2, t: 'Vérifier l’absence de logiciel espion (stalkerware)', w: `Batterie qui fond, applis inconnues, profil de gestion (MDM) installé : signes d’alerte. Si tu soupçonnes quelqu’un, n’agis pas seul·e. ${PAYS.aide}`, l: 'https://stopstalkerware.org/fr/' },
      { id: 'a13', prio: 2, t: 'Revoir le Partage familial et Family Link', w: 'L’organisateur d’une famille peut voir ta position et contrôler certains réglages.' },
      { id: 'a14', prio: 1, t: 'Changer le mot de passe Wi‑Fi et celui de l’interface de la box', w: 'Utile si d’anciens colocataires, ex ou visiteurs les connaissent.' },
    ],
  },
  {
    id: 'comptes', title: 'Sécurité des comptes', items: [
      { id: 'c1', prio: 3, t: 'Utiliser un gestionnaire de mots de passe', w: 'Bitwarden, 1Password, KeePassXC ou le trousseau Apple/Google : un mot de passe unique par site.', l: 'https://bitwarden.com' },
      { id: 'c2', prio: 3, t: 'Activer la double authentification sur ton e-mail principal', w: 'Ton e-mail permet de réinitialiser tous tes autres comptes.' },
      { id: 'c3', prio: 3, t: 'Activer la double authentification sur la banque, Apple/Google et les réseaux sociaux' },
      { id: 'c4', prio: 2, t: 'Préférer une application d’authentification ou une passkey au SMS', w: 'Le SMS peut être détourné (SIM swapping).' },
      { id: 'c5', prio: 3, t: 'Vérifier tes adresses sur Have I Been Pwned', w: 'Liste les fuites de données où apparaissent tes adresses.', l: 'https://haveibeenpwned.com' },
      { id: 'c6', prio: 2, t: 'Activer des alertes de fuites (Mozilla Monitor)', l: 'https://monitor.mozilla.org' },
      { id: 'c7', prio: 2, t: 'Utiliser des alias e-mail pour les inscriptions', w: 'Un alias par site : tu sais qui a vendu ou perdu ton adresse et tu le coupes.', l: 'https://simplelogin.io' },
      { id: 'c8', prio: 2, t: 'Supprimer les comptes que tu n’utilises plus', w: 'Chaque compte oublié est une fuite future.', l: 'https://justdeleteme.xyz/fr' },
      { id: 'c9', prio: 2, t: 'Faire le Bilan de sécurité Google', l: 'https://myaccount.google.com/security-checkup' },
      { id: 'c10', prio: 2, t: 'Mettre un code PIN sur ta carte SIM et demander une protection anti-SIM swap à ton opérateur' },
    ],
  },
  {
    id: 'google', title: 'Google', items: [
      { id: 'g1', prio: 3, t: 'Désactiver ou limiter l’historique de localisation (Vos trajets)', l: 'https://myaccount.google.com/activitycontrols' },
      { id: 'g2', prio: 2, t: 'Activer la suppression automatique de l’activité Web et applications', l: 'https://myactivity.google.com' },
      { id: 'g3', prio: 2, t: 'Désactiver les annonces personnalisées', l: 'https://myadcenter.google.com' },
      { id: 'g4', prio: 3, t: 'Configurer « Résultats vous concernant »', w: 'Google te prévient quand ton téléphone, ton adresse ou ton e-mail apparaissent dans les résultats.', l: 'https://myactivity.google.com/results-about-you' },
      { id: 'g5', prio: 2, t: 'Vérifier ce qui est public dans ton profil Google', l: 'https://aboutme.google.com' },
      { id: 'g6', prio: 2, t: 'Flouter ta maison sur Street View', w: 'Dans Google Maps, ouvre Street View devant chez toi › ⋮ › Signaler un problème › Ma maison. Le floutage est définitif.' },
      { id: 'g7', prio: 1, t: 'Télécharger tes données (Takeout) pour voir ce que Google sait', l: 'https://takeout.google.com' },
    ],
  },
  {
    id: 'apple', title: 'iPhone et Apple', items: [
      { id: 'ap1', prio: 2, t: 'Refuser le suivi publicitaire entre applis', w: 'Réglages › Confidentialité et sécurité › Suivi : désactive « Autoriser les apps à demander à suivre ».' },
      { id: 'ap2', prio: 2, t: 'Désactiver « Lieux importants »', w: 'Réglages › Confidentialité › Service de localisation › Services système › Lieux importants.' },
      { id: 'ap3', prio: 2, t: 'Revoir les autorisations par app (photos, contacts, micro, position précise)' },
      { id: 'ap4', prio: 2, t: 'Utiliser « Masquer mon e-mail » et le Relais privé iCloud', w: 'Disponible avec iCloud+.' },
      { id: 'ap5', prio: 1, t: 'Activer la Protection avancée des données iCloud', w: 'Chiffre de bout en bout tes sauvegardes, photos et notes.' },
      { id: 'ap6', prio: 1, t: 'Demander une copie de tes données Apple', l: 'https://privacy.apple.com' },
    ],
  },
  {
    id: 'android', title: 'Android', items: [
      { id: 'an1', prio: 2, t: 'Supprimer l’identifiant publicitaire', w: 'Paramètres › Sécurité et confidentialité › Plus de paramètres › Annonces.' },
      { id: 'an2', prio: 2, t: 'Revoir les autorisations dans le Gestionnaire d’autorisations' },
      { id: 'an3', prio: 2, t: 'Vérifier que Play Protect est actif' },
      { id: 'an4', prio: 1, t: 'Activer les alertes de traqueurs inconnus' },
    ],
  },
  {
    id: 'social', title: 'Réseaux sociaux', items: [
      { id: 's1', prio: 3, t: 'Faire la vérification de confidentialité Facebook', l: 'https://www.facebook.com/privacy/checkup' },
      { id: 's2', prio: 2, t: 'Limiter tes anciennes publications Facebook aux « Amis »' },
      { id: 's3', prio: 3, t: 'Empêcher qu’on te trouve par e-mail ou par téléphone (Facebook, Instagram, TikTok, Snapchat)' },
      { id: 's4', prio: 2, t: 'Passer Instagram et TikTok en compte privé', w: 'Désactive aussi « Suggérer ton compte à d’autres » et le statut d’activité.' },
      { id: 's5', prio: 2, t: 'Masquer ton numéro sur WhatsApp et Telegram', w: 'Telegram › Confidentialité › Numéro de téléphone › Personne. WhatsApp › Confidentialité : photo, infos et « vu à » pour tes contacts seulement.' },
      { id: 's6', prio: 3, t: 'Activer le Mode fantôme sur la Snap Map' },
      { id: 's7', prio: 2, t: 'Restreindre ton profil LinkedIn public', l: 'https://www.linkedin.com/public-profile/settings' },
      { id: 's8', prio: 2, t: 'Protéger tes posts X et couper la découverte par e-mail ou téléphone', l: 'https://x.com/settings/privacy_and_safety' },
      { id: 's9', prio: 2, t: 'Retirer les identifications (tags) et soumettre celles qu’on te met à validation' },
      { id: 's10', prio: 3, t: 'Effacer date de naissance, adresse, téléphone et lieu de travail visibles' },
      { id: 's11', prio: 2, t: 'Retirer la position GPS de tes photos avant de les publier', w: 'Sur iPhone : bouton « Options » avant de partager. Sur Android : réglage de l’appareil photo.' },
      { id: 's12', prio: 1, t: 'Revoir le centre de confidentialité Meta', l: 'https://www.facebook.com/privacy/center' },
    ],
  },
  {
    id: 'web', title: 'Navigation', items: [
      { id: 'n1', prio: 3, t: 'Utiliser un navigateur qui bloque les traqueurs', w: 'Firefox en protection « Stricte », Brave, ou Safari.', l: 'https://www.mozilla.org/fr/firefox/' },
      { id: 'n2', prio: 3, t: 'Installer uBlock Origin (ou uBlock Origin Lite)', l: 'https://ublockorigin.com' },
      { id: 'n3', prio: 2, t: 'Activer le DNS sécurisé (DNS over HTTPS)' },
      { id: 'n4', prio: 2, t: 'Activer le Global Privacy Control', w: 'Envoie aux sites un signal de refus de revente de tes données.' },
      { id: 'n5', prio: 2, t: 'Refuser les cookies non essentiels par défaut', l: 'https://consentomatic.au.dk' },
      { id: 'n6', prio: 1, t: 'Tester ton empreinte sur Cover Your Tracks', l: 'https://coveryourtracks.eff.org' },
      { id: 'n7', prio: 2, t: 'Utiliser un moteur de recherche qui ne te profile pas', w: 'DuckDuckGo, Startpage, Qwant.' },
      { id: 'n8', prio: 1, t: 'Utiliser Tor Browser pour les recherches sensibles', l: 'https://www.torproject.org/fr/' },
      { id: 'n9', prio: 2, t: 'Utiliser une messagerie chiffrée de bout en bout (Signal)', l: 'https://signal.org' },
      { id: 'n10', prio: 1, t: 'Comprendre les limites d’un VPN', w: 'Un VPN cache ton adresse IP aux sites, mais le fournisseur VPN voit ton trafic. Il ne te rend pas anonyme face aux comptes où tu es connecté·e.' },
    ],
  },
  {
    id: 'appareils', title: 'Appareils', items: [
      { id: 'd1', prio: 3, t: 'Code de verrouillage d’au moins 6 chiffres sur le téléphone' },
      { id: 'd2', prio: 3, t: 'Mises à jour automatiques activées partout' },
      { id: 'd3', prio: 2, t: 'Chiffrement du disque de l’ordinateur (FileVault, BitLocker)' },
      { id: 'd4', prio: 2, t: 'Masquer le contenu des notifications sur l’écran verrouillé' },
      { id: 'd5', prio: 2, t: 'Renommer tes appareils', w: '« iPhone de Prénom » est visible en Bluetooth, AirDrop et sur les Wi‑Fi publics.' },
      { id: 'd6', prio: 2, t: 'Régler AirDrop et le partage à proximité sur « Contacts uniquement »' },
      { id: 'd7', prio: 1, t: 'Activer l’adresse Wi‑Fi privée (aléatoire)' },
      { id: 'd8', prio: 1, t: 'Faire des sauvegardes chiffrées' },
    ],
  },
  ...PAYS.checklist,
];

/* Modèles de courriers RGPD. ctx = { nom, adresse, email, telephone, organisme, details, identifiants, dateEnvoi, typeInitial } */
CATALOG.letters = {
  acces: c => ({
    subject: 'Demande d’accès à mes données personnelles (article 15 du RGPD)',
    body: `Madame, Monsieur,

En application de l’article 15 du Règlement général sur la protection des données (RGPD), je vous prie de m’indiquer si ${c.organisme} traite des données à caractère personnel me concernant et, le cas échéant, de m’en communiquer une copie ainsi que :
- les finalités du traitement ;
- les catégories de données concernées ;
- les destinataires ou catégories de destinataires auxquels elles ont été communiquées ;
- la durée de conservation envisagée ;
- la source des données lorsqu’elles n’ont pas été collectées auprès de moi ;
- l’existence éventuelle d’une prise de décision automatisée, y compris un profilage.

Éléments permettant de m’identifier dans vos fichiers :
${c.identifiants}
${c.details ? '\nPrécisions :\n' + c.details + '\n' : ''}
Conformément à l’article 12.3 du RGPD, je vous remercie de me répondre dans un délai d’un mois à compter de la réception de la présente demande.

Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.`,
  }),
  effacement: c => ({
    subject: 'Demande d’effacement de mes données personnelles (article 17 du RGPD)',
    body: `Madame, Monsieur,

En application de l’article 17 du Règlement général sur la protection des données (RGPD), je vous demande d’effacer l’ensemble des données à caractère personnel me concernant détenues par ${c.organisme}.
${c.details ? '\nSont notamment concernées :\n' + c.details + '\n' : ''}
Éléments permettant de m’identifier dans vos fichiers :
${c.identifiants}

Je vous demande également, conformément aux articles 17.2 et 19 du RGPD, d’informer de cet effacement les destinataires auxquels ces données ont été communiquées, ainsi que les responsables de traitement qui les auraient reprises si elles ont été rendues publiques.

Merci de me confirmer l’effacement dans un délai d’un mois à compter de la réception de la présente demande (article 12.3 du RGPD).

Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.`,
  }),
  opposition: c => ({
    subject: 'Opposition au traitement de mes données personnelles (article 21 du RGPD)',
    body: `Madame, Monsieur,

En application de l’article 21 du Règlement général sur la protection des données (RGPD), je m’oppose au traitement des données à caractère personnel me concernant par ${c.organisme}, y compris à leur utilisation à des fins de prospection commerciale et à leur transmission ou vente à des tiers (article 21.2, droit qui ne souffre aucune exception).

Je vous demande en conséquence de cesser ces traitements et de supprimer les données qui ne sont plus nécessaires.

Éléments permettant de m’identifier dans vos fichiers :
${c.identifiants}
${c.details ? '\nPrécisions :\n' + c.details + '\n' : ''}
Merci de me confirmer la prise en compte de cette opposition dans un délai d’un mois (article 12.3 du RGPD).

Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.`,
  }),
  rectification: c => ({
    subject: 'Demande de rectification de mes données personnelles (article 16 du RGPD)',
    body: `Madame, Monsieur,

En application de l’article 16 du Règlement général sur la protection des données (RGPD), je vous demande de rectifier les données inexactes me concernant détenues par ${c.organisme} :
${c.details || '[indique ici les données à corriger et la bonne valeur]'}

Éléments permettant de m’identifier dans vos fichiers :
${c.identifiants}

Merci de me confirmer cette rectification dans un délai d’un mois (article 12.3 du RGPD) et d’en informer les destinataires de ces données (article 19).

Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.`,
  }),
  dereferencement: c => ({
    subject: 'Demande de déréférencement (article 17 du RGPD)',
    body: `Madame, Monsieur,

En application de l’article 17 du Règlement général sur la protection des données (RGPD), je vous demande de déréférencer les adresses suivantes, qui apparaissent dans les résultats de ${c.organisme} lors d’une recherche portant sur mes nom et prénom :
${c.details || '[liste ici les URL exactes]'}

Ces pages contiennent des informations personnelles me concernant dont la diffusion n’est pas nécessaire et porte atteinte à ma vie privée. Je ne suis pas une personnalité publique.

Merci de me confirmer le déréférencement dans un délai d’un mois (article 12.3 du RGPD).

Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.`,
  }),
  origine: c => ({
    subject: 'Demande d’information sur l’origine de mes données personnelles (articles 14, 15 et 21 du RGPD)',
    body: `Madame, Monsieur,

J’ai reçu de votre part un message que je n’ai pas sollicité. Je ne vous ai jamais communiqué mes coordonnées.

En application des articles 14 et 15 du Règlement général sur la protection des données (RGPD), je vous prie de m’indiquer :
- la source exacte de mes coordonnées (organisme qui vous les a transmises, date et conditions) ;
- les données me concernant que vous détenez, et leurs finalités ;
- les destinataires auxquels vous les avez vous-même communiquées.

Par ailleurs, conformément à l’article 21.2 du RGPD, je m’oppose à toute utilisation de mes données à des fins de prospection. Une fois ces informations communiquées, je vous demande de les effacer (article 17).

Coordonnées concernées :
${c.identifiants}
${c.details ? '\nPrécisions :\n' + c.details + '\n' : ''}
Conformément à l’article 12.3 du RGPD, je vous remercie de me répondre dans un délai d’un mois à compter de la réception de la présente demande.

Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.`,
  }),
  relance: c => ({
    subject: 'Relance — demande RGPD restée sans réponse',
    body: `Madame, Monsieur,

Le ${c.dateEnvoi}, je vous ai adressé une demande ${c.typeInitial} concernant mes données personnelles.

Le délai d’un mois prévu par l’article 12.3 du RGPD étant écoulé sans réponse satisfaisante, je vous remercie d’y donner suite sous huit jours. À défaut, je saisirai ${PAYS.autorite.article} (${PAYS.autorite.nomLong}).

Éléments permettant de m’identifier dans vos fichiers :
${c.identifiants}
${c.details ? '\nRappel de la demande :\n' + c.details + '\n' : ''}
Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.`,
  }),
  cnil: c => ({
    subject: `Plainte ${PAYS.autorite.nom} — texte à coller dans le formulaire`,
    body: `Organisme mis en cause : ${c.organisme}

Le ${c.dateEnvoi}, j’ai adressé à cet organisme une demande ${c.typeInitial} au titre du RGPD.
Malgré l’expiration du délai d’un mois prévu par l’article 12.3 du RGPD et une relance, je n’ai pas obtenu de réponse satisfaisante.
${c.details ? '\nDétails :\n' + c.details + '\n' : ''}
Je joins à la présente plainte la copie de ma demande initiale, de ma relance et, le cas échéant, de la réponse reçue.`,
  }),
};
