import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { LangSwitch } from '../lang';
import { disablePush, enablePush, pushEnabled, pushSupported } from '../push';
import { get } from '../api';
import { Category } from '../art';
import { useCan, useMe } from '../App';
import { plural } from '../format';
import { Active, Button, Form, Modal, PageHead, Query, Table, Tabs, useAction, useFilters } from '../ui';

export function Parametres() {
  const f = useFilters(); const can = useCan(); const tab = f.values.onglet ?? 'profil'; const tabs: [string, string][] = [['profil', 'Mon profil']]; if (can('categories.manage')) tabs.push(['categories', 'Catégories de déchets']); if (can('content.manage')) tabs.push(['annonces', 'Annonces']);
  return <><PageHead title="Paramètres" />{tabs.length > 1 && <Tabs f={f} tabs={tabs} />}{tab === 'categories' && can('categories.manage') ? <Categories /> : tab === 'annonces' && can('content.manage') ? <Announce /> : <Profile />}</>;
}
function Profile() {
  const me = useMe(); const p = useAction({ done: 'Profil modifié.' }); const [k, setK] = useState(0); const w = useAction({ done: 'Mot de passe modifié.', after: () => setK((x) => x + 1) });
  return <div className="halves"><section className="panel"><h2>Mes informations</h2><p className="lead">{me.email}, {me.role_label}</p><Form initial={me} submit="Enregistrer" busy={p.busy} error={p.error} onSubmit={(v) => p.run('PATCH', '/auth/me', v)} fields={[{ k: 'full_name', label: 'Nom complet', required: true, full: true }, { k: 'phone', label: 'Téléphone', type: 'tel', required: true }, { k: 'address', label: 'Adresse', required: true }]} /></section><Device />
    <section className="panel"><h2>Mot de passe</h2><p className="lead">Vos autres appareils seront déconnectés.</p><Form key={k} submit="Modifier le mot de passe" busy={w.busy} error={w.error} onSubmit={(v) => w.run('POST', '/auth/change-password', v)} fields={[{ k: 'current_password', label: 'Mot de passe actuel', type: 'password', required: true, full: true, autoComplete: 'current-password' }, { k: 'password', label: 'Nouveau mot de passe', type: 'password', required: true, full: true, autoComplete: 'new-password', hint: 'Au moins 8 caractères, avec une lettre et un chiffre.' }]} /></section></div>;
}
/** Réglages propres à cet appareil : langue et notifications. */
function Device() {
  const [on, setOn] = useState<boolean | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); useEffect(() => { pushEnabled().then(setOn).catch(() => setOn(false)); }, []);
  const toggle = async () => { setBusy(true); setErr(''); try { if (on) { await disablePush(); setOn(false); } else { await enablePush(); setOn(true); } } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <section className="panel"><h2>Cet appareil</h2><div className="device"><span><b>Notifications</b><small>{on ? 'Vous êtes prévenu même quand le site est fermé.' : pushSupported() ? 'Soyez prévenu même quand le site est fermé.' : "Ce navigateur ne permet pas les notifications. Sur iPhone, ajoutez d'abord le site à l'écran d'accueil."}</small></span>{pushSupported() && <Button kind={on ? 'plain' : 'primary'} busy={busy} onClick={toggle}>{on ? 'Désactiver' : 'Activer'}</Button>}</div>{err && <p className="field-error">{err}</p>}
    <div className="device"><span><b>Langue</b><small>L'affichage change sur cet appareil seulement.</small></span><LangSwitch /></div></section>;
}
function Categories() {
  const [e, setE] = useState<any>(null); const q = useQuery({ queryKey: ['categories', 'all'], queryFn: () => get<any[]>('/categories?all=true') }); const act = useAction({ done: 'Catégorie enregistrée.', after: () => setE(null) }); const close = () => { setE(null); act.reset(); };
  return <><div className="filters"><Button onClick={() => setE({ is_active: true })}>Ajouter une catégorie</Button></div><Query q={q}>{(rows) => <section className="panel flush"><Table rows={rows} onRow={setE} cols={[{ h: 'Libellé', c: (r) => <Category label={r.label} /> }, { h: 'Description', c: (r) => r.description }, { h: 'Consigne de tri', c: (r) => r.guidance }, { h: 'État', c: (r) => <Active on={r.is_active} /> }]} /></section>}</Query>
    {e && <Modal title={e.id ? 'Modifier la catégorie' : 'Ajouter une catégorie'} onClose={close}><Form initial={e} submit="Enregistrer" busy={act.busy} error={act.error} onCancel={close} onSubmit={(v) => act.run(e.id ? 'PUT' : 'POST', '/categories' + (e.id ? `/${e.id}` : ''), v)} fields={[{ k: 'label', label: 'Libellé', required: true, full: true }, { k: 'description', label: 'Description', type: 'textarea', rows: 2 }, { k: 'guidance', label: 'Consigne de tri', type: 'textarea', rows: 2, hint: 'Affichée au producteur lors de sa déclaration.' }, { k: 'is_active', label: 'Catégorie proposée aux producteurs', type: 'check' }]} /></Modal>}</>;
}
function Announce() {
  const [k, setK] = useState(0); const act = useAction<{ recipients: number }>({ done: (r) => `Annonce envoyée à ${plural(r.recipients, 'utilisateur')}.`, after: () => setK((x) => x + 1) });
  return <section className="panel" style={{ maxWidth: 640 }}><h2>Envoyer une annonce</h2><p className="lead">Chaque destinataire la recevra dans ses notifications. Une annonce envoyée ne peut pas être retirée.</p><Form key={k} initial={{ role: 'TOUS' }} submit="Envoyer l'annonce" busy={act.busy} error={act.error} onSubmit={(v) => act.run('POST', '/notifications/announce', v)} fields={[{ k: 'role', label: 'Destinataires', type: 'select', required: true, full: true, options: [['TOUS', 'Tous les utilisateurs'], ['PRODUCTEUR', 'Producteurs de déchets'], ['BENEFICIAIRE', 'Bénéficiaires'], ['COLLECTEUR', 'Agents de collecte'], ['GESTIONNAIRE', 'Gestionnaires de centre']] }, { k: 'title', label: 'Titre', required: true, full: true }, { k: 'message', label: 'Message', type: 'textarea', required: true }]} /></section>;
}
