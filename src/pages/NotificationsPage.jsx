import { useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faArrowRight, faBell, faBolt, faBoxOpen, faBullhorn, faIdCard, faLock, faShieldHalved, faStar, faWallet } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../app/AppContext.js';
import { dateGroup, friendlyDate, fullDate } from '../lib/dates.js';

const KIND = {
  admin: { icon: faBolt, label: 'Activité de l’application', action: 'Voir le détail de l’action' },
  kyc: { icon: faIdCard, label: 'Vérification d’identité', action: 'Ouvrir mon espace vendeur' },
  payout: { icon: faWallet, label: 'Retrait', action: 'Ouvrir mon espace vendeur' },
  moderation: { icon: faShieldHalved, label: 'Modération', action: 'Ouvrir' },
  order: { icon: faBoxOpen, label: 'Commande', action: 'Voir mes commandes' },
  review: { icon: faStar, label: 'Avis client', action: 'Voir l’avis' },
  announcement: { icon: faBullhorn, label: 'Annonce de SokoTN', action: 'Ouvrir' },
  security: { icon: faLock, label: 'Sécurité du compte', action: 'Ouvrir mon compte' }
};

function kindOf(notification) {
  return KIND[notification.kind] || { icon: faBell, label: 'Notification', action: 'Ouvrir' };
}

function groupByDate(items) {
  const groups = new Map();
  for (const item of items) {
    const key = dateGroup(item.created_at);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.entries()];
}

export function NotificationsPage() {
  const { databaseNotifications, markNotificationsRead, navigate, profile, resetAuthForm, route } = useApp();
  const opened = route.id ? databaseNotifications.find(item => item.id === route.id) : null;
  useEffect(() => {
    if (opened && !opened.read_at) markNotificationsRead([opened.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened?.id, opened?.read_at]);
  if (!profile) {
    return <div className="page-container content-page narrow-page">
      <div className="page-heading"><p className="eyebrow">Restez informé</p><h1>Notifications</h1></div>
      <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Connectez-vous pour voir vos notifications</h3><p>Suivez vos commandes et les nouveautés de vos boutiques.</p><button className="button button-primary" type="button" onClick={() => { resetAuthForm({ mode: 'login' }); navigate('#/compte'); }}>Se connecter</button></div>
    </div>;
  }

  // Détail d'une notification
  if (route.id) {
    const notification = opened;
    const kind = notification ? kindOf(notification) : null;
    return <div className="page-container content-page narrow-page">
      <button className="button button-ghost button-sm notification-back" type="button" onClick={() => navigate('#/notifications')}><FontAwesomeIcon icon={faArrowLeft} /> Toutes les notifications</button>
      {!notification ? <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Notification introuvable</h3><p>Elle a peut-être été supprimée ou elle est trop ancienne.</p></div>
        : <article className="card notification-detail">
          <header><span className="notification-detail-icon"><FontAwesomeIcon icon={kind.icon} /></span><div><p className="eyebrow">{kind.label}</p><time dateTime={notification.created_at}>{friendlyDate(notification.created_at)} · {fullDate(notification.created_at)}</time></div></header>
          <h1>{notification.title}</h1>
          {notification.body ? <p className="notification-detail-body">{notification.body}</p> : <p className="muted-text">Pas de détail supplémentaire.</p>}
          {notification.link && <button className="button button-primary" type="button" onClick={() => navigate(notification.link)}>{kind.action}<FontAwesomeIcon icon={faArrowRight} /></button>}
        </article>}
    </div>;
  }

  const unread = databaseNotifications.filter(item => !item.read_at);
  return <div className="page-container content-page narrow-page">
    <div className="page-heading"><p className="eyebrow">Restez informé</p><h1>Notifications</h1>{unread.length > 0 && <button className="link-button" type="button" onClick={() => markNotificationsRead(unread.map(item => item.id))}>Tout marquer comme lu</button>}</div>
    {databaseNotifications.length ? <div className="notification-groups">{groupByDate(databaseNotifications).map(([group, items]) => <section key={group}>
      <h2 className="notification-group-title">{group}</h2>
      <div className="card list-group notification-list">{items.map(notification => {
        const kind = kindOf(notification);
        return <button type="button" className={`notification-row${notification.read_at ? '' : ' is-unread'}`} key={notification.id} onClick={() => navigate(`#/notifications/${notification.id}`)}>
          <span className="list-row-icon"><FontAwesomeIcon icon={kind.icon} /></span>
          <div><strong>{notification.title}</strong>{notification.body && <p>{notification.body}</p>}</div>
          <time dateTime={notification.created_at} title={fullDate(notification.created_at)}>{friendlyDate(notification.created_at)}</time>
        </button>;
      })}</div>
    </section>)}</div>
      : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Aucune notification</h3><p>Les mises à jour de vos commandes apparaîtront ici.</p></div>}
  </div>;
}
