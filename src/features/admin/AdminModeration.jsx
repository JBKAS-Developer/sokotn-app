import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faBan, faEye, faMagnifyingGlass, faRotateLeft, faStar, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { ORDER_STATUS, formatDateTime, formatFc } from './adminConfig.js';
import { Avatar, FilterChips, Pager, SectionHeader, StateBlock, rpc, useConfirm, useDebounced, useRpc } from './adminKit.jsx';
import { SellerAvatarMark, SellerBadge } from '../../components/SellerMark.jsx';
import { timeAgo } from './adminConfig.js';

const PAGE_SIZE = 40;

export default function AdminModeration({ section, can, sub, onChange }) {
  if (section === 'utilisateurs') return sub ? <UserDetail id={sub} can={can} onChange={onChange} /> : <UsersSection can={can} />;
  if (section === 'boutiques') return <ShopsSection can={can} />;
  if (section === 'produits') return <ProductsSection />;
  if (section === 'avis') return <ReviewsSection />;
  if (section === 'promos') return <CouponsSection />;
  if (section === 'stories') return <StoriesSection />;
  if (section === 'commandes') return <OrdersSection can={can} />;
  if (section === 'retours') return <ReturnsSection />;
  if (section === 'retraits') return <PayoutsSection can={can} />;
  if (section === 'annonces') return <BroadcastSection />;
  return null;
}

function SearchInput({ value, onChange, placeholder }) {
  return <label className="admin-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><span className="visually-hidden">Rechercher</span><input type="search" value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} /></label>;
}

// Exécute une action d'administration avec retour visuel.
function useAction() {
  const { setNotice } = useApp();
  const [busy, setBusy] = useState('');
  async function run(key, fn, success) {
    setBusy(key);
    try { await fn(); if (success) setNotice(success); return true; } catch (error) { setNotice(error.message); return false; } finally { setBusy(''); }
  }
  return [busy, run];
}

/* ---------------------------- Utilisateurs ---------------------------- */
function UsersSection({ can }) {
  const { navigate } = useApp();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(0);
  const query = useDebounced(search);
  useEffect(() => setPage(0), [query, role]);
  const { data, loading, error, reload } = useRpc('admin_list_users', { p_search: query, p_role: role, p_limit: PAGE_SIZE + 1, p_offset: page * PAGE_SIZE }, [query, role, page]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = (data || []).slice(0, PAGE_SIZE);

  async function toggleBlock(user) {
    const blocking = !user.blocked_at;
    const reason = await confirm(blocking
      ? { title: `Bloquer ${user.full_name || user.email} ?`, message: 'La personne ne pourra plus se connecter et sa boutique (si elle en a une) sera masquée.', reason: true, reasonRequired: true, reasonLabel: 'Motif (gardé dans le journal d’audit)', confirmLabel: 'Bloquer le compte', danger: true }
      : { title: `Débloquer ${user.full_name || user.email} ?`, message: 'La personne pourra de nouveau se connecter. Pensez à réactiver sa boutique si nécessaire.', confirmLabel: 'Débloquer' });
    if (reason === null) return;
    if (await run(user.id, () => rpc('admin_set_user_blocked', { p_user: user.id, p_blocked: blocking, p_reason: reason }), blocking ? 'Compte bloqué.' : 'Compte débloqué.')) void reload();
  }

  return <>
    {dialog}
    <SectionHeader title="Utilisateurs" description="Tous les comptes : clients, vendeurs et membres de l’équipe." />
    <div className="admin-toolbar">
      <SearchInput value={search} onChange={setSearch} placeholder="Nom, e-mail, téléphone ou boutique" />
      <FilterChips value={role} onChange={setRole} options={[{ id: '', label: 'Tous' }, { id: 'client', label: 'Clients' }, { id: 'vendeur', label: 'Boutiques' }, { id: 'admin', label: 'Équipe' }, { id: 'blocked', label: 'Bloqués' }]} />
    </div>
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucun compte ne correspond." onRetry={reload} />
    {rows.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Compte</th><th>Type</th><th>Téléphone</th><th>Inscription</th><th>Dernière connexion</th><th>État</th><th /></tr></thead>
      <tbody>{rows.map(user => <tr key={user.id}>
        <td><button className="admin-who admin-link" type="button" onClick={() => navigate(`#/admin/utilisateurs/${user.id}`)}><Avatar src={user.avatar_url} name={user.full_name} /><div><strong>{user.full_name || 'Sans nom'}{user.role === 'vendeur' && <SellerBadge />}</strong><small>{user.email}</small></div></button></td>
        <td>{user.role === 'vendeur' ? <span className="admin-type is-shop"><SellerBadge /> {user.shop_name || 'Boutique'}</span> : <span className="admin-type">Client</span>}{user.admin_role && <small className="admin-sub is-team">Équipe · {user.admin_role}</small>}</td>
        <td>{user.phone || '—'}</td>
        <td>{formatDateTime(user.created_at)}</td>
        <td>{formatDateTime(user.last_sign_in_at)}</td>
        <td>{user.blocked_at ? <span className="status-pill status-cancelled" title={user.blocked_reason}>Bloqué</span> : <span className="status-pill status-delivered">Actif</span>}</td>
        <td className="admin-actions"><button className="icon-button" type="button" title="Fiche complète" aria-label={`Fiche de ${user.full_name}`} onClick={() => navigate(`#/admin/utilisateurs/${user.id}`)}><FontAwesomeIcon icon={faEye} /></button>{can('users.manage') && <button className={`button button-sm ${user.blocked_at ? 'button-outline' : 'button-ghost danger-text'}`} type="button" disabled={busy === user.id} onClick={() => toggleBlock(user)}><FontAwesomeIcon icon={user.blocked_at ? faRotateLeft : faBan} /> {user.blocked_at ? 'Débloquer' : 'Bloquer'}</button>}</td>
      </tr>)}</tbody>
    </table></div>}
    <Pager page={page} hasMore={(data || []).length > PAGE_SIZE} onChange={setPage} />
  </>;
}

/* ---------------------------- Boutiques ---------------------------- */
function ShopsSection({ can }) {
  return <>
    <SectionHeader title="Boutiques" description="Toutes les boutiques : propriétaire, produits, ventes. Suspendez celles qui posent problème. Les vérifications d’identité sont dans « Vérifications KYC »." />
    <ShopList can={can} />
  </>;
}

function ShopList({ can }) {
  const { navigate, openStore } = useApp();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const query = useDebounced(search);
  useEffect(() => setPage(0), [query, status]);
  const { data, loading, error, reload } = useRpc('admin_list_shops', { p_search: query, p_status: status, p_limit: PAGE_SIZE + 1, p_offset: page * PAGE_SIZE }, [query, status, page]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = (data || []).slice(0, PAGE_SIZE);

  async function toggle(shop) {
    const suspending = shop.is_active;
    const reason = await confirm(suspending
      ? { title: `Suspendre « ${shop.name} » ?`, message: 'La boutique et ses produits ne seront plus visibles. Le vendeur reçoit une notification avec le motif.', reason: true, reasonRequired: true, confirmLabel: 'Suspendre', danger: true }
      : { title: `Réactiver « ${shop.name} » ?`, message: 'La boutique redevient visible par les clients.', confirmLabel: 'Réactiver' });
    if (reason === null) return;
    if (await run(shop.id, () => rpc('admin_set_shop_active', { p_shop: shop.id, p_active: !suspending, p_reason: reason }), suspending ? 'Boutique suspendue.' : 'Boutique réactivée.')) void reload();
  }

  return <>
    {dialog}
    <div className="admin-toolbar">
      <SearchInput value={search} onChange={setSearch} placeholder="Nom de boutique, vendeur ou e-mail" />
      <FilterChips value={status} onChange={setStatus} options={[{ id: '', label: 'Toutes' }, { id: 'active', label: 'Actives' }, { id: 'suspended', label: 'Suspendues' }, { id: 'certified', label: 'Certifiées' }]} />
    </div>
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucune boutique ne correspond." onRetry={reload} />
    {rows.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Boutique</th><th>Vendeur</th><th>Lieu</th><th>Produits</th><th>Commandes</th><th>État</th><th /></tr></thead>
      <tbody>{rows.map(shop => <tr key={shop.id}>
        <td><div className="admin-who"><Avatar src={shop.logo_url} name={shop.name} /><div><strong>{shop.name}<SellerBadge /></strong><small>{shop.certified ? '✔ Certifiée' : shop.certification_status === 'review' ? 'KYC en cours de vérification' : shop.certification_status === 'rejected' ? 'KYC refusé' : 'Non certifiée'}</small></div></div></td>
        <td><button className="admin-link" type="button" onClick={() => navigate(`#/admin/utilisateurs/${shop.owner_id}`)}><strong className="admin-plain">{shop.owner_name}</strong><small className="admin-sub">{shop.owner_email}</small></button></td>
        <td>{shop.location || '—'}{shop.phone && <small className="admin-sub">{shop.phone}</small>}</td>
        <td>{shop.product_count}</td>
        <td>{shop.order_count}</td>
        <td>{shop.is_active ? <span className="status-pill status-delivered">En ligne</span> : <span className="status-pill status-cancelled">Suspendue</span>}</td>
        <td className="admin-actions">
          <button className="icon-button" type="button" title="Voir la vitrine" aria-label={`Voir la vitrine de ${shop.name}`} onClick={() => openStore(shop.id)}><FontAwesomeIcon icon={faEye} /></button>
          {can('shops.manage') && <button className={`button button-sm ${shop.is_active ? 'button-ghost danger-text' : 'button-outline'}`} type="button" disabled={busy === shop.id} onClick={() => toggle(shop)}>{shop.is_active ? 'Suspendre' : 'Réactiver'}</button>}
        </td>
      </tr>)}</tbody>
    </table></div>}
    <Pager page={page} hasMore={(data || []).length > PAGE_SIZE} onChange={setPage} />
  </>;
}

/* ---------------------------- Produits ---------------------------- */
function ProductsSection() {
  const { openProduct, products } = useApp();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const query = useDebounced(search);
  useEffect(() => setPage(0), [query, status]);
  const { data, loading, error, reload } = useRpc('admin_list_products', { p_search: query, p_status: status, p_limit: PAGE_SIZE + 1, p_offset: page * PAGE_SIZE }, [query, status, page]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = (data || []).slice(0, PAGE_SIZE);

  async function setProductStatus(product, next) {
    const reason = await confirm(next === 'archived'
      ? { title: `Retirer « ${product.name} » ?`, message: 'Le produit n’est plus visible. Le vendeur est prévenu avec le motif.', reason: true, reasonRequired: true, confirmLabel: 'Retirer le produit', danger: true }
      : { title: `Remettre « ${product.name} » en ligne ?`, confirmLabel: 'Remettre en ligne' });
    if (reason === null) return;
    if (await run(product.id, () => rpc('admin_set_product_status', { p_product: product.id, p_status: next, p_reason: reason }), next === 'archived' ? 'Produit retiré.' : 'Produit remis en ligne.')) void reload();
  }

  return <>
    {dialog}
    <SectionHeader title="Produits" description="Retirez les produits interdits, contrefaits ou trompeurs." />
    <div className="admin-toolbar">
      <SearchInput value={search} onChange={setSearch} placeholder="Produit ou boutique" />
      <FilterChips value={status} onChange={setStatus} options={[{ id: '', label: 'Tous' }, { id: 'active', label: 'En ligne' }, { id: 'archived', label: 'Retirés' }, { id: 'draft', label: 'Brouillons' }]} />
    </div>
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucun produit ne correspond." onRetry={reload} />
    {rows.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Produit</th><th>Boutique</th><th>Prix</th><th>Stock</th><th>Vues</th><th>État</th><th /></tr></thead>
      <tbody>{rows.map(product => {
        const local = products.find(item => item.id === product.id);
        return <tr key={product.id}>
          <td><div className="admin-who">{product.image_url ? <img className="admin-thumb" src={product.image_url} alt="" /> : <Avatar name={product.name} />}<div><strong>{product.name}</strong><small>{formatDateTime(product.created_at)}</small></div></div></td>
          <td>{product.shop_name}</td>
          <td>{formatFc(product.price_fc)}</td>
          <td>{product.stock}</td>
          <td>{product.view_count}</td>
          <td><span className={`status-pill ${product.status === 'active' ? 'status-delivered' : product.status === 'archived' ? 'status-cancelled' : ''}`}>{product.status === 'active' ? 'En ligne' : product.status === 'archived' ? 'Retiré' : 'Brouillon'}</span></td>
          <td className="admin-actions">
            {local && <button className="icon-button" type="button" title="Voir" aria-label={`Voir ${product.name}`} onClick={() => openProduct(local)}><FontAwesomeIcon icon={faEye} /></button>}
            {product.status === 'active'
              ? <button className="button button-ghost button-sm danger-text" type="button" disabled={busy === product.id} onClick={() => setProductStatus(product, 'archived')}>Retirer</button>
              : <button className="button button-outline button-sm" type="button" disabled={busy === product.id} onClick={() => setProductStatus(product, 'active')}>Remettre</button>}
          </td>
        </tr>;
      })}</tbody>
    </table></div>}
    <Pager page={page} hasMore={(data || []).length > PAGE_SIZE} onChange={setPage} />
  </>;
}

/* ---------------------------- Stories ---------------------------- */
function StoriesSection() {
  const { data, loading, error, reload } = useRpc('admin_list_story_reports', {});
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = data || [];

  async function moderate(story, remove) {
    const reason = await confirm(remove
      ? { title: 'Supprimer cette story ?', message: `La story de ${story.shop_name} sera supprimée définitivement et le vendeur prévenu.`, reason: true, reasonLabel: 'Motif (facultatif)', confirmLabel: 'Supprimer', danger: true }
      : { title: 'Classer les signalements ?', message: 'La story reste en ligne et les signalements sont effacés.', confirmLabel: 'Classer' });
    if (reason === null) return;
    if (await run(story.story_id, () => rpc('admin_moderate_story', { p_story: story.story_id, p_remove: remove, p_reason: reason }), remove ? 'Story supprimée.' : 'Signalements classés.')) void reload();
  }

  return <>
    {dialog}
    <SectionHeader title="Stories signalées" description="Les stories signalées par les clients. Au-delà du seuil défini dans les paramètres, elles sont masquées automatiquement." />
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucun signalement. Tout va bien." onRetry={reload} />
    <div className="admin-cards">{rows.map(story => <article key={story.story_id} className="admin-card admin-story">
      <div className="admin-story-media">{story.media_type === 'video' ? <video src={story.image_url} muted controls preload="metadata" /> : <img src={story.image_url} alt="" />}</div>
      <div className="admin-story-body">
        <header><strong>{story.shop_name}</strong><span className="badge badge-brand">{story.report_count} signalement{story.report_count > 1 ? 's' : ''}</span></header>
        {story.text && <p className="admin-quote">« {story.text} »</p>}
        <ul className="admin-reasons">{(story.reasons || []).slice(0, 4).map((reason, index) => <li key={index}>{reason}</li>)}</ul>
        <small>{new Date(story.expires_at) < new Date() ? 'Masquée / expirée' : 'En ligne'} · dernier signalement {formatDateTime(story.last_report_at)}</small>
        <div className="button-row">
          <button className="button button-ghost button-sm danger-text" type="button" disabled={busy === story.story_id} onClick={() => moderate(story, true)}><FontAwesomeIcon icon={faTrash} /> Supprimer</button>
          <button className="button button-outline button-sm" type="button" disabled={busy === story.story_id} onClick={() => moderate(story, false)}>Classer</button>
        </div>
      </div>
    </article>)}</div>
  </>;
}

/* ---------------------------- Commandes ---------------------------- */
function OrdersSection({ can }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const query = useDebounced(search);
  useEffect(() => setPage(0), [query, status]);
  const { data, loading, error, reload } = useRpc('admin_list_orders', { p_search: query, p_status: status, p_limit: PAGE_SIZE + 1, p_offset: page * PAGE_SIZE }, [query, status, page]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = (data || []).slice(0, PAGE_SIZE);

  async function cancel(order) {
    const reason = await confirm({ title: `Annuler la commande #${order.id.slice(-8).toUpperCase()} ?`, message: 'Le client et la boutique verront la commande comme annulée.', reason: true, reasonRequired: true, confirmLabel: 'Annuler la commande', danger: true });
    if (reason === null) return;
    if (await run(order.id, () => rpc('admin_cancel_order', { p_order: order.id, p_reason: reason }), 'Commande annulée.')) void reload();
  }

  return <>
    {dialog}
    <SectionHeader title="Commandes" description="Toutes les commandes passées sur SokoTN." />
    <div className="admin-toolbar">
      <SearchInput value={search} onChange={setSearch} placeholder="N° de commande, client ou téléphone" />
      <FilterChips value={status} onChange={setStatus} options={[{ id: '', label: 'Toutes' }, ...Object.entries(ORDER_STATUS).map(([id, label]) => ({ id, label }))]} />
    </div>
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucune commande ne correspond." onRetry={reload} />
    {rows.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Commande</th><th>Client</th><th>Boutique(s)</th><th>Livraison</th><th>Montant</th><th>Statut</th><th /></tr></thead>
      <tbody>{rows.map(order => <tr key={order.id}>
        <td><strong className="admin-plain">#{order.id.slice(-8).toUpperCase()}</strong><small className="admin-sub">{formatDateTime(order.created_at)}</small></td>
        <td><strong className="admin-plain">{order.buyer_name || order.recipient_name}</strong><small className="admin-sub">{order.recipient_phone}</small></td>
        <td>{order.shops || '—'}<small className="admin-sub">{order.item_count} article{order.item_count > 1 ? 's' : ''}</small></td>
        <td>{order.neighborhood}</td>
        <td>{formatFc(order.total_fc)}<small className="admin-sub">{order.payment_method === 'cash' ? 'À la livraison' : 'Mobile Money'} · {order.payment_status}</small></td>
        <td><span className={`status-pill status-${order.status}`}>{ORDER_STATUS[order.status] || order.status}</span></td>
        <td className="admin-actions">{can('orders.manage') && !['delivered', 'cancelled'].includes(order.status) && <button className="button button-ghost button-sm danger-text" type="button" disabled={busy === order.id} onClick={() => cancel(order)}>Annuler</button>}</td>
      </tr>)}</tbody>
    </table></div>}
    <Pager page={page} hasMore={(data || []).length > PAGE_SIZE} onChange={setPage} />
  </>;
}

/* ---------------------------- Retours ---------------------------- */
const RETURN_LABELS = { requested: 'En attente', approved: 'Accepté', rejected: 'Refusé', resolved: 'Clôturé' };

function ReturnsSection() {
  const [status, setStatus] = useState('requested');
  const { data, loading, error, reload } = useRpc('admin_list_returns', { p_status: status }, [status]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = data || [];

  async function decide(item, decision) {
    const labels = { approved: 'Accepter le retour', rejected: 'Refuser le retour', resolved: 'Clôturer le litige' };
    const note = await confirm({ title: `${labels[decision]} ?`, message: 'Le client et le vendeur sont notifiés de la décision de SokoTN.', reason: true, reasonLabel: 'Explication (visible par les deux)', confirmLabel: labels[decision], danger: decision === 'rejected' });
    if (note === null) return;
    if (await run(item.id, () => rpc('admin_resolve_return', { p_return: item.id, p_status: decision, p_note: note }), 'Décision enregistrée.')) void reload();
  }

  return <>
    {dialog}
    <SectionHeader title="Retours et litiges" description="Quand un client et un vendeur ne s’entendent pas, SokoTN tranche ici." />
    <FilterChips value={status} onChange={setStatus} options={[{ id: 'requested', label: 'En attente' }, { id: 'approved', label: 'Acceptés' }, { id: 'rejected', label: 'Refusés' }, { id: 'resolved', label: 'Clôturés' }, { id: '', label: 'Tous' }]} />
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucune demande de retour." onRetry={reload} />
    <div className="admin-cards">{rows.map(item => <article key={item.id} className="admin-card admin-request">
      <header><strong>{item.shop_name}</strong><span className={`status-pill ${item.status === 'requested' ? 'status-pending' : item.status === 'rejected' ? 'status-cancelled' : 'status-delivered'}`}>{RETURN_LABELS[item.status]}</span></header>
      <dl><dt>Client</dt><dd>{item.buyer_name}</dd><dt>Commande</dt><dd>#{item.order_id.slice(-8).toUpperCase()} · {formatDateTime(item.created_at)}</dd></dl>
      <p className="admin-quote">« {item.reason} »</p>
      {item.seller_response && <p className="admin-reply"><strong>Réponse :</strong> {item.seller_response}</p>}
      <div className="button-row">
        <button className="button button-outline button-sm" type="button" disabled={busy === item.id} onClick={() => decide(item, 'approved')}>Accepter</button>
        <button className="button button-ghost button-sm danger-text" type="button" disabled={busy === item.id} onClick={() => decide(item, 'rejected')}>Refuser</button>
        <button className="button button-ghost button-sm" type="button" disabled={busy === item.id} onClick={() => decide(item, 'resolved')}>Clôturer</button>
      </div>
    </article>)}</div>
  </>;
}

/* ---------------------------- Retraits ---------------------------- */
const PAYOUT_LABELS = { requested: 'Demandé', processing: 'En cours', paid: 'Payé', rejected: 'Refusé' };
const OPERATORS = { airtel: 'Airtel Money', orange: 'Orange Money', mpesa: 'M-Pesa', africell: 'Afrimoney' };

function PayoutsSection({ can }) {
  const [status, setStatus] = useState('requested');
  const { data, loading, error, reload } = useRpc('admin_list_payouts', { p_status: status }, [status]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = data || [];

  async function update(item, next) {
    const options = {
      processing: { title: 'Passer ce retrait en cours ?', confirmLabel: 'En cours' },
      paid: { title: `Confirmer le paiement de ${formatFc(item.amount_fc)} ?`, message: `Envoyez d’abord l’argent sur ${OPERATORS[item.operator] || item.operator} au ${item.phone}, puis collez la référence de la transaction.`, reason: true, reasonRequired: true, reasonLabel: 'Référence de la transaction', reasonPlaceholder: 'Ex. : MP241215.1530.A12345', confirmLabel: 'Marquer payé' },
      rejected: { title: 'Refuser ce retrait ?', message: 'Le vendeur sera prévenu.', confirmLabel: 'Refuser', danger: true }
    }[next];
    const reference = await confirm(options);
    if (reference === null) return;
    if (await run(item.id, () => rpc('admin_update_payout', { p_payout: item.id, p_status: next, p_reference: reference }), 'Retrait mis à jour.')) void reload();
  }

  return <>
    {dialog}
    <SectionHeader title="Retraits vendeurs" description="Les vendeurs demandent à recevoir leurs gains sur Mobile Money. Vous payez, puis vous enregistrez la référence ici." />
    <FilterChips value={status} onChange={setStatus} options={[{ id: 'requested', label: 'Demandés' }, { id: 'processing', label: 'En cours' }, { id: 'paid', label: 'Payés' }, { id: 'rejected', label: 'Refusés' }, { id: '', label: 'Tous' }]} />
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucune demande de retrait." onRetry={reload} />
    {rows.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Boutique</th><th>Montant</th><th>Envoyer sur</th><th>Demandé le</th><th>Statut</th><th /></tr></thead>
      <tbody>{rows.map(item => <tr key={item.id}>
        <td><strong className="admin-plain">{item.shop_name}</strong><small className="admin-sub">{item.seller_name}</small></td>
        <td><strong className="admin-plain">{formatFc(item.amount_fc)}</strong></td>
        <td>{OPERATORS[item.operator] || item.operator}<small className="admin-sub">{item.phone}</small></td>
        <td>{formatDateTime(item.created_at)}</td>
        <td><span className={`status-pill ${item.status === 'paid' ? 'status-delivered' : item.status === 'rejected' ? 'status-cancelled' : 'status-pending'}`}>{PAYOUT_LABELS[item.status]}</span>{item.provider_reference && <small className="admin-sub">Réf. {item.provider_reference}</small>}</td>
        <td className="admin-actions">{can('payouts.manage') && ['requested', 'processing'].includes(item.status) && <>
          {item.status === 'requested' && <button className="button button-ghost button-sm" type="button" disabled={busy === item.id} onClick={() => update(item, 'processing')}>En cours</button>}
          <button className="button button-primary button-sm" type="button" disabled={busy === item.id} onClick={() => update(item, 'paid')}>Payé</button>
          <button className="button button-ghost button-sm danger-text" type="button" disabled={busy === item.id} onClick={() => update(item, 'rejected')}>Refuser</button>
        </>}</td>
      </tr>)}</tbody>
    </table></div>}
  </>;
}

/* ---------------------------- Annonces ---------------------------- */
function BroadcastSection() {
  const [audience, setAudience] = useState('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const { setNotice } = useApp();
  const audiences = { all: 'tous les utilisateurs', client: 'tous les clients', vendeur: 'tous les vendeurs' };

  async function send(event) {
    event.preventDefault();
    const ok = await confirm({ title: `Envoyer à ${audiences[audience]} ?`, message: 'Chaque personne recevra une notification dans l’application et, si elle les a activées, une notification push sur son téléphone.', confirmLabel: 'Envoyer' });
    if (ok === null) return;
    await run('send', async () => {
      const count = await rpc('admin_broadcast', { p_audience: audience, p_title: title, p_body: body });
      setNotice(`Annonce envoyée à ${count} personne${count > 1 ? 's' : ''}.`);
      setTitle('');
      setBody('');
    });
  }

  return <>
    {dialog}
    <SectionHeader title="Annonces" description="Envoyez une notification à toute la communauté SokoTN : nouveautés, promotions, informations importantes." />
    <form className="admin-card admin-form" onSubmit={send}>
      <fieldset className="admin-radio-row"><legend>Destinataires</legend>{Object.entries({ all: 'Tout le monde', client: 'Clients', vendeur: 'Vendeurs' }).map(([id, label]) => <label key={id} className="admin-check"><input type="radio" name="audience" checked={audience === id} onChange={() => setAudience(id)} />{label}</label>)}</fieldset>
      <label>Titre<input value={title} onChange={event => setTitle(event.target.value)} maxLength={120} required minLength={3} placeholder="Ex. : Livraison gratuite ce week-end" /></label>
      <label>Message<textarea value={body} onChange={event => setBody(event.target.value)} maxLength={1000} rows={4} placeholder="Détaillez votre annonce…" /></label>
      <div className="admin-preview"><small>Aperçu de la notification</small><div><strong>{title || 'Titre de l’annonce'}</strong><p>{body || 'Votre message apparaîtra ici.'}</p></div></div>
      <button className="button button-primary" type="submit" disabled={busy === 'send' || title.trim().length < 3}>{busy === 'send' ? 'Envoi…' : 'Envoyer l’annonce'}</button>
    </form>
  </>;
}

/* ---------------------------- Fiche utilisateur ---------------------------- */
function UserDetail({ id, can, onChange }) {
  const { navigate, openStore, setNotice } = useApp();
  const { data, loading, error, reload } = useRpc('admin_user_detail', { p_user: id }, [id]);
  const [dialog, confirm] = useConfirm();
  const [busy, setBusy] = useState(false);
  const back = <button className="button button-ghost button-sm" type="button" onClick={() => navigate('#/admin/utilisateurs')}><FontAwesomeIcon icon={faArrowLeft} /> Tous les utilisateurs</button>;
  if (!data) return <>{back}<StateBlock loading={loading} error={error} onRetry={reload} /></>;
  const user = data;
  const shop = user.shop;

  async function toggleBlock() {
    const blocking = !user.blockedAt;
    const reason = await confirm(blocking
      ? { title: `Bloquer ${user.name || user.email} ?`, message: 'La personne ne pourra plus se connecter et sa boutique (si elle en a une) sera masquée.', reason: true, reasonRequired: true, reasonLabel: 'Motif (gardé dans le journal d’audit et montré à la personne)', confirmLabel: 'Bloquer le compte', danger: true }
      : { title: `Débloquer ${user.name || user.email} ?`, message: 'La personne pourra de nouveau se connecter. Réactivez sa boutique séparément si nécessaire.', confirmLabel: 'Débloquer' });
    if (reason === null) return;
    setBusy(true);
    try {
      await rpc('admin_set_user_blocked', { p_user: user.id, p_blocked: blocking, p_reason: reason });
      setNotice(blocking ? 'Compte bloqué.' : 'Compte débloqué.');
      void reload();
      onChange?.();
    } catch (issue) { setNotice(issue.message); } finally { setBusy(false); }
  }

  async function toggleShop() {
    const suspending = shop.isActive;
    const reason = await confirm(suspending
      ? { title: `Suspendre « ${shop.name} » ?`, message: 'La boutique et ses produits ne seront plus visibles. Le vendeur reçoit le motif.', reason: true, reasonRequired: true, confirmLabel: 'Suspendre', danger: true }
      : { title: `Réactiver « ${shop.name} » ?`, confirmLabel: 'Réactiver' });
    if (reason === null) return;
    setBusy(true);
    try {
      await rpc('admin_set_shop_active', { p_shop: shop.id, p_active: !suspending, p_reason: reason });
      setNotice(suspending ? 'Boutique suspendue.' : 'Boutique réactivée.');
      void reload();
    } catch (issue) { setNotice(issue.message); } finally { setBusy(false); }
  }

  const kycLabel = { review: 'En cours de vérification', approved: 'Acceptée', rejected: 'Refusée' };
  return <>
    {dialog}
    {back}
    <article className="admin-card admin-profile">
      <header>
        <span className="admin-profile-photo"><Avatar src={user.avatar} name={user.name} size={72} />{shop && <SellerAvatarMark />}</span>
        <div>
          <h2>{user.name || 'Sans nom'}{shop && <SellerBadge />}</h2>
          <p>{user.email}{user.phone ? ` · ${user.phone}` : ''}</p>
          <div className="admin-tags">
            {shop ? <span className="admin-type is-shop"><SellerBadge /> Compte boutique</span> : <span className="admin-type">Compte client</span>}
            {user.adminRole && <span className="admin-type is-team">Équipe · {user.adminRole}</span>}
            {user.blockedAt ? <span className="status-pill status-cancelled">Bloqué</span> : <span className="status-pill status-delivered">Actif</span>}
          </div>
        </div>
        {can('users.manage') && <button className={`button ${user.blockedAt ? 'button-outline' : 'button-ghost danger-text'}`} type="button" disabled={busy} onClick={toggleBlock}><FontAwesomeIcon icon={user.blockedAt ? faRotateLeft : faBan} /> {user.blockedAt ? 'Débloquer' : 'Bloquer'}</button>}
      </header>
      {user.blockedAt && <p className="admin-quote">Bloqué le {formatDateTime(user.blockedAt)} · motif : {user.blockedReason || 'non précisé'}</p>}
      <dl className="admin-facts">
        <div><dt>Inscription</dt><dd>{formatDateTime(user.createdAt)}</dd></div>
        <div><dt>Dernière connexion</dt><dd>{formatDateTime(user.lastSignInAt)}</dd></div>
        <div><dt>Adresse</dt><dd>{user.homeAddress || '—'}</dd></div>
        <div><dt>Visible par les boutiques</dt><dd>{user.discoverable === false ? 'Non' : 'Oui'}</dd></div>
        <div><dt>Commandes passées</dt><dd>{user.buyer.orders}</dd></div>
        <div><dt>Total dépensé</dt><dd>{formatFc(user.buyer.spent)}</dd></div>
        <div><dt>Avis publiés</dt><dd>{user.buyer.reviews}</dd></div>
        <div><dt>Favoris · abonnements</dt><dd>{user.buyer.favorites} · {user.buyer.follows}</dd></div>
      </dl>
    </article>
    {shop && <article className="admin-card admin-profile-shop">
      <header><div className="admin-who"><Avatar src={shop.logo} name={shop.name} size={44} /><div><strong>{shop.name}<SellerBadge /></strong><small>{[shop.location, shop.phone].filter(Boolean).join(' · ')}</small></div></div>
        <div className="admin-actions"><button className="button button-outline button-sm" type="button" onClick={() => openStore(shop.id)}><FontAwesomeIcon icon={faEye} /> Vitrine</button>{can('shops.manage') && <button className={`button button-sm ${shop.isActive ? 'button-ghost danger-text' : 'button-outline'}`} type="button" disabled={busy} onClick={toggleShop}>{shop.isActive ? 'Suspendre' : 'Réactiver'}</button>}</div>
      </header>
      <dl className="admin-facts">
        <div><dt>État</dt><dd>{shop.isActive ? 'En ligne' : 'Suspendue'}</dd></div>
        <div><dt>Produits</dt><dd>{shop.productsActive} en ligne / {shop.products}</dd></div>
        <div><dt>Abonnés</dt><dd>{shop.followers}</dd></div>
        <div><dt>Ventes</dt><dd>{shop.sales} commande{shop.sales > 1 ? 's' : ''}</dd></div>
        <div><dt>Chiffre livré</dt><dd>{formatFc(shop.revenue)}</dd></div>
        <div><dt>Vérification KYC</dt><dd>{shop.certified ? '✔ Certifiée' : shop.kyc ? `${kycLabel[shop.kyc.status] || shop.kyc.status} (${formatDateTime(shop.kyc.createdAt)})` : 'Jamais envoyée'}</dd></div>
      </dl>
      {shop.kyc?.note && <p className="admin-quote">Note KYC : {shop.kyc.note}</p>}
      {shop.kyc && can('shops.certify') && <button className="button button-outline button-sm" type="button" onClick={() => navigate('#/admin/kyc')}>Voir les vérifications KYC</button>}
    </article>}
    <article className="admin-card">
      <h3>Activité récente</h3>
      {user.recentActivity.length ? <ol className="admin-feed is-flat">{user.recentActivity.map(item => <li key={item.id}><button type="button" className="admin-feed-item" onClick={() => navigate(`#/admin/activite/${item.id}`)}><span /><div><strong>{item.title}</strong><p>{item.body}</p></div><time dateTime={item.createdAt}>{timeAgo(item.createdAt)}</time></button></li>)}</ol> : <p className="admin-hint">Aucune activité enregistrée.</p>}
    </article>
  </>;
}

/* ---------------------------- Avis clients ---------------------------- */
function ReviewsSection() {
  const [search, setSearch] = useState('');
  const [maxRating, setMaxRating] = useState(5);
  const [page, setPage] = useState(0);
  const query = useDebounced(search);
  useEffect(() => setPage(0), [query, maxRating]);
  const { data, loading, error, reload } = useRpc('admin_list_reviews', { p_search: query, p_max_rating: maxRating, p_limit: PAGE_SIZE + 1, p_offset: page * PAGE_SIZE }, [query, maxRating, page]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = (data || []).slice(0, PAGE_SIZE);

  async function remove(review) {
    const reason = await confirm({ title: 'Supprimer cet avis ?', message: `L’avis de ${review.author_name} sur « ${review.product_name} » sera supprimé définitivement. L’auteur est prévenu.`, reason: true, reasonRequired: true, reasonLabel: 'Motif (envoyé à l’auteur)', confirmLabel: 'Supprimer l’avis', danger: true });
    if (reason === null) return;
    if (await run(review.id, () => rpc('admin_delete_review', { p_review: review.id, p_reason: reason }), 'Avis supprimé.')) void reload();
  }

  return <>
    {dialog}
    <SectionHeader title="Avis clients" description="Les avis laissés après une commande livrée. Supprimez les avis injurieux, faux ou hors sujet." />
    <div className="admin-toolbar">
      <SearchInput value={search} onChange={setSearch} placeholder="Texte, produit, boutique ou auteur" />
      <FilterChips value={maxRating} onChange={setMaxRating} options={[{ id: 5, label: 'Toutes les notes' }, { id: 2, label: '2 étoiles ou moins' }, { id: 1, label: '1 étoile' }]} />
    </div>
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucun avis ne correspond." onRetry={reload} />
    <div className="admin-cards">{rows.map(review => <article key={review.id} className="admin-card admin-review">
      <header><div className="admin-who">{review.product_image ? <img className="admin-thumb" src={review.product_image} alt="" /> : <Avatar name={review.product_name} />}<div><strong>{review.product_name}</strong><small>{review.shop_name}</small></div></div>
        <span className="admin-stars" aria-label={`${review.rating} sur 5`}>{Array.from({ length: 5 }, (_, index) => <FontAwesomeIcon key={index} icon={faStar} className={index < review.rating ? 'is-on' : ''} />)}</span></header>
      {review.comment ? <p className="admin-quote">« {review.comment} »</p> : <p className="admin-hint">Note sans commentaire.</p>}
      <footer><span className="admin-who"><Avatar src={review.author_avatar} name={review.author_name} size={26} /><small>{review.author_name} · {formatDateTime(review.created_at)}</small></span>
        <button className="button button-ghost button-sm danger-text" type="button" disabled={busy === review.id} onClick={() => remove(review)}><FontAwesomeIcon icon={faTrash} /> Supprimer</button></footer>
    </article>)}</div>
    <Pager page={page} hasMore={(data || []).length > PAGE_SIZE} onChange={setPage} />
  </>;
}

/* ---------------------------- Codes promo ---------------------------- */
function CouponsSection() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const query = useDebounced(search);
  useEffect(() => setPage(0), [query]);
  const { data, loading, error, reload } = useRpc('admin_list_coupons', { p_search: query, p_limit: PAGE_SIZE + 1, p_offset: page * PAGE_SIZE }, [query, page]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const rows = (data || []).slice(0, PAGE_SIZE);

  async function toggle(coupon) {
    const disabling = coupon.active;
    const reason = await confirm(disabling
      ? { title: `Désactiver le code ${coupon.code} ?`, message: 'Les clients ne pourront plus l’utiliser. La boutique est prévenue.', reason: true, reasonRequired: true, confirmLabel: 'Désactiver', danger: true }
      : { title: `Réactiver le code ${coupon.code} ?`, confirmLabel: 'Réactiver' });
    if (reason === null) return;
    if (await run(coupon.id, () => rpc('admin_set_coupon_active', { p_coupon: coupon.id, p_active: !disabling, p_reason: reason }), disabling ? 'Code désactivé.' : 'Code réactivé.')) void reload();
  }

  const now = Date.now();
  return <>
    {dialog}
    <SectionHeader title="Codes promo" description="Les réductions créées par les boutiques. Désactivez un code abusif ou trompeur." />
    <div className="admin-toolbar"><SearchInput value={search} onChange={setSearch} placeholder="Code ou boutique" /></div>
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucun code promo." onRetry={reload} />
    {rows.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Code</th><th>Boutique</th><th>Réduction</th><th>Utilisations</th><th>Validité</th><th>État</th><th /></tr></thead>
      <tbody>{rows.map(coupon => {
        const expired = coupon.expires_at && new Date(coupon.expires_at).getTime() < now;
        return <tr key={coupon.id}>
          <td><strong className="admin-code">{coupon.code}</strong></td>
          <td>{coupon.shop_name}</td>
          <td>{coupon.discount_type === 'percent' ? `${Number(coupon.discount_value)} %` : formatFc(coupon.discount_value)}{Number(coupon.minimum_subtotal_fc) > 0 && <small className="admin-sub">dès {formatFc(coupon.minimum_subtotal_fc)}</small>}</td>
          <td>{coupon.usage_count}{coupon.max_uses ? ` / ${coupon.max_uses}` : ''}</td>
          <td>{formatDateTime(coupon.starts_at)}<small className="admin-sub">{coupon.expires_at ? `jusqu’au ${formatDateTime(coupon.expires_at)}` : 'sans fin'}</small></td>
          <td>{!coupon.active ? <span className="status-pill status-cancelled">Désactivé</span> : expired ? <span className="status-pill">Expiré</span> : <span className="status-pill status-delivered">Actif</span>}</td>
          <td className="admin-actions"><button className={`button button-sm ${coupon.active ? 'button-ghost danger-text' : 'button-outline'}`} type="button" disabled={busy === coupon.id} onClick={() => toggle(coupon)}>{coupon.active ? 'Désactiver' : 'Réactiver'}</button></td>
        </tr>;
      })}</tbody>
    </table></div>}
    <Pager page={page} hasMore={(data || []).length > PAGE_SIZE} onChange={setPage} />
  </>;
}
