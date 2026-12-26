# 4. Besoins non fonctionnels

| Domaine | Exigence | Réponse apportée |
|---|---|---|
| Sécurité | Mots de passe illisibles | Hachage bcrypt, facteur 12 |
| Sécurité | Sessions protégées et révocables | Jeton aléatoire de 256 bits, seule son empreinte SHA-256 est en base |
| Sécurité | Web protégé contre le vol de jeton et le CSRF | Cookie `HttpOnly`, `SameSite=Strict`, en-tête obligatoire sur les écritures |
| Sécurité | Jeton chiffré sur Android | AES-GCM, clé dans le Keystore Android |
| Sécurité | Tentatives limitées | 20 essais par adresse IP et par quart d'heure ; 5 essais par code de récupération |
| Sécurité | Fichiers contrôlés | Type lu dans le contenu, 5 Mo au plus, accès soumis à autorisation |
| Confidentialité | Données d'autrui inaccessibles | Contrôle du propriétaire, réponse « introuvable » |
| Intégrité | Pas de stock négatif ni de double confirmation | Transactions, verrous, contraintes et déclencheurs SQL |
| Traçabilité | Chaque opération a un auteur et une date | Table `activity_logs`, écrite dans la même transaction |
| Ergonomie | Interface en français, accessible et responsive | Libellés liés aux champs, focus visible, affichage dès 390 px |
| Maintenabilité | Code organisé par module | Même découpage dans l'API et les interfaces |
| Portabilité | Hébergement gratuit possible | Une image Docker et une base PostgreSQL |
