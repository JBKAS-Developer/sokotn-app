import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight, faBoxOpen, faCircleCheck, faHourglassHalf, faMoon, faPaperPlane, faShieldHalved, faUsers, faBan, faBullhorn, faCircleInfo, faLock, faMagnifyingGlass, faRotateLeft, faStar, faStore, faTrash, faUpRightFromSquare, faUser, faUserCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { ORDER_STATUS, formatDate, formatDateTime, formatFc, timeAgo } from './adminConfig.js';
import { Avatar, DataTable, Facts, FilterChips, Modal, Pager, SectionHeader, StateBlock, rpc, useConfirm, useDebounced, useRpc } from './adminKit.jsx';
import { SellerAvatarMark, SellerBadge } from '../../components/SellerMark.jsx';

const PAGE_SIZE = 40;

export default function AdminModeration({ section, can, sub, onChange }) {
  if (section === 'utilisateurs') return <UsersSection can={can} openId={sub} onChange={onChange} />;
  if (section === 'boutiques') return <ShopsSection can={can} />;
  if (section === 'produits') return <ProductsSection />;
  if (section === 'avis') return <ReviewsSection />;
  if (section === 'promos') return <CouponsSection />;
  if (section === 'stories') return <StoriesSection onChange={onChange} />;
  if (section === 'commandes') return <OrdersSection can={can} />;
  if (section === 'retours') return <ReturnsSection onChange={onChange} />;
  if (section === 'retraits') return <PayoutsSection can={can} onChange={onChange} />;
  if (section === 'annonces') return <BroadcastSection prefill={sub} />;
  return null;
}

function SearchInput({ value, onChange, placeholder }) {
  return <label className="admin-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><span className="visually-hidden">Rechercher</span><input type="search" value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} /></label>;
}

// Exécute une action d'administration avec retour visuel.
function useAction() {
  const { setNotice } = useApp();
  const [busy, setBusy] = useState(false);
  async function run(fn, success) {
    setBusy(true);
    try { await fn(); if (success) setNotice(success); return true; } catch (error) { setNotice(error.message); return false; } finally { setBusy(false); }
  }
  return [busy, run];
}

// Liste paginée avec recherche et filtre.
function usePagedList(name, extraArgs, filterKey) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const query = useDebounced(search);
  useEffect(() => setPage(0), [query, filterKey]);
  const result = useRpc(name, { p_search: query, ...extraArgs, p_limit: PAGE_SIZE + 1, p_offset: page * PAGE_SIZE }, [query, filterKey, page]);
  const rows = (result.data || []).slice(0, PAGE_SIZE);
  const pager = <Pager page={page} hasMore={(result.data || []).length > PAGE_SIZE} onChange={setPage} />;
  return { ...result, rows, search, setSearch, pager };
}

const Who = ({ src, name, title, subtitle, shop = false, size }) => <div className="admin-who"><Avatar src={src} name={name || title} size={size} /><div><strong>{title}{shop && <SellerBadge />}</strong>{subtitle && <small>{subtitle}</small>}</div></div>;
const Pill = ({ tone = '', children }) => <span className={`status-pill ${tone}`}>{children}</span>;
const shortId = id => `#${String(id).slice(-8).toUpperCase()}`;

/* ---------------------------- Utilisateurs ---------------------------- */
function UsersSection({ can, openId, onChange }) {
  const { navigate } = useApp();
  const [role, setRole] = useState('');
  const list = usePagedList('admin_list_users', { p_role: role }, role);
  const columns = [
    { label: 'Compte', render: user => <Who src={user.avatar_url} name={user.full_name} title={user.full_name || 'Sans nom'} subtitle={user.email} shop={user.role === 'vendeur'} /> },
    { label: 'Type', render: user => <>{user.role === 'vendeur' ? <span className="admin-type is-shop"><SellerBadge /> {user.shop_name || 'Boutique'}</span> : <span className="admin-type">Client</span>}{user.admin_role && <small className="admin-sub is-team">Équipe · {user.admin_role}</small>}</> },
    { label: 'Téléphone', render: user => user.phone || '—' },
    { label: 'Inscription', render: user => formatDate(user.created_at) },
    { label: 'Dernière connexion', render: user => user.last_sign_in_at ? timeAgo(user.last_sign_in_at) : 'Jamais' },
    { label: 'État', render: user => user.blocked_at ? <Pill tone="status-cancelled">Bloqué</Pill> : <Pill tone="status-delivered">Actif</Pill> }
  ];
  return <>
    <SectionHeader title="Utilisateurs" description="Tous les comptes : clients, boutiques et membres de l’équipe. Ouvrez les détails d’un compte pour agir." />
    <div className="admin-toolbar">
      <SearchInput value={list.search} onChange={list.setSearch} placeholder="Nom, e-mail, téléphone ou boutique" />
      <FilterChips value={role} onChange={setRole} options={[{ id: '', label: 'Tous' }, { id: 'client', label: 'Clients' }, { id: 'vendeur', label: 'Boutiques' }, { id: 'admin', label: 'Équipe' }, { id: 'blocked', label: 'Bloqués' }]} />
    </div>
    <StateBlock loading={list.loading && !list.data} error={list.error} empty={!list.loading && !list.error && !list.rows.length} emptyText="Aucun compte ne correspond." onRetry={list.reload} />
    {list.rows.length > 0 && <DataTable columns={columns} rows={list.rows} onOpen={user => navigate(`#/admin/utilisateurs/${user.id}`)} />}
    {list.pager}
    {openId && <UserModal id={openId} can={can} onClose={() => navigate('#/admin/utilisateurs')} onChanged={() => { void list.reload(); onChange?.(); }} />}
  </>;
}

function UserModal({ id, can, onClose, onChanged }) {
  const { navigate, openStore, profile, adminAccess } = useApp();
  const { data: user, loading, error, reload } = useRpc('admin_user_detail', { p_user: id }, [id]);
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();

  if (!user) return <Modal title="Compte" onClose={onClose}><StateBlock loading={loading} error={error} onRetry={reload} /></Modal>;
  const shop = user.shop;
  const isSelf = user.id === profile?.id;
  const isSuper = Boolean(adminAccess?.isSuper);
  const blockHint = isSelf ? 'Vous ne pouvez pas bloquer votre propre compte.'
    : !isSuper ? 'Seul le super administrateur peut bloquer ou débloquer un compte.'
      : user.isSuperAdmin && !user.blockedAt ? 'Un super administrateur ne peut pas être bloqué.' : '';

  async function toggleBlock() {
    const blocking = !user.blockedAt;
    const reason = await confirm(blocking
      ? { title: `Bloquer ${user.name || user.email} ?`, message: 'La personne ne pourra plus se connecter et sa boutique (si elle en a une) sera masquée. Elle verra le motif en essayant de se connecter.', reason: true, reasonRequired: true, reasonMin: 5, reasonLabel: 'Motif du blocage', reasonPlaceholder: 'Ex. : Arnaques signalées par plusieurs clients', confirmLabel: 'Bloquer le compte', danger: true }
      : { title: `Débloquer ${user.name || user.email} ?`, message: 'La personne pourra de nouveau se connecter. Réactivez sa boutique séparément si nécessaire.', confirmLabel: 'Débloquer' });
    if (reason === null) return;
    if (await run(() => rpc('admin_set_user_blocked', { p_user: user.id, p_blocked: blocking, p_reason: reason }), blocking ? 'Compte bloqué.' : 'Compte débloqué.')) { void reload(); onChanged(); }
  }

  async function toggleShop() {
    const suspending = shop.isActive;
    const reason = await confirm(suspending
      ? { title: `Suspendre « ${shop.name} » ?`, message: 'La boutique et ses produits ne seront plus visibles. Le vendeur reçoit le motif.', reason: true, reasonRequired: true, reasonMin: 5, confirmLabel: 'Suspendre', danger: true }
      : { title: `Réactiver « ${shop.name} » ?`, confirmLabel: 'Réactiver' });
    if (reason === null) return;
    if (await run(() => rpc('admin_set_shop_active', { p_shop: shop.id, p_active: !suspending, p_reason: reason }), suspending ? 'Boutique suspendue.' : 'Boutique réactivée.')) { void reload(); onChanged(); }
  }

  const kycLabel = { review: 'En cours de vérification', approved: 'Acceptée', rejected: 'Refusée' };
  const footer = <>
    {can('broadcast.send') && !user.blockedAt && user.email && <button className="button button-ghost" type="button" onClick={() => navigate(`#/admin/annonces/${encodeURIComponent(user.email)}`)}><FontAwesomeIcon icon={faPaperPlane} /> Envoyer une notification</button>}
    {shop && <button className="button button-ghost" type="button" onClick={() => openStore(shop.id)}><FontAwesomeIcon icon={faUpRightFromSquare} /> Vitrine</button>}
    {shop && can('shops.manage') && <button className="button button-outline" type="button" disabled={busy} onClick={toggleShop}><FontAwesomeIcon icon={faStore} /> {shop.isActive ? 'Suspendre la boutique' : 'Réactiver la boutique'}</button>}
    <button className={`button ${user.blockedAt ? 'button-outline' : 'button-danger'}`} type="button" disabled={busy || Boolean(blockHint)} title={blockHint || undefined} onClick={toggleBlock}><FontAwesomeIcon icon={user.blockedAt ? faRotateLeft : faBan} /> {user.blockedAt ? 'Débloquer le compte' : 'Bloquer le compte'}</button>
  </>;

  return <>
    <Modal wide onClose={onClose} title={user.name || 'Sans nom'} subtitle={[user.email, user.phone].filter(Boolean).join(' · ')} footer={footer}
      media={<span className="admin-profile-photo"><Avatar src={user.avatar} name={user.name} size={56} />{shop && <SellerAvatarMark />}</span>}>
      <div className="admin-tags">
        {shop ? <span className="admin-type is-shop"><SellerBadge /> Compte boutique</span> : <span className="admin-type">Compte client</span>}
        {user.adminRole && <span className="admin-type is-team">Équipe · {user.adminRole}</span>}
        {user.blockedAt ? <Pill tone="status-cancelled">Bloqué</Pill> : <Pill tone="status-delivered">Actif</Pill>}
      </div>
      {blockHint && <p className="admin-note"><FontAwesomeIcon icon={isSelf ? faLock : faCircleInfo} /> {blockHint}</p>}
      {user.blockedAt && <p className="admin-quote">Bloqué le {formatDateTime(user.blockedAt)} · motif : {user.blockedReason || 'non précisé'}</p>}
      <Facts items={[
        ['Inscription', formatDateTime(user.createdAt)],
        ['Dernière connexion', formatDateTime(user.lastSignInAt)],
        ['Adresse', user.homeAddress || '—'],
        ['Visible par les boutiques', user.discoverable === false ? 'Non' : 'Oui'],
        ['Commandes passées', user.buyer.orders],
        ['Total dépensé', formatFc(user.buyer.spent)],
        ['Avis publiés', user.buyer.reviews],
        ['Favoris · abonnements', `${user.buyer.favorites} · ${user.buyer.follows}`]
      ]} />
      {shop && <section className="admin-modal-section">
        <h4><Who src={shop.logo} name={shop.name} title={shop.name} subtitle={[shop.location, shop.phone].filter(Boolean).join(' · ')} shop size={34} /></h4>
        <Facts items={[
          ['État', shop.isActive ? 'En ligne' : 'Suspendue'],
          ['Produits', `${shop.productsActive} en ligne / ${shop.products}`],
          ['Abonnés', shop.followers],
          ['Ventes', `${shop.sales} commande${shop.sales > 1 ? 's' : ''}`],
          ['Chiffre livré', formatFc(shop.revenue)],
          ['Vérification KYC', shop.certified ? '✔ Certifiée' : shop.kyc ? `${kycLabel[shop.kyc.status] || shop.kyc.status} (${formatDateTime(shop.kyc.createdAt)})` : 'Jamais envoyée']
        ]} />
        {shop.kyc?.note && <p className="admin-quote">Note KYC : {shop.kyc.note}</p>}
        {shop.kyc && can('shops.certify') && <button className="button button-ghost button-sm" type="button" onClick={() => navigate('#/admin/kyc')}>Voir les vérifications KYC</button>}
      </section>}
      <section className="admin-modal-section">
        <h4>Activité récente</h4>
        {user.recentActivity.length ? <ol className="admin-feed is-flat">{user.recentActivity.map(item => <li key={item.id}><button type="button" className="admin-feed-item" onClick={() => navigate(`#/admin/activite/${item.id}`)}><span /><div><strong>{item.title}</strong><p>{item.body}</p></div><time dateTime={item.createdAt}>{timeAgo(item.createdAt)}</time></button></li>)}</ol> : <p className="admin-hint">Aucune activité enregistrée.</p>}
      </section>
    </Modal>
    {dialog}
  </>;
}

/* ---------------------------- Boutiques ---------------------------- */
function shopKyc(shop) {
  if (shop.certified) return '✔ Certifiée';
  return { review: 'KYC à vérifier', rejected: 'KYC refusé' }[shop.certification_status] || 'Non certifiée';
}

function ShopsSection({ can }) {
  const [status, setStatus] = useState('');
  const list = usePagedList('admin_list_shops', { p_status: status }, status);
  const [selected, setSelected] = useState(null);
  const columns = [
    { label: 'Boutique', render: shop => <Who src={shop.logo_url} name={shop.name} title={shop.name} subtitle={shopKyc(shop)} shop /> },
    { label: 'Propriétaire', render: shop => <><strong className="admin-plain">{shop.owner_name}</strong><small className="admin-sub">{shop.owner_email}</small></> },
    { label: 'Lieu', render: shop => shop.location || '—' },
    { label: 'Produits', render: shop => shop.product_count },
    { label: 'Commandes', render: shop => shop.order_count },
    { label: 'État', render: shop => shop.is_active ? <Pill tone="status-delivered">En ligne</Pill> : <Pill tone="status-cancelled">Suspendue</Pill> }
  ];
  return <>
    <SectionHeader title="Boutiques" description="Toutes les boutiques avec leur propriétaire et leurs ventes. Les vérifications d’identité sont dans « Vérifications KYC »." />
    <div className="admin-toolbar">
      <SearchInput value={list.search} onChange={list.setSearch} placeholder="Nom de boutique, vendeur ou e-mail" />
      <FilterChips value={status} onChange={setStatus} options={[{ id: '', label: 'Toutes' }, { id: 'active', label: 'En ligne' }, { id: 'suspended', label: 'Suspendues' }, { id: 'certified', label: 'Certifiées' }]} />
    </div>
    <StateBlock loading={list.loading && !list.data} error={list.error} empty={!list.loading && !list.error && !list.rows.length} emptyText="Aucune boutique ne correspond." onRetry={list.reload} />
    {list.rows.length > 0 && <DataTable columns={columns} rows={list.rows} onOpen={setSelected} />}
    {list.pager}
    {selected && <ShopModal shop={selected} can={can} onClose={() => setSelected(null)} onDone={() => { setSelected(null); void list.reload(); }} />}
  </>;
}

function ShopModal({ shop, can, onClose, onDone }) {
  const { navigate, openStore } = useApp();
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  async function toggle() {
    const suspending = shop.is_active;
    const reason = await confirm(suspending
      ? { title: `Suspendre « ${shop.name} » ?`, message: 'La boutique et ses produits ne seront plus visibles. Le vendeur reçoit une notification avec le motif.', reason: true, reasonRequired: true, reasonMin: 5, reasonLabel: 'Motif (envoyé au vendeur)', confirmLabel: 'Suspendre', danger: true }
      : { title: `Réactiver « ${shop.name} » ?`, message: 'La boutique redevient visible par les clients.', confirmLabel: 'Réactiver' });
    if (reason === null) return;
    if (await run(() => rpc('admin_set_shop_active', { p_shop: shop.id, p_active: !suspending, p_reason: reason }), suspending ? 'Boutique suspendue.' : 'Boutique réactivée.')) onDone();
  }
  return <>
    <Modal title={shop.name} subtitle={shopKyc(shop)} onClose={onClose} media={<span className="admin-profile-photo"><Avatar src={shop.logo_url} name={shop.name} size={52} /><SellerAvatarMark /></span>}
      footer={<>
        <button className="button button-ghost" type="button" onClick={() => openStore(shop.id)}><FontAwesomeIcon icon={faUpRightFromSquare} /> Vitrine</button>
        <button className="button button-outline" type="button" onClick={() => navigate(`#/admin/utilisateurs/${shop.owner_id}`)}><FontAwesomeIcon icon={faUser} /> Propriétaire</button>
        {can('shops.manage') && <button className={`button ${shop.is_active ? 'button-danger' : 'button-primary'}`} type="button" disabled={busy} onClick={toggle}>{shop.is_active ? 'Suspendre la boutique' : 'Réactiver la boutique'}</button>}
      </>}>
      <Facts items={[
        ['État', shop.is_active ? 'En ligne' : 'Suspendue'],
        ['Propriétaire', shop.owner_name],
        ['E-mail', shop.owner_email],
        ['Téléphone', shop.phone || '—'],
        ['Lieu', shop.location || '—'],
        ['Produits', shop.product_count],
        ['Commandes', shop.order_count],
        ['Certification', shopKyc(shop)],
        shop.created_at && ['Créée le', formatDateTime(shop.created_at)]
      ]} />
    </Modal>
    {dialog}
  </>;
}

/* ---------------------------- Produits ---------------------------- */
const PRODUCT_STATUS = { active: ['En ligne', 'status-delivered'], archived: ['Retiré', 'status-cancelled'], draft: ['Brouillon', ''] };

function ProductsSection() {
  const [status, setStatus] = useState('');
  const list = usePagedList('admin_list_products', { p_status: status }, status);
  const [selected, setSelected] = useState(null);
  const columns = [
    { label: 'Produit', render: product => <div className="admin-who">{product.image_url ? <img className="admin-thumb" src={product.image_url} alt="" /> : <Avatar name={product.name} />}<div><strong>{product.name}</strong><small>{formatDateTime(product.created_at)}</small></div></div> },
    { label: 'Boutique', render: product => product.shop_name },
    { label: 'Prix', render: product => formatFc(product.price_fc) },
    { label: 'Stock', render: product => product.stock },
    { label: 'Vues', render: product => product.view_count },
    { label: 'État', render: product => { const [label, tone] = PRODUCT_STATUS[product.status] || [product.status, '']; return <Pill tone={tone}>{label}</Pill>; } }
  ];
  return <>
    <SectionHeader title="Produits" description="Retirez les produits interdits, contrefaits ou trompeurs." />
    <div className="admin-toolbar">
      <SearchInput value={list.search} onChange={list.setSearch} placeholder="Produit ou boutique" />
      <FilterChips value={status} onChange={setStatus} options={[{ id: '', label: 'Tous' }, { id: 'active', label: 'En ligne' }, { id: 'archived', label: 'Retirés' }, { id: 'draft', label: 'Brouillons' }]} />
    </div>
    <StateBlock loading={list.loading && !list.data} error={list.error} empty={!list.loading && !list.error && !list.rows.length} emptyText="Aucun produit ne correspond." onRetry={list.reload} />
    {list.rows.length > 0 && <DataTable columns={columns} rows={list.rows} onOpen={setSelected} />}
    {list.pager}
    {selected && <ProductModal product={selected} onClose={() => setSelected(null)} onDone={() => { setSelected(null); void list.reload(); }} />}
  </>;
}

function ProductModal({ product, onClose, onDone }) {
  const { openProduct, products } = useApp();
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const local = products.find(item => item.id === product.id);
  const [label] = PRODUCT_STATUS[product.status] || [product.status];
  async function setStatus(next) {
    const reason = await confirm(next === 'archived'
      ? { title: `Retirer « ${product.name} » ?`, message: 'Le produit n’est plus visible. Le vendeur est prévenu avec le motif.', reason: true, reasonRequired: true, reasonMin: 5, reasonLabel: 'Motif (envoyé au vendeur)', confirmLabel: 'Retirer le produit', danger: true }
      : { title: `Remettre « ${product.name} » en ligne ?`, confirmLabel: 'Remettre en ligne' });
    if (reason === null) return;
    if (await run(() => rpc('admin_set_product_status', { p_product: product.id, p_status: next, p_reason: reason }), next === 'archived' ? 'Produit retiré.' : 'Produit remis en ligne.')) onDone();
  }
  return <>
    <Modal title={product.name} subtitle={product.shop_name} onClose={onClose}
      footer={<>
        {local && <button className="button button-ghost" type="button" onClick={() => openProduct(local)}><FontAwesomeIcon icon={faUpRightFromSquare} /> Voir la fiche</button>}
        {product.status === 'active'
          ? <button className="button button-danger" type="button" disabled={busy} onClick={() => setStatus('archived')}>Retirer le produit</button>
          : <button className="button button-primary" type="button" disabled={busy} onClick={() => setStatus('active')}>Remettre en ligne</button>}
      </>}>
      {product.image_url && <img className="admin-modal-image" src={product.image_url} alt="" />}
      <Facts items={[['Prix', formatFc(product.price_fc)], ['Stock', product.stock], ['Vues', product.view_count], ['État', label], ['Ajouté le', formatDateTime(product.created_at)], ['Boutique', product.shop_name]]} />
    </Modal>
    {dialog}
  </>;
}

/* ---------------------------- Stories ---------------------------- */
function StoriesSection({ onChange }) {
  const { data, loading, error, reload } = useRpc('admin_list_story_reports', {});
  const [selected, setSelected] = useState(null);
  const rows = data || [];
  const columns = [
    { label: 'Story', render: story => <div className="admin-who">{story.media_type === 'video' ? <span className="admin-thumb is-video">Vidéo</span> : <img className="admin-thumb" src={story.image_url} alt="" />}<div><strong>{story.shop_name}</strong><small>{story.text ? `« ${story.text.slice(0, 40)}${story.text.length > 40 ? '…' : ''} »` : 'Sans texte'}</small></div></div> },
    { label: 'Signalements', render: story => <span className="badge badge-brand">{story.report_count}</span> },
    { label: 'Motif principal', render: story => (story.reasons || [])[0] || '—' },
    { label: 'Dernier signalement', render: story => timeAgo(story.last_report_at) },
    { label: 'État', render: story => new Date(story.expires_at) < new Date() ? <Pill>Masquée / expirée</Pill> : <Pill tone="status-pending">En ligne</Pill> }
  ];
  return <>
    <SectionHeader title="Stories signalées" description="Les stories signalées par les clients. Au-delà du seuil défini dans les paramètres, elles sont masquées automatiquement." />
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucun signalement. Tout va bien." onRetry={reload} />
    {rows.length > 0 && <DataTable columns={columns} rows={rows} rowKey={story => story.story_id} onOpen={setSelected} />}
    {selected && <StoryModal story={selected} onClose={() => setSelected(null)} onDone={() => { setSelected(null); void reload(); onChange?.(); }} />}
  </>;
}

function StoryModal({ story, onClose, onDone }) {
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  async function moderate(remove) {
    const reason = await confirm(remove
      ? { title: 'Supprimer cette story ?', message: `La story de ${story.shop_name} sera supprimée définitivement et le vendeur prévenu.`, reason: true, reasonLabel: 'Motif (facultatif)', confirmLabel: 'Supprimer', danger: true }
      : { title: 'Classer les signalements ?', message: 'La story reste en ligne et les signalements sont effacés.', confirmLabel: 'Classer' });
    if (reason === null) return;
    if (await run(() => rpc('admin_moderate_story', { p_story: story.story_id, p_remove: remove, p_reason: reason }), remove ? 'Story supprimée.' : 'Signalements classés.')) onDone();
  }
  return <>
    <Modal title={`Story de ${story.shop_name}`} subtitle={`${story.report_count} signalement${story.report_count > 1 ? 's' : ''} · dernier : ${timeAgo(story.last_report_at)}`} onClose={onClose}
      footer={<>
        <button className="button button-outline" type="button" disabled={busy} onClick={() => moderate(false)}>Classer</button>
        <button className="button button-danger" type="button" disabled={busy} onClick={() => moderate(true)}><FontAwesomeIcon icon={faTrash} /> Supprimer la story</button>
      </>}>
      <div className="admin-modal-media">{story.media_type === 'video' ? <video src={story.image_url} muted controls preload="metadata" /> : <img src={story.image_url} alt="" />}</div>
      {story.text && <p className="admin-quote">« {story.text} »</p>}
      <h4>Motifs des signalements</h4>
      <ul className="admin-reasons">{(story.reasons || []).map((reason, index) => <li key={index}>{reason}</li>)}</ul>
    </Modal>
    {dialog}
  </>;
}

/* ---------------------------- Commandes ---------------------------- */
function OrdersSection({ can }) {
  const [status, setStatus] = useState('');
  const list = usePagedList('admin_list_orders', { p_status: status }, status);
  const [selected, setSelected] = useState(null);
  const columns = [
    { label: 'Commande', render: order => <><strong className="admin-plain">{shortId(order.id)}</strong><small className="admin-sub">{formatDateTime(order.created_at)}</small></> },
    { label: 'Client', render: order => <><strong className="admin-plain">{order.buyer_name || order.recipient_name}</strong><small className="admin-sub">{order.recipient_phone}</small></> },
    { label: 'Boutique(s)', render: order => order.shops || '—' },
    { label: 'Montant', render: order => formatFc(order.total_fc) },
    { label: 'Statut', render: order => <Pill tone={`status-${order.status}`}>{ORDER_STATUS[order.status] || order.status}</Pill> }
  ];
  return <>
    <SectionHeader title="Commandes" description="Toutes les commandes passées sur SokoTN." />
    <div className="admin-toolbar">
      <SearchInput value={list.search} onChange={list.setSearch} placeholder="N° de commande, client ou téléphone" />
      <FilterChips value={status} onChange={setStatus} options={[{ id: '', label: 'Toutes' }, ...Object.entries(ORDER_STATUS).map(([id, label]) => ({ id, label }))]} />
    </div>
    <StateBlock loading={list.loading && !list.data} error={list.error} empty={!list.loading && !list.error && !list.rows.length} emptyText="Aucune commande ne correspond." onRetry={list.reload} />
    {list.rows.length > 0 && <DataTable columns={columns} rows={list.rows} onOpen={setSelected} />}
    {list.pager}
    {selected && <OrderModal order={selected} can={can} onClose={() => setSelected(null)} onDone={() => { setSelected(null); void list.reload(); }} />}
  </>;
}

function OrderModal({ order, can, onClose, onDone }) {
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const cancellable = can('orders.manage') && !['delivered', 'cancelled'].includes(order.status);
  async function cancel() {
    const reason = await confirm({ title: `Annuler la commande ${shortId(order.id)} ?`, message: 'Le client et la boutique verront la commande comme annulée.', reason: true, reasonRequired: true, reasonMin: 5, confirmLabel: 'Annuler la commande', danger: true });
    if (reason === null) return;
    if (await run(() => rpc('admin_cancel_order', { p_order: order.id, p_reason: reason }), 'Commande annulée.')) onDone();
  }
  return <>
    <Modal title={`Commande ${shortId(order.id)}`} subtitle={formatDateTime(order.created_at)} onClose={onClose}
      footer={cancellable ? <button className="button button-danger" type="button" disabled={busy} onClick={cancel}>Annuler la commande</button> : null}>
      <div className="admin-tags"><Pill tone={`status-${order.status}`}>{ORDER_STATUS[order.status] || order.status}</Pill></div>
      <Facts items={[
        ['Client', order.buyer_name || order.recipient_name],
        ['Destinataire', order.recipient_name],
        ['Téléphone', order.recipient_phone],
        ['Quartier de livraison', order.neighborhood],
        ['Boutique(s)', order.shops || '—'],
        ['Articles', order.item_count],
        ['Montant', formatFc(order.total_fc)],
        ['Paiement', `${order.payment_method === 'cash' ? 'À la livraison' : 'Mobile Money'} · ${order.payment_status}`]
      ]} />
    </Modal>
    {dialog}
  </>;
}

/* ---------------------------- Litiges ---------------------------- */
const RETURN_LABELS = {
  requested: ['Attente boutique', 'status-pending'], approved: ['Accepté', 'status-confirmed'], rejected: ['Refusé', 'status-cancelled'],
  escalated: ['Arbitrage', 'status-shipped'], resolved: ['Résolu', 'status-delivered'], cancelled: ['Retiré', '']
};
const RETURN_CATEGORIES = { not_received: 'Non reçu', damaged: 'Abîmé', wrong_item: 'Mauvais produit', not_as_described: 'Différent de l’annonce', missing_item: 'Article manquant', fake: 'Contrefaçon', other: 'Autre' };
const RETURN_OUTCOMES = { refund: 'Remboursement', exchange: 'Échange', repair: 'Réparation', partial_refund: 'Remboursement partiel' };
const RETURN_DECISIONS = { refund: 'Remboursement complet', partial_refund: 'Remboursement partiel', exchange: 'Échange du produit', repair: 'Réparation', no_action: 'Aucune compensation (en faveur de la boutique)', withdrawn: 'Retiré par le client' };
const RESOLVED_BY = { buyer: 'le client', seller: 'la boutique', admin: 'SokoTN' };

function ReturnsSection({ onChange }) {
  const [status, setStatus] = useState('escalated');
  const { data, loading, error, reload } = useRpc('admin_list_returns', { p_status: status }, [status]);
  const [selected, setSelected] = useState(null);
  const rows = data || [];
  const columns = [
    { label: 'Litige', className: 'admin-col-text', render: item => <span className="admin-cell-stack"><strong className="admin-plain">{RETURN_CATEGORIES[item.category] || item.category} · {shortId(item.order_id)}</strong><small>{item.reason}</small></span> },
    { label: 'Boutique', render: item => item.shop_name },
    { label: 'Client', render: item => item.buyer_name },
    { label: 'Montant', render: item => formatFc(item.amount_fc) },
    { label: 'Mis à jour', render: item => formatDate(item.updated_at || item.created_at) },
    { label: 'Statut', render: item => { const [label, tone] = RETURN_LABELS[item.status] || [item.status, '']; return <Pill tone={tone}>{label}</Pill>; } }
  ];
  return <>
    <SectionHeader title="Litiges et retours" description="Les boutiques répondent d’abord. SokoTN tranche quand le client demande l’arbitrage." />
    <FilterChips value={status} onChange={setStatus} options={[{ id: 'escalated', label: 'À arbitrer' }, { id: 'open', label: 'En cours' }, { id: 'requested', label: 'Attente boutique' }, { id: 'resolved', label: 'Résolus' }, { id: 'cancelled', label: 'Retirés' }, { id: '', label: 'Tous' }]} />
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText={status === 'escalated' ? 'Aucun litige à arbitrer.' : 'Aucun litige.'} onRetry={reload} />
    {rows.length > 0 && <DataTable columns={columns} rows={rows} onOpen={setSelected} rowClassName={item => (item.status === 'escalated' ? 'is-new' : '')} />}
    {selected && <ReturnModal item={selected} onClose={() => setSelected(null)} onDone={() => { setSelected(null); void reload(); onChange?.(); }} />}
  </>;
}

function ReturnThread({ id, refreshKey }) {
  const { data, loading, error } = useRpc('get_dispute_thread', { p_return_id: id }, [id, refreshKey]);
  if (loading && !data) return <p className="muted-text">Chargement de la discussion…</p>;
  if (error) return <p className="inline-alert">{error}</p>;
  if (!data?.length) return <p className="muted-text">Aucun message.</p>;
  return <ol className="admin-thread">{data.map(message => <li key={message.id} className={`is-${message.author_role}`}>
    <header><strong>{message.author_role === 'seller' ? `Boutique · ${message.author_name}` : message.author_role === 'buyer' ? `Client · ${message.author_name}` : 'SokoTN'}</strong><time>{formatDateTime(message.created_at)}</time></header>
    <p>{message.body}</p>
    {message.photo_urls?.length > 0 && <div className="review-photos">{message.photo_urls.map(url => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Preuve" /></a>)}</div>}
  </li>)}</ol>;
}

function ReturnModal({ item, onClose, onDone }) {
  const [busy, run] = useAction();
  const [label, tone] = RETURN_LABELS[item.status] || [item.status, ''];
  const [decision, setDecision] = useState(item.desired_outcome === 'partial_refund' ? 'partial_refund' : item.desired_outcome || 'refund');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [deciding, setDeciding] = useState(false);
  const closed = ['resolved', 'cancelled'].includes(item.status);

  async function decide() {
    const ok = await run(() => rpc('admin_resolve_return', { p_return: item.id, p_decision: decision, p_note: note, p_refund_amount: decision === 'partial_refund' ? Number(amount) : null }), 'Décision envoyée au client et à la boutique.');
    if (ok) onDone();
  }
  async function send() {
    if (await run(() => rpc('post_dispute_message', { p_return_id: item.id, p_body: message, p_photos: [] }), 'Message envoyé.')) { setMessage(''); setRefreshKey(key => key + 1); }
  }

  return <Modal title={`${RETURN_CATEGORIES[item.category] || 'Litige'} · ${item.shop_name}`} subtitle={`Commande ${shortId(item.order_id)} · ouvert le ${formatDateTime(item.created_at)}`} onClose={onClose}
    footer={!closed && !deciding ? <button className="button button-primary" type="button" onClick={() => setDeciding(true)}>Trancher le litige</button> : null}>
    <div className="admin-tags"><Pill tone={tone}>{label}</Pill></div>
    <Facts items={[
      ['Client', `${item.buyer_name}${item.buyer_phone ? ` · ${item.buyer_phone}` : ''}`],
      ['Boutique', item.shop_name],
      ['Montant concerné', formatFc(item.amount_fc)],
      ['Paiement', item.payment_method === 'cash' ? 'Espèces à la livraison' : 'Mobile Money'],
      ['Souhait du client', RETURN_OUTCOMES[item.desired_outcome] || '—'],
      ['Commande', `${shortId(item.order_id)} · ${ORDER_STATUS[item.order_status] || item.order_status}`],
      ...(item.resolution ? [['Issue', `${RETURN_DECISIONS[item.resolution] || item.resolution}${Number(item.refund_amount_fc) > 0 ? ` · ${formatFc(item.refund_amount_fc)}` : ''} (par ${RESOLVED_BY[item.resolved_by] || '—'})`]] : [])
    ]} />
    <h4>Motif du client</h4>
    <p className="admin-quote">« {item.reason} »</p>
    {item.photo_urls?.length > 0 && <div className="review-photos">{item.photo_urls.map(url => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Preuve du client" /></a>)}</div>}
    {item.escalation_reason && <><h4>Pourquoi le client demande l’arbitrage</h4><p className="admin-quote">« {item.escalation_reason} »</p></>}

    {deciding && <div className="admin-decision">
      <h4>Décision de SokoTN</h4>
      <label>Décision<select value={decision} onChange={event => setDecision(event.target.value)}>
        {['refund', 'partial_refund', 'exchange', 'repair', 'no_action'].map(id => <option key={id} value={id}>{RETURN_DECISIONS[id]}</option>)}
      </select></label>
      {decision === 'partial_refund' && <label>Montant remboursé (FC, au plus {formatFc(item.amount_fc)})<input type="number" min="1" max={Number(item.amount_fc)} value={amount} onChange={event => setAmount(event.target.value)} /></label>}
      <label>Explication (visible par le client et la boutique)<textarea rows={3} maxLength={1000} value={note} onChange={event => setNote(event.target.value)} /></label>
      {['refund', 'partial_refund'].includes(decision) && <p className="admin-hint">Le montant est déduit du solde de la boutique. Le remboursement au client reste à effectuer manuellement tant que le paiement en ligne n’est pas branché.</p>}
      <div className="button-row">
        <button className="button button-primary" type="button" disabled={busy || note.trim().length < 5 || (decision === 'partial_refund' && !(Number(amount) > 0))} onClick={decide}>Envoyer la décision</button>
        <button className="button button-ghost" type="button" onClick={() => setDeciding(false)}>Annuler</button>
      </div>
    </div>}

    <h4>Discussion</h4>
    <ReturnThread id={item.id} refreshKey={refreshKey} />
    <div className="admin-compose">
      <textarea rows={2} maxLength={2000} value={message} onChange={event => setMessage(event.target.value)} placeholder="Poser une question au client et à la boutique…" aria-label="Message" />
      <button className="button button-outline" type="button" disabled={busy || !message.trim()} onClick={send}>Envoyer</button>
    </div>
  </Modal>;
}

/* ---------------------------- Retraits ---------------------------- */
const PAYOUT_LABELS = { requested: ['Demandé', 'status-pending'], processing: ['En cours', 'status-pending'], paid: ['Payé', 'status-delivered'], rejected: ['Refusé', 'status-cancelled'] };
const OPERATORS = { airtel: 'Airtel Money', orange: 'Orange Money', mpesa: 'M-Pesa', africell: 'Afrimoney' };

function PayoutsSection({ can, onChange }) {
  const [status, setStatus] = useState('requested');
  const { data, loading, error, reload } = useRpc('admin_list_payouts', { p_status: status }, [status]);
  const [selected, setSelected] = useState(null);
  const rows = data || [];
  const columns = [
    { label: 'Boutique', render: item => <><strong className="admin-plain">{item.shop_name}</strong><small className="admin-sub">{item.seller_name}</small></> },
    { label: 'Montant', render: item => <strong className="admin-plain">{formatFc(item.amount_fc)}</strong> },
    { label: 'Envoyer sur', render: item => <>{OPERATORS[item.operator] || item.operator}<small className="admin-sub">{item.phone}</small></> },
    { label: 'Demandé le', render: item => formatDate(item.created_at) },
    { label: 'Statut', render: item => { const [label, tone] = PAYOUT_LABELS[item.status] || [item.status, '']; return <Pill tone={tone}>{label}</Pill>; } }
  ];
  return <>
    <SectionHeader title="Retraits vendeurs" description="Les vendeurs demandent à recevoir leurs gains sur Mobile Money. Vous payez, puis vous enregistrez la référence ici." />
    <FilterChips value={status} onChange={setStatus} options={[{ id: 'requested', label: 'Demandés' }, { id: 'processing', label: 'En cours' }, { id: 'paid', label: 'Payés' }, { id: 'rejected', label: 'Refusés' }, { id: '', label: 'Tous' }]} />
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText="Aucune demande de retrait." onRetry={reload} />
    {rows.length > 0 && <DataTable columns={columns} rows={rows} onOpen={setSelected} />}
    {selected && <PayoutModal item={selected} can={can} onClose={() => setSelected(null)} onDone={() => { setSelected(null); void reload(); onChange?.(); }} />}
  </>;
}

function PayoutModal({ item, can, onClose, onDone }) {
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const [label, tone] = PAYOUT_LABELS[item.status] || [item.status, ''];
  const open = can('payouts.manage') && ['requested', 'processing'].includes(item.status);
  async function update(next) {
    const options = {
      processing: { title: 'Passer ce retrait en cours ?', confirmLabel: 'En cours' },
      paid: { title: `Confirmer le paiement de ${formatFc(item.amount_fc)} ?`, message: `Envoyez d’abord l’argent sur ${OPERATORS[item.operator] || item.operator} au ${item.phone}, puis collez la référence de la transaction.`, reason: true, reasonRequired: true, reasonLabel: 'Référence de la transaction', reasonPlaceholder: 'Ex. : MP241215.1530.A12345', confirmLabel: 'Marquer payé' },
      rejected: { title: 'Refuser ce retrait ?', message: 'Le vendeur sera prévenu.', confirmLabel: 'Refuser', danger: true }
    }[next];
    const reference = await confirm(options);
    if (reference === null) return;
    if (await run(() => rpc('admin_update_payout', { p_payout: item.id, p_status: next, p_reference: reference }), 'Retrait mis à jour.')) onDone();
  }
  return <>
    <Modal title={`Retrait de ${formatFc(item.amount_fc)}`} subtitle={item.shop_name} onClose={onClose}
      footer={open ? <>
        <button className="button button-ghost danger-text" type="button" disabled={busy} onClick={() => update('rejected')}>Refuser</button>
        {item.status === 'requested' && <button className="button button-outline" type="button" disabled={busy} onClick={() => update('processing')}>En cours</button>}
        <button className="button button-primary" type="button" disabled={busy} onClick={() => update('paid')}>Marquer payé</button>
      </> : null}>
      <div className="admin-tags"><Pill tone={tone}>{label}</Pill></div>
      <Facts items={[
        ['Boutique', item.shop_name],
        ['Vendeur', item.seller_name],
        ['Montant', formatFc(item.amount_fc)],
        ['Opérateur', OPERATORS[item.operator] || item.operator],
        ['Numéro', item.phone],
        ['Demandé le', formatDateTime(item.created_at)],
        item.provider_reference && ['Référence', item.provider_reference]
      ]} />
    </Modal>
    {dialog}
  </>;
}

/* ---------------------------- Annonces ---------------------------- */
const AUDIENCES = [
  { id: 'all', label: 'Tout le monde', hint: 'Tous les comptes actifs', icon: faUsers },
  { id: 'user', label: 'Une personne précise', hint: 'Rechercher un compte', icon: faUserCheck },
  { id: 'clients', label: 'Clients', hint: 'Comptes acheteurs', icon: faUser },
  { id: 'sellers', label: 'Vendeurs', hint: 'Toutes les boutiques', icon: faStore },
  { id: 'sellers_uncertified', label: 'Vendeurs sans badge', hint: 'Boutiques non certifiées', icon: faStore },
  { id: 'sellers_certified', label: 'Vendeurs certifiés', hint: 'Boutiques avec le badge', icon: faCircleCheck },
  { id: 'sellers_kyc_pending', label: 'Badge en examen', hint: 'Dossier KYC envoyé', icon: faHourglassHalf },
  { id: 'sellers_no_products', label: 'Boutiques vides', hint: 'Aucun produit en ligne', icon: faBoxOpen },
  { id: 'inactive', label: 'Comptes inactifs', hint: 'Pas venus depuis 30 jours', icon: faMoon },
  { id: 'team', label: 'Équipe', hint: 'Membres de l’administration', icon: faShieldHalved }
];
const TEMPLATES = [
  { label: 'Nouveauté', title: 'Nouveau sur SokoTN', body: 'Découvrez la nouvelle fonctionnalité de SokoTN : …\n\nOuvrez l’application pour l’essayer dès maintenant.' },
  { label: 'Promotion', title: 'Bonnes affaires cette semaine', body: 'Les boutiques de Goma proposent des réductions jusqu’au … Profitez-en vite !' },
  { label: 'Rappel vendeurs', title: 'Complétez votre boutique', body: 'Ajoutez un logo, une description et au moins 5 produits avec de belles photos : les clients achètent plus volontiers dans une boutique complète.' },
  { label: 'Maintenance', title: 'Maintenance prévue', body: 'SokoTN sera brièvement indisponible le … de … à … pour une mise à jour. Merci de votre patience.' }
];
const QUICK_LINKS = [
  { label: 'Accueil', value: '#/' },
  { label: 'Catalogue', value: '#/catalogue' },
  { label: 'Boutiques', value: '#/boutiques' },
  { label: 'Mon compte', value: '#/compte' }
];
const audienceOf = id => AUDIENCES.find(item => item.id === id) || { label: id, icon: faUsers };

// Recherche d'un destinataire unique (nom, e-mail, téléphone ou boutique).
function RecipientPicker({ person, onPick, initial = '' }) {
  const [search, setSearch] = useState(initial);
  const query = useDebounced(search.trim(), 250);
  const [results, setResults] = useState([]);
  const [state, setState] = useState('idle');
  const autoPicked = useRef(false);

  useEffect(() => {
    if (person || query.length < 2) { setResults([]); setState('idle'); return undefined; }
    let active = true;
    setState('loading');
    rpc('admin_broadcast_find_users', { p_search: query })
      .then(rows => {
        if (!active) return;
        setResults(rows || []); setState('ready');
        // Arrivée depuis la fiche d'un compte : la personne est choisie automatiquement.
        if (!autoPicked.current && initial && rows?.length === 1) { autoPicked.current = true; onPick(rows[0]); }
      })
      .catch(issue => { if (active) { setResults([]); setState(issue.message); } });
    return () => { active = false; };
  }, [query, person, initial, onPick]);

  if (person) return <div className="bc-person">
    <Avatar src={person.avatar_url} name={person.full_name} size={42} />
    <span className="bc-person-text"><strong>{person.full_name || 'Sans nom'}</strong><small>{[person.email, person.shop_name].filter(Boolean).join(' · ')}</small></span>
    <button className="button button-ghost button-sm" type="button" onClick={() => onPick(null)}><FontAwesomeIcon icon={faXmark} /> Changer</button>
  </div>;

  return <div className="bc-picker">
    <label className="bc-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Nom, e-mail, téléphone ou boutique" aria-label="Rechercher un destinataire" autoFocus={!initial} /></label>
    {query.length < 2 ? <p className="bc-picker-hint">Tapez au moins 2 lettres pour trouver la personne.</p>
      : state === 'loading' ? <p className="bc-picker-hint">Recherche…</p>
        : state !== 'ready' && state !== 'idle' ? <p className="bc-picker-hint is-error">{state}</p>
          : !results.length ? <p className="bc-picker-hint">Aucun compte ne correspond à « {query} ».</p>
            : <div className="bc-results">{results.map(row => <button key={row.id} type="button" onClick={() => onPick(row)}>
              <Avatar src={row.avatar_url} name={row.full_name} size={34} />
              <span><strong>{row.full_name || 'Sans nom'}</strong><small>{[row.email, row.shop_name || (row.role === 'vendeur' ? 'Vendeur' : 'Client')].filter(Boolean).join(' · ')}</small></span>
              <FontAwesomeIcon icon={faArrowRight} />
            </button>)}</div>}
  </div>;
}

function BroadcastSection({ prefill = '' }) {
  const initialSearch = (() => { try { return decodeURIComponent(prefill || ''); } catch { return ''; } })();
  const [audience, setAudience] = useState(initialSearch ? 'user' : 'all');
  const [person, setPerson] = useState(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const { setNotice } = useApp();
  const counts = useRpc('admin_broadcast_audiences', {}, []);
  const history = useRpc('admin_list_broadcasts', { p_limit: 50 }, []);
  const [selected, setSelected] = useState(null);
  const single = audience === 'user';
  const target = single ? { ...audienceOf('user'), label: person?.full_name || 'Une personne précise' } : audienceOf(audience);
  const count = single ? (person ? 1 : 0) : counts.data?.[audience];
  const sentList = history.data || [];
  const totalReached = sentList.reduce((sum, item) => sum + Number(item.recipients || 0), 0);
  const ready = title.trim().length >= 3 && Boolean(count);

  async function send(event) {
    event.preventDefault();
    const ok = await confirm(single ? {
      title: `Envoyer à ${person.full_name || person.email} ?`,
      message: 'Seule cette personne recevra la notification, dans l’application et sur son téléphone si elle les a activées. Cet envoi ne peut pas être annulé.',
      confirmLabel: 'Envoyer'
    } : {
      title: `Envoyer à « ${target.label} » ?`,
      message: `${count ?? '?'} personne${count > 1 ? 's' : ''} recevr${count > 1 ? 'ont' : 'a'} une notification dans l’application. Cet envoi ne peut pas être annulé.`,
      confirmLabel: 'Envoyer'
    });
    if (ok === null) return;
    await run(async () => {
      if (single) {
        const result = await rpc('admin_broadcast_user', { p_user: person.id, p_title: title, p_body: body, p_link: link.trim() });
        setNotice(`Notification envoyée à ${result.name}.`);
      } else {
        const result = await rpc('admin_broadcast', { p_audience: audience, p_title: title, p_body: body, p_link: link.trim(), p_email: false });
        setNotice(`Annonce envoyée à ${result.recipients} personne${result.recipients > 1 ? 's' : ''}.`);
      }
      setTitle(''); setBody(''); setLink('');
      void history.reload();
    });
  }

  return <>
    {dialog}
    <SectionHeader title="Annonces" description="Envoyez une notification à toute la communauté, à un groupe ou à une seule personne. Elle apparaît dans l’application et sur le téléphone de ceux qui ont activé les notifications." />
    <div className="bc-stats">
      <div><span><FontAwesomeIcon icon={faBullhorn} /></span><p><strong>{sentList.length}</strong><small>Annonce{sentList.length > 1 ? 's' : ''} envoyée{sentList.length > 1 ? 's' : ''}</small></p></div>
      <div><span><FontAwesomeIcon icon={faUsers} /></span><p><strong>{counts.data?.all ?? '…'}</strong><small>Comptes joignables</small></p></div>
      <div><span><FontAwesomeIcon icon={faPaperPlane} /></span><p><strong>{totalReached}</strong><small>Notifications distribuées</small></p></div>
    </div>

    <div className="bc-layout">
      <form className="bc-composer" onSubmit={send}>
        <section className="bc-step">
          <header><b>1</b><div><h3>À qui ?</h3><p>Choisissez un groupe ou une personne précise.</p></div></header>
          <div className="bc-audiences" role="radiogroup" aria-label="Destinataires">
            {AUDIENCES.map(item => <label key={item.id} className={audience === item.id ? 'is-active' : ''}>
              <input type="radio" name="audience" checked={audience === item.id} onChange={() => setAudience(item.id)} />
              <span className="bc-audience-icon"><FontAwesomeIcon icon={item.icon} /></span>
              <span className="bc-audience-text"><strong>{item.label}</strong><small>{item.hint}</small></span>
              {item.id === 'user' ? <b className="bc-audience-one">1</b> : <b>{counts.data ? counts.data[item.id] ?? 0 : '…'}</b>}
            </label>)}
          </div>
          {single && <RecipientPicker person={person} onPick={setPerson} initial={initialSearch} />}
        </section>

        <section className="bc-step">
          <header><b>2</b><div><h3>Quel message ?</h3><p>Partez d’un modèle ou écrivez librement.</p></div></header>
          <div className="bc-templates">{TEMPLATES.map(item => <button key={item.label} type="button" onClick={() => { setTitle(item.title); setBody(item.body); }}>{item.label}</button>)}</div>
          <label className="bc-field"><span>Titre <small>{title.length}/120</small></span><input value={title} onChange={event => setTitle(event.target.value)} maxLength={120} required minLength={3} placeholder="Ex. : Livraison gratuite ce week-end" /></label>
          <label className="bc-field"><span>Message <small>{body.length}/2000</small></span><textarea value={body} onChange={event => setBody(event.target.value)} maxLength={2000} rows={5} placeholder="Détaillez votre annonce : quoi, quand, comment en profiter." /></label>
          <div className="bc-field">
            <span>Lien à ouvrir <small>facultatif</small></span>
            <div className="bc-links">{QUICK_LINKS.map(item => <button key={item.value} type="button" className={link === item.value ? 'is-active' : ''} onClick={() => setLink(link === item.value ? '' : item.value)}>{item.label}</button>)}</div>
            <input value={link} onChange={event => setLink(event.target.value)} maxLength={300} placeholder="#/catalogue ou https://…" aria-label="Lien de l’annonce" />
          </div>
        </section>

        <footer className="bc-send">
          <div><span className="bc-send-icon"><FontAwesomeIcon icon={target.icon} /></span><p><strong>{target.label}</strong><small>{single ? (person ? person.email || 'Destinataire choisi' : 'Choisissez la personne') : <>{count != null ? `${count} destinataire${count > 1 ? 's' : ''}` : 'Calcul…'}{count === 0 ? ' · personne dans ce groupe' : ''}</>}</small></p></div>
          <button className="button button-primary" type="submit" disabled={busy || !ready}><FontAwesomeIcon icon={faPaperPlane} /> {busy ? 'Envoi…' : 'Envoyer l’annonce'}</button>
        </footer>
      </form>

      <aside className="bc-preview" aria-label="Aperçu">
        <small>Aperçu sur le téléphone</small>
        <div className="bc-phone">
          <div className="bc-phone-bar"><span>9:41</span><i /></div>
          <div className="bc-phone-notif">
            <span className="bc-phone-app"><FontAwesomeIcon icon={faBullhorn} /></span>
            <div><p><b>SokoTN</b><small>maintenant</small></p><strong>{title || 'Titre de l’annonce'}</strong><span>{body || 'Votre message apparaîtra ici.'}</span></div>
          </div>
          <div className="bc-phone-card">
            <span className="bc-phone-kind"><FontAwesomeIcon icon={faBullhorn} /> Annonce de SokoTN</span>
            <strong>{title || 'Titre de l’annonce'}</strong>
            <p>{body || 'Le texte complet s’affiche quand la personne ouvre la notification.'}</p>
            {link && <span className="bc-phone-button">Ouvrir <FontAwesomeIcon icon={faArrowRight} /></span>}
          </div>
        </div>
      </aside>
    </div>

    <div className="bc-history-head"><h3>Historique</h3><small>{sentList.length ? `${sentList.length} annonce${sentList.length > 1 ? 's' : ''}` : ''}</small></div>
    <StateBlock loading={history.loading && !history.data} error={history.error} empty={!history.loading && !history.error && !sentList.length} emptyText="Aucune annonce pour le moment. La première apparaîtra ici." onRetry={history.reload} />
    {sentList.length > 0 && <div className="bc-history">{sentList.map(item => {
      const who = item.audience === 'user' ? { ...audienceOf('user'), label: item.target_name || 'Une personne' } : audienceOf(item.audience);
      return <button type="button" key={item.id} className="bc-history-item" onClick={() => setSelected(item)}>
        <span className="bc-audience-icon"><FontAwesomeIcon icon={faBullhorn} /></span>
        <span className="bc-history-text"><strong>{item.title}</strong><small>{item.body || 'Sans message'}</small></span>
        <span className="bc-history-meta"><span className="bc-pill"><FontAwesomeIcon icon={who.icon} /> {who.label}</span><small>{item.recipients} destinataire{item.recipients > 1 ? 's' : ''} · {formatDate(item.created_at)}</small></span>
      </button>;
    })}</div>}
    {selected && <Modal title={selected.title} subtitle={`${selected.audience === 'user' ? `À ${selected.target_name || 'une personne'}` : audienceOf(selected.audience).label} · ${formatDateTime(selected.created_at)}`} onClose={() => setSelected(null)}>
      <Facts items={[
        ['Envoyée par', selected.author_name || '—'],
        ['Destinataires', String(selected.recipients)],
        ['Lien', selected.link || '—']
      ]} />
      {selected.body && <p className="admin-quote">{selected.body}</p>}
    </Modal>}
  </>;
}

/* ---------------------------- Avis clients ---------------------------- */
const Stars = ({ rating }) => <span className="admin-stars" aria-label={`${rating} sur 5`}>{Array.from({ length: 5 }, (_, index) => <FontAwesomeIcon key={index} icon={faStar} className={index < rating ? 'is-on' : ''} />)}</span>;

function ReviewsSection() {
  const [maxRating, setMaxRating] = useState(5);
  const list = usePagedList('admin_list_reviews', { p_max_rating: maxRating }, maxRating);
  const [selected, setSelected] = useState(null);
  const columns = [
    { label: 'Produit', render: review => <div className="admin-who">{review.product_image ? <img className="admin-thumb" src={review.product_image} alt="" /> : <Avatar name={review.product_name} />}<div><strong>{review.product_name}</strong><small>{review.shop_name}</small></div></div> },
    { label: 'Note', render: review => <Stars rating={review.rating} /> },
    { label: 'Commentaire', className: 'admin-col-text', render: review => review.comment ? <span className="admin-clamp">{review.comment}</span> : <span className="admin-hint">Sans commentaire</span> },
    { label: 'Auteur', render: review => review.author_name },
    { label: 'Date', render: review => formatDate(review.created_at) }
  ];
  return <>
    <SectionHeader title="Avis clients" description="Les avis laissés après une commande livrée. Supprimez les avis injurieux, faux ou hors sujet." />
    <div className="admin-toolbar">
      <SearchInput value={list.search} onChange={list.setSearch} placeholder="Texte, produit, boutique ou auteur" />
      <FilterChips value={maxRating} onChange={setMaxRating} options={[{ id: 5, label: 'Toutes les notes' }, { id: 2, label: '2 étoiles ou moins' }, { id: 1, label: '1 étoile' }]} />
    </div>
    <StateBlock loading={list.loading && !list.data} error={list.error} empty={!list.loading && !list.error && !list.rows.length} emptyText="Aucun avis ne correspond." onRetry={list.reload} />
    {list.rows.length > 0 && <DataTable columns={columns} rows={list.rows} onOpen={setSelected} />}
    {list.pager}
    {selected && <ReviewModal review={selected} onClose={() => setSelected(null)} onDone={() => { setSelected(null); void list.reload(); }} />}
  </>;
}

function ReviewModal({ review, onClose, onDone }) {
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  async function remove() {
    const reason = await confirm({ title: 'Supprimer cet avis ?', message: `L’avis de ${review.author_name} sur « ${review.product_name} » sera supprimé définitivement. L’auteur est prévenu.`, reason: true, reasonRequired: true, reasonMin: 5, reasonLabel: 'Motif (envoyé à l’auteur)', confirmLabel: 'Supprimer l’avis', danger: true });
    if (reason === null) return;
    if (await run(() => rpc('admin_delete_review', { p_review: review.id, p_reason: reason }), 'Avis supprimé.')) onDone();
  }
  return <>
    <Modal title={review.product_name} subtitle={review.shop_name} onClose={onClose}
      footer={<button className="button button-danger" type="button" disabled={busy} onClick={remove}><FontAwesomeIcon icon={faTrash} /> Supprimer l’avis</button>}>
      <Stars rating={review.rating} />
      {review.comment ? <p className="admin-quote">« {review.comment} »</p> : <p className="admin-hint">Note sans commentaire.</p>}
      <Facts items={[['Auteur', review.author_name], ['Publié le', formatDateTime(review.created_at)], ['Note', `${review.rating} / 5`]]} />
    </Modal>
    {dialog}
  </>;
}

/* ---------------------------- Codes promo ---------------------------- */
function couponState(coupon) {
  if (!coupon.active) return ['Désactivé', 'status-cancelled'];
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) return ['Expiré', ''];
  return ['Actif', 'status-delivered'];
}
const couponValue = coupon => coupon.discount_type === 'percent' ? `${Number(coupon.discount_value)} %` : formatFc(coupon.discount_value);

function CouponsSection() {
  const list = usePagedList('admin_list_coupons', {}, '');
  const [selected, setSelected] = useState(null);
  const columns = [
    { label: 'Code', render: coupon => <strong className="admin-code">{coupon.code}</strong> },
    { label: 'Boutique', render: coupon => coupon.shop_name },
    { label: 'Réduction', render: coupon => couponValue(coupon) },
    { label: 'Utilisations', render: coupon => `${coupon.usage_count}${coupon.max_uses ? ` / ${coupon.max_uses}` : ''}` },
    { label: 'Fin', render: coupon => coupon.expires_at ? formatDate(coupon.expires_at) : 'Sans fin' },
    { label: 'État', render: coupon => { const [label, tone] = couponState(coupon); return <Pill tone={tone}>{label}</Pill>; } }
  ];
  return <>
    <SectionHeader title="Codes promo" description="Les réductions créées par les boutiques. Désactivez un code abusif ou trompeur." />
    <div className="admin-toolbar"><SearchInput value={list.search} onChange={list.setSearch} placeholder="Code ou boutique" /></div>
    <StateBlock loading={list.loading && !list.data} error={list.error} empty={!list.loading && !list.error && !list.rows.length} emptyText="Aucun code promo." onRetry={list.reload} />
    {list.rows.length > 0 && <DataTable columns={columns} rows={list.rows} onOpen={setSelected} />}
    {list.pager}
    {selected && <CouponModal coupon={selected} onClose={() => setSelected(null)} onDone={() => { setSelected(null); void list.reload(); }} />}
  </>;
}

function CouponModal({ coupon, onClose, onDone }) {
  const [dialog, confirm] = useConfirm();
  const [busy, run] = useAction();
  const [label, tone] = couponState(coupon);
  async function toggle() {
    const disabling = coupon.active;
    const reason = await confirm(disabling
      ? { title: `Désactiver le code ${coupon.code} ?`, message: 'Les clients ne pourront plus l’utiliser. La boutique est prévenue.', reason: true, reasonRequired: true, reasonMin: 5, reasonLabel: 'Motif (envoyé à la boutique)', confirmLabel: 'Désactiver', danger: true }
      : { title: `Réactiver le code ${coupon.code} ?`, confirmLabel: 'Réactiver' });
    if (reason === null) return;
    if (await run(() => rpc('admin_set_coupon_active', { p_coupon: coupon.id, p_active: !disabling, p_reason: reason }), disabling ? 'Code désactivé.' : 'Code réactivé.')) onDone();
  }
  return <>
    <Modal title={`Code ${coupon.code}`} subtitle={coupon.shop_name} onClose={onClose}
      footer={<button className={`button ${coupon.active ? 'button-danger' : 'button-primary'}`} type="button" disabled={busy} onClick={toggle}>{coupon.active ? 'Désactiver le code' : 'Réactiver le code'}</button>}>
      <div className="admin-tags"><Pill tone={tone}>{label}</Pill></div>
      <Facts items={[
        ['Réduction', couponValue(coupon)],
        ['Panier minimum', Number(coupon.minimum_subtotal_fc) > 0 ? formatFc(coupon.minimum_subtotal_fc) : 'Aucun'],
        ['Utilisations', `${coupon.usage_count}${coupon.max_uses ? ` / ${coupon.max_uses}` : ' (illimité)'}`],
        ['Début', formatDateTime(coupon.starts_at)],
        ['Fin', coupon.expires_at ? formatDateTime(coupon.expires_at) : 'Sans fin']
      ]} />
    </Modal>
    {dialog}
  </>;
}
