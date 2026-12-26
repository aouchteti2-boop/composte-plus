# 8. Spécifications fonctionnelles

## Cycle d'une déclaration

![États d’une déclaration](diagrammes/etats-declaration.png)

<details><summary>Source Mermaid</summary>

```mermaid
stateDiagram-v2
  state "En collecte" as S0
  [*] --> Soumise
  Soumise --> Validée : contrôle facultatif
  Soumise --> Rejetée : motif obligatoire
  Validée --> Rejetée
  Soumise --> S0 : demande créée
  Validée --> S0 : demande créée
  S0 --> Soumise : demande annulée ou refusée
  S0 --> Collectée : collecte confirmée
  Soumise --> Annulée
  Validée --> Annulée
```

</details>

- Modification et annulation sont possibles aux états **Soumise** et **Validée**.
- Une modification par son auteur annule la validation précédente.
- Après l'annulation d'une demande, une déclaration déjà validée redevient **Validée**.

## Cycle d'une collecte

![États d’une collecte](diagrammes/etats-collecte.png)

<details><summary>Source Mermaid</summary>

```mermaid
stateDiagram-v2
  state "En attente" as S0
  state "En cours" as S1
  [*] --> S0
  S0 --> Acceptée
  S0 --> Refusée
  S0 --> Planifiée : acceptation implicite
  Acceptée --> Planifiée : agent + date + centre
  Acceptée --> Refusée
  Planifiée --> Planifiée : replanification
  Planifiée --> S1 : agent sur place
  S1 --> Collectée : quantités pesées
  S0 --> Annulée
  Acceptée --> Annulée
  Planifiée --> Annulée
  S1 --> Annulée : administrateur seul
```

</details>

- Seul l'agent affecté ou un administrateur commence et confirme une collecte.
- L'agent saisit une quantité pour **chaque** déclaration. Le total doit dépasser 0.
- Une collecte ne se confirme qu'une fois, même si deux envois arrivent en même temps.

## Cycle d'un lot de compost

![États d’un lot](diagrammes/etats-lot.png)

<details><summary>Source Mermaid</summary>

```mermaid
stateDiagram-v2
  state "En cours de compostage" as S0
  state "En maturation" as S1
  state "En préparation" as S2
  [*] --> Créé
  Créé --> S2
  S2 --> S0 : au moins un apport
  S0 --> S1
  S1 --> Terminé : quantité finale pesée
  Terminé --> Archivé : stock épuisé
```

</details>

- Les apports viennent de collectes confirmées, livrées au même centre.
- On ne peut pas utiliser plus de déchets que la quantité collectée.
- Les apports sont figés dès le début du compostage.
- La quantité finale ne peut pas dépasser la masse des apports.

**Rendement (%) = quantité finale de compost / quantité initiale de déchets × 100**

## Distribution

- Seuls les lots terminés peuvent être distribués.
- Stock restant = quantité mise à disposition − somme des distributions.
- Une distribution supérieure au stock est refusée, avec le maximum possible.

## Règles des statistiques

| Mesure | Date utilisée par le filtre | Exclusions |
|---|---|---|
| Déclaré | Création de la déclaration | Annulées et rejetées |
| Collecté | Date de collecte | Tout ce qui n'est pas confirmé |
| Traité | Début du compostage | Lots créés ou en préparation |
| Produit | Fin du lot | Lots non terminés |
| Distribué | Date de distribution | Aucune |

Un lot mélange plusieurs producteurs et catégories. Le compost produit et distribué dépend donc seulement de la période et du centre, ce que le tableau de bord indique lorsqu'un autre filtre est actif.
