import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faArrowRight, faBell, faCheckDouble, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../app/AppContext.js';
import { dateGroup, friendlyDate, fullDate } from '../lib/dates.js';
import { notificationKind } from '../features/notifications/notificationKinds.js';
import { PushBanner } from '../components/InstallApp.jsx';

const FILTERS = [
  { id: 'all', label: 'Toutes' },
  { id: 'unread', label: 'Non lues' },
  { id: 'orders', label: 'Commandes' },
  { id: 'announcements', label: 'Annonces' },
  { id: 'account', label: 'Mon compte' }
];

function groupByDate(items) {
  const groups = new Map();
  for (const item of items) {
    const key = dateGroup(item.created_at);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.entries()];
}

function KindIcon({ kind, size = '' }) {
  return <span className={`notif-icon tone-${kind.tone}${size ? ` is-${size}` : ''}`} aria-hidden="true"><FontAwesomeIcon icon={kind.icon} /></span>;
}

export function NotificationsPage() {
  const { databaseNotifications, markNotificationsRead, navigate, profile, resetAuthForm, route } = useApp();
  const [filter, setFilter] = useState('all');
  const all = useMemo(() => databaseNotifications || [], [databaseNotifications]);
  const opened = route.id ? all.find(item => item.id === route.id) : null;
  useEffect(() => {
    if (opened && !opened.read_at) markNotificationsRead([opened.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened?.id, opened?.read_at]);

  if (!profile) {
    return <div className="page-container content-page narrow-page notif-page">
      <div className="empty-state notif-empty"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Connectez-vous pour voir vos notifications</h3><p>Suivez vos commandes, vos litiges et les annonces de SokoTN.</p><button className="button button-primary" type="button" onClick={() => { resetAuthForm({ mode: 'login' }); navigate('#/compte'); }}>Se connecter</button></div>
    </div>;
  }

  // Détail d'une notification
  if (route.id) {
    const kind = opened ? notificationKind(opened) : null;
    return <div className="page-container content-page narrow-page notif-page">
      <button className="button button-ghost button-sm notification-back" type="button" onClick={() => navigate('#/notifications')}><FontAwesomeIcon icon={faArrowLeft} /> Toutes les notifications</button>
      {!opened ? <div className="empty-state notif-empty"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Notification introuvable</h3><p>Elle a peut-être été supprimée ou elle est trop ancienne.</p></div>
        : <article className={`card notif-detail tone-${kind.tone}`}>
          <header>
            <KindIcon kind={kind} size="lg" />
            <div><span className="notif-kind">{kind.label}</span><time dateTime={opened.created_at} title={fullDate(opened.created_at)}>{friendlyDate(opened.created_at)}</time></div>
          </header>
          <h1>{opened.title}</h1>
          {opened.body ? <p className="notif-detail-body">{opened.body}</p> : <p className="muted-text">Pas de détail supplémentaire.</p>}
          <footer>
            <small>Reçue le {fullDate(opened.created_at)}</small>
            {opened.link && <button className="button button-primary" type="button" onClick={() => navigate(opened.link)}>{kind.action}<FontAwesomeIcon icon={faArrowRight} /></button>}
          </footer>
        </article>}
    </div>;
  }

  const unread = all.filter(item => !item.read_at);
  const counts = Object.fromEntries(FILTERS.map(item => [item.id, item.id === 'all' ? all.length : item.id === 'unread' ? unread.length : all.filter(entry => notificationKind(entry).filter === item.id).length]));
  const visibleFilters = FILTERS.filter(item => item.id === 'all' || counts[item.id] > 0 || item.id === filter);
  const list = all.filter(item => filter === 'all' || (filter === 'unread' ? !item.read_at : notificationKind(item).filter === filter));

  return <div className="page-container content-page narrow-page notif-page">
    <header className="notif-head">
      <div>
        <p className="eyebrow">Restez informé</p>
        <h1>Notifications</h1>
        <p className="notif-summary">{unread.length ? <><b>{unread.length}</b> non lue{unread.length > 1 ? 's' : ''} sur {all.length}</> : all.length ? 'Vous êtes à jour.' : 'Rien pour le moment.'}</p>
      </div>
      {unread.length > 0 && <button className="button button-outline button-sm" type="button" onClick={() => markNotificationsRead(unread.map(item => item.id))}><FontAwesomeIcon icon={faCheckDouble} /> Tout marquer comme lu</button>}
    </header>
    <PushBanner />

    {all.length > 0 && <div className="notif-filters" role="tablist" aria-label="Filtrer les notifications">
      {visibleFilters.map(item => <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className={filter === item.id ? 'is-active' : ''} onClick={() => setFilter(item.id)}>
        {item.label}{item.id !== 'all' && counts[item.id] > 0 && <b>{counts[item.id]}</b>}
      </button>)}
    </div>}

    {list.length ? <div className="notif-groups">{groupByDate(list).map(([group, items]) => <section key={group}>
      <h2 className="notif-group-title">{group}</h2>
      <div className="notif-list">{items.map(notification => {
        const kind = notificationKind(notification);
        return <button type="button" className={`notif-item${notification.read_at ? '' : ' is-unread'}`} key={notification.id} onClick={() => navigate(`#/notifications/${notification.id}`)}>
          <KindIcon kind={kind} />
          <span className="notif-item-text">
            <span className="notif-item-meta"><span className={`notif-kind tone-${kind.tone}`}>{kind.label}</span><time dateTime={notification.created_at} title={fullDate(notification.created_at)}>{friendlyDate(notification.created_at)}</time></span>
            <strong>{notification.title}</strong>
            {notification.body && <span className="notif-item-body">{notification.body}</span>}
          </span>
          {!notification.read_at && <span className="notif-dot" aria-label="Non lue" />}
          <FontAwesomeIcon className="notif-chevron" icon={faChevronRight} />
        </button>;
      })}</div>
    </section>)}</div>
      : <div className="empty-state notif-empty"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span>
        <h3>{all.length ? 'Rien dans cette catégorie' : 'Aucune notification'}</h3>
        <p>{all.length ? 'Choisissez un autre filtre pour voir vos notifications.' : 'Les nouvelles de vos commandes et les annonces de SokoTN apparaîtront ici.'}</p>
        {all.length > 0 && <button className="button button-outline" type="button" onClick={() => setFilter('all')}>Voir toutes les notifications</button>}
      </div>}
  </div>;
}
