# 11. Diagramme de classes

Ce diagramme présente les classes du domaine. Les noms techniques correspondants sont dans le [chapitre 9](09-base-de-donnees.md).

![Diagramme de classes](diagrammes/classes.png)

<details><summary>Source Mermaid</summary>

```mermaid
classDiagram
  class Utilisateur {
    +id
    +nomComplet
    +email
    +type
    +actif
    +seConnecter()
    +modifierProfil()
  }
  class Role {
    +code
    +libelle
  }
  class Permission {
    +code
    +libelle
  }
  class Organisation {
    +nom
    +type
    +responsable
  }
  class CategorieDechet {
    +libelle
    +consigne
  }
  class Declaration {
    +quantiteEstimee
    +adresse
    +dateSouhaitee
    +statut
    +modifier()
    +annuler()
  }
  class DemandeCollecte {
    +adresse
    +statut
    +accepter()
    +planifier()
    +annuler()
  }
  class Affectation {
    +datePrevue
    +courante
  }
  class Confirmation {
    +dateCollecte
    +total()
  }
  class QuantiteCollectee {
    +kg
    +resteDisponible()
  }
  class Centre {
    +nom
    +capacite
    +statut
  }
  class Lot {
    +reference
    +statut
    +quantiteFinale
    +quantiteDisponible
    +ajouterApport()
    +terminer()
    +rendement()
    +stockRestant()
  }
  class Apport {
    +kg
  }
  class Suivi {
    +date
    +statut
    +observations
    +actions
  }
  class Distribution {
    +kg
    +date
  }
  class Beneficiaire {
    +nom
    +type
  }
  Role "1" -- "*" Utilisateur
  Role "*" -- "*" Permission
  Organisation "0..1" -- "*" Utilisateur
  Utilisateur "1" -- "*" Declaration : déclare
  CategorieDechet "1" -- "*" Declaration
  Utilisateur "1" -- "*" DemandeCollecte : demande
  DemandeCollecte "*" o-- "1..*" Declaration
  DemandeCollecte "1" *-- "*" Affectation
  Affectation "*" --> "1" Utilisateur : agent
  Affectation "*" --> "1" Centre
  DemandeCollecte "1" *-- "0..1" Confirmation
  Confirmation "1" *-- "1..*" QuantiteCollectee
  QuantiteCollectee "0..1" --> "1" Declaration
  Utilisateur "0..1" -- "*" Centre : gère
  Centre "1" -- "*" Lot
  Lot "1" *-- "*" Apport
  Apport "*" --> "1" QuantiteCollectee
  Lot "1" *-- "1..*" Suivi
  Lot "1" -- "*" Distribution
  Beneficiaire "1" -- "*" Distribution
  Utilisateur "0..1" -- "0..1" Beneficiaire
```

</details>
