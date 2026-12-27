# État du projet

## Réalisé

- API complète avec sessions, permissions, transactions et journal
- Page d'accueil publique du site, avec Kompi et le lien vers l'APK
- Application web : les neuf modules, la page ODD et les exports
- Application Android en Kotlin : tous les écrans des sept modules, et un espace bénéficiaire
- Données de démonstration, tests automatisés, documentation, fichiers de déploiement

## À faire avant la soutenance

1. **Essayer l'APK sur un téléphone**, surtout l'ajout de photo. Il est déjà compilé et essayé sur un émulateur.
2. Compléter l'[analyse de l'existant](06-analyse-existant.md) avec vos observations.
3. Ouvrir <https://composte-plus.onrender.com> quelques minutes avant la présentation, pour réveiller le serveur.
4. Configurer un serveur SMTP pour envoyer les codes de récupération.

## Limites connues

- Les notifications s'affichent dans l'application. Il n'y a pas de notification push quand elle est fermée : cela demanderait un projet Firebase.
- L'application Android exige une connexion Internet.
- Une collecte confirmée ou une distribution enregistrée ne se corrige pas depuis l'interface.
- L'espace web est réservé aux professionnels : un producteur utilise l'application Android.
- Les champs de date du web suivent la langue du navigateur.
