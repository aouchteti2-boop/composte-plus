# 5. Rôles et permissions

| Permission | Administrateur | Gestionnaire | Agent | Producteur | Bénéficiaire |
|---|:-:|:-:|:-:|:-:|:-:|
| Gérer les acteurs et organisations | Oui |  |  |  |  |
| Gérer les lots de compost | Oui | Oui |  |  |  |
| Gérer les catégories de déchets | Oui |  |  |  |  |
| Gérer les centres de compostage | Oui |  |  |  |  |
| Affecter et planifier les collectes | Oui |  |  |  |  |
| Réaliser et confirmer les collectes | Oui |  | Oui |  |  |
| Consulter le compost disponible | Oui | Oui |  |  | Oui |
| Gérer le contenu éducatif et les annonces | Oui |  |  |  |  |
| Déclarer des déchets et demander une collecte |  |  |  | Oui |  |
| Contrôler toutes les déclarations | Oui |  |  |  |  |
| Gérer la distribution du compost | Oui | Oui |  |  |  |
| Consulter le journal d'activité | Oui |  |  |  |  |
| Consulter les statistiques et rapports | Oui |  |  |  |  |
| Gérer les utilisateurs et les rôles | Oui |  |  |  |  |

Ce tableau provient de la table `role_permissions`. Le serveur vérifie les permissions à chaque requête : masquer un bouton ne suffit jamais.

## Règles de visibilité

- Un **producteur** ne voit que ses déclarations et ses demandes.
- Un **agent** ne voit que les collectes qui lui sont affectées.
- Un **gestionnaire** ne voit que les centres dont il est responsable, avec leurs collectes, lots et distributions.
- Un **administrateur** voit tout, sans pouvoir déclarer de déchets.

## Création des comptes

L'inscription publique crée uniquement des producteurs et des bénéficiaires. Les comptes professionnels sont créés par un administrateur.
