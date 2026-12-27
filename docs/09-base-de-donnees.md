# 9. Conception de la base de données

PostgreSQL 16, 29 tables (les trois tables de la mascotte sont décrites au [chapitre 17](17-mascotte.md)). Le schéma complet se trouve dans `backend/migrations/001_schema.sql`.

## Modèle relationnel

![Entités et relations](diagrammes/entites.png)

<details><summary>Source Mermaid</summary>

```mermaid
erDiagram
  roles ||--o{ users : "attribué à"
  roles ||--o{ role_permissions : ""
  permissions ||--o{ role_permissions : ""
  organizations |o--o{ users : regroupe
  users ||--o{ waste_declarations : déclare
  waste_categories ||--o{ waste_declarations : classe
  waste_declarations ||--o| declaration_photos : illustre
  users ||--o{ collection_requests : demande
  collection_requests ||--|{ collection_request_items : contient
  waste_declarations ||--o{ collection_request_items : ""
  collection_requests ||--o{ collection_assignments : planifie
  collection_requests ||--o{ collection_status_history : trace
  collection_requests ||--o| collection_confirmations : confirme
  composting_centres ||--o{ collection_assignments : destination
  collection_confirmations ||--|{ collection_confirmation_items : "pèse"
  users |o--o{ composting_centres : gère
  composting_centres ||--o{ compost_batches : accueille
  collection_confirmation_items ||--o{ batch_inputs : alimente
  compost_batches ||--o{ batch_inputs : reçoit
  compost_batches ||--o{ batch_monitoring : suit
  compost_batches ||--o{ compost_distributions : fournit
  beneficiaries ||--o{ compost_distributions : reçoit
  users |o--o| beneficiaries : correspond
  articles ||--o{ article_views : ""
  users ||--o{ article_views : consulte
  users ||--o{ notifications : reçoit
  users |o--o{ activity_logs : effectue
```

</details>

## Contraintes importantes

| Règle | Mécanisme |
|---|---|
| Quantités positives | `CHECK` sur chaque colonne de masse |
| Une seule confirmation par collecte | `UNIQUE (request_id)` |
| Une déclaration dans une seule demande active | Index unique partiel `WHERE is_active` |
| Un seul agent courant par collecte | Index unique partiel `WHERE is_current` |
| Lot terminé = date et masse finale renseignées | `CHECK` combiné sur le statut |
| Distribution limitée au stock | Déclencheur `distribution_stock` avec verrou |
| Apports limités à la quantité collectée | Déclencheur `batch_input_limit` avec verrou |

## Normalisation

Le schéma vise la troisième forme normale. Les totaux (quantité collectée, masse des apports, stock restant, rendement) sont calculés à la lecture, jamais copiés : ils ne peuvent pas se contredire.

Une exception est assumée : `collection_confirmations` conserve l'agent et le centre réels, même si l'affectation change ensuite.

## Dictionnaire des données

### `roles` : Rôles

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| code | text | oui | PK |
| label | text | oui |  |

### `permissions` : Permissions

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| code | text | oui | PK |
| label | text | oui |  |

### `role_permissions` : Permissions de chaque rôle

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| role_code | text | oui | PK FK → roles |
| permission_code | text | oui | PK FK → permissions |

### `organizations` : Organisations

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| name | text | oui |  |
| type | text | oui |  |
| email | text | non |  |
| phone | text | non |  |
| address | text | non |  |
| responsible_person | text | non |  |
| is_active | boolean | oui |  |
| created_at | timestamp with time zone | oui |  |
| updated_at | timestamp with time zone | oui |  |

### `users` : Utilisateurs

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| full_name | text | oui |  |
| email | text | oui |  |
| phone | text | oui |  |
| password_hash | text | oui |  |
| role_code | text | oui | FK → roles |
| user_type | text | oui |  |
| address | text | oui |  |
| organization_id | integer | non | FK → organizations |
| is_active | boolean | oui |  |
| is_demo | boolean | oui |  |
| last_login_at | timestamp with time zone | non |  |
| created_at | timestamp with time zone | oui |  |
| updated_at | timestamp with time zone | oui |  |

### `sessions` : Sessions ouvertes

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| user_id | integer | oui | FK → users |
| token_hash | text | oui |  |
| client | text | oui |  |
| expires_at | timestamp with time zone | oui |  |
| revoked_at | timestamp with time zone | non |  |
| created_at | timestamp with time zone | oui |  |

### `password_resets` : Codes de récupération

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| user_id | integer | oui | FK → users |
| code_hash | text | oui |  |
| attempts | integer | oui |  |
| expires_at | timestamp with time zone | oui |  |
| used_at | timestamp with time zone | non |  |
| created_at | timestamp with time zone | oui |  |

### `waste_categories` : Catégories de déchets

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| label | text | oui |  |
| description | text | oui |  |
| guidance | text | oui |  |
| is_active | boolean | oui |  |
| created_at | timestamp with time zone | oui |  |

### `waste_declarations` : Déclarations

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| user_id | integer | oui | FK → users |
| category_id | integer | oui | FK → waste_categories |
| estimated_kg | numeric(10,2) | oui |  |
| description | text | oui |  |
| address | text | oui |  |
| preferred_date | date | oui |  |
| extra_info | text | oui |  |
| status | text | oui |  |
| reviewed_by | integer | non | FK → users |
| reviewed_at | timestamp with time zone | non |  |
| rejection_reason | text | non |  |
| created_at | timestamp with time zone | oui |  |
| updated_at | timestamp with time zone | oui |  |

### `declaration_photos` : Photos des déclarations

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| declaration_id | integer | oui | PK FK → waste_declarations |
| mime | text | oui |  |
| data | bytea | oui |  |
| created_at | timestamp with time zone | oui |  |

### `composting_centres` : Centres de compostage

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| name | text | oui |  |
| address | text | oui |  |
| email | text | non |  |
| phone | text | non |  |
| manager_id | integer | non | FK → users |
| capacity_kg | numeric(12,2) | non |  |
| status | text | oui |  |
| created_at | timestamp with time zone | oui |  |
| updated_at | timestamp with time zone | oui |  |

### `collection_requests` : Demandes de collecte

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| requester_id | integer | oui | FK → users |
| address | text | oui |  |
| preferred_date | date | oui |  |
| notes | text | oui |  |
| status | text | oui |  |
| closing_reason | text | non |  |
| created_at | timestamp with time zone | oui |  |
| updated_at | timestamp with time zone | oui |  |

### `collection_request_items` : Déclarations d’une demande

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| request_id | integer | oui | PK FK → collection_requests |
| declaration_id | integer | oui | PK FK → waste_declarations |
| is_active | boolean | oui |  |

### `collection_assignments` : Affectations des agents

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| request_id | integer | oui | FK → collection_requests |
| collector_id | integer | oui | FK → users |
| centre_id | integer | oui | FK → composting_centres |
| scheduled_on | date | oui |  |
| assigned_by | integer | oui | FK → users |
| is_current | boolean | oui |  |
| created_at | timestamp with time zone | oui |  |

### `collection_status_history` : Historique des statuts

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| request_id | integer | oui | FK → collection_requests |
| status | text | oui |  |
| comment | text | oui |  |
| user_id | integer | oui | FK → users |
| created_at | timestamp with time zone | oui |  |

### `collection_confirmations` : Confirmations de collecte

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| request_id | integer | oui | FK → collection_requests |
| centre_id | integer | oui | FK → composting_centres |
| collector_id | integer | oui | FK → users |
| confirmed_by | integer | oui | FK → users |
| collected_on | date | oui |  |
| notes | text | oui |  |
| created_at | timestamp with time zone | oui |  |

### `collection_confirmation_items` : Quantités pesées

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| confirmation_id | integer | oui | FK → collection_confirmations |
| declaration_id | integer | oui | FK → waste_declarations |
| collected_kg | numeric(10,2) | oui |  |

### `compost_batches` : Lots de compost

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| reference | text | oui |  |
| centre_id | integer | oui | FK → composting_centres |
| manager_id | integer | oui | FK → users |
| created_on | date | oui |  |
| description | text | oui |  |
| notes | text | oui |  |
| status | text | oui |  |
| started_on | date | non |  |
| expected_on | date | non |  |
| completed_on | date | non |  |
| final_kg | numeric(12,2) | non |  |
| available_kg | numeric(12,2) | non |  |
| quality_observations | text | non |  |
| created_at | timestamp with time zone | oui |  |
| updated_at | timestamp with time zone | oui |  |

### `batch_inputs` : Apports d’un lot

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| batch_id | integer | oui | FK → compost_batches |
| confirmation_item_id | integer | oui | FK → collection_confirmation_items |
| quantity_kg | numeric(10,2) | oui |  |
| added_by | integer | oui | FK → users |
| created_at | timestamp with time zone | oui |  |

### `batch_monitoring` : Suivis manuels

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| batch_id | integer | oui | FK → compost_batches |
| monitored_on | date | oui |  |
| status | text | oui |  |
| observations | text | oui |  |
| actions | text | oui |  |
| user_id | integer | oui | FK → users |
| created_at | timestamp with time zone | oui |  |

### `beneficiaries` : Bénéficiaires

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| name | text | oui |  |
| type | text | oui |  |
| phone | text | non |  |
| email | text | non |  |
| address | text | non |  |
| user_id | integer | non | FK → users |
| is_active | boolean | oui |  |
| created_at | timestamp with time zone | oui |  |
| updated_at | timestamp with time zone | oui |  |

### `compost_distributions` : Distributions

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| batch_id | integer | oui | FK → compost_batches |
| beneficiary_id | integer | oui | FK → beneficiaries |
| quantity_kg | numeric(12,2) | oui |  |
| distributed_on | date | oui |  |
| notes | text | oui |  |
| recorded_by | integer | oui | FK → users |
| created_at | timestamp with time zone | oui |  |

### `articles` : Articles éducatifs

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| title | text | oui |  |
| section | text | oui |  |
| summary | text | oui |  |
| content | text | oui |  |
| is_published | boolean | oui |  |
| author_id | integer | non | FK → users |
| created_at | timestamp with time zone | oui |  |
| updated_at | timestamp with time zone | oui |  |

### `article_views` : Consultations

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| article_id | integer | oui | FK → articles |
| user_id | integer | oui | FK → users |
| viewed_at | timestamp with time zone | oui |  |

### `notifications` : Notifications

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| user_id | integer | oui | FK → users |
| type | text | oui |  |
| title | text | oui |  |
| message | text | oui |  |
| entity_type | text | non |  |
| entity_id | integer | non |  |
| read_at | timestamp with time zone | non |  |
| created_at | timestamp with time zone | oui |  |

### `activity_logs` : Journal d’activité

| Colonne | Type | Obligatoire | Clé |
|---|---|:-:|---|
| id | integer | oui | PK |
| user_id | integer | non | FK → users |
| action | text | oui |  |
| entity_type | text | oui |  |
| entity_id | integer | non |  |
| details | jsonb | oui |  |
| created_at | timestamp with time zone | oui |  |
