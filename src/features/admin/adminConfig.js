import { friendlyDate } from '../../lib/dates.js';
// Catalogue des permissions de l'espace administrateur (doit correspondre à
// public.admin_permission_catalog() côté base de données).
export const PERMISSIONS = [
  { id: 'dashboard.view', group: 'Vue d’ensemble', label: 'Voir le tableau de bord', can: 'Voir les chiffres clés : inscriptions, commandes, chiffre d’affaires, tâches en attente.', cannot: 'Ne modifie rien.' },
  { id: 'activity.view', group: 'Vue d’ensemble', label: 'Voir l’activité en direct', can: 'Suivre en temps réel les actions des utilisateurs (inscriptions, connexions, commandes, produits…).', cannot: 'Ne voit jamais le contenu des messages privés.' },
  { id: 'users.view', group: 'Utilisateurs', label: 'Consulter les comptes', can: 'Rechercher un utilisateur et voir son nom, son e-mail, son téléphone, son type de compte et sa date d’inscription.', cannot: 'Ne peut pas bloquer ni modifier un compte.' },
  { id: 'users.manage', group: 'Utilisateurs', label: 'Bloquer / débloquer des comptes (super administrateur uniquement)', can: 'Réservé au super administrateur : bloquer un compte avec un motif (connexion impossible, boutique masquée) puis le rétablir.', cannot: 'Les autres rôles ne peuvent jamais bloquer un compte, même avec cette case. Personne ne peut bloquer son propre compte ni un super administrateur.' },
  { id: 'shops.view', group: 'Boutiques', label: 'Consulter les boutiques', can: 'Voir toutes les boutiques, leur propriétaire, leurs produits et leurs ventes.', cannot: 'Ne peut pas suspendre une boutique.' },
  { id: 'shops.manage', group: 'Boutiques', label: 'Suspendre des boutiques et codes promo', can: 'Masquer une boutique aux clients et la remettre en ligne, désactiver un code promo abusif. Le vendeur est prévenu.', cannot: 'Ne touche pas aux vérifications KYC.' },
  { id: 'shops.certify', group: 'Boutiques', label: 'Vérifier les KYC', can: 'Voir les pièces d’identité envoyées par les vendeurs, accepter ou refuser la vérification (le vendeur reçoit une notification et un e-mail).', cannot: 'Ne peut pas suspendre une boutique.' },
  { id: 'products.manage', group: 'Contenu', label: 'Modérer les produits', can: 'Voir tous les produits et retirer (archiver) un produit interdit ou trompeur, puis le rétablir.', cannot: 'Ne modifie pas le prix ni la description d’un vendeur.' },
  { id: 'reviews.moderate', group: 'Contenu', label: 'Modérer les avis clients', can: 'Lire tous les avis et supprimer un avis injurieux, faux ou hors sujet. L’auteur est prévenu.', cannot: 'Ne peut pas modifier le texte d’un avis.' },
  { id: 'stories.moderate', group: 'Contenu', label: 'Modérer les stories', can: 'Voir les stories signalées, les supprimer ou classer les signalements.', cannot: 'Aucun accès aux commandes ni à l’argent.' },
  { id: 'orders.view', group: 'Commandes et argent', label: 'Consulter les commandes', can: 'Voir toutes les commandes : client, boutique, montant, adresse de livraison, statut.', cannot: 'Ne peut pas annuler une commande.' },
  { id: 'orders.manage', group: 'Commandes et argent', label: 'Annuler des commandes', can: 'Annuler une commande non livrée (fraude, litige).', cannot: 'Ne peut pas rembourser automatiquement.' },
  { id: 'returns.manage', group: 'Commandes et argent', label: 'Arbitrer les retours', can: 'Voir les demandes de retour et trancher un litige entre client et vendeur.', cannot: 'Ne voit pas les retraits des vendeurs.' },
  { id: 'payouts.view', group: 'Commandes et argent', label: 'Consulter les retraits', can: 'Voir les demandes de retrait Mobile Money des vendeurs.', cannot: 'Ne peut pas les valider.' },
  { id: 'payouts.manage', group: 'Commandes et argent', label: 'Traiter les retraits', can: 'Passer un retrait en cours, payé (avec la référence de transaction) ou refusé.', cannot: 'N’envoie pas l’argent : le paiement se fait sur Mobile Money, ici on l’enregistre.' },
  { id: 'broadcast.send', group: 'Communication', label: 'Envoyer des annonces', can: 'Envoyer une notification (et un push) à tous les utilisateurs, aux clients ou aux vendeurs.', cannot: 'Ne peut pas écrire en privé au nom d’un utilisateur.' },
  { id: 'settings.manage', group: 'Application', label: 'Paramètres de l’application', can: 'Changer le nom, le logo, la couleur, l’annonce du site, les contacts, la maintenance et les inscriptions.', cannot: 'Ne gère pas l’équipe d’administration.' },
  { id: 'audit.view', group: 'Sécurité', label: 'Voir le journal d’audit', can: 'Voir qui, dans l’équipe, a fait quelle action d’administration et quand.', cannot: 'Le journal ne peut être ni modifié ni effacé.' },
  { id: 'team.manage', group: 'Sécurité', label: 'Gérer l’équipe (super administrateur)', can: 'Ajouter ou retirer des administrateurs, créer des rôles, nommer d’autres super administrateurs.', cannot: 'Réservé aux super administrateurs : ne peut être donné à aucun autre rôle.' }
];

export const PERMISSION_GROUPS = [...new Set(PERMISSIONS.map(item => item.group))];

export const ADMIN_SECTIONS = [
  { id: 'tableau', label: 'Tableau de bord', icon: 'gauge', permission: 'dashboard.view', group: 'Pilotage' },
  { id: 'activite', label: 'Activité en direct', icon: 'bolt', permission: 'activity.view' },
  { id: 'notifications', label: 'Mes notifications', icon: 'bell', permission: '' },
  { id: 'utilisateurs', label: 'Utilisateurs', icon: 'users', permission: 'users.view', group: 'Comptes et boutiques' },
  { id: 'kyc', label: 'Vérifications KYC', icon: 'idcard', permission: 'shops.certify', badge: 'pendingCertifications' },
  { id: 'boutiques', label: 'Boutiques', icon: 'store', permission: 'shops.view' },
  { id: 'produits', label: 'Produits', icon: 'box', permission: 'products.manage', group: 'Contenu' },
  { id: 'avis', label: 'Avis clients', icon: 'star', permission: 'reviews.moderate' },
  { id: 'stories', label: 'Stories signalées', icon: 'flag', permission: 'stories.moderate', badge: 'pendingReports' },
  { id: 'commandes', label: 'Commandes', icon: 'receipt', permission: 'orders.view', group: 'Commandes et argent' },
  { id: 'retours', label: 'Retours et litiges', icon: 'rotate', permission: 'returns.manage', badge: 'pendingReturns' },
  { id: 'retraits', label: 'Retraits vendeurs', icon: 'wallet', permission: 'payouts.view', badge: 'pendingPayouts' },
  { id: 'promos', label: 'Codes promo', icon: 'percent', permission: 'shops.manage' },
  { id: 'annonces', label: 'Annonces', icon: 'bullhorn', permission: 'broadcast.send', group: 'Application' },
  { id: 'equipe', label: 'Équipe et rôles', icon: 'shield', permission: 'team.manage' },
  { id: 'parametres', label: 'Paramètres', icon: 'gear', permission: 'settings.manage' },
  { id: 'audit', label: 'Journal d’audit', icon: 'clipboard', permission: 'audit.view' }
];

// Événements qui méritent une notification à l'équipe (les autres restent dans l'activité).
export const NOTIFIED_EVENTS = [
  { id: 'certification.requested', label: 'Demandes de badge à examiner' },
  { id: 'return.escalated', label: 'Litiges à arbitrer' },
  { id: 'payout.requested', label: 'Demandes de retrait' },
  { id: 'story.reported', label: 'Stories signalées' },
  { id: 'shop.created', label: 'Nouvelles boutiques' }
];

// Familles d'événements de l'activité en direct (pour filtrer).
export const EVENT_FAMILIES = [
  { id: 'user.signup', label: 'Inscriptions' },
  { id: 'user.login', label: 'Connexions' },
  { id: 'user.profile', label: 'Profils modifiés' },
  { id: 'user.deleted', label: 'Comptes supprimés' },
  { id: 'shop.created', label: 'Nouvelles boutiques' },
  { id: 'shop.updated', label: 'Boutiques modifiées' },
  { id: 'shop.followed', label: 'Abonnements' },
  { id: 'shop.unfollowed', label: 'Désabonnements' },
  { id: 'product.insert', label: 'Produits ajoutés' },
  { id: 'product.update', label: 'Produits modifiés' },
  { id: 'product.delete', label: 'Produits supprimés' },
  { id: 'product.saved', label: 'Ajouts aux favoris' },
  { id: 'product.unsaved', label: 'Retraits des favoris' },
  { id: 'story.published', label: 'Stories publiées' },
  { id: 'story.deleted', label: 'Stories supprimées' },
  { id: 'story.reported', label: 'Stories signalées' },
  { id: 'order.created', label: 'Nouvelles commandes' },
  { id: 'order.status', label: 'Statuts de commande' },
  { id: 'return.requested', label: 'Nouveaux litiges' },
  { id: 'return.updated', label: 'Litiges mis à jour' },
  { id: 'return.escalated', label: 'Arbitrages demandés' },
  { id: 'payout.requested', label: 'Demandes de retrait' },
  { id: 'payout.updated', label: 'Retraits mis à jour' },
  { id: 'certification.requested', label: 'Demandes de certification' },
  { id: 'certification.updated', label: 'Certifications mises à jour' },
  { id: 'review.created', label: 'Avis clients' },
  { id: 'conversation.started', label: 'Nouvelles discussions' },
  { id: 'message.sent', label: 'Messages envoyés' },
  { id: 'coupon.insert', label: 'Codes promo créés' },
  { id: 'coupon.update', label: 'Codes promo modifiés' },
  { id: 'coupon.delete', label: 'Codes promo supprimés' }
];

export const AUDIT_LABELS = {
  'user.block': 'a bloqué un compte',
  'user.unblock': 'a débloqué un compte',
  'shop.suspend': 'a suspendu une boutique',
  'shop.reactivate': 'a réactivé une boutique',
  'certification.approve': 'a certifié une boutique',
  'certification.reject': 'a refusé une certification',
  'product.archived': 'a retiré un produit',
  'product.active': 'a rétabli un produit',
  'product.draft': 'a mis un produit en brouillon',
  'story.remove': 'a supprimé une story',
  'story.dismiss_reports': 'a classé des signalements',
  'order.cancel': 'a annulé une commande',
  'return.approved': 'a accepté un retour',
  'return.rejected': 'a refusé un retour',
  'return.resolved': 'a clôturé un litige',
  'return.refund': 'a ordonné un remboursement',
  'return.partial_refund': 'a ordonné un remboursement partiel',
  'return.exchange': 'a ordonné un échange',
  'return.repair': 'a ordonné une réparation',
  'return.no_action': 'a tranché en faveur de la boutique',
  'payout.processing': 'a mis un retrait en cours',
  'payout.paid': 'a validé un retrait',
  'payout.rejected': 'a refusé un retrait',
  'broadcast.send': 'a envoyé une annonce',
  'team.add': 'a ajouté un membre à l’équipe',
  'team.update': 'a modifié un membre de l’équipe',
  'team.remove': 'a retiré un membre de l’équipe',
  'role.save': 'a enregistré un rôle',
  'role.delete': 'a supprimé un rôle',
  'settings.update': 'a modifié les paramètres',
  'review.delete': 'a supprimé un avis client',
  'coupon.disable': 'a désactivé un code promo',
  'coupon.enable': 'a réactivé un code promo',
  'certification.email': 'a renvoyé l’e-mail de décision KYC'
};

export const ORDER_STATUS = {
  pending: 'En attente', confirmed: 'Confirmée', preparing: 'En préparation', shipped: 'En livraison', delivered: 'Livrée', cancelled: 'Annulée'
};

export const DEFAULT_SETTINGS = {
  branding: { appName: 'SokoTN', tagline: 'Le marché local de Goma', logoUrl: '', brandColor: '#d71f2b' },
  announcement: { enabled: false, text: '', link: '' },
  support: { email: 'sokotn10@gmail.com', phone: '', whatsapp: '' },
  maintenance: { enabled: false, message: 'SokoTN est en cours de maintenance. Revenez dans quelques minutes.' },
  seo: { description: '' },
  signups: { clients: true, sellers: true },
  moderation: { autoHideStoryReports: 3 },
  delivery: { feeFc: 2500 },
  certification: { minDays: 30, minDeliveredOrders: 10, minBuyers: 5, minRating: 4, minReviews: 3, cooldownDays: 30, maxLostDisputes: 2 }
};

export function mergeSettings(rows) {
  const result = structuredClone(DEFAULT_SETTINGS);
  for (const row of rows || []) {
    if (row?.key && row.value && typeof row.value === 'object') result[row.key] = { ...(result[row.key] || {}), ...row.value };
  }
  return result;
}

export function formatFc(value) {
  return `${Math.round(Number(value) || 0).toLocaleString('fr-FR')} FC`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return date.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(value) {
  return friendlyDate(value);
}

// Couleur de marque : dérive une version foncée et une teinte claire.
export function brandPalette(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!match) return null;
  const value = parseInt(match[1], 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  const mix = (target, ratio) => `#${channels.map(channel => Math.round(channel + (target - channel) * ratio).toString(16).padStart(2, '0')).join('')}`;
  return { brand: `#${match[1]}`, strong: mix(0, .18), soft: mix(255, .9), tint: mix(255, .96) };
}

export function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}
