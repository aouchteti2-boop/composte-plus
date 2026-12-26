// Crée le premier administrateur : npm run admin -- "Nom complet" email@exemple.tn "+216 00 000 000"
// Le mot de passe est lu dans la variable ADMIN_PASSWORD, pour ne pas rester dans l'historique du terminal.
import bcrypt from 'bcryptjs';
import { pool } from './lib/db.js';
import { email, password, phone, text } from './lib/validate.js';
import { migrate } from './migrate.js';

const [name, mail, tel] = process.argv.slice(2);
try {
  const n = text('Nom', 120, 2).parse(name), m = email.parse(mail), t = phone.parse(tel), p = password.parse(process.env.ADMIN_PASSWORD);
  await migrate();
  await pool.query("INSERT INTO users (full_name,email,phone,password_hash,role_code,user_type,address) VALUES ($1,$2,$3,$4,'ADMIN','PROFESSIONNEL','Administration')", [n, m, t, await bcrypt.hash(p, 12)]);
  console.log('Administrateur créé :', m);
} catch (e: any) {
  console.error('Création impossible :', e.issues?.map((i: any) => i.message).join(' ') ?? (e.code === '23505' ? 'adresse e-mail déjà utilisée.' : e.message));
  process.exitCode = 1;
} finally { await pool.end(); }
