import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Bell, BookOpen, Building2, ClipboardList, Factory, History, LayoutDashboard, Layers, LogOut, Menu, Settings, Sprout, Target, CloudOff, Map as MapIcon, ScanLine, Trophy, Truck, Users as UsersIcon } from 'lucide-react';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { api, ApiError, get } from './api';
import { Avatar } from './art';
import { Auth } from './pages/Auth';
import { Batches, BatchDetail } from './pages/Batches';
import { Collections, CollectionDetail } from './pages/Collections';
import { Articles } from './pages/Content';
import { Declarations, DeclarationDetail } from './pages/Declarations';
import { Distributions } from './pages/Distributions';
import { Legal, LEGAL_PAGES } from './pages/Legal';
import { Journal, Notifications } from './pages/Misc';
import { Parametres } from './pages/Settings';
import { MapPage, Ranking, Scanner } from './pages/Places';
import { LangSwitch } from './lang';
import { discard, flush, forget, useOffline } from './offline';
import { disablePush } from './push';
import { num, plural } from './format';
import { Actors, Centres, Users } from './pages/People';
import { Button, Empty, ErrorBox, Loading, useToast } from './ui';

const Landing = lazy(() => import('./pages/Landing').then((m) => ({ default: m.Landing })));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Reports = lazy(() => import('./pages/Stats').then((m) => ({ default: m.Reports })));
const Odd = lazy(() => import('./pages/Stats').then((m) => ({ default: m.Odd })));

export type Me = { id: number; full_name: string; email: string; phone: string; address: string; role_code: string; role_label: string; permissions: string[]; organization_name: string | null };
const MeCtx = createContext<Me>(null!);
export const useMe = () => useContext(MeCtx);
export const useCan = () => { const me = useMe(); return (...p: string[]) => p.some((x) => me.permissions.includes(x)); };

const NAV: { to: string; label: string; icon: typeof Bell; perm: string[]; group?: string }[] = [
  { to: '/tableau-de-bord', label: 'Tableau de bord', icon: LayoutDashboard, perm: ['stats.view'] },
  { to: '/declarations', label: 'Déclarations', icon: ClipboardList, perm: ['declarations.manage'], group: 'Opérations' },
  { to: '/carte', label: 'Carte', icon: MapIcon, perm: ['collections.manage', 'collections.perform', 'batches.manage'], group: 'Opérations' },
  { to: '/collectes', label: 'Demandes de collecte', icon: Truck, perm: ['collections.manage', 'collections.perform', 'batches.manage'], group: 'Opérations' },
  { to: '/lots', label: 'Lots de compost', icon: Layers, perm: ['batches.manage'], group: 'Opérations' },
  { to: '/distribution', label: 'Distribution du compost', icon: Sprout, perm: ['distributions.manage'], group: 'Opérations' },
  { to: '/centres', label: 'Centres de compostage', icon: Factory, perm: ['centres.manage'], group: 'Réseau' },
  { to: '/acteurs', label: 'Acteurs', icon: Building2, perm: ['actors.manage'], group: 'Réseau' },
  { to: '/utilisateurs', label: 'Utilisateurs', icon: UsersIcon, perm: ['users.manage'], group: 'Réseau' },
  { to: '/statistiques', label: 'Statistiques et rapports', icon: BarChart3, perm: ['stats.view'], group: 'Analyse' },
  { to: '/classement', label: 'Classement', icon: Trophy, perm: ['stats.view', 'collections.perform', 'batches.manage'], group: 'Analyse' },
  { to: '/odd', label: 'Objectifs et ODD', icon: Target, perm: ['stats.view'], group: 'Analyse' },
  { to: '/contenu', label: 'Contenu éducatif', icon: BookOpen, perm: ['content.manage'], group: 'Analyse' },
  { to: '/journal', label: "Journal d'activité", icon: History, perm: ['logs.view'], group: 'Analyse' },
];

export function App() {
  const loc = useLocation();
  const qc = useQueryClient();
  const me = useQuery<Me | null, ApiError>({ queryKey: ['me'], queryFn: () => get<Me>('/auth/me').catch((e) => { if (e.status === 401) return null; throw e; }), staleTime: Infinity });
  // Change d'utilisateur en vidant les données du précédent. La requête "me" est conservée car l'écran l'observe.
  const setMe = useCallback((u: Me | null) => { qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' }); qc.setQueryData(['me'], u); }, [qc]);
  useEffect(() => { const h = () => setMe(null); window.addEventListener('session-expiree', h); return () => window.removeEventListener('session-expiree', h); }, [setMe]);
  if (me.error) return <div className="content"><ErrorBox error={me.error} retry={me.refetch} /></div>;
  if (me.data === undefined) return <Loading />;
  // Visiteur : page d'accueil publique. Toute autre adresse demande une connexion, puis s'ouvre normalement.
  if (LEGAL_PAGES.includes(loc.pathname.slice(1))) return <Legal page={loc.pathname.slice(1)} />;
  if (!me.data) return <Routes><Route path="/" element={<Suspense fallback={<Loading />}><Landing /></Suspense>} /><Route path="*" element={<Auth onLogin={setMe} />} /></Routes>;
  return <MeCtx.Provider value={me.data}><Shell me={me.data} logout={async () => { try { await disablePush().catch(() => {}); await api('POST', '/auth/logout'); } finally { await forget(); setMe(null); } }} /></MeCtx.Provider>;
}

function Shell({ me, logout }: { me: Me; logout: () => void }) {
  const [open, setOpen] = useState(false); const loc = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  const notif = useQuery({ queryKey: ['notifications', 'count'], queryFn: () => get('/notifications?size=1'), refetchInterval: 30_000 });
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get('/meta'), staleTime: Infinity });
  const items = NAV.filter((n) => n.perm.some((p) => me.permissions.includes(p)));
  const allowed = (...p: string[]) => p.some((x) => me.permissions.includes(x));
  // Les producteurs et bénéficiaires utilisent l'application Android.
  if (!items.length) return <div className="login"><div className="box"><Empty title="Votre espace est sur l'application Android" pose="salut">Ce site est réservé aux équipes de COMPOSTE PLUS. Connectez-vous à l'application mobile avec le même compte.</Empty><Button kind="plain" onClick={logout}>Se déconnecter</Button></div></div>;
  const R = (path: string, perm: string[], el: React.ReactNode) => allowed(...perm) ? <Route path={path} element={el} /> : null;
  return <div className="shell">
    <aside className={`side ${open ? 'open' : ''}`} id="menu"><NavLink className="brand" to="/"><img src="/logo.png" alt="" />COMPOSTE PLUS</NavLink>
      {items.map((n, i) => <div key={n.to}>{n.group && n.group !== items[i - 1]?.group && <div className="group">{n.group}</div>}<NavLink className="nav" to={n.to}><n.icon size={19} aria-hidden />{n.label}</NavLink></div>)}<div className="group">Compte</div><NavLink className="nav" to="/parametres"><Settings size={19} aria-hidden />Paramètres</NavLink><div className="layers" aria-hidden><svg viewBox="0 0 268 74" preserveAspectRatio="none"><path d="M0 14C50 4 90 24 140 13S230 6 268 15V74H0Z" fill="#147a4c" /><path d="M0 32C50 23 100 42 150 31S230 27 268 34V74H0Z" fill="#a58545" /><path d="M0 48C60 40 100 57 150 47S230 44 268 51V74H0Z" fill="#7d5330" /><path d="M0 62C60 56 110 69 160 61S230 59 268 64V74H0Z" fill="#54341b" /></svg></div></aside>
    {open && <div className="veil" onClick={() => setOpen(false)} />}
    <div className="main">{meta.data?.demo && <div className="demo">Base de démonstration : les comptes et les opérations affichés sont fictifs.</div>}
      <div className="top"><button className="icon menu" aria-label="Ouvrir le menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(true)}><Menu /></button>
        <LangSwitch className="compact" /><NavLink className="icon bell" to="/scanner" aria-label="Scanner un code" title="Scanner un code"><ScanLine size={21} /></NavLink><NavLink className="icon bell" to="/notifications" aria-label={`Notifications, ${notif.data?.unread ?? 0} non lues`}><Bell size={21} />{notif.data?.unread > 0 && <span className="dot">{notif.data.unread > 99 ? '99+' : notif.data.unread}</span>}</NavLink>
        <NavLink className="who" to="/parametres"><Avatar name={me.full_name} big /><span>{me.full_name}<small>{me.role_label}</small></span></NavLink><button className="icon" aria-label="Se déconnecter" title="Se déconnecter" onClick={logout}><LogOut size={20} /></button></div>
      <OfflineBar user={me.id} /><main className="content"><Suspense fallback={<Loading />}><Routes>
        <Route path="/" element={<Navigate to={items[0].to} replace />} /><Route path="/connexion" element={<Navigate to={items[0].to} replace />} />
        {R('/tableau-de-bord', ['stats.view'], <Dashboard />)}{R('/declarations', ['declarations.manage'], <Declarations />)}<Route path="/declarations/:id" element={<DeclarationDetail />} />
        <Route path="/collectes" element={<Collections />} /><Route path="/collectes/:id" element={<CollectionDetail />} />
        {R('/lots', ['batches.manage'], <Batches />)}{R('/lots/:id', ['batches.manage'], <BatchDetail />)}{R('/distribution', ['distributions.manage'], <Distributions />)}
        {R('/centres', ['centres.manage'], <Centres />)}{R('/acteurs', ['actors.manage'], <Actors />)}{R('/utilisateurs', ['users.manage'], <Users />)}
        {R('/carte', ['collections.manage', 'collections.perform', 'batches.manage'], <MapPage />)}<Route path="/scanner" element={<Scanner />} />{R('/classement', ['stats.view', 'collections.perform', 'batches.manage'], <Ranking />)}
        {R('/statistiques', ['stats.view'], <Reports />)}{R('/odd', ['stats.view'], <Odd />)}{R('/contenu', ['content.manage'], <Articles />)}{R('/journal', ['logs.view'], <Journal />)}
        <Route path="/notifications" element={<Notifications />} /><Route path="/parametres" element={<Parametres />} />
        <Route path="*" element={<Empty title="Page introuvable" pose="dodo">Cette page n'existe pas ou ne vous est pas accessible. Utilisez le menu pour continuer.</Empty>} />
      </Routes></Suspense></main></div></div>;
}

/** Signale l'absence de réseau et envoie les pesées gardées dès qu'il revient. */
function OfflineBar({ user }: { user: number }) {
  const { online, list } = useOffline(); const qc = useQueryClient(); const toast = useToast(); const mine = list.filter((p) => p.user === user); const wait = mine.filter((p) => !p.error); const bad = mine.filter((p) => p.error);
  useEffect(() => {
    const go = async () => { const n = await flush(user, async (p) => { await api('POST', `/collections/${p.request}/confirm`, p.body); }); if (n) { await qc.invalidateQueries(); toast(plural(n, 'pesée envoyée', 'pesées envoyées') + '.'); } };
    go(); const id = setInterval(() => { if (navigator.onLine) go(); }, 30_000); addEventListener('online', go); return () => { clearInterval(id); removeEventListener('online', go); };
  }, [user, qc, toast]);
  if (online && !mine.length) return null;
  return <div className="offbar" role="status">{!online && <p><CloudOff size={18} aria-hidden />Pas de réseau. Vous voyez les dernières données gardées sur cet appareil.</p>}{wait.length > 0 && <p>{plural(wait.length, 'pesée attend', 'pesées attendent')} le réseau.</p>}
    {bad.map((p) => <p key={p.id} className="refused"><span>COL-{String(p.request).padStart(5, '0')}, {num(p.kg)} kg : {p.error}</span><Button kind="plain" onClick={() => discard(p.id)}>Supprimer cette pesée</Button></p>)}</div>;
}
