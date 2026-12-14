'use strict';
/* Ombre — mode démo : un profil entièrement fictif, gardé en mémoire et jamais enregistré.
   Adresses e-mail en example.com / example.org (réservées aux exemples), numéro dans la tranche
   réservée à la fiction par l’Arcep (06 39 98 …). Les dates sont calculées à partir d’aujourd’hui. */

function demoState() {
  const ago = n => addDays(todayISO(), -n);
  const at = (n, h = 10) => new Date(Date.now() - n * 86400000 - h * 3600000).toISOString();
  const preset = name => (CATALOG.accountPresets.find(p => p[0] === name) || [name, 'autre', ['identite', 'email']]);
  const s = defaultState();
  s.createdAt = at(70);
  s.profile = { firstName: 'Camille', lastName: 'Martin', email: 'camille.martin@example.com', phone: '06 39 98 12 34', address: '12 rue des Lilas, 69003 Lyon', city: 'Lyon' };

  s.identifiers = [
    { id: 'demo-i1', type: 'nom', value: 'Camille Martin', note: '' },
    { id: 'demo-i2', type: 'email', value: 'camille.martin@example.com', note: 'Adresse principale' },
    { id: 'demo-i3', type: 'email', value: 'cam.pro@example.org', note: 'Adresse professionnelle' },
    { id: 'demo-i4', type: 'telephone', value: '06 39 98 12 34', note: '' },
    { id: 'demo-i5', type: 'pseudo', value: 'cam_martin', note: 'Pseudo des forums et des jeux' },
    { id: 'demo-i6', type: 'adresse', value: '12 rue des Lilas, 69003 Lyon', note: '' },
  ];
  const done = { 'demo-i1': ['found', 'clean', 'clean', 'found', 'clean', 'clean', 'handled'], 'demo-i2': ['clean', 'found', 'clean'], 'demo-i4': ['found', 'clean'], 'demo-i5': ['found'] };
  for (const [id, sts] of Object.entries(done)) sts.forEach((st, i) => { s.searches[`${id}:${i}`] = { status: st, checkedAt: ago(30 - i) }; });

  for (const [id, st] of [['whatsapp', 'visible'], ['telegram', 'hidden'], ['facebook', 'visible'], ['snapchat', 'none'], ['linkedin', 'hidden']]) s.phoneChecks['demo-i4:' + id] = { status: st, checkedAt: ago(15) };

  s.findings = [
    { id: 'demo-f1', title: 'Adresse et téléphone sur un annuaire en ligne', url: 'https://www.example.com/annuaire/camille-martin-lyon', identifierId: 'demo-i1', source: 'courtier', severity: 'high', status: 'open', note: '' },
    { id: 'demo-f2', title: 'Ancien CV en PDF avec mon numéro', url: 'https://example.org/documents/cv-camille-martin.pdf', identifierId: 'demo-i4', source: 'document', severity: 'medium', status: 'requested', note: '', updatedAt: at(12) },
    { id: 'demo-f3', title: 'Profil public sur un vieux forum de jeux', url: 'https://forum.example.net/membres/cam_martin', identifierId: 'demo-i5', source: 'forum', severity: 'low', status: 'removed', note: '', updatedAt: at(25) },
  ];
  s.brokers = {
    pagesblanches: { status: 'found', checkedAt: ago(6) },
    copainsdavant: { status: 'requested', checkedAt: ago(20), requestedAt: ago(20) },
    pappers: { status: 'notfound', checkedAt: ago(30) }, societe: { status: 'notfound', checkedAt: ago(30) }, insee: { status: 'notfound', checkedAt: ago(30) },
    'google-ray': { status: 'requested', checkedAt: ago(40), requestedAt: ago(40) },
    pimeyes: { status: 'removed', checkedAt: ago(95), removedAt: ago(95) },
    spokeo: { status: 'notfound', checkedAt: ago(50) },
  };

  const acc = (id, name, extra) => { const p = preset(name); return Object.assign({ id, name: p[0], category: p[1], data: p[2].slice(), login: 'demo-i2', mfa: 'unknown', pwUnique: 'unknown', action: 'keep', thirdParty: false, url: '', note: '', lastReview: '' }, extra); };
  s.accounts = [
    acc('demo-a1', 'Google', { mfa: 'app', pwUnique: 'yes', lastReview: ago(20) }),
    acc('demo-a2', 'Facebook', { mfa: 'none', pwUnique: 'no', thirdParty: true }),
    acc('demo-a3', 'Instagram', { mfa: 'sms', pwUnique: 'no', login: 'demo-i5' }),
    acc('demo-a4', 'LinkedIn', { mfa: 'none', pwUnique: 'unknown', login: 'demo-i3' }),
    acc('demo-a5', 'Amazon', { mfa: 'app', pwUnique: 'yes' }),
    acc('demo-a6', 'Leboncoin', { mfa: 'none', pwUnique: 'no' }),
    acc('demo-a7', 'Doctolib', { mfa: 'unknown', pwUnique: 'yes' }),
    { id: 'demo-a8', name: 'Ancien forum de jeux', category: 'jeux', data: ['email', 'identite'], login: 'demo-i5', mfa: 'none', pwUnique: 'no', action: 'delete', thirdParty: false, url: 'https://forum.example.net', note: 'Plus utilisé depuis des années', lastReview: '' },
  ];
  s.devices = [
    { id: 'demo-d1', name: 'Mon téléphone', type: 'smartphone', lock: 'bio', encrypted: 'yes', updates: 'yes', location: 'shared', spyCheck: ago(15), note: '' },
    { id: 'demo-d2', name: 'Mon ordinateur', type: 'ordinateur', lock: 'strong', encrypted: 'yes', updates: 'unknown', location: 'off', spyCheck: '', note: '' },
    { id: 'demo-d3', name: 'Tablette familiale', type: 'tablette', lock: 'weak', encrypted: 'unknown', updates: 'no', location: 'me', spyCheck: '', note: 'Partagée avec toute la famille' },
    { id: 'demo-d4', name: 'Enceinte connectée', type: 'enceinte', lock: 'none', encrypted: 'unknown', updates: 'unknown', location: 'off', spyCheck: '', note: '' },
  ];
  s.persons = [
    { id: 'demo-p1', name: 'Alex', relation: 'ex', trust: 'low', access: ['localisation', 'code_tel', 'email_recup'], accounts: ['demo-a2'], devices: ['demo-d3'], status: 'revoke', note: 'Connaissait mon code et voyait ma position' },
    { id: 'demo-p2', name: 'Sam', relation: 'famille', trust: 'high', access: ['localisation', 'cles', 'domicile'], accounts: [], devices: [], status: 'ok', note: '' },
    { id: 'demo-p3', name: 'Jo', relation: 'colocataire', trust: 'neutral', access: ['wifi', 'domicile', 'appareil'], accounts: [], devices: ['demo-d4'], status: 'review', note: '' },
    { id: 'demo-p4', name: 'Mon employeur', relation: 'employeur', trust: 'neutral', access: ['appareil'], accounts: ['demo-a4'], devices: ['demo-d2'], status: 'review', note: 'Ordinateur fourni par le travail' },
  ];
  s.breaches = [
    { id: 'demo-b1', service: 'Boutique Exemple', date: ago(400), identifierId: 'demo-i2', exposed: ['email', 'mdp', 'adresse'], pwChanged: false, mfaOn: false, status: 'open', note: '' },
    { id: 'demo-b2', service: 'Ancien forum de jeux', date: ago(900), identifierId: 'demo-i5', exposed: ['email', 'mdp'], pwChanged: true, mfaOn: false, status: 'resolved', note: '' },
  ];
  s.requests = [
    { id: 'demo-r1', org: 'Annuaire Exemple', kind: 'effacement', contact: 'dpo@example.com', details: '- https://www.example.com/annuaire/camille-martin-lyon', idents: ['demo-i1', 'demo-i2'], sentAt: ago(40), status: 'sent', response: '' },
    { id: 'demo-r2', org: 'Données Exemple SA', kind: 'acces', contact: 'privacy@example.org', details: '', idents: ['demo-i1', 'demo-i2'], sentAt: ago(25), status: 'answered', response: 'Liste reçue : nom, e-mail, centres d’intérêt.' },
    { id: 'demo-r3', org: 'Moteur de recherche', kind: 'dereferencement', contact: '', details: '- https://example.org/documents/cv-camille-martin.pdf', idents: ['demo-i1'], sentAt: '', status: 'draft', response: '' },
  ];
  s.emergency = { banque: 'Au dos de la carte', operateur: '', assurance: '', contact: 'Sam', codes: 'Enveloppe dans le tiroir du bureau' };
  for (const g of CATALOG.checklist) g.items.slice(0, 2).forEach((it, i) => { s.checklist[it.id] = { done: true, at: ago(10 + i) }; });

  s.aliases = [
    { id: 'demo-al1', value: 'boutique-k7@example.com', kind: 'email', givenTo: 'Boutique Exemple', date: ago(200), note: '' },
    { id: 'demo-al2', value: 'concours-zp@example.org', kind: 'email', givenTo: 'Jeu-concours Exemple', date: ago(120), note: 'Inscription à un jeu en ligne' },
    { id: 'demo-al3', value: 'newsletter-c2@example.net', kind: 'email', givenTo: 'Journal Exemple', date: ago(90), note: '' },
  ];
  s.spam = [
    { id: 'demo-sp1', date: ago(9), aliasId: 'demo-al2', sender: 'Promo Exemple SARL', channel: 'email', subject: 'Votre cadeau vous attend', note: '' },
    { id: 'demo-sp2', date: ago(3), aliasId: 'demo-al2', sender: 'Assurances Exemple', channel: 'email', subject: 'Devis personnalisé', note: '' },
  ];
  s.imports = [{
    id: 'demo-im1', source: 'Facebook', date: ago(15), files: 214, used: 9,
    sessions: [{ when: ago(2), ip: '203.0.113.24', device: 'Application Facebook sur iPhone', place: 'Lyon, France' }, { when: ago(40), ip: '198.51.100.77', device: 'Chrome sur Windows', place: 'Marseille, France' }],
    devices: [], apps: [{ name: 'Jeu de quiz Exemple', when: '' }, { name: 'Horoscope Exemple', when: '' }],
    companies: [{ name: 'Boutique Exemple', events: 42 }, { name: 'Voyages Exemple', events: 17 }, { name: 'Banque Exemple', events: 5 }],
    advertisers: ['Assurances Exemple', 'Immobilier Exemple'], interests: ['Randonnée', 'Cuisine', 'Photographie', 'Voyages en famille'], location: null, activity: [],
  }];
  s.evidence = [{
    id: 'demo-ev1', date: ago(5) + 'T21:40', kind: 'message', title: 'Messages répétés après ma demande d’arrêter',
    description: '14 messages entre 21 h 40 et 23 h 10, malgré mon message « arrête de m’écrire » envoyé à 21 h 35.', persons: ['demo-p1'], place: '', witnesses: '', files: [], createdAt: at(5, 1),
  }];
  s.history = [86, 85, 85, 83, 84, 82, 80, 81, 79, 78, 78, 77, 76, 76, 75, 74, 74, 73].map((v, i, a) => ({ d: ago((a.length - i) * 4), v }));
  s.lastBackupAt = ago(45);
  s.lastVisit = new Date(Date.now() - 6 * 86400000).toISOString();
  s.log = [
    { at: at(1), msg: 'Annuaire Exemple : retrait demandé', kind: 'info' },
    { at: at(6), msg: 'PagesBlanches et annuaires (118 712, 118 000…) : présent', kind: 'warn' },
    { at: at(12), msg: 'Demande de déréférencement préparée', kind: 'info' },
    { at: at(25), msg: 'Trouvaille « Profil public sur un vieux forum de jeux » : retiré', kind: 'ok' },
    { at: at(45), msg: 'Sauvegarde chiffrée exportée', kind: 'ok' },
    { at: at(70), msg: 'Coffre créé sur cet appareil', kind: 'ok' },
  ];
  return s;
}
