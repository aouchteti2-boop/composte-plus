import nodemailer from 'nodemailer';
import { config } from './config.js';

const transport = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null;

export async function sendMail(to: string, subject: string, body: string) {
  if (transport) return void (await transport.sendMail({ from: config.mailFrom, to, subject, text: body }));
  // Sans SMTP, le message n'est affiché qu'en développement : un code ne doit jamais apparaître dans des journaux de production.
  if (config.isProd) console.error("SMTP_URL n'est pas configuré : e-mail non envoyé.");
  else if (!config.isTest) console.log(`\n--- E-mail (développement) pour ${to} ---\n${subject}\n${body}\n---\n`);
}
