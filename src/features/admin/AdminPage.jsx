import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faBolt, faBoxOpen, faBullhorn, faClipboardList, faFlag, faGaugeHigh, faGear, faReceipt,
  faRotateLeft, faShieldHalved, faStore, faUsers, faWallet, faBellSlash, faCircle, faArrowRight
} from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { supabase } from '../../lib/supabase.js';
import { ADMIN_SECTIONS, EVENT_FAMILIES, formatFc, timeAgo } from './adminConfig.js';
import { Avatar, SectionHeader, StateBlock, rpc, useRpc } from './adminKit.jsx';
import './admin.css';

const AdminModeration = lazy(() => import('./AdminModeration.jsx'));
const AdminTeam = lazy(() => import('./AdminTeam.jsx'));
const AdminSettings = lazy(() => import('./AdminSettings.jsx'));

const ICONS = {
  gauge: faGaugeHigh, bolt: faBolt, users: faUsers, store: faStore, box: faBoxOpen, flag: faFlag, receipt: faReceipt,
  rotate: faRotateLeft, wallet: faWallet, bullhorn: faBullhorn, shield: faShieldHalved, gear: faGear, clipboard: faClipboardList
};

export function AdminPage() {
  const { adminAccess, adminLoading, profile, sessionLoading, route, navigate } = useApp();
  const permissions = useMemo(() => new Set(adminAccess?.permissions || []), [adminAccess]);
  const sections = useMemo(() => ADMIN_SECTIONS.filter(section => permissions.has(section.permission) || section.also?.some(item => permissions.has(item))), [permissions]);
  const current = sections.find(section => section.id === route.id) || sections[0];

  if (sessionLoading || adminLoading) return <div className="page-container admin-gate"><StateBlock loading /></div>;
  if (!profile) return <div className="page-container admin-gate"><div className="admin-gate-card"><FontAwesomeIcon icon={faShieldHalved} /><h1>Espace administrateur</h1><p>Connectez-vous avec votre compte habituel (client ou vendeur) pour accéder à l’administration.</p><button className="button button-primary" type="button" onClick={() => navigate('#/compte')}>Se connecter</button></div></div>;
  if (!adminAccess || !current) return <div className="page-container admin-gate"><div className="admin-gate-card"><FontAwesomeIcon icon={faShieldHalved} /><h1>Accès réservé</h1><p>Votre compte ne fait pas partie de l’équipe d’administration de SokoTN.</p><button className="button button-outline" type="button" onClick={() => navigate('#/')}>Retour à l’accueil</button></div></div>;

  const go = id => navigate(`#/admin/${id}`);
  const can = permission => permissions.has(permission);

  return <div className="admin-shell">
    <aside className="admin-sidebar" aria-label="Sections de l’administration">
      <div className="admin-identity">
        <Avatar src={profile.profilePhoto || profile.shopLogo} name={profile.name} size={42} />
        <div><strong>{profile.name || 'Administrateur'}</strong><small className={adminAccess.isSuper ? 'is-super' : ''}>{adminAccess.roleLabel}</small></div>
      </div>
      <nav>
        {sections.map(section => <button key={section.id} type="button" className={section.id === current.id ? 'is-active' : ''} aria-current={section.id === current.id ? 'page' : undefined} onClick={() => go(section.id)}>
          <FontAwesomeIcon icon={ICONS[section.icon]} fixedWidth /><span>{section.label}</span>
        </button>)}
      </nav>
      <button className="admin-exit" type="button" onClick={() => navigate('#/')}><FontAwesomeIcon icon={faArrowLeft} /> Retour à l’application</button>
    </aside>
    <div className="admin-mobile-tabs" role="tablist" aria-label="Sections">
      {sections.map(section => <button key={section.id} type="button" role="tab" aria-selected={section.id === current.id} className={section.id === current.id ? 'is-active' : ''} onClick={() => go(section.id)}><FontAwesomeIcon icon={ICONS[section.icon]} /> {section.label}</button>)}
    </div>
    <section className="admin-content">
      <Suspense fallback={<StateBlock loading />}>
        {current.id === 'tableau' && <AdminDashboard go={go} can={can} />}
        {current.id === 'activite' && <AdminActivity isSuper={adminAccess.isSuper} />}
        {['utilisateurs', 'boutiques', 'produits', 'stories', 'commandes', 'retours', 'retraits', 'annonces'].includes(current.id) && <AdminModeration section={current.id} can={can} />}
        {current.id === 'equipe' && <AdminTeam />}
        {['parametres', 'audit'].includes(current.id) && <AdminSettings section={current.id} />}
      </Suspense>
    </section>
  </div>;
}

function MiniBars({ data, label }) {
  const max = Math.max(1, ...(data || []).map(item => item.count));
  return <figure className="admin-bars" aria-label={label}>
    <figcaption>{label}</figcaption>
    <div className="admin-bars-track">
      {(data || []).map(item => <span key={item.day} title={`${new Date(item.day).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })} : ${item.count}`} style={{ height: `${Math.max(4, (item.count / max) * 100)}%` }} />)}
    </div>
    <div className="admin-bars-axis"><span>il y a 14 j</span><span>aujourd’hui</span></div>
  </figure>;
}

function AdminDashboard({ go, can }) {
  const { data, loading, error, reload } = useRpc('admin_dashboard', {});
  if (!data) return <><SectionHeader title="Tableau de bord" description="Vue d’ensemble de SokoTN." /><StateBlock loading={loading} error={error} onRetry={reload} /></>;
  const kpis = [
    { label: 'Clients', value: data.clients, hint: `+${data.newUsers7d} inscrits en 7 jours` },
    { label: 'Vendeurs', value: data.sellers, hint: `${data.shopsCertified} boutiques certifiées` },
    { label: 'Produits en ligne', value: data.products, hint: `${data.shopsActive} boutiques actives` },
    { label: 'Commandes', value: data.ordersTotal, hint: `${data.ordersToday} aujourd’hui · ${data.ordersPending} en cours` },
    { label: 'Ventes livrées', value: formatFc(data.revenueDelivered), hint: `${formatFc(data.revenue30d)} commandés sur 30 jours` },
    { label: 'Messages (7 j)', value: data.messages7d, hint: 'Contenu privé, jamais affiché' }
  ];
  const todo = [
    { id: 'boutiques', permission: 'shops.certify', count: data.pendingCertifications, label: 'Certifications à examiner' },
    { id: 'stories', permission: 'stories.moderate', count: data.pendingReports, label: 'Stories signalées' },
    { id: 'retraits', permission: 'payouts.view', count: data.pendingPayouts, label: 'Retraits à traiter' },
    { id: 'retours', permission: 'returns.manage', count: data.pendingReturns, label: 'Retours en attente' },
    { id: 'utilisateurs', permission: 'users.view', count: data.blockedUsers, label: 'Comptes bloqués' },
    { id: 'boutiques', permission: 'shops.view', count: data.shopsSuspended, label: 'Boutiques suspendues' }
  ].filter(item => can(item.permission));
  return <>
    <SectionHeader title="Tableau de bord" description="Vue d’ensemble de SokoTN, mise à jour à chaque ouverture."><button className="button button-outline button-sm" type="button" onClick={reload}>Actualiser</button></SectionHeader>
    <div className="admin-kpis">{kpis.map(kpi => <article key={kpi.label} className="admin-kpi"><span>{kpi.label}</span><strong>{typeof kpi.value === 'number' ? kpi.value.toLocaleString('fr-FR') : kpi.value}</strong><small>{kpi.hint}</small></article>)}</div>
    <div className="admin-dash-grid">
      <div className="admin-card"><MiniBars data={data.signupsByDay} label="Inscriptions par jour" /></div>
      <div className="admin-card"><MiniBars data={data.ordersByDay} label="Commandes par jour" /></div>
      <div className="admin-card admin-todo">
        <h3>À traiter</h3>
        {todo.map(item => <button key={item.label} type="button" onClick={() => go(item.id)} className={item.count > 0 ? 'has-items' : ''}><span>{item.label}</span><b>{item.count}</b><FontAwesomeIcon icon={faArrowRight} /></button>)}
      </div>
    </div>
  </>;
}

function AdminActivity({ isSuper }) {
  const { adminAccess, setAdminAccess, setNotice } = useApp();
  const [family, setFamily] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [mutedOpen, setMutedOpen] = useState(false);
  const [muted, setMuted] = useState(() => new Set(adminAccess?.mutedEvents || []));
  const [savingMuted, setSavingMuted] = useState(false);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    rpc('admin_activity', { p_limit: 60, p_type: family })
      .then(data => { if (active) { setItems(data || []); setHasMore((data || []).length === 60); setError(''); } })
      .catch(issue => { if (active) setError(issue.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [family]);

  useEffect(() => {
    if (!supabase) return undefined;
    const channel = supabase.channel(`admin-activity-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_events' }, payload => {
        const event = payload.new;
        if (family && !event.event_type.startsWith(family)) return;
        setItems(current => current.some(item => item.id === event.id) ? current : [event, ...current].slice(0, 300));
      })
      .subscribe(status => setLive(status === 'SUBSCRIBED'));
    return () => { void supabase.removeChannel(channel); };
  }, [family]);

  async function loadMore() {
    const last = items[items.length - 1];
    if (!last) return;
    try {
      const data = await rpc('admin_activity', { p_limit: 60, p_before: last.id, p_type: family });
      setItems(current => [...current, ...(data || [])]);
      setHasMore((data || []).length === 60);
    } catch (issue) { setNotice(issue.message); }
  }

  async function saveMuted() {
    setSavingMuted(true);
    try {
      const list = [...muted];
      await rpc('admin_set_muted_events', { p_events: list });
      setAdminAccess(current => current ? { ...current, mutedEvents: list } : current);
      setNotice('Préférences de notification enregistrées.');
      setMutedOpen(false);
    } catch (issue) { setNotice(issue.message); } finally { setSavingMuted(false); }
  }

  const families = [
    { id: '', label: 'Tout' }, { id: 'user.', label: 'Comptes' }, { id: 'shop.', label: 'Boutiques' }, { id: 'product.', label: 'Produits' },
    { id: 'order.', label: 'Commandes' }, { id: 'story.', label: 'Stories' }, { id: 'message.', label: 'Messages' },
    { id: 'payout.', label: 'Retraits' }, { id: 'return.', label: 'Retours' }, { id: 'certification.', label: 'Certifications' }, { id: 'review.', label: 'Avis' }
  ];

  return <>
    <SectionHeader title="Activité en direct" description={isSuper ? 'Chaque action des utilisateurs apparaît ici et vous est notifiée (sauf les types mis en sourdine).' : 'Chaque action des utilisateurs apparaît ici en temps réel.'}>
      <span className={`admin-live${live ? ' is-on' : ''}`}><FontAwesomeIcon icon={faCircle} /> {live ? 'En direct' : 'Connexion…'}</span>
      {isSuper && <button className="button button-outline button-sm" type="button" onClick={() => setMutedOpen(open => !open)}><FontAwesomeIcon icon={faBellSlash} /> Notifications</button>}
    </SectionHeader>
    {mutedOpen && <div className="admin-card admin-muted">
      <h3>Quelles actions doivent vous être notifiées ?</h3>
      <p>Par défaut, vous recevez une notification pour chaque action, sans exception. Décochez les types trop fréquents (ils restent visibles ici).</p>
      <div className="admin-muted-grid">{EVENT_FAMILIES.map(item => <label key={item.id} className="admin-check"><input type="checkbox" checked={!muted.has(item.id)} onChange={event => setMuted(current => { const next = new Set(current); if (event.target.checked) next.delete(item.id); else next.add(item.id); return next; })} />{item.label}</label>)}</div>
      <div className="button-row"><button className="button button-primary button-sm" type="button" disabled={savingMuted} onClick={saveMuted}>{savingMuted ? 'Enregistrement…' : 'Enregistrer'}</button><button className="button button-ghost button-sm" type="button" onClick={() => setMuted(new Set())}>Tout activer</button></div>
    </div>}
    <div className="admin-chips">{families.map(item => <button key={item.id} type="button" className={family === item.id ? 'is-active' : ''} onClick={() => setFamily(item.id)}>{item.label}</button>)}</div>
    <StateBlock loading={loading && !items.length} error={error} empty={!loading && !error && !items.length} emptyText="Aucune activité pour l’instant." />
    {items.length > 0 && <ol className="admin-feed">
      {items.map(item => <li key={item.id} className={`admin-feed-item kind-${item.event_type.split('.')[0]}`}>
        <Avatar src={item.actor_avatar} name={item.actor_name || item.title} size={34} />
        <div><strong>{item.title}</strong><p>{item.body}</p></div>
        <time dateTime={item.created_at}>{timeAgo(item.created_at)}</time>
      </li>)}
    </ol>}
    {hasMore && <div className="admin-pager"><button className="button button-outline button-sm" type="button" onClick={loadMore}>Voir plus</button></div>}
  </>;
}
