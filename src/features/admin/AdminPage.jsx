import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faArrowRight, faBars, faBell, faBellSlash, faBolt, faBoxOpen, faBullhorn, faCircle, faClipboardList,
  faFlag, faGaugeHigh, faGear, faIdCard, faPercent, faReceipt, faRotateLeft, faShieldHalved, faStar, faStore,
  faUsers, faWallet, faXmark, faCheckDouble, faChevronRight
} from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { supabase } from '../../lib/supabase.js';
import { ADMIN_SECTIONS, EVENT_FAMILIES, NOTIFIED_EVENTS, formatFc, timeAgo } from './adminConfig.js';
import { Avatar, DataTable, Modal, SectionHeader, StateBlock, rpc, useRpc } from './adminKit.jsx';
import { dateGroup, fullDate } from '../../lib/dates.js';
import { notificationKind } from '../notifications/notificationKinds.js';
import { SellerBadge } from '../../components/SellerMark.jsx';
import './admin.css';

const AdminModeration = lazy(() => import('./AdminModeration.jsx'));
const AdminTeam = lazy(() => import('./AdminTeam.jsx'));
const AdminSettings = lazy(() => import('./AdminSettings.jsx'));
const AdminKyc = lazy(() => import('./AdminKyc.jsx'));

const ICONS = {
  gauge: faGaugeHigh, bolt: faBolt, bell: faBell, users: faUsers, idcard: faIdCard, store: faStore, box: faBoxOpen, star: faStar,
  flag: faFlag, receipt: faReceipt, rotate: faRotateLeft, wallet: faWallet, percent: faPercent, bullhorn: faBullhorn,
  shield: faShieldHalved, gear: faGear, clipboard: faClipboardList
};

const MODERATION_SECTIONS = ['utilisateurs', 'boutiques', 'produits', 'avis', 'stories', 'commandes', 'retours', 'retraits', 'promos', 'annonces'];

export function AdminPage() {
  const { adminAccess, adminLoading, databaseNotifications, profile, sessionLoading, route, navigate } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [counts, setCounts] = useState({});
  const permissions = useMemo(() => new Set(adminAccess?.permissions || []), [adminAccess]);
  const sections = useMemo(() => ADMIN_SECTIONS.filter(section => !section.permission || permissions.has(section.permission)), [permissions]);
  const current = sections.find(section => section.id === route.id) || sections.find(section => section.id === 'tableau') || sections[0];
  const unreadAdmin = (databaseNotifications || []).filter(item => !item.read_at).length;

  // Compteurs « à traiter » affichés dans le menu.
  const refreshCounts = useCallback(async () => {
    if (!permissions.has('dashboard.view')) return;
    try {
      const data = await rpc('admin_dashboard', { p_period: '24h' });
      setCounts(data || {});
    } catch { /* le tableau de bord affiche l'erreur */ }
  }, [permissions]);
  useEffect(() => {
    void refreshCounts();
    const timer = window.setInterval(() => void refreshCounts(), 60000);
    return () => window.clearInterval(timer);
  }, [refreshCounts, route.id]);

  useEffect(() => { setMenuOpen(false); }, [route.id, route.sub]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = event => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  if (sessionLoading || (adminLoading && !adminAccess)) return <div className="page-container admin-gate"><StateBlock loading /></div>;
  if (!profile) return <div className="page-container admin-gate"><div className="admin-gate-card"><FontAwesomeIcon icon={faShieldHalved} /><h1>Espace administrateur</h1><p>Connectez-vous avec votre compte habituel (client ou vendeur) pour accéder à l’administration.</p><button className="button button-primary" type="button" onClick={() => navigate('#/compte')}>Se connecter</button></div></div>;
  if (!adminAccess || !current) return <div className="page-container admin-gate"><div className="admin-gate-card"><FontAwesomeIcon icon={faShieldHalved} /><h1>Accès réservé</h1><p>Votre compte ne fait pas partie de l’équipe d’administration.</p><button className="button button-outline" type="button" onClick={() => navigate('#/')}>Retour à l’accueil</button></div></div>;

  const go = id => navigate(`#/admin/${id}`);
  const can = permission => permissions.has(permission);
  let lastGroup = '';

  const menu = <nav className="admin-menu" aria-label="Pages de l’administration">
    {sections.map(section => {
      const groupTitle = section.group && section.group !== lastGroup ? section.group : '';
      if (section.group) lastGroup = section.group;
      const badge = section.id === 'notifications' ? unreadAdmin : section.badge ? Number(counts[section.badge] || 0) : 0;
      return <div key={section.id}>
        {groupTitle && <p className="admin-menu-group">{groupTitle}</p>}
        <button type="button" className={section.id === current.id ? 'is-active' : ''} aria-current={section.id === current.id ? 'page' : undefined} onClick={() => go(section.id)}>
          <FontAwesomeIcon icon={ICONS[section.icon]} fixedWidth /><span>{section.label}</span>{badge > 0 && <b>{badge > 99 ? '99+' : badge}</b>}
        </button>
      </div>;
    })}
  </nav>;

  return <div className={`admin-shell${menuOpen ? ' is-menu-open' : ''}`}>
    <aside id="admin-sidebar" className="admin-sidebar" aria-label="Menu de l’administration">
      <div className="admin-brand"><span className="admin-brand-mark">S</span><div><strong>SokoTN</strong><small>Console d’administration</small></div>
        <button className="admin-sidebar-close" type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)}><FontAwesomeIcon icon={faXmark} /></button></div>
      {menu}
      <div className="admin-sidebar-foot">
        <div className="admin-identity">
          <Avatar src={profile.profilePhoto || profile.shopLogo} name={profile.name} size={36} />
          <div><strong>{profile.name || 'Administrateur'}</strong><small className={adminAccess.isSuper ? 'is-super' : ''}>{adminAccess.roleLabel}</small></div>
        </div>
        <button className="admin-exit" type="button" onClick={() => navigate('#/')}><FontAwesomeIcon icon={faArrowLeft} /> Retour au site</button>
      </div>
    </aside>
    <button className="admin-scrim" type="button" tabIndex={menuOpen ? 0 : -1} aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />
    <div className="admin-main">
      <header className="admin-topbar">
        <button className="admin-menu-button" type="button" aria-expanded={menuOpen} aria-controls="admin-sidebar" aria-label="Ouvrir le menu" onClick={() => setMenuOpen(open => !open)}>
          <FontAwesomeIcon icon={faBars} />
        </button>
        <div className="admin-topbar-title"><small>Administration</small><strong>{current.label}</strong></div>
        <a className="admin-topbar-link" href="#/"><FontAwesomeIcon icon={faArrowLeft} /> <span>Voir le site</span></a>
        <button className="admin-topbar-bell" type="button" aria-label={`Mes notifications${unreadAdmin ? `, ${unreadAdmin} non lues` : ''}`} onClick={() => go('notifications')}><FontAwesomeIcon icon={faBell} />{unreadAdmin > 0 && <b>{unreadAdmin > 9 ? '9+' : unreadAdmin}</b>}</button>
        <span className="admin-topbar-user"><Avatar src={profile.profilePhoto || profile.shopLogo} name={profile.name} size={34} /></span>
      </header>
    <section className="admin-content">
      <Suspense fallback={<StateBlock loading />}>
        {current.id === 'tableau' && <AdminDashboard go={go} can={can} />}
        {current.id === 'activite' && <><AdminActivity isSuper={adminAccess.isSuper} />{route.sub && <ActivityModal id={route.sub} go={go} can={can} onClose={() => navigate('#/admin/activite')} />}</>}
        {current.id === 'notifications' && <AdminNotifications go={go} can={can} />}
        {current.id === 'kyc' && <AdminKyc onChange={refreshCounts} />}
        {MODERATION_SECTIONS.includes(current.id) && <AdminModeration section={current.id} can={can} sub={route.sub} onChange={refreshCounts} />}
        {current.id === 'equipe' && <AdminTeam />}
        {['parametres', 'audit'].includes(current.id) && <AdminSettings section={current.id} />}
      </Suspense>
    </section>
    </div>
  </div>;
}

/* ------------------------------ Tableau de bord ------------------------------ */
const PERIODS = [
  { id: '24h', label: '24 h', text: 'sur les dernières 24 heures' },
  { id: '7d', label: '7 jours', text: 'sur les 7 derniers jours' },
  { id: '30d', label: '30 jours', text: 'sur les 30 derniers jours' },
  { id: '90d', label: '90 jours', text: 'sur les 90 derniers jours' },
  { id: 'all', label: 'Tout', text: 'depuis le lancement' }
];

function bucketLabel(at, unit) {
  const date = new Date(at);
  if (unit === 'hour') return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (unit === 'month') return date.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
  if (unit === 'week') return `sem. du ${date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}`;
  return date.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' });
}

function Bars({ series, field, label, unit, money = false }) {
  const values = (series || []).map(item => Number(item[field]) || 0);
  const max = Math.max(1, ...values);
  const total = values.reduce((sum, value) => sum + value, 0);
  return <figure className="admin-bars">
    <figcaption><span>{label}</span><strong>{money ? formatFc(total) : total.toLocaleString('fr-FR')}</strong></figcaption>
    <div className="admin-bars-track" role="img" aria-label={`${label} : ${money ? formatFc(total) : total}`}>
      {(series || []).map(item => <span key={item.at} title={`${bucketLabel(item.at, unit)} : ${money ? formatFc(item[field]) : item[field]}`} style={{ height: `${Math.max(3, ((Number(item[field]) || 0) / max) * 100)}%` }} className={Number(item[field]) ? '' : 'is-zero'} />)}
    </div>
    <div className="admin-bars-axis"><span>{series?.length ? bucketLabel(series[0].at, unit) : ''}</span><span>{series?.length ? bucketLabel(series[series.length - 1].at, unit) : ''}</span></div>
  </figure>;
}

function AdminDashboard({ go, can }) {
  const [period, setPeriod] = useState(() => localStorage.getItem('sokotn.admin.period') || '7d');
  const { data, loading, error, reload } = useRpc('admin_dashboard', { p_period: period }, [period]);
  const periodInfo = PERIODS.find(item => item.id === period) || PERIODS[1];
  const choose = id => { setPeriod(id); try { localStorage.setItem('sokotn.admin.period', id); } catch { /* ignoré */ } };
  const header = <SectionHeader title="Tableau de bord" description={`Synthèse ${periodInfo.text}.`}>
    <div className="admin-segmented" role="radiogroup" aria-label="Période">{PERIODS.map(item => <button key={item.id} type="button" role="radio" aria-checked={period === item.id} className={period === item.id ? 'is-active' : ''} onClick={() => choose(item.id)}>{item.label}</button>)}</div>
    <button className="button button-outline button-sm" type="button" onClick={reload} disabled={loading}>Actualiser</button>
  </SectionHeader>;
  if (!data) return <>{header}<StateBlock loading={loading} error={error} onRetry={reload} /></>;

  const kpis = [
    { label: 'Nouveaux clients', value: data.newClients, hint: `${data.clients.toLocaleString('fr-FR')} clients au total` },
    { label: 'Nouveaux vendeurs', value: data.newSellers, hint: `${data.sellers.toLocaleString('fr-FR')} vendeurs · ${data.shopsCertified} certifiés` },
    { label: 'Commandes', value: data.orders, hint: `${data.ordersDelivered} livrées · ${data.ordersCancelled} annulées` },
    { label: 'Montant commandé', value: formatFc(data.revenue), hint: `${formatFc(data.revenueDelivered)} livrés · panier moyen ${formatFc(data.averageBasket)}` },
    { label: 'Nouveaux produits', value: data.newProducts, hint: `${data.products.toLocaleString('fr-FR')} produits en ligne` },
    { label: 'Utilisateurs actifs', value: data.activeUsers, hint: `${data.logins} connexions` },
    { label: 'Messages échangés', value: data.messages, hint: `${data.conversations} nouvelles discussions · contenu privé` },
    { label: 'Avis et KYC', value: data.reviews, hint: `avis publiés · ${data.kycSubmitted} KYC envoyés` }
  ];
  const todo = [
    { id: 'kyc', permission: 'shops.certify', count: data.pendingCertifications, label: 'KYC à vérifier' },
    { id: 'stories', permission: 'stories.moderate', count: data.pendingReports, label: 'Stories signalées' },
    { id: 'retraits', permission: 'payouts.view', count: data.pendingPayouts, label: 'Retraits à payer' },
    { id: 'retours', permission: 'returns.manage', count: data.pendingReturns, label: 'Retours en attente' },
    { id: 'commandes', permission: 'orders.view', count: data.ordersPending, label: 'Commandes en cours' },
    { id: 'utilisateurs', permission: 'users.view', count: data.blockedUsers, label: 'Comptes bloqués' },
    { id: 'boutiques', permission: 'shops.view', count: data.shopsSuspended, label: 'Boutiques suspendues' }
  ].filter(item => can(item.permission));

  return <>
    {header}
    <div className={`admin-kpis${loading ? ' is-loading' : ''}`}>{kpis.map(kpi => <article key={kpi.label} className="admin-kpi"><span>{kpi.label}</span><strong>{typeof kpi.value === 'number' ? kpi.value.toLocaleString('fr-FR') : kpi.value}</strong><small>{kpi.hint}</small></article>)}</div>
    <div className="admin-dash-grid">
      <div className="admin-card"><Bars series={data.series} field="signups" label="Inscriptions" unit={data.unit} /></div>
      <div className="admin-card"><Bars series={data.series} field="orders" label="Commandes" unit={data.unit} /></div>
      <div className="admin-card"><Bars series={data.series} field="revenue" label="Montant commandé" unit={data.unit} money /></div>
    </div>
    <div className="admin-dash-grid two">
      <div className="admin-card admin-todo">
        <h3>À traiter maintenant</h3>
        {todo.map(item => <button key={item.label} type="button" onClick={() => go(item.id)} className={item.count > 0 ? 'has-items' : ''}><span>{item.label}</span><b>{item.count}</b><FontAwesomeIcon icon={faArrowRight} /></button>)}
      </div>
      <div className="admin-card admin-top">
        <h3>Meilleures boutiques {periodInfo.text}</h3>
        {data.topShops?.length ? <ol>{data.topShops.map(shop => <li key={shop.id}><Avatar src={shop.logoUrl} name={shop.name} size={32} /><span><strong>{shop.name}</strong><small>{shop.orders} commande{shop.orders > 1 ? 's' : ''}</small></span><b>{formatFc(shop.revenue)}</b></li>)}</ol> : <p className="admin-hint">Aucune vente sur cette période.</p>}
      </div>
    </div>
  </>;
}

/* ------------------------------ Activité en direct ------------------------------ */
function AdminActivity({ isSuper }) {
  const { adminAccess, navigate, setAdminAccess, setNotice } = useApp();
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
        setItems(current => current.some(item => item.id === event.id) ? current : [{ ...event, isNew: true }, ...current].slice(0, 300));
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
    { id: 'order.', label: 'Commandes' }, { id: 'certification.', label: 'KYC' }, { id: 'story.', label: 'Stories' }, { id: 'message.', label: 'Messages' },
    { id: 'conversation.', label: 'Discussions' }, { id: 'payout.', label: 'Retraits' }, { id: 'return.', label: 'Retours' }, { id: 'review.', label: 'Avis' }, { id: 'coupon.', label: 'Promos' }
  ];

  return <>
    <SectionHeader title="Activité en direct" description={isSuper ? 'Chaque action des utilisateurs apparaît ici. Seules les actions qui demandent une intervention vous sont notifiées. Touchez une ligne pour voir le détail.' : 'Chaque action des utilisateurs apparaît ici en temps réel. Touchez une ligne pour voir le détail.'}>
      <span className={`admin-live${live ? ' is-on' : ''}`}><FontAwesomeIcon icon={faCircle} /> {live ? 'En direct' : 'Connexion…'}</span>
      <button className="button button-outline button-sm" type="button" onClick={() => setMutedOpen(open => !open)}><FontAwesomeIcon icon={faBellSlash} /> Notifications</button>
    </SectionHeader>
    {mutedOpen && <div className="admin-card admin-muted">
      <h3>Quelles actions doivent vous être notifiées ?</h3>
      <p>Vous n’êtes notifié que des actions qui demandent une intervention{isSuper ? '' : ' liée à votre rôle'}. Décochez celles que vous ne voulez pas recevoir : elles restent visibles ici.</p>
      <div className="admin-muted-grid">{NOTIFIED_EVENTS.map(item => <label key={item.id} className="admin-check"><input type="checkbox" checked={!muted.has(item.id)} onChange={event => setMuted(current => { const next = new Set(current); if (event.target.checked) next.delete(item.id); else next.add(item.id); return next; })} />{item.label}</label>)}</div>
      <div className="button-row"><button className="button button-primary button-sm" type="button" disabled={savingMuted} onClick={saveMuted}>{savingMuted ? 'Enregistrement…' : 'Enregistrer'}</button><button className="button button-ghost button-sm" type="button" onClick={() => setMuted(new Set())}>Tout activer</button></div>
    </div>}
    <div className="admin-chips">{families.map(item => <button key={item.id} type="button" className={family === item.id ? 'is-active' : ''} onClick={() => setFamily(item.id)}>{item.label}</button>)}</div>
    <StateBlock loading={loading && !items.length} error={error} empty={!loading && !error && !items.length} emptyText="Aucune activité pour l’instant." />
    {items.length > 0 && <DataTable rows={items} rowClassName={item => item.isNew ? 'is-new' : ''} onOpen={item => navigate(`#/admin/activite/${item.id}`)} columns={[
      { label: 'Auteur', render: item => <div className="admin-who"><Avatar src={item.actor_avatar} name={item.actor_name || item.title} size={34} /><div><strong>{item.actor_name || 'Système'}</strong><small>{EVENT_FAMILIES.find(entry => entry.id === item.event_type)?.label || item.event_type}</small></div></div> },
      { label: 'Action', className: 'admin-col-text', render: item => <><strong className="admin-plain">{item.title}</strong><span className="admin-clamp admin-sub">{item.body}</span></> },
      { label: 'Date', render: item => <time dateTime={item.created_at}>{timeAgo(item.created_at)}</time> }
    ]} />}
    {hasMore && <div className="admin-pager"><button className="button button-outline button-sm" type="button" onClick={loadMore}>Voir plus</button></div>}
  </>;
}

const TARGET_SECTION = {
  user: ['utilisateurs', 'users.view'], shop: ['boutiques', 'shops.view'], product: ['produits', 'products.manage'], order: ['commandes', 'orders.view'],
  story: ['stories', 'stories.moderate'], return: ['retours', 'returns.manage'], payout: ['retraits', 'payouts.view'], kyc: ['kyc', 'shops.certify'],
  review: ['avis', 'reviews.moderate'], coupon: ['promos', 'shops.manage']
};

function useActivityEvent(id) {
  return useRpc('admin_activity_event', { p_id: Number(id) }, [id]);
}

function ActivityModal({ id, go, can, onClose }) {
  const { data, loading, error, reload } = useActivityEvent(id);
  const family = data ? EVENT_FAMILIES.find(item => item.id === data.eventType)?.label || data.eventType : '';
  return <Modal wide onClose={onClose} title={data?.title || 'Détail de l’action'} subtitle={data ? `${family} · ${fullDate(data.createdAt)}` : ''}>
    {data ? <ActivityBody data={data} go={go} can={can} /> : <StateBlock loading={loading} error={error} onRetry={reload} />}
  </Modal>;
}

function ActivityBody({ data, go, can }) {
  const { navigate, openStore } = useApp();
  const { actor, target } = data;
  const link = target && TARGET_SECTION[target.kind];
  return <>
    {data.body && <p className="admin-event-body">{data.body}</p>}
    <div className="admin-event-grid">
      <section>
        <h4>Auteur de l’action</h4>
        {actor ? <div className="admin-who"><Avatar src={actor.avatar} name={actor.name} size={44} /><div><strong>{actor.name || 'Sans nom'}{actor.shopId && <SellerBadge />}</strong><small>{actor.email}{actor.phone ? ` · ${actor.phone}` : ''}</small>{actor.shopName && <small>Boutique : {actor.shopName}</small>}{actor.blocked && <small className="danger-text">Compte bloqué</small>}</div></div> : <p className="admin-hint">Action automatique ou compte supprimé.</p>}
        {actor && can('users.view') && <button className="button button-outline button-sm" type="button" onClick={() => navigate(`#/admin/utilisateurs/${actor.id}`)}>Voir la fiche du compte</button>}
      </section>
      <section>
        <h4>Élément concerné</h4>
        {target ? <div className="admin-who">{target.image ? <img className="admin-thumb" src={target.image} alt="" /> : null}<div><strong>{target.title}</strong><small>{target.subtitle}</small></div></div> : <p className="admin-hint">{data.targetId ? 'Cet élément a été supprimé depuis.' : 'Aucun élément lié.'}</p>}
        <div className="button-row">
          {target?.kind === 'shop' && <button className="button button-outline button-sm" type="button" onClick={() => openStore(target.id)}>Voir la vitrine</button>}
          {link && can(link[1]) && <button className="button button-outline button-sm" type="button" onClick={() => go(target.kind === 'user' ? `utilisateurs/${target.id}` : link[0])}>Ouvrir « {ADMIN_SECTIONS.find(section => section.id === link[0])?.label} »</button>}
        </div>
      </section>
    </div>
    {data.related?.length > 0 && <section className="admin-modal-section">
      <h4>Autres actions récentes de ce compte</h4>
      <ol className="admin-feed is-flat">{data.related.map(item => <li key={item.id}><button type="button" className="admin-feed-item" onClick={() => navigate(`#/admin/activite/${item.id}`)}><span /><div><strong>{item.title}</strong><p>{item.body}</p></div><time dateTime={item.createdAt}>{timeAgo(item.createdAt)}</time></button></li>)}</ol>
    </section>}
  </>;
}

function EventInNotification({ id, go, can }) {
  const { data, loading, error, reload } = useActivityEvent(id);
  if (!data) return <StateBlock loading={loading} error={error} onRetry={reload} />;
  return <ActivityBody data={data} go={go} can={can} />;
}

/* ------------------------------ Mes notifications ------------------------------ */
const ADMIN_NOTIF_FILTERS = [
  { id: 'all', label: 'Toutes' },
  { id: 'unread', label: 'Non lues' },
  { id: 'activity', label: 'Actions à traiter' },
  { id: 'other', label: 'Autres' }
];

function AdminNotifications({ go, can }) {
  const { databaseNotifications, markNotificationsRead, navigate } = useApp();
  const [filter, setFilter] = useState('all');
  const [openId, setOpenId] = useState(null);
  const all = databaseNotifications || [];
  const unread = all.filter(item => !item.read_at);
  const matches = (item, id) => id === 'all' || (id === 'unread' ? !item.read_at : id === 'activity' ? item.kind === 'admin' : item.kind !== 'admin');
  const list = all.filter(item => matches(item, filter));
  const opened = all.find(item => item.id === openId);
  const openedKind = opened ? notificationKind(opened) : null;
  const groups = [];
  for (const item of list) {
    const key = dateGroup(item.created_at);
    const group = groups.find(entry => entry[0] === key);
    if (group) group[1].push(item); else groups.push([key, [item]]);
  }

  function open(item) {
    setOpenId(item.id);
    if (!item.read_at) markNotificationsRead([item.id]);
  }

  return <>
    <SectionHeader title="Mes notifications" description="Les actions qui demandent votre intervention et les messages de votre compte. Ouvrez-en une pour voir le détail et agir.">
      {unread.length > 0 && <button className="button button-outline button-sm" type="button" onClick={() => markNotificationsRead(unread.map(item => item.id))}><FontAwesomeIcon icon={faCheckDouble} /> Tout marquer comme lu</button>}
    </SectionHeader>
    <div className="admin-notif-stats">
      <div><span>Non lues</span><strong className={unread.length ? 'is-hot' : ''}>{unread.length}</strong></div>
      <div><span>Actions à traiter</span><strong>{all.filter(item => item.kind === 'admin' && !item.read_at).length}</strong></div>
      <div><span>Reçues au total</span><strong>{all.length}</strong></div>
    </div>
    <div className="admin-chips">{ADMIN_NOTIF_FILTERS.map(item => {
      const count = all.filter(entry => matches(entry, item.id)).length;
      return <button key={item.id} type="button" className={filter === item.id ? 'is-active' : ''} onClick={() => setFilter(item.id)}>{item.label}{item.id !== 'all' && count > 0 && <b>{count}</b>}</button>;
    })}</div>
    <StateBlock empty={!list.length} emptyText={all.length ? 'Rien dans ce filtre.' : 'Aucune notification pour le moment.'} />
    {groups.map(([group, items]) => <section className="admin-notif-group" key={group}>
      <h3>{group}</h3>
      <div className="admin-notif-list">{items.map(item => {
        const kind = notificationKind(item);
        return <button key={item.id} type="button" className={`admin-notif-item${item.read_at ? '' : ' is-unread'}`} onClick={() => open(item)}>
          <span className={`notif-icon tone-${kind.tone}`}><FontAwesomeIcon icon={kind.icon} /></span>
          <span className="admin-notif-text">
            <span className="admin-notif-meta"><span className={`notif-kind tone-${kind.tone}`}>{item.kind === 'admin' ? 'Action à traiter' : kind.label}</span><time dateTime={item.created_at} title={fullDate(item.created_at)}>{timeAgo(item.created_at)}</time></span>
            <strong>{item.title}</strong>
            {item.body && <small>{item.body}</small>}
          </span>
          {!item.read_at && <span className="notif-dot" aria-label="Non lue" />}
          <FontAwesomeIcon className="notif-chevron" icon={faChevronRight} />
        </button>;
      })}</div>
    </section>)}
    {opened && <Modal wide onClose={() => setOpenId(null)} title={opened.title} subtitle={`${opened.kind === 'admin' ? 'Action à traiter' : openedKind.label} · reçue ${timeAgo(opened.created_at).replace(/^./, letter => letter.toLowerCase())} (${fullDate(opened.created_at)})`}
      media={<span className={`notif-icon is-lg tone-${openedKind.tone}`}><FontAwesomeIcon icon={openedKind.icon} /></span>}
      footer={opened.link && opened.kind !== 'admin' ? <button className="button button-primary" type="button" onClick={() => { setOpenId(null); navigate(opened.link); }}>Ouvrir <FontAwesomeIcon icon={faArrowRight} /></button> : null}>
      {opened.event_id ? <EventInNotification id={opened.event_id} go={target => { setOpenId(null); go(target); }} can={can} /> : <p className="admin-event-body">{opened.body || 'Pas de détail supplémentaire.'}</p>}
    </Modal>}
  </>;
}
