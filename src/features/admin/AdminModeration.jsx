import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faCircleCheck, faEye, faFileLines, faMagnifyingGlass, faRotateLeft, faTrash, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { supabase } from '../../lib/supabase.js';
import { ORDER_STATUS, formatDateTime, formatFc } from './adminConfig.js';
import { Avatar, FilterChips, Pager, SectionHeader, StateBlock, rpc, useConfirm, useDebounced, useRpc } from './adminKit.jsx';

const PAGE_SIZE = 40;

export default function AdminModeration({ section, can }) {
  if (section === 'utilisateurs') return <UsersSection can={can} />;
  if (section === 'boutiques') return <ShopsSection can={can} />;
  if (section === 'produits') return <ProductsSection />;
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
      <FilterChips value={role} onChange={setRole} options={[{ id: '', label: 'Tous' }, { id: 'client', label: 'Clients' }, { id: 'vendeur', label: 'Vendeurs' }, { id: 'admin', label: 'Équipe' }, { id: 'blocked', label: 'Bloqués' }]} />
    </div>
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucun compte ne correspond." onRetry={reload} />
    {rows.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Compte</th><th>Type</th><th>Téléphone</th><th>Inscription</th><th>Dernière connexion</th><th>État</th><th /></tr></thead>
      <tbody>{rows.map(user => <tr key={user.id}>
        <td><div className="admin-who"><Avatar src={user.avatar_url} name={user.full_name} /><div><strong>{user.full_name || 'Sans nom'}</strong><small>{user.email}</small></div></div></td>
        <td><span className="badge badge-neutral">{user.role === 'vendeur' ? 'Vendeur' : 'Client'}</span>{user.shop_name && <small className="admin-sub">{user.shop_name}</small>}{user.admin_role && <small className="admin-sub is-team">Équipe · {user.admin_role}</small>}</td>
        <td>{user.phone || '—'}</td>
        <td>{formatDateTime(user.created_at)}</td>
        <td>{formatDateTime(user.last_sign_in_at)}</td>
        <td>{user.blocked_at ? <span className="status-pill status-cancelled" title={user.blocked_reason}>Bloqué</span> : <span className="status-pill status-delivered">Actif</span>}</td>
        <td className="admin-actions">{can('users.manage') && <button className={`button button-sm ${user.blocked_at ? 'button-outline' : 'button-ghost danger-text'}`} type="button" disabled={busy === user.id} onClick={() => toggleBlock(user)}><FontAwesomeIcon icon={user.blocked_at ? faRotateLeft : faBan} /> {user.blocked_at ? 'Débloquer' : 'Bloquer'}</button>}</td>
      </tr>)}</tbody>
    </table></div>}
    <Pager page={page} hasMore={(data || []).length > PAGE_SIZE} onChange={setPage} />
  </>;
}

/* ---------------------------- Boutiques ---------------------------- */
function ShopsSection({ can }) {
  const [tab, setTab] = useState(can('shops.view') ? 'list' : 'certifications');
  const tabs = [can('shops.view') && { id: 'list', label: 'Toutes les boutiques' }, can('shops.certify') && { id: 'certifications', label: 'Certifications' }].filter(Boolean);
  return <>
    <SectionHeader title="Boutiques" description="Suivez les boutiques, suspendez celles qui posent problème et certifiez les vendeurs fiables." />
    {tabs.length > 1 && <FilterChips value={tab} onChange={setTab} options={tabs} />}
    {tab === 'list' ? <ShopList can={can} /> : <CertificationList />}
  </>;
}

function ShopList({ can }) {
  const { openStore } = useApp();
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
        <td><div className="admin-who"><Avatar src={shop.logo_url} name={shop.name} /><div><strong>{shop.name}</strong><small>{shop.certified ? '✔ Certifiée' : shop.certification_status === 'review' ? 'Certification en examen' : 'Non certifiée'}</small></div></div></td>
        <td><strong className="admin-plain">{shop.owner_name}</strong><small className="admin-sub">{shop.owner_email}</small></td>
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

function CertificationList() {
  const [status, setStatus] = useState('review');
  const { data, loading, error, reload } = useRpc('admin_list_certifications', { p_status: status }, [status]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const { setNotice } = useApp();

  async function openDocument(path) {
    const { data: signed, error: issue } = await supabase.storage.from('seller-kyc-documents').createSignedUrl(path, 300);
    if (issue || !signed?.signedUrl) { setNotice('Document inaccessible.'); return; }
    window.open(signed.signedUrl, '_blank', 'noopener');
  }

  async function review(request, approve) {
    const note = await confirm(approve
      ? { title: `Certifier « ${request.shop_name} » ?`, message: 'Le badge « Certifiée » apparaîtra sur la vitrine et les produits de cette boutique.', confirmLabel: 'Certifier' }
      : { title: 'Refuser la certification ?', message: 'Expliquez au vendeur ce qu’il doit corriger.', reason: true, reasonRequired: true, reasonLabel: 'Message au vendeur', confirmLabel: 'Refuser', danger: true });
    if (note === null) return;
    if (await run(request.id, () => rpc('admin_review_certification', { p_request: request.id, p_approve: approve, p_note: note }), approve ? 'Boutique certifiée.' : 'Demande refusée.')) void reload();
  }

  const rows = data || [];
  return <>
    {dialog}
    <FilterChips value={status} onChange={setStatus} options={[{ id: 'review', label: 'À examiner' }, { id: 'approved', label: 'Acceptées' }, { id: 'rejected', label: 'Refusées' }, { id: '', label: 'Toutes' }]} />
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucune demande de certification." onRetry={reload} />
    <div className="admin-cards">{rows.map(request => <article key={request.id} className="admin-card admin-request">
      <header><strong>{request.shop_name}</strong><span className={`status-pill ${request.status === 'approved' ? 'status-delivered' : request.status === 'rejected' ? 'status-cancelled' : 'status-pending'}`}>{request.status === 'review' ? 'À examiner' : request.status === 'approved' ? 'Acceptée' : 'Refusée'}</span></header>
      <dl><dt>Vendeur</dt><dd>{request.owner_name} · {request.owner_email}</dd><dt>N° d’entreprise / RCCM</dt><dd>{request.business_id || '—'}</dd><dt>Envoyée le</dt><dd>{formatDateTime(request.created_at)}</dd></dl>
      <div className="admin-docs">{(request.document_paths || []).length ? request.document_paths.map((path, index) => <button key={path} type="button" className="button button-outline button-sm" onClick={() => openDocument(path)}><FontAwesomeIcon icon={faFileLines} /> Document {index + 1}</button>) : <small>Aucun document joint.</small>}</div>
      {request.status === 'review' && <div className="button-row">
        <button className="button button-primary button-sm" type="button" disabled={busy === request.id} onClick={() => review(request, true)}><FontAwesomeIcon icon={faCircleCheck} /> Certifier</button>
        <button className="button button-ghost button-sm danger-text" type="button" disabled={busy === request.id} onClick={() => review(request, false)}><FontAwesomeIcon icon={faXmark} /> Refuser</button>
      </div>}
    </article>)}</div>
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
