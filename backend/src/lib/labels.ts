export const collectionStatus: Record<string, string> = {
  EN_ATTENTE: 'En attente', ACCEPTEE: 'Acceptée', PLANIFIEE: 'Planifiée', EN_COURS: 'En cours', COLLECTEE: 'Collectée', ANNULEE: 'Annulée', REFUSEE: 'Refusée',
};
export const declarationStatus: Record<string, string> = {
  SOUMISE: 'Soumise', VALIDEE: 'Validée', REJETEE: 'Rejetée', EN_COLLECTE: 'En collecte', COLLECTEE: 'Collectée', ANNULEE: 'Annulée',
};
export const batchStatus: Record<string, string> = {
  CREE: 'Créé', EN_PREPARATION: 'En préparation', EN_COMPOSTAGE: 'En cours de compostage', EN_MATURATION: 'En maturation', TERMINE: 'Terminé', ARCHIVE: 'Archivé',
};
export const userType: Record<string, string> = {
  CITOYEN: 'Citoyen', MENAGE: 'Ménage', RESTAURANT: 'Restaurant', CAFE: 'Café', MARCHE: 'Marché', COMMERCE: 'Commerce', ECOLE: 'École', INSTITUTION: 'Institution', AGRICULTEUR: 'Agriculteur', PROFESSIONNEL: 'Professionnel',
};
export const frDate = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
export const frKg = (n: number) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n).replace(/\u202f/g, ' ')} kg`;
