-- Données de référence nécessaires au fonctionnement (ce ne sont pas des données de démonstration)
INSERT INTO roles (code, label) VALUES
  ('ADMIN', 'Administrateur'),
  ('COLLECTEUR', 'Agent de collecte'),
  ('GESTIONNAIRE', 'Gestionnaire de centre'),
  ('PRODUCTEUR', 'Producteur de déchets organiques'),
  ('BENEFICIAIRE', 'Bénéficiaire de compost');

INSERT INTO permissions (code, label) VALUES
  ('users.manage', 'Gérer les utilisateurs et les rôles'),
  ('actors.manage', 'Gérer les acteurs et organisations'),
  ('centres.manage', 'Gérer les centres de compostage'),
  ('categories.manage', 'Gérer les catégories de déchets'),
  ('declarations.create', 'Déclarer des déchets et demander une collecte'),
  ('declarations.manage', 'Contrôler toutes les déclarations'),
  ('collections.manage', 'Affecter et planifier les collectes'),
  ('collections.perform', 'Réaliser et confirmer les collectes'),
  ('batches.manage', 'Gérer les lots de compost'),
  ('distributions.manage', 'Gérer la distribution du compost'),
  ('compost.view', 'Consulter le compost disponible'),
  ('content.manage', 'Gérer le contenu éducatif et les annonces'),
  ('stats.view', 'Consulter les statistiques et rapports'),
  ('logs.view', 'Consulter le journal d''activité');

INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMIN', code FROM permissions WHERE code NOT IN ('declarations.create');
INSERT INTO role_permissions (role_code, permission_code) VALUES
  ('COLLECTEUR', 'collections.perform'),
  ('GESTIONNAIRE', 'batches.manage'),
  ('GESTIONNAIRE', 'distributions.manage'),
  ('GESTIONNAIRE', 'compost.view'),
  ('PRODUCTEUR', 'declarations.create'),
  ('BENEFICIAIRE', 'compost.view');

INSERT INTO waste_categories (label, description, guidance) VALUES
  ('Fruits et légumes', 'Épluchures, fruits et légumes abîmés.', 'Retirer les étiquettes, élastiques et emballages.'),
  ('Résidus de préparation alimentaire', 'Restes végétaux issus de la cuisine, adaptés au compostage.', 'Sans viande, poisson, produit laitier, huile ni sauce.'),
  ('Marc de café et thé', 'Marc de café, filtres en papier, feuilles de thé.', 'Retirer les capsules et les sachets en plastique.'),
  ('Coquilles d''œufs', 'Coquilles vides, de préférence écrasées.', 'Rincer et écraser les coquilles pour accélérer leur décomposition.'),
  ('Feuilles de jardin', 'Feuilles mortes et sèches.', 'Écarter les feuilles malades ou traitées.'),
  ('Herbe et résidus de plantes', 'Tontes, fleurs fanées, petites tailles.', 'Laisser sécher les tontes. Éviter les plantes traitées ou montées en graines.'),
  ('Résidus végétaux agricoles', 'Pailles, tiges et restes de récolte.', 'Signaler tout traitement phytosanitaire récent.');
