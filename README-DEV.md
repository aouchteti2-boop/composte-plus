# Comptes de démonstration

**Développement uniquement.** Ces comptes et leurs données sont fictifs. Le script refuse de les créer en production, sauf avec `ALLOW_DEMO_DATA=true`.

Mot de passe commun, en local seulement : `Demo2026!`. Le site en ligne utilise un autre mot de passe, gardé dans la variable `DEMO_PASSWORD` de Render.

| Rôle | Adresse | Application |
|---|---|---|
| Administrateur | admin@demo.composteplus.test | Web |
| Agent de collecte | collecteur@demo.composteplus.test | Web |
| Agent de collecte | collecteur2@demo.composteplus.test | Web |
| Gestionnaire, centre de Mornag | gestionnaire@demo.composteplus.test | Web |
| Gestionnaire, centre de Nabeul | gestionnaire2@demo.composteplus.test | Web |
| Citoyen | citoyen@demo.composteplus.test | Android |
| Citoyen | citoyen2@demo.composteplus.test | Android |
| Ménage | menage@demo.composteplus.test | Android |
| Restaurant | restaurant@demo.composteplus.test | Android |
| Café | cafe@demo.composteplus.test | Android |
| Marché | marche@demo.composteplus.test | Android |
| École | ecole@demo.composteplus.test | Android |
| Agriculteur | agriculteur@demo.composteplus.test | Android |

## Collectes utiles pour la démonstration

| Collecte | Statut | À montrer |
|---|---|---|
| COL-00014 | En cours | L'agent `collecteur` confirme les quantités |
| COL-00015 | Planifiée | L'agent `collecteur` commence la collecte |
| COL-00016 | Acceptée | L'administrateur affecte un agent |
| COL-00017 | En attente | L'administrateur accepte ou refuse |

Remettre la démonstration à zéro (efface **toutes** les données) : `cd backend && npm run seed -- --reset --force`
