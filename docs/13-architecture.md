# 13. Architecture

![Architecture](diagrammes/architecture.png)

<details><summary>Source Mermaid</summary>

```mermaid
flowchart LR
  M["Application Android<br/>Kotlin, Jetpack Compose, Retrofit"] -- "HTTPS, JSON<br/>jeton Bearer" --> A
  N["Application web<br/>React, Vite, TypeScript"] -- "HTTPS, JSON<br/>cookie HttpOnly" --> A
  subgraph S["Serveur Node.js"]
    A["API REST Express"] --> R["Modules métier<br/>validation, permissions, transactions"]
  end
  R --> B[("PostgreSQL 16")]
  R -. "code de récupération" .-> E["Serveur SMTP"]
```

</details>

## Choix techniques

| Composant | Choix | Justification |
|---|---|---|
| Android | Kotlin, Jetpack Compose, Retrofit, coroutines | Outils recommandés pour Android, typage sûr, interface déclarative |
| API | Express 5, TypeScript, Zod | Simple et documenté ; les données reçues sont toujours validées |
| Base | PostgreSQL, SQL écrit à la main | Verrous et contraintes visibles, faciles à expliquer en soutenance |
| Web | React, React Query, Recharts | Cache et rafraîchissement automatiques |
| Tests | Vitest, Supertest, JUnit, Playwright | API, calculs, parcours complet |

Un **monolithe modulaire** suffit : une équipe, une base, un déploiement. Des microservices compliqueraient les transactions sur les stocks sans rien apporter ici.

## Organisation du code

```
backend/   src/lib (base, sessions, validation, erreurs)  src/modules (un fichier par domaine)  migrations/  tests/
web/       src/ui.tsx (composants réutilisables)  src/pages (un fichier par domaine)
android/   data/ (API, modèles, session)  ui/ (thème, composants, écrans)
e2e/       scénario complet
```

## Points de conception

- **Session opaque plutôt que JWT.** Une déconnexion ou une désactivation prend effet à la requête suivante. Un JWT resterait valable jusqu'à son expiration.
- **Photos en base.** La sauvegarde est complète et l'hébergement gratuit, au disque effacé à chaque déploiement, ne perd rien. Avec un grand volume, il faudrait un stockage de fichiers.
- **Double protection des stocks.** L'API donne un message clair ; le déclencheur SQL protège même contre une requête directe.
- **Même origine en production.** Le serveur Express livre aussi le site web, ce qui simplifie les cookies et la sécurité.

## Principales routes

| Domaine | Routes |
|---|---|
| Compte | `POST /auth/register`, `/login`, `/logout`, `/forgot-password`, `/reset-password`, `/change-password` ; `GET` et `PATCH /auth/me` |
| Déclarations | `GET`, `POST /declarations` ; `GET`, `PATCH /declarations/:id` ; `POST …/cancel`, `…/review` ; `GET`, `PUT …/photo` |
| Collectes | `GET`, `POST /collections` ; `POST /collections/:id/accept`, `/refuse`, `/assign`, `/start`, `/confirm`, `/cancel` |
| Lots | `GET`, `POST /batches` ; `GET /batches/available-inputs` ; `POST …/inputs`, `…/monitoring`, `…/complete`, `…/archive` |
| Distribution | `GET`, `POST /distributions` ; `GET /distributions/available`, `/mine` ; `/beneficiaries` |
| Administration | `/users`, `/organizations`, `/centres`, `/categories`, `/articles`, `/notifications`, `/logs` |
| Statistiques | `GET /public` (totaux de la page d'accueil, sans connexion) ; `GET /stats/today`, `/dashboard`, `/objectives`, `/odd`, `/me` ; `GET /reports/:rapport?format=json,csv,pdf` |

Toutes les routes commencent par `/api`. Une erreur a toujours la forme `{ code, message, fields }`.
