import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBagShopping } from '@fortawesome/free-solid-svg-icons';

// Signe distinctif des comptes boutique : une pastille ronde avec une vitrine.
// Il remplace le mot « vendeur » partout où l'on montre une personne.
export function SellerBadge({ className = '' }) {
  return <span className={`seller-badge ${className}`.trim()} title="Compte boutique" role="img" aria-label="Compte boutique"><FontAwesomeIcon icon={faBagShopping} /></span>;
}

// Même signe, posé sur le coin d'une photo de profil (le parent doit être en position relative).
export function SellerAvatarMark() {
  return <span className="seller-avatar-mark" title="Compte boutique" role="img" aria-label="Compte boutique"><FontAwesomeIcon icon={faBagShopping} /></span>;
}
