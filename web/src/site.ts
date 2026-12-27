/** Identité légale du site. Une ligne vide n'est pas affichée : complétez-la avant une ouverture au public. */
export const SITE = {
  editeur: '', // nom de la personne ou de la société qui publie le site
  statut: '', // forme juridique, matricule fiscal ou patente
  adresse: '',
  email: '',
  telephone: '',
  demo: true, // affiche l'avertissement de la version de démonstration dans la politique de confidentialité
  maj: '27 décembre 2026',
};
export const APK = import.meta.env.VITE_APK_URL ?? 'https://github.com/aouchteti2-boop/composte-plus/releases/download/essai/composte-plus.apk';
