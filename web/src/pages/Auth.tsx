import { useEffect, useState } from 'react';
import { LangSwitch } from '../lang';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import type { Me } from '../App';
import { Kompi, Soil } from '../art';
import { Button, Form, useToast, type Values } from '../ui';

export function Auth({ onLogin }: { onLogin: (u: Me) => void }) {
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>('login'); const [mail, setMail] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null); const toast = useToast();
  useEffect(() => { document.title = 'Connexion | COMPOSTE PLUS'; }, []);
  const go = (m: typeof mode) => { setMode(m); setError(null); };
  const call = async (path: string, body: Values, then: (r: any) => void) => { setBusy(true); setError(null); try { then(await api('POST', path, body)); } catch (e) { setError(e as ApiError); } finally { setBusy(false); } };
  const pwd = { k: 'password', label: mode === 'reset' ? 'Nouveau mot de passe' : 'Mot de passe', type: 'password' as const, required: true, autoComplete: mode === 'reset' ? 'new-password' : 'current-password', hint: mode === 'reset' ? 'Au moins 8 caractères, avec une lettre et un chiffre.' : undefined };
  return <div className="login"><main className="box"><Link className="brand" to="/"><img src="/logo.png" alt="" />COMPOSTE PLUS</Link><LangSwitch />
    {mode === 'login' && <><div><h1>Connexion</h1><p className="sub">Espace des administrateurs, agents de collecte et gestionnaires de centre.</p></div><Form key="l" fields={[{ k: 'email', label: 'Adresse e-mail', type: 'email', required: true, autoComplete: 'username' }, pwd]} initial={{ email: mail }} submit="Se connecter" busy={busy} error={error} onSubmit={(v) => call('/auth/login', v, (r) => onLogin(r.user))} /><Button kind="ghost" onClick={() => go('forgot')}>Mot de passe oublié ?</Button></>}
    {mode === 'forgot' && <><div><h1>Mot de passe oublié</h1><p className="sub">Saisissez votre adresse e-mail pour recevoir un code de récupération.</p></div><Form key="f" fields={[{ k: 'email', label: 'Adresse e-mail', type: 'email', required: true, autoComplete: 'username' }]} submit="Envoyer le code" busy={busy} error={error} onSubmit={(v) => call('/auth/forgot-password', v, (r) => { setMail(v.email); toast(r.message); go('reset'); })} /><Button kind="ghost" onClick={() => go('login')}>Retour à la connexion</Button></>}
    {mode === 'reset' && <><div><h1>Nouveau mot de passe</h1><p className="sub">Saisissez le code à 6 chiffres envoyé à {mail}. Il est valable 15 minutes.</p></div><Form key="r" fields={[{ k: 'code', label: 'Code de récupération', required: true, autoComplete: 'one-time-code' }, pwd]} submit="Modifier le mot de passe" busy={busy} error={error} onSubmit={(v) => call('/auth/reset-password', { ...v, email: mail }, (r) => { toast(r.message); go('login'); })} /><Button kind="ghost" onClick={() => go('login')}>Retour à la connexion</Button></>}
  </main><div className="scene" aria-hidden><Soil /><Kompi pose="salut" size={520} /><p>Vos déchets d'aujourd'hui, la terre de demain.</p></div></div>;
}
