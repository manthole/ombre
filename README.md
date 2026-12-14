# Ombre

**Console personnelle de confidentialité, 100 % locale.**

Ombre t’aide à voir ce qu’on peut trouver sur toi en ligne, à savoir qui a accès à quoi dans ta vie numérique, et à réduire ton exposition : recherches prêtes à lancer, courtiers en données, demandes RGPD, checklist de réglages.

Pas de serveur, pas de compte, pas de traceur. Tout reste dans ton navigateur, chiffré si tu le souhaites.

![Aperçu d’Ombre en mode démo : tableau de bord, carte des accès, personnes, alias, recherches, courtiers](docs/apercu.png)

**Essayer sans rien saisir :** sur l’écran d’accueil, choisis « Essayer avec des données fictives », ou ajoute `?demo` à l’adresse (pratique pour un lien depuis un site). La démo montre un profil entièrement inventé ; rien n’est enregistré.

<details><summary>Plus de captures</summary>

| Tableau de bord | Carte des accès |
|---|---|
| ![Tableau de bord](docs/captures/tableau-de-bord.png) | ![Carte des accès](docs/captures/carte.png) |
| **Qui a accès à moi** | **Alias et spam** |
| ![Qui a accès à moi](docs/captures/personnes.png) | ![Alias et spam](docs/captures/alias.png) |

![Sur téléphone](docs/captures/telephone.png)

</details>

## Télécharger et lancer

1. Télécharge la dernière version depuis la page **Releases** du dépôt, ou avec le bouton **Code › Download ZIP**.
2. Décompresse le dossier.
3. Double-clique sur `index.html`. L’application s’ouvre dans ton navigateur. Rien à installer.

Tes données sont rangées dans ce navigateur, pour ce fichier précis. Pour passer à une nouvelle version, remplace les fichiers dans le même dossier. Avant de déplacer le dossier ou de changer de navigateur, fais **Réglages › Sauvegardes › Exporter (chiffré)**, puis **Importer** à l’arrivée.

### Vérifier ton téléchargement

Chaque version publiée est accompagnée de son empreinte SHA-256 (fichier `.sha256` et texte de la version). Calcule celle de ton fichier et compare : si un seul caractère diffère, ne l’ouvre pas.

- **Mac et Linux** : `shasum -a 256 ombre-v1.0.0.zip`
- **Windows (PowerShell)** : `Get-FileHash ombre-v1.0.0.zip -Algorithm SHA256`

L’empreinte publiée à côté du fichier protège d’un téléchargement abîmé ou modifié en route. Pour te protéger aussi d’un compte GitHub piraté, compare-la avec celle affichée sur un autre site de confiance (par exemple le site de la personne qui publie Ombre).

## Navigateurs

Ombre est conçue pour tous les navigateurs actuels : **Firefox, Chrome, Edge, Safari, Brave, Opera, Samsung Internet, DuckDuckGo et Tor Browser**, sur ordinateur comme sur téléphone. Le tableau ci-dessous indique ce qui a déjà été vérifié. Il faut une version d’environ 2021 ou plus récente (Chrome et Edge 84, Firefox 75, Safari 14.1 sur Mac et iPhone). Un navigateur plus ancien affiche un message qui explique quoi faire, au lieu d’une page blanche.

| Navigateur | Version testée | Résultat |
|---|---|---|
| Firefox | 154 | Parcours complet (24 vérifications, avec de vrais fichiers Word, PDF, photo et archive) et 52 tests réussis |
| Tor Browser (base Firefox ESR) | 128 | Parcours complet (24 vérifications) et 52 tests réussis |
| Chrome | 158 | Parcours automatique (22 vérifications, dont deux onglets, téléphone 375 px et version installable) et 61 tests réussis |
| Edge | 155 | Parcours automatique (19 vérifications) et 52 tests réussis |
| Safari (Mac, iPhone) | — | Pas encore testé dans Safari lui-même ; son moteur (WebKit) réussit le parcours automatique et les tests sur GitHub |

À chaque envoi sur GitHub, le parcours automatique et les tests sont relancés dans les moteurs de Chrome et Edge (Chromium), de Firefox et de Safari (WebKit), sous Linux.

Dans Tor Browser, le niveau de sécurité « Le plus sûr » désactive JavaScript : Ombre ne peut alors pas fonctionner.

Les archives et les documents Word, Excel, PowerPoint et LibreOffice demandent un navigateur un peu plus récent (Firefox 113, Safari 16.4, Chrome et Edge 80) ; sinon Ombre le dit, et les PDF restent pris en charge.

## Sur téléphone (version installable)

Ouvrir un fichier HTML sur un téléphone est compliqué. Ombre peut donc aussi être publiée comme un simple site, puis installée comme une application :

1. Sur GitHub, dans le dépôt : **Settings › Pages**, source **Deploy from a branch**, branche `main`, dossier `/ (root)`.
2. Ouvre l’adresse indiquée (`https://<compte>.github.io/<dépôt>/`) sur ton téléphone.
3. **iPhone (Safari)** : Partager › Sur l’écran d’accueil. **Android (Chrome)** : menu ⋮ › Installer l’application.

Ombre fonctionne alors aussi hors ligne. Les données restent sur le téléphone, séparées de celles de ton ordinateur : pour les transférer, exporte une sauvegarde chiffrée et importe-la de l’autre côté.

Une version en ligne demande de faire confiance à la personne qui contrôle le site, car elle pourrait modifier le code. Si tu publies Ombre, protège ton compte GitHub par la double authentification ; si tu utilises la version de quelqu’un d’autre, préfère le téléchargement.

## Ce que fait chaque écran

| Écran | À quoi il sert |
|---|---|
| Tableau de bord | Parcours guidé en 8 étapes, indice d’exposition sur 100 avec les actions qui le feront le plus baisser, courbe de l’indice dans le temps, « Depuis ta dernière visite » (échéances arrivées, évolution de l’indice), prochaines actions, rappels à exporter dans ton agenda (.ics) |
| Carte des accès | Graphe interactif : toi au centre, tes identifiants, comptes, appareils, les personnes qui y ont accès, les fuites et les sites qui t’exposent ; à la souris ou au doigt (pincer pour zoomer), et aussi sous forme de liste |
| Mon identité | Ton profil et tous tes identifiants (noms, e-mails, numéros, pseudos, adresses, photos) |
| Recherche | Pour chaque identifiant, des requêtes prêtes à lancer sur Google, Bing, DuckDuckGo ou Yandex, avec le suivi de ce que tu trouves |
| Mon numéro | Ce que ton numéro de téléphone permet de relier (comptes, adresses e-mail, fuites), puis une vérification guidée service par service : ce que voit quelqu’un qui a ton numéro sur WhatsApp, Telegram, Facebook…, et le réglage pour le cacher |
| Courtiers | 31 annuaires, sites de recherche de personnes, registres et services de reconnaissance faciale, avec les liens de retrait et un rappel pour revérifier ; vérification à la chaîne, un site après l’autre, réponse au clavier |
| Fuites | Suivi des fuites de données, liste publique des fuites connues (Have I Been Pwned) comparée à tes comptes sur ton appareil, et test de mot de passe (seuls 5 caractères de son empreinte sont envoyés) |
| Nettoyer une photo | Ce qu’une photo révèle (position GPS, date, appareil, numéro de série, auteur) et une copie propre, vérifiée, sans aucune métadonnée |
| Nettoyer un document | Word, Excel, PowerPoint, LibreOffice et PDF : auteur, entreprise, chemins de ton ordinateur, auteurs des commentaires et des modifications, photos géolocalisées ; copie propre vérifiée |
| Nettoyer un lien | Retire les traceurs (utm, fbclid, gclid…) et déballe les redirections de Google, Facebook, Outlook… sans rien ouvrir |
| Analyser un e-mail | Pixels espions, liens pisteurs, vrai serveur d’envoi, contrôles SPF, DKIM et DMARC, signes d’hameçonnage ; remplit le journal du spam |
| Qui a accès à moi | Les personnes qui voient ta position, connaissent tes codes, partagent tes comptes : ajout rapide et matrice des accès à cocher |
| Comptes | Tes comptes en ligne, importés depuis ton gestionnaire de mots de passe ou cochés dans une liste : mots de passe réutilisés, double authentification, niveau de risque ; assistant de suppression (page de suppression des services courants, sinon courrier d’effacement) |
| Alias et spam | Une adresse par service : quand du spam arrive, Ombre désigne le service qui l’a vendue ou perdue et prépare le courrier « d’où tenez-vous mes données ? », qui ne cite que l’alias |
| Appareils | Ajout rapide, verrouillage, chiffrement, mises à jour, partage de position, qui y a accès |
| Mes archives | Lit l’archive de Facebook, Instagram, Google ou Apple : sessions et appareils connectés, applications reliées, entreprises qui transmettent tes données, annonceurs qui ont ta liste, centres d’intérêt, historique des positions ; prépare les demandes RGPD |
| Plan d’urgence | Téléphone volé, compte piraté, arnaque bancaire, carte SIM détournée, usurpation d’identité, harcèlement : les étapes dans l’ordre, avec tes propres comptes, les numéros officiels et une fiche à imprimer |
| Demandes RGPD | Courriers d’accès, d’effacement, d’opposition, de rectification, de déréférencement, d’origine des données, relances et plainte auprès de l’autorité (CNIL en France), avec échéances |
| Checklist | 79 réglages concrets (Google, Apple, Android, réseaux sociaux, navigation, démarches en France) |
| Journal de preuves | Incidents datés avec captures et empreinte SHA-256 du fichier d’origine, chiffrés, absents du reste d’Ombre ; dossier imprimable pour une association, un avocat ou une plainte |
| Mon navigateur | Ce que n’importe quel site peut lire sur toi (empreinte), calculé sur ton appareil |
| Journal, Rapport | Historique des démarches et synthèse imprimable en PDF |
| Réglages | Mot de passe maître, verrouillage automatique, sauvegardes chiffrées, thème, sortie rapide et mode discret |

**Partout :** Ctrl K (⌘ K sur Mac) cherche un écran, une donnée ou une action. Après une suppression, « Annuler » (ou Ctrl Z) la rattrape pendant quelques secondes.

Ombre s’ouvre en thème sombre. Le bouton soleil / lune passe en clair ; **Réglages › Thème** permet aussi de suivre le réglage du système.

**Accessibilité :** tout s’utilise au clavier (lien « Aller au contenu », fenêtres qui gardent le focus), chaque bouton a un nom lisible par les lecteurs d’écran, la carte existe aussi en liste, les contrastes respectent le niveau AA, et les animations s’arrêtent si ton système demande de réduire les mouvements.

## Confidentialité

- **Stockage local.** Les données sont enregistrées dans le stockage du navigateur, jamais ailleurs.
- **Chiffrement.** Avec un mot de passe maître, elles sont chiffrées en AES-256-GCM, avec une clé dérivée par PBKDF2-SHA256 (600 000 itérations, recommandation OWASP). Un indicateur refuse les mots de passe trop faciles à deviner. Mot de passe oublié = données perdues : exporte régulièrement une sauvegarde chiffrée.
- **Aucune connexion.** Une politique de sécurité (CSP) interdit à la page de contacter le moindre serveur, sauf `api.pwnedpasswords.com` quand tu lances toi-même le test de mot de passe (seuls les 5 premiers caractères de l’empreinte SHA-1 sont envoyés, k-anonymat), et `haveibeenpwned.com` quand tu télécharges la liste publique des fuites connues : rien n’est envoyé, la liste entière est téléchargée puis comparée à tes comptes sur ton appareil. Elle est gardée hors du coffre, car elle ne dit rien de toi.
- **Liens externes** ouverts sans transmettre l’adresse d’origine.
- **Sortie rapide.** Le bouton de sortie, ou la touche Échap trois fois de suite, enregistre, verrouille Ombre et ouvre aussitôt un site neutre (réglable). Le bouton Retour du navigateur peut ramener à Ombre : ferme l’onglet dès que possible.
- **Mode discret.** Nom d’onglet et icône neutres (« Notes » par défaut), y compris sur l’écran de verrouillage.
- **Photos, documents, e-mails, liens et archives.** Ils sont lus sur ton appareil, jamais envoyés. Seuls le résumé d’une archive et le journal de preuves sont gardés, dans ton coffre.
- **E-mails.** Le contenu d’un message n’est jamais affiché ni chargé : l’analyse ne prévient pas l’expéditeur.
- **Journal de preuves.** Ses incidents n’apparaissent ni dans le journal d’activité, ni sur le tableau de bord, ni dans le rapport, et il peut être masqué dans le menu. Le dossier exporté est un fichier lisible : garde-le en lieu sûr.
- **Version installable.** Son service worker ne garde qu’une copie des fichiers d’Ombre pour fonctionner hors ligne ; il ne voit pas tes données et n’intervient pas sur les autres sites.
- **Import depuis un gestionnaire de mots de passe.** Le fichier CSV est lu sur ton appareil. Ombre garde le nom des sites et les identifiants ; les mots de passe servent seulement à repérer ceux qui sont réutilisés, puis sont oubliés. Supprime le fichier exporté après l’import.
- **Fichiers piégés.** Les lecteurs (e-mails, PDF, Office, LibreOffice, archives ZIP) lisent chaque fichier en une seule passe et s’arrêtent à des limites de taille : un fichier conçu pour bloquer l’onglet ou remplir la mémoire (« bombe » ZIP, balises jamais fermées) est refusé ou lu en partie, sans jamais laisser une valeur personnelle dans la copie nettoyée. Des tests chronomètrent ces cas.
- **Ce dépôt ne contient aucune donnée personnelle.** Ne publie jamais une sauvegarde exportée (`.json`) : le fichier `.gitignore` les exclut par précaution.

## Limites

- Devenir totalement invisible est impossible : ta banque, ton opérateur, l’administration et les données déjà fuitées existent. Ombre sert à réduire ce qui est accessible facilement.
- Ombre ne fouille pas internet à ta place : elle prépare les recherches et les courriers, tu les lances. Une recherche automatique demanderait un serveur qui recevrait tes informations.
- Ombre ne retrouve pas une personne à partir d’un numéro ou d’une adresse. L’écran « Mon numéro » sert à vérifier les tiens : une recherche automatique servirait aussi bien à un harceleur.
- Le plan d’urgence ne remplace ni la police, ni ta banque, ni un avocat. Les numéros et démarches viennent des fiches officielles, avec la date de leur lecture dans `js/pays/fr.js`.
- Les liens de retrait des courtiers changent souvent. Chaque fiche accepte une note, et tu peux ajouter tes propres sites. Sur GitHub, un contrôle automatique vérifie les liens d’Ombre une fois par mois (voir [Tests](#tests)).
- L’indice d’exposition est une estimation fondée sur ce que tu renseignes, pas une mesure exacte.
- **Archives :** Facebook, Instagram, Google et Apple changent leurs formats sans prévenir. Ombre repose sur des indices (noms de fichiers et de champs) et a été testé sur des archives construites d’après leurs formats connus, pas encore sur de vraies archives. Si une rubrique manque, ouvre une issue en décrivant les noms de fichiers (sans données personnelles).
- **Documents :** les anciens formats (.doc, .xls, .ppt) ne sont pas pris en charge. Pour un PDF dont les informations sont compressées, le nettoyage peut être incomplet, et Ombre le signale.
- **Fuites connues :** la liste ne contient que les fuites publiées par Have I Been Pwned (licence CC BY 4.0). Un compte reconnu par le nom du site n’est pas forcément concerné : vérifie, puis note-le.
- **Suppression de comptes :** les pages des services changent ; chaque lien affiche la date de son dernier contrôle, et le contrôle mensuel signale ceux qui ne marchent plus.
- **Plusieurs onglets :** Ombre peut être ouverte dans plusieurs onglets du même navigateur. Chacun reprend les changements des autres et n’écrit que s’il a lui-même modifié quelque chose. Si le mot de passe change ou si tout est effacé dans un onglet, les autres se verrouillent ou se vident.
- **Journal de preuves :** les images sont gardées allégées, dans la limite du stockage du navigateur (environ 5 Mo) ; garde toujours les originaux.

## Avertissement

Ombre fournit des informations générales, notamment sur le RGPD et le droit français. Elles ne remplacent pas l’avis d’un juriste. Le logiciel est fourni « tel quel », sans garantie (voir la licence).

Le journal de preuves et son dossier ne remplacent pas un constat de commissaire de justice ni l’avis d’un avocat.

Ombre est conçue pour vérifier ce qu’on trouve **sur toi**. Ne t’en sers pas pour surveiller ou retrouver quelqu’un : le harcèlement et certaines collectes de données sur autrui sont punis par la loi.

**En cas de surveillance par un proche (France) :** 3919 (violences conjugales, gratuit et anonyme), 17 en cas de danger immédiat, 3018 pour le cyberharcèlement.

## Structure du code

Aucune dépendance, aucune étape de compilation : du HTML, du CSS et du JavaScript classiques, qui fonctionnent en ouvrant le fichier directement.

| Fichier | Rôle |
|---|---|
| `index.html` | Page unique, politique de sécurité (CSP) |
| `js/pays/fr.js` | **Tout ce qui est propre à la France** : autorité de protection des données, numéros d’aide, annuaires et registres, services courants, démarches, sites utilisés dans les recherches |
| `css/style.css` | Styles, thèmes clair et sombre (variables CSS), impression |
| `js/theme-boot.js` | Applique le thème avant l’affichage |
| `js/catalog.js` | Les données communes : requêtes, courtiers européens et mondiaux, checklist, modèles de courriers |
| `js/store.js` | Stockage, chiffrement, sauvegardes |
| `js/ui.js` | Composants d’interface, formulaires |
| `js/analysis.js` | Indice d’exposition, parcours guidé, actions les plus utiles, tâches, rappels, données du graphe |
| `js/graph.js` | Graphe à forces (SVG) |
| `js/fingerprint.js` | Empreinte du navigateur |
| `js/views.js` | Les écrans principaux, la courbe de l’indice |
| `js/photos.js` | Lecture des métadonnées (EXIF, XMP, PNG, WebP) et copie nettoyée |
| `js/alias.js` | Carnet d’alias et journal du spam |
| `js/urgence.js` | Plan d’urgence et fiche à imprimer (situations dans `CATALOG.urgences`, numéros et démarches du pays dans `PAYS.urgence`) |
| `js/phone.js` | Ce que ton numéro révèle (les services sont dans `CATALOG.phoneChecks`, `js/catalog.js`) |
| `js/demo.js` | Profil fictif du mode démo |
| `js/links.js` | Nettoyeur de liens |
| `js/mail.js` | Analyseur d’e-mails (MIME, en-têtes, pistage, hameçonnage) |
| `js/zip.js` | Lecture et écriture de fichiers ZIP, sans dépendance |
| `js/docs.js` | Nettoyeur de documents (Office, LibreOffice, PDF) |
| `js/archives.js` | Import des archives Facebook, Instagram, Google et Apple |
| `js/evidence.js` | Journal de preuves et dossier exportable |
| `js/hibp.js` | Liste publique des fuites connues, comparée à tes comptes |
| `js/assist.js` | Vérification des courtiers à la chaîne, assistant de suppression de comptes |
| `js/palette.js` | Recherche globale (Ctrl K) |
| `js/compat.js` | Message aux navigateurs trop anciens (écrit en JavaScript ancien) |
| `js/importers.js` | Import depuis un gestionnaire de mots de passe, ajouts rapides d’appareils et de personnes |
| `js/app.js` | Navigation, accueil, verrouillage, actions |
| `js/pwa.js`, `sw.js`, `manifest.webmanifest`, `icons/` | Version installable et hors ligne (seulement quand Ombre est servie par un site) |
| `tests/` | Tests automatiques |
| `docs/` | Captures d’écran et aperçu animé, faits en mode démo |

## Tests

- `node tests/run.js` lance les tests avec Node 18 ou plus récent (aucune installation).
- Ou ouvre `tests/index.html` dans un navigateur : le stockage y est simulé, tes données ne sont pas touchées.
- Sur GitHub, les tests se lancent tout seuls à chaque envoi et à chaque proposition de modification (`.github/workflows/tests.yml`).
- **Dans de vrais navigateurs :** `tests/navigateurs.js` ouvre Ombre avec Playwright dans les moteurs de Chrome et Edge, de Firefox et de Safari, lance la page de tests, puis parcourt l’application comme une personne (coffre chiffré, tous les écrans, recherche globale, « Annuler », photo, document, lien, e-mail, démo, téléphone 375 px, version installable, aucune erreur ni blocage par la CSP). Sur GitHub : `.github/workflows/navigateurs.yml`. Sur ton ordinateur (Playwright n’est pas ajouté au projet) :
  ```bash
  npm install --no-save playwright@1.62.1
  npx playwright install chromium firefox webkit
  node tests/navigateurs.js
  ```
- **Liens :** `node tests/liens.js` ouvre une fois chaque lien de retrait, de suppression de compte, d’outil et de l’autorité du pays, sans cookie ni donnée personnelle, et les classe : cassés (page absente, site disparu, renvoi vers la page d’accueil), à vérifier à la main (le site bloque les robots ou ne répond pas), bons. Sur GitHub, `.github/workflows/liens.yml` le lance le 1er de chaque mois : s’il trouve un lien cassé, il ouvre le ticket « Liens à vérifier » avec le fichier et la ligne à corriger, et le referme quand plus aucun lien n’est cassé. Le rapport complet est dans le résumé du contrôle (onglet Actions). GitHub suspend les contrôles programmés d’un dépôt resté 60 jours sans activité : relance-le alors depuis l’onglet Actions.
  - Lancé depuis ton ordinateur, ces sites voient ton adresse IP, comme si tu les ouvrais dans ton navigateur.
  - `node tests/liens.js --essai` vérifie le script sur un faux serveur local, sans ouvrir aucun site (il tourne avec les autres tests sur GitHub).

## Adapter Ombre à un autre pays

Copie `js/pays/fr.js` (par exemple en `js/pays/be.js`), adapte-le, puis remplace la ligne correspondante dans `index.html`, `tests/index.html` et `sw.js`. L’interface reste en français ; pour une autre langue, il faut aussi traduire les textes des écrans.

## Contribuer

Les forks et les propositions sont les bienvenus : mise à jour d’un lien de retrait, nouveau courtier, nouveau réglage, adaptation à un autre pays. Lis [CONTRIBUTING.md](CONTRIBUTING.md) avant de proposer une modification. Pour signaler une faille de sécurité, suis [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE) : tu peux utiliser, modifier et redistribuer Ombre, à condition de conserver la mention de licence.
