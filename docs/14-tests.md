# 14. Tests

Résultats obtenus les 26 et 27/12/2026 avec Node.js 22 et PostgreSQL 16.

| Niveau | Outil | Résultat |
|---|---|---|
| API et règles métier | Vitest, Supertest, vrai PostgreSQL | **56 tests réussis sur 56** |
| Parcours complet en 10 étapes | Playwright, base vierge | **Réussi**, sans erreur technique |
| Couche réseau Android | Compilateur Kotlin, exécution contre l'API réelle | **29 vérifications réussies sur 29** |
| Application Android | GitHub Actions, émulateur Android 13 relié à l'API réelle | **Réussi** : connexion, déclaration, demande de collecte, 19 captures, aucun plantage |
| Affichage web | 1360 px et 390 px | Aucun débordement horizontal sur les pages contrôlées |

## Instabilité connue de l'émulateur

L'émulateur de GitHub Actions s'arrête parfois tout seul, le plus souvent après le défilement de l'accueil. Lors de l'essai de diagnostic (Android 11, 13 et deux variantes d'Android 14), trois émulateurs sur quatre ont terminé le parcours. Dans le journal du quatrième, aucun plantage de l'application n'apparaît. La cause exacte n'est pas établie. L'essai recommence donc une fois si l'émulateur a disparu, mais jamais si l'application a échoué.

## Non exécuté

- **Essai sur un vrai téléphone**, en particulier l'appareil photo et la galerie, qui ne font pas partie de l'essai automatique.
- **Envoi réel d'un e-mail.** L'image Docker est construite et déployée sur Render.

## Couverture demandée par le cahier des charges

| Thème | Cas vérifiés |
|---|---|
| Authentification | Inscription, connexion, identifiants invalides, accès non autorisé, déconnexion, désactivation immédiate, code de récupération |
| Déclarations | Création, quantités invalides, champs manquants, modification, annulation, isolement entre utilisateurs, photo falsifiée |
| Collecte | Création, affectation, statuts, confirmation, doublon, cinq confirmations simultanées |
| Compostage | Création, apports, dépassement, suivi, ordre des étapes, clôture, rendement |
| Distribution | Enregistrement, dépassement, stock restant, distributions simultanées, protection par la base |
| Tableau de bord | Cinq quantités distinctes, filtres de dates, type, statut, centre et catégorie, données confirmées uniquement |
| Mascotte | Étapes fondées sur les quantités confirmées, série de jours, objectif, badges, accès réservé |
| Rapports | Neuf rapports en trois formats, neutralisation des formules CSV |

## Relancer les tests

```bash
cd backend && npm test          # base "composte_test" requise
cd android && ./gradlew testDebugUnitTest
```

Parcours complet, sur une base **vierge** :

```bash
createdb composte_e2e
cd backend && npm run build
export DATABASE_URL=postgres://composte:composte@localhost:5432/composte_e2e ADMIN_PASSWORD=Admin12345
npm run admin -- "Admin Test" admin@test.tn "+216 70 000 000"
PORT=4100 npm start &
cd ../e2e && npm install && npx playwright install chromium && npm test
```
