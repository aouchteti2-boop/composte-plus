import { lang, locale, rtl, t } from './i18n';

const UNIT = rtl ? 'كغ' : 'kg';
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
export const num = (n: number | null | undefined) => (n === null || n === undefined ? '–' : nf.format(n));
export const kg = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${nf.format(n)}\u00a0${UNIT}`);
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${nf.format(n)}\u00a0%`);
export const withUnit = (n: number | null, u: string) => (n === null ? '–' : u ? `${nf.format(n)}\u00a0${u}` : nf.format(n));
/** Une date AAAA-MM-JJ est lue telle quelle, sans décalage de fuseau. */
export const date = (d: string | null | undefined) => (!d ? '–' : /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : new Date(d).toLocaleDateString('fr-FR', { timeZone: 'Africa/Tunis' }));
export const dateTime = (d: string) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Tunis' });
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
export const month = (m: string, long = false) => new Date(m + '-15').toLocaleDateString(locale, { month: long ? 'long' : 'short', year: long ? 'numeric' : '2-digit' });
export const ref = (p: 'DEC' | 'COL', id: number) => `${p}-${String(id).padStart(5, '0')}`;
export const plural = (n: number, one: string, many = one + 's') => (lang === 'fr' ? `${num(n)} ${Math.abs(n) < 2 ? one : many}` : `${num(n)} ${t(many)}`);

export const ROLES: Record<string, string> = { ADMIN: 'Administrateur', COLLECTEUR: 'Agent de collecte', GESTIONNAIRE: 'Gestionnaire de centre', PRODUCTEUR: 'Producteur de déchets', BENEFICIAIRE: 'Bénéficiaire de compost' };
export const USER_TYPES: Record<string, string> = { CITOYEN: 'Citoyen', MENAGE: 'Ménage', RESTAURANT: 'Restaurant', CAFE: 'Café', MARCHE: 'Marché', COMMERCE: 'Commerce', ECOLE: 'École', INSTITUTION: 'Institution', AGRICULTEUR: 'Agriculteur', PROFESSIONNEL: 'Professionnel' };
export const ORG_TYPES: Record<string, string> = { COLLECTE: 'Organisme de collecte', PARTENAIRE: 'Partenaire', PRODUCTEUR: 'Établissement producteur' };
export const BEN_TYPES: Record<string, string> = { AGRICULTEUR: 'Agriculteur', ASSOCIATION: 'Association', COLLECTIVITE: 'Collectivité', PARTICULIER: 'Particulier', AUTRE: 'Autre' };
export const DECLARATION: Record<string, string> = { SOUMISE: 'Soumise', VALIDEE: 'Validée', REJETEE: 'Rejetée', EN_COLLECTE: 'En collecte', COLLECTEE: 'Collectée', ANNULEE: 'Annulée' };
export const COLLECTION: Record<string, string> = { EN_ATTENTE: 'En attente', ACCEPTEE: 'Acceptée', PLANIFIEE: 'Planifiée', EN_COURS: 'En cours', COLLECTEE: 'Collectée', ANNULEE: 'Annulée', REFUSEE: 'Refusée' };
export const BATCH: Record<string, string> = { CREE: 'Créé', EN_PREPARATION: 'En préparation', EN_COMPOSTAGE: 'En cours de compostage', EN_MATURATION: 'En maturation', TERMINE: 'Terminé', ARCHIVE: 'Archivé' };
export const CENTRE: Record<string, string> = { ACTIF: 'Actif', MAINTENANCE: 'En maintenance', FERME: 'Fermé' };
export const SECTIONS: Record<string, string> = { DEFINITION: 'Définition', COMPOSTABLES: 'Déchets compostables', TRI: 'Tri', PRINCIPES: 'Principes du compostage', BONNES_PRATIQUES: 'Bonnes pratiques', ERREURS: 'Erreurs fréquentes', BENEFICES: 'Bénéfices environnementaux' };

const ACTIONS: Record<string, string> = {
  INSCRIPTION: 'Inscription', CONNEXION: 'Connexion', DECONNEXION: 'Déconnexion', PROFIL_MODIFIE: 'Profil modifié', MOT_DE_PASSE_MODIFIE: 'Mot de passe modifié', MOT_DE_PASSE_REINITIALISE: 'Mot de passe réinitialisé',
  UTILISATEUR_CREE: 'Utilisateur créé', UTILISATEUR_MODIFIE: 'Utilisateur modifié', UTILISATEUR_ACTIVE: 'Compte activé', UTILISATEUR_DESACTIVE: 'Compte désactivé',
  ORGANISATION_CREEE: 'Organisation créée', ORGANISATION_MODIFIEE: 'Organisation modifiée', CENTRE_CREE: 'Centre créé', CENTRE_MODIFIE: 'Centre modifié', BENEFICIAIRE_CREE: 'Bénéficiaire créé', BENEFICIAIRE_MODIFIE: 'Bénéficiaire modifié',
  CATEGORIE_CREEE: 'Catégorie créée', CATEGORIE_MODIFIEE: 'Catégorie modifiée', DECLARATION_CREEE: 'Déclaration créée', DECLARATION_MODIFIEE: 'Déclaration modifiée', DECLARATION_ANNULEE: 'Déclaration annulée', DECLARATION_VALIDEE: 'Déclaration validée', DECLARATION_REJETEE: 'Déclaration rejetée', PHOTO_AJOUTEE: 'Photo ajoutée',
  COLLECTE_EN_ATTENTE: 'Collecte demandée', COLLECTE_ACCEPTEE: 'Collecte acceptée', COLLECTE_PLANIFIEE: 'Collecte planifiée', COLLECTE_EN_COURS: 'Collecte commencée', COLLECTE_COLLECTEE: 'Collecte confirmée', COLLECTE_ANNULEE: 'Collecte annulée', COLLECTE_REFUSEE: 'Collecte refusée',
  LOT_CREE: 'Lot créé', LOT_MODIFIE: 'Lot modifié', APPORTS_AJOUTES: 'Apports ajoutés au lot', APPORT_RETIRE: 'Apport retiré du lot', LOT_ETAPE: 'Étape du lot modifiée', LOT_SUIVI: 'Suivi du lot ajouté', LOT_TERMINE: 'Lot terminé', LOT_ARCHIVE: 'Lot archivé',
  DISTRIBUTION_ENREGISTREE: 'Distribution enregistrée', ARTICLE_CREE: 'Article créé', ARTICLE_MODIFIE: 'Article modifié', ARTICLE_SUPPRIME: 'Article supprimé', ANNONCE_ENVOYEE: 'Annonce envoyée', RAPPORT_EXPORTE: 'Rapport exporté', COLLECTE_POSITION: 'Collecte placée sur la carte',
};
export const action = (a: string) => ACTIONS[a] ?? a;
const DETAIL: Record<string, string> = { kg_estimes: 'quantité estimée (kg)', kg: 'quantité (kg)', kg_finaux: 'quantité finale (kg)', anciens_kg: 'ancienne quantité (kg)', nouveaux_kg: 'nouvelle quantité (kg)', ancien_role: 'ancien rôle', nouveau_role: 'nouveau rôle', publie: 'publié', client: 'application' };
export function details(d: Record<string, any>) {
  return Object.entries(d ?? {}).map(([k, v]) => `${t(DETAIL[k] ?? k)} : ${typeof v === 'boolean' ? t(v ? 'oui' : 'non') : typeof v === 'number' ? num(v) : t(ROLES[v] ?? USER_TYPES[v] ?? CENTRE[v] ?? String(v))}`).join(', ');
}
export const ENTITY_PATH: Record<string, (id: number) => string> = { declaration: (i) => `/declarations/${i}`, collection: (i) => `/collectes/${i}`, batch: (i) => `/lots/${i}` };
