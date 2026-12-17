// Types de notification : icône, couleur et libellé, communs aux utilisateurs et à l'admin.
import { faBell, faBolt, faBoxOpen, faBullhorn, faIdCard, faRotateLeft, faShieldHalved, faStar, faWallet } from '@fortawesome/free-solid-svg-icons';

export const NOTIFICATION_KINDS = {
  order: { icon: faBoxOpen, label: 'Commande', action: 'Voir mes commandes', tone: 'blue', filter: 'orders' },
  return: { icon: faRotateLeft, label: 'Litige', action: 'Voir le litige', tone: 'orange', filter: 'orders' },
  announcement: { icon: faBullhorn, label: 'Annonce de SokoTN', action: 'Ouvrir', tone: 'brand', filter: 'announcements' },
  kyc: { icon: faIdCard, label: 'Vérification d’identité', action: 'Ouvrir mon espace vendeur', tone: 'violet', filter: 'account' },
  payout: { icon: faWallet, label: 'Retrait', action: 'Ouvrir mon espace vendeur', tone: 'green', filter: 'account' },
  moderation: { icon: faShieldHalved, label: 'Modération', action: 'Ouvrir', tone: 'orange', filter: 'account' },
  review: { icon: faStar, label: 'Avis client', action: 'Voir l’avis', tone: 'amber', filter: 'account' },
  admin: { icon: faBolt, label: 'Activité de l’application', action: 'Voir le détail', tone: 'slate', filter: 'activity' }
};

const DEFAULT_KIND = { icon: faBell, label: 'Information', action: 'Ouvrir', tone: 'slate', filter: 'account' };

export function notificationKind(notification) {
  return NOTIFICATION_KINDS[notification?.kind] || DEFAULT_KIND;
}
