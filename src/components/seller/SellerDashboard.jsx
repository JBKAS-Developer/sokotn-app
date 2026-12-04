import { useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChartLine, faImages, faLayerGroup, faMessage, faPause, faPen, faPlus, faStore, faTrash, faUpload } from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES } from '../../../data.js';
import ProductImagePicker from './ProductImagePicker.jsx';
import SellerOverview from './SellerOverview.jsx';
import KycStatusCard from './KycStatusCard.jsx';

const SELLER_TABS = [
  { id: 'overview', label: 'Vue d’ensemble', icon: faChartLine },
  { id: 'products', label: 'Produits', icon: faLayerGroup },
  { id: 'stories', label: 'Stories', icon: faImages },
  { id: 'orders', label: 'Commandes', icon: faStore }
];

function compressProductImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Impossible de lire une des photos du produit.'));
    };
    image.onload = () => {
      const scale = Math.min(1, 900 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        URL.revokeObjectURL(url);
        reject(new Error('La compression de cette photo est indisponible.'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.68));
    };
    image.src = url;
  });
}

export default function SellerDashboard({
  profile, products, stories, orders, kycStatus, onProfileChange, onSaveProduct, onDeleteProduct,
  onCreateStory, onDeleteStory, onUpdateOrderStatus, onOpenMessages
}) {
  const [tab, setTab] = useState('overview');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editingProduct, setEditingProduct] = useState(null);
  const [productImageFiles, setProductImageFiles] = useState([]);
  const [primaryImageIndex, setPrimaryImageIndex] = useState(0);
  const [storyBusy, setStoryBusy] = useState(false);
  const [storyPreview, setStoryPreview] = useState('');

  const filteredProducts = useMemo(() => products.filter(product => {
    const matchesQuery = product.name.toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr'));
    const status = product.status || 'online';
    return matchesQuery && (statusFilter === 'all' || status === statusFilter);
  }), [products, query, statusFilter]);

  async function submitProduct(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    try {
      const form = new FormData(formElement);
      const uploadedImages = await Promise.all(productImageFiles.map(compressProductImage));
      const remoteImages = String(form.get('images') || '').split(',').map(image => image.trim()).filter(Boolean);
      const primaryUploaded = uploadedImages[primaryImageIndex];
      const image = primaryUploaded || String(form.get('image') || '').trim() || editingProduct?.image || 'photo-1542291026-7eec264c27ff';
      const product = {
        ...(editingProduct || {}),
        id: editingProduct?.id || `seller-${Date.now()}`,
        name: String(form.get('name')).trim(),
        cat: String(form.get('cat')),
        price: Number(form.get('price')),
        originalPrice: Number(form.get('originalPrice')) || null,
        stock: Math.max(0, Number(form.get('stock')) || 0),
        status: profile.kycStatus !== 'verified' ? 'draft' : Number(form.get('stock')) > 0 ? 'online' : 'out-of-stock',
        shopId: 'mine',
        shopName: profile.shopName || profile.name || 'Ma boutique',
        desc: String(form.get('description') || '').trim(),
        image,
        images: [...uploadedImages.filter((_, index) => index !== primaryImageIndex), ...remoteImages],
        variants: String(form.get('variants') || '').trim(),
        delivery: { sameDay: form.get('delivery') === 'same' }
      };
      if (!uploadedImages.length && editingProduct?.images) product.images = [...editingProduct.images, ...remoteImages];
      if (!product.delivery.sameDay) {
        product.delivery.min = Math.max(1, Number(form.get('min')) || 1);
        product.delivery.max = Math.max(product.delivery.min, Number(form.get('max')) || product.delivery.min);
      }
      onSaveProduct(product);
      setEditingProduct(null);
      setProductImageFiles([]);
      setPrimaryImageIndex(0);
      formElement.reset();
    } catch (error) {
      window.alert(error.message || 'Impossible d’enregistrer ce produit.');
    }
  }

  async function submitStory(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const file = form.get('photo');
    if (!(file instanceof File) || !file.size) return;
    setStoryBusy(true);
    try {
      await onCreateStory({
        file,
        text: String(form.get('text') || '').trim(),
        productId: String(form.get('product') || '')
      });
      formElement.reset();
      setStoryPreview('');
    } catch (error) {
      window.alert(error.message || 'Impossible de publier cette story.');
    } finally {
      setStoryBusy(false);
    }
  }

  function renderProducts() {
    return <>
      <section className="seller-panel seller-products-panel">
        <div className="seller-panel-heading"><div><p className="eyebrow">Catalogue boutique</p><h3>{editingProduct ? 'Modifier le produit' : 'Ajouter un produit'}</h3></div></div>
        <form className="seller-product-form seller-product-form-modern" key={editingProduct?.id || 'new-product'} onSubmit={submitProduct}>
          <label>Nom du produit<input name="name" required defaultValue={editingProduct?.name || ''} placeholder="Ex. Panier de tomates fraîches" /></label>
          <div className="seller-form-grid">
            <label>Catégorie<select name="cat" defaultValue={editingProduct?.cat || CATEGORIES[0].id}>{CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label>
            <label>Prix (FC)<input name="price" type="number" min="1" required defaultValue={editingProduct?.price || ''} placeholder="25000" /></label>
            <label>Prix avant réduction<input name="originalPrice" type="number" min="0" defaultValue={editingProduct?.originalPrice || ''} placeholder="Facultatif" /></label>
            <label>Stock<input name="stock" type="number" min="0" required defaultValue={editingProduct?.stock ?? 1} /></label>
          </div>
          <label>Description<textarea name="description" rows="3" defaultValue={editingProduct?.desc || ''} placeholder="Décrivez clairement le produit…" /></label>
          <ProductImagePicker files={productImageFiles} onChange={setProductImageFiles} primaryIndex={primaryImageIndex} onPrimaryChange={setPrimaryImageIndex} />
          <label>Photo principale (URL)<input name="image" type="url" defaultValue={/^https?:\/\//i.test(editingProduct?.image || '') ? editingProduct.image : ''} placeholder="https://…" /></label>
          <label>Autres photos (URLs séparées par des virgules)<input name="images" defaultValue={(editingProduct?.images || []).filter(image => /^https?:\/\//i.test(image)).join(', ')} placeholder="https://…, https://…" /></label>
          <label>Variantes<input name="variants" defaultValue={editingProduct?.variants || ''} placeholder="Ex. Taille : S, M, L · Couleur : rouge, bleu" /></label>
          <fieldset className="delivery-choice"><legend>Délai de livraison</legend><label><input type="radio" name="delivery" value="same" defaultChecked={editingProduct?.delivery?.sameDay !== false} /> Le jour même</label><label><input type="radio" name="delivery" value="custom" defaultChecked={editingProduct?.delivery?.sameDay === false} /> Délai estimé</label><input aria-label="Délai minimum en jours" name="min" type="number" min="1" defaultValue={editingProduct?.delivery?.min || 2} /><span>à</span><input aria-label="Délai maximum en jours" name="max" type="number" min="1" defaultValue={editingProduct?.delivery?.max || 3} /><span>jours</span></fieldset>
          <div className="seller-form-actions"><button className="button button-primary" type="submit"><FontAwesomeIcon icon={faPlus} /> {editingProduct ? 'Enregistrer les modifications' : 'Ajouter le produit'}</button>{editingProduct && <button className="button button-outline" type="button" onClick={() => setEditingProduct(null)}>Annuler</button>}</div>
          <small className="seller-demo-note">Les photos ajoutées sont compressées puis conservées sur cet appareil pour la démo. Un stockage serveur sécurisé sera nécessaire en production.</small>
        </form>
      </section>
      <section className="seller-panel seller-product-table">
        <div className="seller-panel-heading"><div><p className="eyebrow">Gérez votre catalogue</p><h3>Mes produits <span className="seller-count">{products.length}</span></h3></div></div>
        <div className="seller-list-controls"><label>Rechercher<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Nom du produit" /></label><label>Statut<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option><option value="online">En ligne</option><option value="out-of-stock">Rupture</option><option value="paused">En pause</option><option value="draft">Brouillon</option></select></label></div>
        {filteredProducts.length ? <div className="seller-product-list-modern">{filteredProducts.map(product => <article className="seller-product-row" key={product.id}>
          <img src={/^https?:\/\//i.test(product.image || '') ? product.image : `https://images.unsplash.com/${product.image || 'photo-1542291026-7eec264c27ff'}?auto=format&fit=crop&w=140&q=70`} alt="" />
          <div className="seller-product-row-info"><strong>{product.name}</strong><small>{product.price.toLocaleString('fr-FR')} FC · {product.stock} en stock</small><span className={`seller-product-status ${product.status || 'online'}`}>{product.status === 'paused' ? 'En pause' : product.stock < 1 ? 'Rupture' : product.status === 'draft' ? 'Brouillon' : 'En ligne'}</span></div>
          <div className="seller-product-actions"><button type="button" aria-label={`Modifier ${product.name}`} onClick={() => { setProductImageFiles([]); setPrimaryImageIndex(0); setEditingProduct(product); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><FontAwesomeIcon icon={faPen} /></button><button type="button" aria-label={`Dupliquer ${product.name}`} onClick={() => onSaveProduct({ ...product, id: `seller-${Date.now()}`, name: `${product.name} (copie)`, status: 'draft' })}><FontAwesomeIcon icon={faPlus} /></button><button type="button" aria-label={`${['paused', 'draft', 'out-of-stock'].includes(product.status) ? 'Activer' : 'Mettre en pause'} ${product.name}`} disabled={profile.kycStatus !== 'verified'} title={profile.kycStatus !== 'verified' ? 'La validation KYC est requise pour publier' : ''} onClick={() => onSaveProduct({ ...product, status: ['paused', 'draft', 'out-of-stock'].includes(product.status) ? (Number(product.stock) > 0 ? 'online' : 'out-of-stock') : 'paused' })}><FontAwesomeIcon icon={faPause} /></button><button type="button" aria-label={`Supprimer ${product.name}`} onClick={() => { if (window.confirm(`Supprimer « ${product.name} » ?`)) onDeleteProduct(product.id); }}><FontAwesomeIcon icon={faTrash} /></button></div>
        </article>)}</div> : <div className="seller-empty-note"><p>Aucun produit ne correspond à ces filtres.</p></div>}
      </section>
    </>;
  }

  function renderStories() {
    return <div className="seller-section-stack">
      <section className="seller-panel seller-story-panel">
        <div className="seller-panel-heading"><div><p className="eyebrow">Partagez vos nouveautés</p><h3>Publier une story</h3></div><span className="seller-kpi-icon"><FontAwesomeIcon icon={faImages} /></span></div>
        <form className="story-publish seller-story-form" onSubmit={submitStory}>
          <label className="story-upload-drop"><FontAwesomeIcon icon={faUpload} /><strong>Choisir une photo</strong><small>Une image, visible pendant 24 heures.</small><input type="file" name="photo" accept="image/*" required onChange={event => { const file = event.target.files?.[0]; setStoryPreview(file ? URL.createObjectURL(file) : ''); }} />{storyPreview && <img src={storyPreview} alt="Aperçu de la story" />}</label>
          <label>Texte ou promotion<input name="text" maxLength="100" placeholder="Ex. Nouvel arrivage disponible" /></label>
          <label>Associer un produit<select name="product"><option value="">Aucun produit</option>{products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
          <button className="button button-primary" type="submit" disabled={storyBusy}><FontAwesomeIcon icon={faPlus} /> {storyBusy ? 'Publication…' : 'Publier la story'}</button>
        </form>
        <p className="seller-demo-note">Démo : les stories sont enregistrées sur cet appareil, pas sur un serveur.</p>
      </section>
      <section className="seller-panel"><div className="seller-panel-heading"><div><p className="eyebrow">En ligne</p><h3>Stories actives <span className="seller-count">{stories.length}</span></h3></div></div>
        {stories.length ? <div className="seller-story-list">{stories.map(story => <article key={story.id}><img src={/^https?:\/\//i.test(story.image || '') ? story.image : `https://images.unsplash.com/${story.image || 'photo-1542291026-7eec264c27ff'}?auto=format&fit=crop&w=120&q=70`} alt="" /><div><strong>{story.text}</strong><small>Expire dans moins de 24 h · {story.views || 0} vue(s)</small></div><button type="button" aria-label="Supprimer la story" onClick={() => onDeleteStory(story.id)}><FontAwesomeIcon icon={faTrash} /></button></article>)}</div> : <div className="seller-empty-note"><p>Vous n’avez pas encore publié de story.</p></div>}
      </section>
    </div>;
  }

  function renderOrders() {
    return <section className="seller-panel seller-orders-panel"><div className="seller-panel-heading"><div><p className="eyebrow">Suivi des ventes</p><h3>Commandes reçues</h3></div></div>
      <p className="seller-demo-note">Ces lignes illustrent l’interface et ne sont pas de vraies commandes clients.</p>
      <div className="seller-orders-list">{orders.length ? orders.map(order => {
        const status = order.status;
        const nextStatus = status === 'En attente' ? 'Confirmée' : status === 'Confirmée' ? 'En préparation' : status === 'En préparation' ? 'Expédiée' : status === 'Expédiée' ? 'Livrée' : '';
        return <article key={order.id}><div><strong>{order.id.slice(-8)}</strong><small>{order.customerName} · {order.items.map(item => `${item.name} × ${item.qty}`).join(', ')}</small></div><b>{order.total.toLocaleString('fr-FR')} FC</b><span className="order-status">{status}</span>{nextStatus && <button className="button button-outline" type="button" onClick={() => onUpdateOrderStatus(order.id, nextStatus)}>{status === 'En attente' ? 'Accepter' : `Passer à « ${nextStatus} »`}</button>}</article>;
      }) : <div className="seller-empty-note"><p>Aucune commande reçue pour le moment.</p></div>}</div>
    </section>;
  }

  return <section className="seller-dashboard-modern">
    <header className="seller-dashboard-header"><div><p className="eyebrow">Espace vendeur</p><h2>{profile.shopName || 'Ma boutique'}</h2><p>{profile.shopLocation || 'Goma'} · Gérez vos ventes et votre catalogue.</p></div><button className="button button-outline" type="button" onClick={onOpenMessages}><FontAwesomeIcon icon={faMessage} /> Messages</button></header>
    <nav className="seller-dashboard-nav" aria-label="Navigation vendeur">{SELLER_TABS.map(item => <button key={item.id} type="button" className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}><FontAwesomeIcon icon={item.icon} />{item.label}</button>)}</nav>
    {tab === 'overview' && <SellerOverview products={products} stories={stories} orders={orders} kycStatus={kycStatus} />}
    {tab === 'products' && <div className="seller-section-stack">{renderProducts()}</div>}
    {tab === 'stories' && renderStories()}
    {tab === 'orders' && renderOrders()}
    <details className="seller-settings-disclosure"><summary>Paramètres de la boutique</summary><KycStatusCard status={kycStatus} /><label className="ai-toggle"><input type="checkbox" checked={Boolean(profile.shopAI?.enabled)} onChange={event => onProfileChange({ ...profile, shopAI: { ...profile.shopAI, enabled: event.target.checked } })} /> Activer les réponses automatiques de démonstration</label><label className="seller-settings-label">Informations utilisées pour les réponses<textarea rows="3" value={profile.shopAI?.instructions || ''} onChange={event => onProfileChange({ ...profile, shopAI: { ...profile.shopAI, instructions: event.target.value } })} placeholder="Horaires, livraison, politique de retour…" /></label></details>
  </section>;
}
