# 15. Installation et déploiement

## Prérequis

- Node.js 22
- PostgreSQL 16, installé localement ou lancé avec Docker
- Pour Android : Android Studio, ou GitHub Actions sans rien installer

## Installation locale

```bash
docker compose up -d                    # ou un PostgreSQL déjà installé
cd backend
cp .env.example .env
npm install
npm run seed                            # tables et données de démonstration
npm run dev                             # API : http://localhost:4000/api
```

Dans un second terminal :

```bash
cd web && npm install && npm run dev    # http://localhost:5173
```

Sans Docker, créez d'abord la base :

```sql
CREATE ROLE composte LOGIN PASSWORD 'composte';
CREATE DATABASE composte_plus OWNER composte;
CREATE DATABASE composte_test OWNER composte;
```

Pour repartir d'une démonstration neuve : `npm run seed -- --reset --force`. **Cette commande efface toutes les données de la base.**

## Application Android

**Avec Android Studio** : ouvrez le dossier `android`, puis lancez l'application. L'émulateur joint l'API locale automatiquement.

**Avec GitHub Actions** : envoyez le projet sur GitHub. Le workflow **Essai Android** compile l'APK, l'essaie sur un émulateur, puis le publie dans la page **Releases** du dépôt.

**Sur un vrai téléphone, avec un serveur local** :

1. Reliez le téléphone et l'ordinateur au même réseau Wi-Fi.
2. Sur l'écran de connexion, touchez **Version de développement**.
3. Saisissez l'adresse de l'ordinateur, par exemple `http://192.168.1.20:4000/api/`.

## Serveur en ligne actuel

| Élément | Hébergement |
|---|---|
| Site et API | Render, service `composte-plus` (Francfort, offre gratuite) : <https://composte-plus.onrender.com> |
| Base PostgreSQL | Neon, projet `composte-plus` (Francfort, offre gratuite) |
| APK | Releases GitHub, relié à ce serveur |

Après un envoi sur `main`, lancez **Manual Deploy** dans Render si le site ne se met pas à jour seul. Sur l'offre gratuite, le serveur s'endort après 15 minutes sans visite : la première page met alors jusqu'à une minute à s'ouvrir. Ouvrez le site quelques minutes avant une présentation.

Avec `ALLOW_DEMO_DATA=true`, une base vide reçoit les données de démonstration au premier démarrage. `DEMO_PASSWORD` est alors obligatoire, et le mot de passe public du README-DEV est refusé.

## Mise en production

1. Créez une base PostgreSQL hébergée (Neon, par exemple) et copiez son adresse de connexion.
2. Sur Render, créez un **Blueprint** à partir du dépôt : `render.yaml` décrit le service.
3. Avec Neon, prenez l'adresse directe, sans `-pooler`. Renseignez `DATABASE_URL`, `DEMO_PASSWORD`, `SMTP_URL` et `MAIL_FROM`. Les tables se créent au premier démarrage.
4. Créez le premier administrateur depuis votre ordinateur :

```bash
cd backend
DATABASE_URL="…" DATABASE_SSL=true ADMIN_PASSWORD="…" npm run admin -- "Nom" email@exemple.tn "+216 …"
```

5. Compilez l'application Android avec l'adresse publique : `./gradlew assembleRelease -PAPI_URL=https://votre-domaine/api/`. Une version publiée doit être signée avec votre propre clé et utilise obligatoirement HTTPS.

Sans `SMTP_URL`, la récupération du mot de passe ne fonctionne pas en production.

## Sauvegarde

```bash
pg_dump "$DATABASE_URL" -Fc -f composte-$(date +%F).dump          # sauvegarder
pg_restore -d "$DATABASE_NEUVE" --no-owner composte-AAAA-MM-JJ.dump   # restaurer dans une base vide
```

Programmez une sauvegarde quotidienne, gardez-en une copie hors du serveur et testez une restauration chaque mois. Les photos sont incluses.
