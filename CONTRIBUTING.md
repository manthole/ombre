# Contribuer à Ombre

Merci de vouloir améliorer Ombre. Quelques principes gardent l’application fiable pour tout le monde.

## Principes

1. **Rien ne quitte l’appareil.** Pas de nouvelle requête réseau, pas de CDN, pas de police externe, pas de statistiques de visite. La politique de sécurité (CSP) de `index.html` reste aussi stricte, et le service worker (`sw.js`) ne met en cache que les fichiers d’Ombre.
2. **Aucune dépendance, aucune compilation.** Scripts classiques (pas de modules), pour que l’application s’ouvre par un double-clic sur `index.html`.
3. **Lisible en clair comme en sombre.** Les couleurs passent par les variables CSS définies dans `:root` ; pas de couleur écrite en dur dans les composants.
4. **Interface en français**, en langage simple, tutoiement.
5. **Aucune donnée personnelle** dans le code, les captures ou les exemples : utilise des noms fictifs (Camille Martin, camille@exemple.fr).
6. **Compatible.** Ombre doit fonctionner dans Chrome et Edge 84, Firefox 75 et Safari 14.1 (Mac et iPhone) ou plus récents. N’utilise pas de fonction plus récente sans solution de repli (par exemple `:has()` en CSS). `js/compat.js` reste écrit en JavaScript ancien (ES5) : c’est lui qui affiche le message aux navigateurs trop anciens.
7. **Accessible.** Tout s’utilise au clavier, chaque bouton ou champ a un nom lisible (texte, `aria-label` ou `<label>`), les niveaux de titres se suivent sans saut, et le texte garde un contraste d’au moins 4,5:1.

## Contributions les plus utiles

- **Mettre à jour un lien de retrait** dans `js/pays/fr.js` (annuaires français) ou `js/catalog.js` (courtiers européens et mondiaux), et mets la date du jour dans le champ `checked` (format `AAAA-MM-JJ`) : elle s’affiche sous « Lien contrôlé le … ».
- **Ajouter un courtier ou un annuaire**, avec les champs `id`, `name`, `region` (`FR`, `EU`, `Monde`, `US`), `kind`, `search`, `optout`, `method`, `diff` (1 à 3), `note` et `checked`. Ne change jamais l’`id` d’un courtier existant : il relie les données déjà saisies.
- **Compléter la checklist** dans `CATALOG.checklist` (ou le groupe du pays dans `js/pays/fr.js`). Ne change pas l’`id` d’un élément existant.
- **Améliorer la lecture des archives** (`js/archives.js`) : si ton archive Facebook, Instagram, Google ou Apple n’est pas bien reconnue, décris les noms de fichiers et de champs concernés, jamais leur contenu.
- **Ajouter un traceur de liens** (`js/links.js`) : paramètre et exemple de lien, avec un test.
- **Corriger le plan d’urgence** : étapes générales dans `CATALOG.urgences` (`js/catalog.js`), numéros et démarches nationales dans `urgence` (`js/pays/fr.js`). Cite toujours la fiche officielle qui confirme un numéro ou un délai. Une situation marquée `discret` ne doit apparaître ni sur la fiche imprimée, ni ailleurs dans Ombre.
- **Mettre à jour un réglage de « Mon numéro »** dans `CATALOG.phoneChecks` (`js/catalog.js`) ou `numero` (`js/pays/fr.js`) : ce que le service montre, le réglage qui le cache avec les mots exacts de l’application, l’aide officielle et la date du jour dans `checked`. Ombre n’accepte pas de fonction qui cherche à qui appartient un numéro.
- **Mettre à jour une page de suppression de compte** dans `DELETION` (`js/assist.js`) ou `suppression` (`js/pays/fr.js`) : lien `https`, étapes en une ou deux phrases, et la date du jour dans `checked`.
- **Adapter Ombre à un autre pays** : copie `js/pays/fr.js`, adapte l’autorité, les numéros d’aide, les annuaires, les services et les sites des recherches, puis change la ligne du script dans `index.html`, `tests/index.html` et `sw.js`. Dans `sites`, tu peux changer librement les sites de chaque recherche, mais n’ajoute ni ne retire de recherche dans une version déjà utilisée : l’avancement est enregistré par position.

## Avant de proposer une modification

- Lance `node tests/run.js` (ou ouvre `tests/index.html`) : tous les tests doivent passer. Ajoute un test si tu corriges un bug.
- Si tu touches à un lecteur de fichiers (e-mails, documents, archives, ZIP), garde des lectures en une seule passe : pas d’expression régulière du type `[\s\S]*?` ou `[^>]*` sur un fichier entier, et des limites de taille. Ajoute le cas piégé aux tests « Robustesse », qui chronomètrent la lecture.
- Les tests dans les navigateurs (`tests/navigateurs.js`, avec Playwright) tournent sur GitHub à chaque envoi ; tu peux aussi les lancer chez toi (voir le README).
- Si tu ajoutes ou changes un lien, lance `node tests/liens.js` : ton lien doit sortir « bon », ou « à vérifier à la main » si le site bloque les robots (ouvre-le alors dans ton navigateur), jamais « cassé ». Sinon, le contrôle mensuel ouvrira un ticket.
- Ouvre `index.html` directement (sans serveur) dans au moins deux navigateurs de moteurs différents (par exemple Firefox et Chrome, et Safari si tu as un Mac), en thème clair et en thème sombre, et vérifie que la console n’affiche aucune erreur. Ouvre aussi `tests/index.html` dans chacun.
- Vérifie l’affichage sur une largeur de téléphone (375 px).
- Si tu modifies un fichier CSS ou JS, augmente le numéro `?v=` dans `index.html` **et** `VERSION` dans `sw.js` (les tests vérifient qu’ils sont identiques), pour que navigateurs et téléphones rechargent la nouvelle version.
- Décris ce que tu as changé et comment tu l’as testé.
- Pour une capture d’écran, utilise toujours le mode démo (`index.html?demo`) : jamais de vraies données.

## Publier une version

1. Mets à jour `OMBRE_VERSION` dans `js/store.js`.
2. Crée une étiquette et envoie-la : `git tag v1.0.0` puis `git push --tags`.
3. GitHub relance les tests, fabrique `ombre-v1.0.0.zip` et publie la version avec son empreinte SHA-256 (`.github/workflows/release.yml`).
4. Recopie l’empreinte sur ton site, pour que chacun puisse la vérifier ailleurs que sur GitHub.
