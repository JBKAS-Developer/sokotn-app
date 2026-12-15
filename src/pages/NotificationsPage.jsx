// Généré à partir de main.jsx : NotificationsPage.
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../app/AppContext.js';

export function NotificationsPage() {
  const { databaseNotifications, navigate, profile, resetAuthForm } = useApp();
  return <div className="page-container content-page narrow-page">
    <div className="page-heading"><p className="eyebrow">Restez informé</p><h1>Notifications</h1></div>
    {!profile ? <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Connectez-vous pour voir vos notifications</h3><p>Suivez vos commandes et les nouveautés de vos boutiques.</p><button className="button button-primary" type="button" onClick={() => { resetAuthForm({ mode: 'login' }); navigate('#/compte'); }}>Se connecter</button></div>
      : databaseNotifications.length ? <div className="card list-group notification-list">{databaseNotifications.map(notification => <article className={`notification-row${notification.read_at ? '' : ' is-unread'}`} key={notification.id}>
        <span className="list-row-icon"><FontAwesomeIcon icon={faBell} /></span>
        <div><strong>{notification.title}</strong>{notification.body && <p>{notification.body}</p>}</div>
        <time dateTime={notification.created_at}>{new Date(notification.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</time>
      </article>)}</div>
        : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Aucune notification</h3><p>Les mises à jour de vos commandes apparaîtront ici.</p></div>}
  </div>;
}
