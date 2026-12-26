# 14. Tests

Résultats obtenus le 26/12/2026 avec Node.js 22 et PostgreSQL 16.

| Niveau | Outil | Résultat |
|---|---|---|
| API et règles métier | Vitest, Supertest, vrai PostgreSQL | **50 tests réussis sur 50** |
| Parcours complet en 10 étapes | Playwright, base vierge | **Réussi**, sans erreur technique |
| Couche réseau Android | Compilateur Kotlin, exécution contre l'API réelle | **29 vérifications réussies sur 29** |
| Écrans Android | Analyse par le compilateur Kotlin avec des signatures Android simplifiées | Aucune erreur |
| Affichage web | 1360 px et 390 px | Aucun débordement horizontal sur les pages contrôlées |

## Non exécuté

- **Compilation de l'APK et essai sur un téléphone.** Les serveurs de Google n'étaient pas accessibles depuis l'environnement de développement. Le workflow GitHub Actions fourni réalise cette compilation.
- **Construction de l'image Docker, déploiement et envoi réel d'un e-mail.**

## Couverture demandée par le cahier des charges

| Thème | Cas vérifiés |
|---|---|
| Authentification | Inscription, connexion, identifiants invalides, accès non autorisé, déconnexion, désactivation immédiate, code de récupération |
| Déclarations | Création, quantités invalides, champs manquants, modification, annulation, isolement entre utilisateurs, photo falsifiée |
| Collecte | Création, affectation, statuts, confirmation, doublon, cinq confirmations simultanées |
| Compostage | Création, apports, dépassement, suivi, ordre des étapes, clôture, rendement |
| Distribution | Enregistrement, dépassement, stock restant, distributions simultanées, protection par la base |
| Tableau de bord | Cinq quantités distinctes, filtres de dates, type, statut, centre et catégorie, données confirmées uniquement |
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
