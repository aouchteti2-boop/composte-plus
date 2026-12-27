import { z } from 'zod';

z.config(z.locales.fr());

export const text = (label: string, max = 200, min = 1) =>
  z.string({ error: `${label} : champ obligatoire.` }).trim().min(min, min > 1 ? `${label} : ${min} caractères minimum.` : `${label} : champ obligatoire.`).max(max, `${label} : ${max} caractères maximum.`);
export const optText = (max = 2000) => z.string().trim().max(max, `${max} caractères maximum.`).default('');
/** Champ facultatif : une chaîne vide devient null. */
export const nullable = (max = 200) => z.string().trim().max(max, `${max} caractères maximum.`).nullish().transform((v) => v || null);
export const email = z.string({ error: 'Adresse e-mail obligatoire.' }).trim().toLowerCase().pipe(z.email('Adresse e-mail invalide.'));
export const nullableEmail = z.union([z.literal('').transform(() => null), z.null(), email]).optional().transform((v) => v ?? null);
export const phone = z.string({ error: 'Numéro de téléphone obligatoire.' }).trim().regex(/^\+?[\d\s.-]{8,20}$/, 'Numéro de téléphone invalide.');
export const password = z.string({ error: 'Mot de passe obligatoire.' }).min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Le mot de passe est trop long.')
  .regex(/[A-Za-zÀ-ÿ]/, 'Le mot de passe doit contenir au moins une lettre.').regex(/\d/, 'Le mot de passe doit contenir au moins un chiffre.');
export const kg = (label = 'Quantité', max = 1_000_000) =>
  z.coerce.number({ error: `${label} : nombre attendu.` }).positive(`${label} : la valeur doit être supérieure à 0.`).max(max, `${label} : valeur trop élevée.`)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, `${label} : deux décimales maximum.`);
export const kgOrZero = (label = 'Quantité') =>
  z.coerce.number({ error: `${label} : nombre attendu.` }).min(0, `${label} : la valeur ne peut pas être négative.`).max(1_000_000)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, `${label} : deux décimales maximum.`);
export const date = z.iso.date('Date invalide (format AAAA-MM-JJ).');
export const id = z.coerce.number().int().positive().max(2147483647);
export const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

/** Position facultative : les deux coordonnées, ou aucune. */
export const position = { latitude: z.number().min(-90).max(90).nullish().transform((v) => v ?? null), longitude: z.number().min(-180).max(180).nullish().transform((v) => v ?? null) };
export const paired = (b: { latitude: number | null; longitude: number | null }) => (b.latitude === null) === (b.longitude === null);

/** Date du jour en Tunisie, au format AAAA-MM-JJ. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
export const futureOrToday = date.refine((d) => d >= today(), "La date ne peut pas être dans le passé.");
export const pastOrToday = date.refine((d) => d <= today(), 'La date ne peut pas être dans le futur.');

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  from: z.union([date, z.literal('')]).optional(),
  to: z.union([date, z.literal('')]).optional(),
});
