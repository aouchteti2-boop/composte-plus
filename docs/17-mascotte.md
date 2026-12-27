# 17. Dawra, la mascotte

> **Version 3D temps réel.** La page d'accueil anime le vrai modèle avec Three.js (`web/src/dawra3d.ts`). `mascotte/web3d.py` l'exporte et `mascotte/alleger.mjs` le compresse vers `web/public/3d/dawra.glb`. Sans WebGL, ou si le visiteur réduit les animations, les images habituelles s'affichent.

**Dawra** (دورة) signifie « le cycle ». Elle a été dessinée puis modélisée en 3D pour COMPOSTE PLUS, et chaque détail a un sens.

![Poses de Dawra](captures/dawra.png)

| Élément | Signification |
|---|---|
| La forme en + | Le nom COMPOSTE PLUS et la valeur ajoutée au déchet |
| Les épluchures, en bas | Les déchets organiques, point de départ |
| La couche brune | Le compost |
| Le vert, les feuilles et la fleur | La plante nourrie par le compost |

## Une évolution fondée sur des données confirmées

| Étape | Condition | État |
|---|---|---|
| 1 | Aucune collecte confirmée | Elle dort |
| 2 | Au moins une collecte confirmée | Elle s'éveille |
| 3 | Un lot contenant les déchets de l'utilisateur est en compostage ou en maturation | Elle germe |
| 4 | Un de ces lots est terminé | Elle fleurit |

Une déclaration seule ne la réveille pas : c'est la règle centrale du projet, rendue visible.

## Accompagnement du producteur

- **Premiers pas** : déclarer, demander une collecte, lire un article, obtenir une collecte confirmée.
- **Série** : nombre de jours consécutifs d'utilisation.
- **Objectif du mois** : kilogrammes collectés et confirmés, modifiable par l'utilisateur (10 kg par défaut).
- **Badges** : première déclaration, première collecte, 10, 50 et 100 kg, premier compost, trois articles lus, 7 et 30 jours de suite, objectif du mois.

Tables : `companion_days`, `companion_goals`, `companion_badges`. Routes : `POST /dawra`, `POST /dawra/seen`, `PUT /dawra/goal`.

## Refaire les images

```bash
pip install bpy pillow
python mascotte/dawra.py rendus --taille 720 --echantillons 110
python mascotte/exporter.py rendus
```
