'use strict';
/* Ombre — tout ce qui est propre à un pays : autorité de protection des données, numéros d’aide,
   annuaires et registres nationaux, services courants, démarches. Pour adapter Ombre à un autre pays,
   copie ce fichier (par exemple pays/be.js), adapte-le et change la ligne correspondante dans index.html.
   Ne change jamais l’« id » d’un courtier ou d’un élément de checklist : il relie les données déjà saisies. */

const PAYS = {
  code: 'FR',
  nom: 'France',
  autorite: {
    nom: 'CNIL',
    article: 'la CNIL',
    nomLong: 'Commission nationale de l’informatique et des libertés',
    plainte: 'https://www.cnil.fr/fr/plaintes',
    modeles: 'https://www.cnil.fr/fr/modeles/courrier',
  },
  /* Sites nationaux utilisés dans les recherches préparées. Garde le même nombre de recherches et le même ordre :
     l’avancement des recherches déjà faites est enregistré par position. */
  sites: {
    registresNom: ['pappers.fr', 'societe.com', 'infogreffe.fr', 'verif.com'],
    camarades: ['copainsdavant.linternaute.com'],
    journalOfficiel: ['Journal officiel / Légifrance', ['legifrance.gouv.fr']],
    presse: ['ouest-france.fr', 'leparisien.fr', 'actu.fr', 'ladepeche.fr', 'lavoixdunord.fr'],
    annuairesTel: ['pagesjaunes.fr', '118712.fr', 'annuaire.118000.fr'],
    signalementsTel: ['numeroinconnu.fr', 'tellows.fr', 'quiappelle.fr'],
    forums: ['jeuxvideo.com'],
    forums2: ['forum.hardware.fr'],
    annuairesAdresse: ['pagesjaunes.fr', '118712.fr'],
    immobilier: ['leboncoin.fr', 'seloger.com', 'pap.fr'],
    domiciliation: ['pappers.fr', 'societe.com'],
    registresEntreprise: ['pappers.fr', 'societe.com', 'infogreffe.fr', 'annuaire-entreprises.data.gouv.fr'],
  },
  /* Site neutre ouvert par la « sortie rapide ». */
  sortieRapide: 'https://meteofrance.com/',
  aide: 'Le 3919 (gratuit, anonyme, 24 h/24), le 17 en cas de danger, le 3018 pour le cyberharcèlement.',

  /* Annuaires, registres et services nationaux (affichés en premier dans « Courtiers »). */
  courtiers: [
  { id: 'pagesblanches', name: 'PagesBlanches et annuaires (118 712, 118 000…)', region: 'FR', kind: 'Annuaire', search: 'https://www.pagesjaunes.fr/pagesblanches', optout: '', method: 'Opérateur (liste rouge)', diff: 1, note: 'Ces annuaires reprennent les listes des opérateurs : demande la liste rouge à ton opérateur, pour le fixe comme pour le mobile.', checked: '2026-11-26' },
  { id: 'copainsdavant', name: 'Copains d’avant', region: 'FR', kind: 'Réseau social', search: 'https://copainsdavant.linternaute.com', optout: 'https://copainsdavant.linternaute.com', method: 'Compte', diff: 1, note: 'Supprime le compte ou masque le profil.', checked: '2026-11-26' },
  { id: 'pappers', name: 'Pappers', region: 'FR', kind: 'Registre d’entreprises', search: 'https://www.pappers.fr', optout: 'https://www.pappers.fr/faq', method: 'Démarche INSEE, puis formulaire', diff: 2, note: 'Pappers renvoie vers l’INSEE : un entrepreneur individuel peut s’opposer à la diffusion de ses données SIRENE, et Pappers se met à jour ensuite. Un dirigeant de société peut aussi demander à masquer son adresse personnelle au RCS (Infogreffe).', checked: '2026-11-26' },
  { id: 'societe', name: 'Societe.com', region: 'FR', kind: 'Registre d’entreprises', search: 'https://www.societe.com', optout: '', method: 'Courrier RGPD (art. 17 et 21)', diff: 2, note: 'Pas de formulaire de retrait : envoie une demande d’effacement en listant les pages concernées, puis saisis la CNIL sans réponse sous un mois.', checked: '2026-11-26' },
  { id: 'insee', name: 'INSEE — répertoire SIRENE', region: 'FR', kind: 'Registre public', search: 'https://annuaire-entreprises.data.gouv.fr', optout: 'https://www.insee.fr/fr/information/7456564', method: 'Démarche en ligne (FranceConnect)', diff: 2, note: 'Entrepreneur individuel ou micro-entrepreneur : oppose-toi à la diffusion de tes données, notamment si ton adresse personnelle sert d’adresse professionnelle. Pièces justificatives demandées.', checked: '2026-11-26' },
  { id: 'bloctel', name: 'Démarchage téléphonique (fin de Bloctel)', region: 'FR', kind: 'Démarchage', search: 'https://signal.conso.gouv.fr', optout: 'https://signal.conso.gouv.fr', method: 'Signalement', diff: 1, note: 'Bloctel a pris fin le 11 août 2026 : le démarchage téléphonique exige désormais ton accord préalable. Signale les appels non sollicités sur SignalConso et demande à l’entreprise d’où vient ton numéro.', checked: '2026-11-26', info: true },
  ],

  /* Services courants pour l’ajout rapide de comptes : [nom, catégorie, données détenues]. */
  comptes: [
  ['Ameli', 'sante', ['identite', 'adresse', 'naissance', 'sante']],
  ['Doctolib', 'sante', ['identite', 'telephone', 'naissance', 'sante']],
  ['impots.gouv.fr', 'administration', ['identite', 'adresse', 'naissance', 'bancaire']],
  ['FranceConnect', 'administration', ['identite', 'email', 'naissance']],
  ['Leboncoin', 'ecommerce', ['identite', 'telephone', 'adresse', 'messages']],
  ['Vinted', 'ecommerce', ['identite', 'adresse', 'bancaire', 'photos', 'messages']],
  ],

  /* Domaines reconnus lors de l’import depuis un gestionnaire de mots de passe → service ci-dessus. */
  domaines: {
    'ameli.fr': 'Ameli', 'doctolib.fr': 'Doctolib', 'impots.gouv.fr': 'impots.gouv.fr', 'franceconnect.gouv.fr': 'FranceConnect',
    'leboncoin.fr': 'Leboncoin', 'vinted.fr': 'Vinted',
  },

  /* Outils de recherche nationaux, ajoutés à ceux de chaque type d’identifiant. */
  outils: {
    nom: [['Annuaire des entreprises (État)', 'https://annuaire-entreprises.data.gouv.fr'], ['Pappers', 'https://www.pappers.fr']],
    adresse: [['Géoportail', 'https://www.geoportail.gouv.fr']],
    entreprise: [['Annuaire des entreprises (État)', 'https://annuaire-entreprises.data.gouv.fr'], ['Pappers', 'https://www.pappers.fr'], ['Societe.com', 'https://www.societe.com']],
  },

  /* Services nationaux ajoutés à l’écran « Ce que ton numéro révèle ». */
  numero: [
    { id: 'wero', name: 'Wero (paiement entre particuliers)', shows: 'Si ton numéro y est inscrit, ton nom s’affiche en partie à la personne qui veut t’envoyer de l’argent.', hide: 'Si tu ne t’en sers pas, désactive Wero ou retires-en ton numéro dans l’application de ta banque.', url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F39900', link: 'Fiche Service-Public', checked: '2026-12-14' },
  ],

  /* Assistant de suppression : services du pays (liens contrôlés). */
  suppression: {
    'Ameli': { url: 'https://www.ameli.fr/', noDelete: true, steps: 'Compte lié à ton assurance maladie : il ne peut pas être supprimé. Protège-le plutôt avec un mot de passe unique.', checked: '2026-11-27' },
    'impots.gouv.fr': { url: 'https://www.impots.gouv.fr/', noDelete: true, steps: 'Espace fiscal obligatoire : il ne peut pas être supprimé. Protège-le avec un mot de passe unique et vérifie tes coordonnées.', checked: '2026-11-27' },
    'FranceConnect': { url: 'https://franceconnect.gouv.fr/', noDelete: true, steps: 'FranceConnect n’est pas un compte à part : il passe par ton compte impots.gouv.fr, ameli, La Poste… Protège ces comptes-là.', checked: '2026-11-27' },
  },

  /* Démarches propres au pays (dernier groupe de la checklist). */
  checklist: [
    {
      id: 'france', title: 'Vie réelle et démarches (France)', items: [
        { id: 'f1', prio: 3, t: 'Demander la liste rouge à ton opérateur (fixe et mobile)', w: 'Ton nom, ton numéro et ton adresse sortent des annuaires.' },
        { id: 'f2', prio: 2, t: 'Signaler les appels de démarchage non sollicités', w: 'Depuis le 11 août 2026, le démarchage téléphonique sans ton accord préalable est interdit (Bloctel a pris fin).', l: 'https://signal.conso.gouv.fr' },
        { id: 'f3', prio: 2, t: 'Entreprise individuelle : demander la diffusion partielle SIRENE', w: 'Cherche « statut de diffusion » sur le site de l’INSEE.', l: 'https://www.insee.fr' },
        { id: 'f4', prio: 2, t: 'Utiliser une adresse de domiciliation pour ton activité', w: 'Évite d’exposer ton domicile dans les registres publics.' },
        { id: 'f5', prio: 2, t: 'T’opposer à la cession de tes données par ta banque, ton opérateur et tes fournisseurs', w: 'Utilise le modèle « Opposition (art. 21) » dans Demandes RGPD.' },
        { id: 'f6', prio: 1, t: 'Coller un autocollant Stop Pub et refuser la prospection postale' },
        { id: 'f7', prio: 1, t: 'Masquer ton adresse, ta plaque et ton visage d’enfant sur les photos publiées' },
        { id: 'f8', prio: 1, t: 'En cas de danger (harcèlement, violences) : se faire accompagner', w: '3919 (violences faites aux femmes), 17 en urgence, 3018 (cyberharcèlement des jeunes). Des démarches d’adresse protégée existent.' },
      ],
    },
  ],
};
