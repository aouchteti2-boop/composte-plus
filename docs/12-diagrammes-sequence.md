# 12. Diagrammes de séquence

## Déclarer des déchets et demander une collecte

![Séquence : déclaration](diagrammes/seq-declaration.png)

<details><summary>Source Mermaid</summary>

```mermaid
sequenceDiagram
  actor P as Producteur
  participant M as App Android
  participant A as API Express
  participant B as PostgreSQL
  P->>M: Catégorie, quantité, adresse, date
  M->>M: Contrôle de la saisie
  M->>A: POST /declarations
  A->>A: Session, permission, validation Zod
  A->>B: BEGIN, déclaration, journal, notification, COMMIT
  A-->>M: 201 déclaration
  opt Photo jointe
    M->>A: PUT /declarations/{id}/photo
    A->>A: Vérifie le type réel et la taille
    A->>B: Enregistre la photo
  end
  P->>M: Demander la collecte
  M->>A: POST /collections
  A->>B: SELECT déclarations FOR UPDATE
  alt Déclaration déjà en collecte
    A-->>M: 409 conflit
  else Déclarations disponibles
    A->>B: Demande, éléments, historique
    A->>B: Notifie les administrateurs
    A-->>M: 201 demande En attente
  end
```

</details>

## Affecter et confirmer une collecte

![Séquence : collecte](diagrammes/seq-collecte.png)

<details><summary>Source Mermaid</summary>

```mermaid
sequenceDiagram
  actor D as Administrateur
  actor G as Agent
  participant W as App web
  participant A as API Express
  participant B as PostgreSQL
  D->>W: Agent, date et centre
  W->>A: POST /collections/{id}/assign
  A->>B: Affectation, statut Planifiée, notifications
  A-->>W: Collecte planifiée
  G->>W: Commencer la collecte
  W->>A: POST /collections/{id}/start
  A->>A: Est-ce l'agent affecté ?
  A-->>W: En cours
  G->>W: Quantités pesées
  W->>A: POST /collections/{id}/confirm
  A->>B: BEGIN, demande FOR UPDATE
  alt Déjà confirmée
    A->>B: ROLLBACK
    A-->>W: 409 déjà confirmée
  else Première confirmation
    A->>B: Confirmation, quantités, statuts, journal, COMMIT
    A-->>W: Collectée
  end
```

</details>

## Terminer un lot et distribuer le compost

![Séquence : production et distribution](diagrammes/seq-distribution.png)

<details><summary>Source Mermaid</summary>

```mermaid
sequenceDiagram
  actor G as Gestionnaire
  participant W as App web
  participant A as API Express
  participant B as PostgreSQL
  G->>W: Quantité finale et disponible
  W->>A: POST /batches/{id}/complete
  A->>B: Lot FOR UPDATE, somme des apports
  A->>A: Maturation ? Finale ≤ apports ?
  A->>B: Statut Terminé, suivi, journal
  A-->>W: Lot et rendement calculé
  G->>W: Bénéficiaire et quantité
  W->>A: POST /distributions
  A->>B: Lot FOR UPDATE, somme distribuée
  alt Quantité supérieure au stock
    A-->>W: 409 avec le maximum possible
  else Stock suffisant
    A->>B: Insertion, contrôlée aussi par un déclencheur
    A-->>W: 201 distribution enregistrée
  end
```

</details>
