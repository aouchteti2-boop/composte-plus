import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { get, qs, type Page } from '../api';
import { Person } from '../art';
import { action, dateTime, details, ENTITY_PATH } from '../format';
import { Button, Empty, FilterDates, Filters, PageHead, Pager, Query, SearchBox, Table, useAction, useFilters } from '../ui';

export function Journal() {
  const f = useFilters(); const q = useQuery({ queryKey: ['logs', f.values], queryFn: () => get<Page<any>>('/logs' + qs({ size: 50, ...f.values })) });
  return <><PageHead title="Journal d'activité" sub="Chaque opération importante est enregistrée avec son auteur et sa date." /><Filters f={f}><SearchBox f={f} label="Nom de l'utilisateur" /><FilterDates f={f} /></Filters><Query q={q}>{(d) => <section className="panel flush"><Table rows={d.items} empty="Aucune activité" cols={[{ h: 'Opération', c: (r) => { const p = ENTITY_PATH[r.entity_type] as ((id: number) => string) | undefined; return p && r.entity_id ? <Link to={p(r.entity_id)}>{action(r.action)}</Link> : action(r.action); } }, { h: 'Utilisateur', c: (r) => (r.user_name ? <Person name={r.user_name} /> : '–') }, { h: 'Détails', c: (r) => details(r.details) || '–' }, { h: 'Date', c: (r) => dateTime(r.created_at) }]} /><Pager {...d} onPage={(p) => f.set('page', String(p))} /></section>}</Query></>;
}
export function Notifications() {
  const f = useFilters(); const q = useQuery({ queryKey: ['notifications', f.page], queryFn: () => get<Page<any> & { unread: number }>(`/notifications?page=${f.page}`) }); const act = useAction({});
  return <Query q={q}>{(d) => <><PageHead title="Notifications">{d.unread > 0 && <Button kind="plain" busy={act.busy} onClick={() => act.run('POST', '/notifications/read')}>Tout marquer comme lu</Button>}</PageHead><section className="panel flush">{d.items.length ? d.items.map((n) => { const p = ENTITY_PATH[n.entity_type] as ((id: number) => string) | undefined; return <div key={n.id} className={`notif ${n.read_at ? '' : 'unread'}`}><div><strong>{p ? <Link to={p(n.entity_id)} onClick={() => !n.read_at && act.run('POST', '/notifications/read', { ids: [n.id] })}>{n.title}</Link> : n.title}</strong><p>{n.message}</p></div><small>{dateTime(n.created_at)}</small></div>; }) : <Empty title="Aucune notification">Les événements qui vous concernent apparaîtront ici.</Empty>}<Pager {...d} onPage={(p) => f.set('page', String(p))} /></section></>}</Query>;
}
