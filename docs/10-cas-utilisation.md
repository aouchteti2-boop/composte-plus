# 10. Diagrammes de cas d'utilisation

## Application Android

![Cas d’utilisation mobiles](diagrammes/cas-mobile.png)

<details><summary>Source Mermaid</summary>

```mermaid
flowchart LR
  P(("Producteur")); B(("Bénéficiaire"))
  subgraph S["Application Android"]
    A([S'inscrire et se connecter]); C([Déclarer des déchets]); D([Modifier ou annuler une déclaration]); E([Demander une collecte]); F([Suivre ou annuler une collecte]); G([Consulter sa contribution]); H([Lire les articles]); I([Recevoir des notifications]); J([Consulter le compost disponible et reçu])
  end
  P --- A; P --- C; P --- D; P --- E; P --- F; P --- G; P --- H; P --- I
  A --- B; H --- B; I --- B; J --- B
  C -. "«extend»" .-> K([Joindre une photo]); E -. "«include»" .-> L([Choisir des déclarations])
```

</details>

## Application web

![Cas d’utilisation web](diagrammes/cas-web.png)

<details><summary>Source Mermaid</summary>

```mermaid
flowchart LR
  AD(("Administrateur")); AG(("Agent de collecte")); GE(("Gestionnaire"))
  subgraph S["Application web"]
    U([Gérer utilisateurs et acteurs]); V([Contrôler les déclarations]); W([Affecter et planifier une collecte]); X([Consulter statistiques, ODD et rapports]); Y([Gérer le contenu éducatif]); Z([Consulter le journal])
    Q([Commencer et confirmer une collecte]); L([Créer et alimenter un lot]); M([Ajouter un suivi manuel]); T([Terminer un lot]); R([Distribuer le compost])
  end
  AD --- U; AD --- V; AD --- W; AD --- X; AD --- Y; AD --- Z; AD --- Q; AD --- L; AD --- R
  Q --- AG
  L --- GE; M --- GE; T --- GE; R --- GE
  R -. "«include»" .-> K([Vérifier le stock]); T -. "«include»" .-> N([Calculer le rendement])
```

</details>

Toutes les opérations exigent une connexion (« include » non dessiné pour garder le schéma lisible). L'administrateur peut aussi suivre et terminer un lot.

## Fiche détaillée : confirmer une collecte

| Élément | Description |
|---|---|
| Acteur | Agent affecté ou administrateur |
| Précondition | La collecte est **En cours** |
| Scénario nominal | 1. L'agent ouvre la collecte. 2. Il saisit la quantité pesée pour chaque déclaration. 3. Il indique la date et confirme. 4. Le système enregistre, avertit le producteur et le gestionnaire du centre. |
| Exceptions | Total nul, quantité négative, déclaration manquante, date future ou antérieure à la demande : refus avec un message. Collecte déjà confirmée : refus. |
| Postcondition | La collecte et ses déclarations sont **Collectées**. Les quantités entrent dans les statistiques. |
