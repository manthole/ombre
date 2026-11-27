# Sécurité

## Signaler une faille

N’ouvre pas d’issue publique. Utilise le bouton **Report a vulnerability** de l’onglet **Security** du dépôt : le signalement reste privé jusqu’à sa correction.

Décris le problème, comment le reproduire, et le navigateur utilisé.

## Ce qui compte comme une faille

- Une donnée qui peut quitter l’appareil sans action explicite de l’utilisateur.
- Un contournement de la politique de sécurité (CSP) de `index.html`.
- Une faiblesse du chiffrement du coffre (dérivation de clé, chiffrement, sauvegardes chiffrées).
- Une injection de code (XSS) à partir de données saisies ou d’une sauvegarde importée.
