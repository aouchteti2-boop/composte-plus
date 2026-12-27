# COMPOSTE PLUS

Plateforme de gestion des déchets organiques et de suivi du compostage. Projet de fin d'études, Licence en Développement des Systèmes d'Information.

**En ligne :** <https://composte-plus.onrender.com> (démonstration, données fictives)

| Dossier | Contenu |
|---|---|
| `backend/` | API REST Express et PostgreSQL |
| `web/` | Application web React |
| `android/` | Application Android Kotlin, Jetpack Compose |
| `e2e/` | Test du parcours complet |
| `docs/` | Documentation académique |

## Démarrage rapide

```bash
docker compose up -d
cd backend && cp .env.example .env && npm install && npm run seed && npm run dev
cd web && npm install && npm run dev        # second terminal, puis http://localhost:5173
```

Détails dans le [guide d'installation](docs/15-installation.md). Comptes de démonstration dans [README-DEV.md](README-DEV.md). Avancement dans [l'état du projet](docs/ETAT-DU-PROJET.md).

## Documentation

1. [Présentation](docs/01-presentation.md)
2. [Objectifs](docs/02-objectifs.md)
3. [Besoins fonctionnels](docs/03-besoins-fonctionnels.md)
4. [Besoins non fonctionnels](docs/04-besoins-non-fonctionnels.md)
5. [Rôles et permissions](docs/05-roles-permissions.md)
6. [Analyse de l'existant](docs/06-analyse-existant.md)
7. [Solution proposée](docs/07-solution-proposee.md)
8. [Spécifications fonctionnelles](docs/08-specifications.md)
9. [Base de données](docs/09-base-de-donnees.md)
10. [Cas d'utilisation](docs/10-cas-utilisation.md)
11. [Diagramme de classes](docs/11-diagramme-classes.md)
12. [Diagrammes de séquence](docs/12-diagrammes-sequence.md)
13. [Architecture](docs/13-architecture.md)
14. [Tests](docs/14-tests.md)
15. [Installation et déploiement](docs/15-installation.md)
16. [Guide d'utilisation](docs/16-guide-utilisateur.md)
17. [Dawra, la mascotte](docs/17-mascotte.md)
