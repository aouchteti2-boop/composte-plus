import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';

export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>) { super(message); }
}
export const notFound = (what = 'Élément') => new AppError(404, 'INTROUVABLE', `${what} introuvable.`);
export const forbidden = (m = "Vous n'êtes pas autorisé à effectuer cette opération.") => new AppError(403, 'INTERDIT', m);
export const conflict = (m: string, code = 'CONFLIT') => new AppError(409, code, m);
export const invalid = (field: string, m: string) => new AppError(400, 'DONNEES_INVALIDES', m, { [field]: m });

const PG: Record<string, [number, string, string]> = {
  '23505': [409, 'DOUBLON', 'Cet enregistrement existe déjà.'],
  '23503': [409, 'REFERENCE_INVALIDE', "Un élément lié n'existe pas ou est encore utilisé."],
  '23514': [400, 'DONNEES_INVALIDES', 'Une valeur ne respecte pas les règles de la base de données.'],
  '22003': [400, 'DONNEES_INVALIDES', 'Une valeur numérique est trop grande.'],
  CP001: [409, 'LOT_NON_TERMINE', "Ce lot n'est pas ouvert à la distribution."],
  CP002: [409, 'STOCK_INSUFFISANT', 'La quantité dépasse le stock disponible.'],
  CP003: [409, 'INTRANT_EXCESSIF', 'La quantité dépasse la masse collectée encore disponible.'],
};

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ code: err.code, message: err.message, fields: err.fields });
  }
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const i of err.issues) fields[i.path.join('.') || '_'] ??= i.message;
    return res.status(400).json({ code: 'DONNEES_INVALIDES', message: 'Certaines informations sont manquantes ou incorrectes.', fields });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ code: 'FICHIER_INVALIDE', message: err.code === 'LIMIT_FILE_SIZE' ? 'La photo ne doit pas dépasser 5 Mo.' : "L'envoi du fichier a échoué." });
  }
  const mapped = PG[err?.code];
  if (mapped) return res.status(mapped[0]).json({ code: mapped[1], message: mapped[2] });
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
    return res.status(400).json({ code: 'REQUETE_INVALIDE', message: 'Le contenu de la requête est illisible ou trop volumineux.' });
  }
  console.error(err);
  res.status(500).json({ code: 'ERREUR_INTERNE', message: 'Une erreur interne est survenue. Réessayez dans un instant.' });
}
