// Généré à partir de main.jsx : ProductCard, ProductGrid, SectionHeading, SearchBox, ShopCard, CategoryDrawer, SelectedProductDialog, BuyerAssistant.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { CATEGORY_ICONS, MENU_CATEGORIES, imageSource, money, normalizeSearchText, productImageSource } from '../app/shared.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { SellerAvatarMark, SellerBadge } from './SellerMark.jsx';
import { faArrowRight, faBolt, faCheck, faChevronDown, faChevronRight, faCircleCheck, faCircleQuestion, faCommentDots, faHeart, faHouse, faMagnifyingGlass, faMoneyBillWave, faPaperPlane, faPlus, faRobot, faShieldHalved, faShoppingBag, faShoppingCart, faStore, faTag, faTriangleExclamation, faTruckFast, faUser, faWandMagicSparkles, faXmark } from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES } from '../../data.js';
import logo from '../assets/sokotn-logo.png';
import { DEFAULT_RATE } from '../lib/currency.js';
import { useApp } from '../app/AppContext.js';
import { friendlyDate } from '../lib/dates.js';

export function ProductCard({ product, compact = false }) {
  const { addToCart, deliveryLabel, openProduct, openStore, productEquivalent, productPrice, productRatings, saved, toggleSaved } = useApp();
  const rating = productRatings?.[product.id];
  const sameDay = product.delivery?.sameDay;
  const unavailable = product.stock != null ? Number(product.stock) <= 0 : Boolean(supabase);
  const lowStock = !unavailable && product.stock != null && Number(product.stock) < 5;
  const promotionIsActive = Number(product.originalPrice) > Number(product.price) && (!product.promotionEndsAt || new Date(product.promotionEndsAt) > new Date());
  const discount = promotionIsActive ? Math.round((1 - Number(product.price) / Number(product.originalPrice)) * 100) : 0;
  const isSaved = saved.includes(product.id);
  return (
    <article className={`product-card${compact ? ' is-compact' : ''}${unavailable ? ' is-unavailable' : ''}`} key={product.id}>
      <div className="product-media">
        <button className="product-photo" type="button" onClick={() => openProduct(product)} aria-label={`Voir ${product.name}`}>
          {product.image
            ? <img src={productImageSource(product.image, 600)} alt="" loading="lazy" />
            : <span className="product-image-missing"><FontAwesomeIcon icon={faStore} /><small>Photo non fournie</small></span>}
        </button>
        <div className="product-badges">
          {discount > 0 && <span className="badge badge-promo">−{discount} %</span>}
          {unavailable && <span className="badge badge-dark">{product.stock == null ? 'À confirmer' : 'Épuisé'}</span>}
        </div>
        <button className={`product-save${isSaved ? ' is-saved' : ''}`} type="button" aria-label={isSaved ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-pressed={isSaved} onClick={() => toggleSaved(product)}>
          <FontAwesomeIcon icon={faHeart} />
        </button>
      </div>
      <div className="product-body">
        <button className="product-shop" type="button" onClick={() => openStore(product.shopId)}>
          <SellerBadge className="is-xs" /><span>{product.shopName || 'Boutique locale'}</span>
          {product.certified && <FontAwesomeIcon className="product-shop-verified" icon={faCircleCheck} title="Boutique certifiée" />}
        </button>
        <button className="product-name" type="button" onClick={() => openProduct(product)}>{product.name}</button>
        {rating?.count > 0 && <p className="product-rating" aria-label={`Note ${rating.rating.toFixed(1)} sur 5, ${rating.count} avis`}><span aria-hidden="true">★</span> {rating.rating.toFixed(1).replace('.', ',')} <small>({rating.count} avis)</small></p>}
        <p className={`product-delivery${sameDay ? ' is-fast' : ''}`}><FontAwesomeIcon icon={sameDay ? faBolt : faTruckFast} />{deliveryLabel(product)}</p>
        <div className="product-footer">
          <div className="product-price">
            <strong>{productPrice(product)}</strong>
            {promotionIsActive ? <del>{productPrice(product, 'original')}</del> : <small>{productEquivalent(product)}</small>}
          </div>
          <button className="product-add" type="button" aria-label={unavailable ? `${product.name} n’est pas disponible` : `Ajouter ${product.name} au panier`} disabled={unavailable} onClick={() => addToCart(product)}>
            <FontAwesomeIcon icon={faPlus} />
          </button>
        </div>
        {lowStock && <p className="product-stock-warning">Plus que {product.stock} en stock</p>}
      </div>
    </article>
  );
}

export function ProductGrid({
  items,
  compact = false,
  emptyTitle = 'Aucun produit trouvé',
  emptyMessage = 'Essayez un autre mot-clé ou explorez une autre catégorie.',
  emptyAction = null
}) {
  const { catalogStatus, setCatalogRetry } = useApp();
  if (supabase && catalogStatus === 'loading' && !items.length) {
    return <div className="product-grid" role="status" aria-label="Chargement des produits"><span className="visually-hidden">Chargement des produits…</span>{Array.from({ length: 8 }, (_, index) => <div className="product-skeleton" aria-hidden="true" key={index}><span /><b /><i /><i /></div>)}</div>;
  }
  if (supabase && catalogStatus === 'error' && !items.length) {
    return <div className="empty-state" role="alert"><span className="empty-state-icon"><FontAwesomeIcon icon={faTriangleExclamation} /></span><h3>Catalogue temporairement indisponible</h3><p>Vérifiez votre connexion internet, puis réessayez.</p><button className="button button-primary" type="button" onClick={() => setCatalogRetry(value => value + 1)}>Réessayer</button></div>;
  }
  if (!items.length) {
    return <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faMagnifyingGlass} /></span><h3>{emptyTitle}</h3><p>{emptyMessage}</p>{emptyAction}</div>;
  }
  return <div className={`product-grid${compact ? ' is-compact' : ''}`}>{items.map(product => <ProductCard key={(product).id} product={product} compact={compact} />)}</div>;
}

export function SectionHeading({ eyebrow, title, action = 'Tout voir', onAction, count }) {
  return (
    <div className="section-heading">
      <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}{count != null && <span className="title-count">{count}</span>}</h2></div>
      {onAction && <button className="text-link" type="button" onClick={onAction}>{action}<FontAwesomeIcon icon={faArrowRight} /></button>}
    </div>
  );
}

export function SearchBox({ variant = 'header' } = {}) {
  const { activeSearchBox, openCategory, openProduct, openStore, productPrice, query, searchOpen, searchSuggestions, setActiveSearchBox, setQuery, setSearchOpen, submitSearch } = useApp();
  const suggestionsVisible = searchOpen && activeSearchBox === variant && Boolean(query.trim());
  const suggestionsCount = searchSuggestions.products.length + searchSuggestions.shops.length + searchSuggestions.categories.length;
  return (
    <form
      className="search-box"
      role="search"
      onSubmit={submitSearch}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setSearchOpen(false);
          setActiveSearchBox('');
        }
      }}
    >
      <FontAwesomeIcon className="search-box-icon" icon={faMagnifyingGlass} />
      <input
        type="search"
        aria-label="Rechercher un produit, une boutique ou une catégorie"
        aria-autocomplete="list"
        aria-expanded={suggestionsVisible}
        placeholder="Rechercher un produit, une boutique…"
        value={query}
        onFocus={() => { setActiveSearchBox(variant); setSearchOpen(true); }}
        onChange={event => { setQuery(event.target.value); setActiveSearchBox(variant); setSearchOpen(true); }}
        onKeyDown={event => { if (event.key === 'Escape') setSearchOpen(false); }}
      />
      <button className="search-box-submit" type="submit">Rechercher</button>
      {suggestionsVisible && <div className="search-suggestions" role="listbox" aria-label="Suggestions de recherche">
        {suggestionsCount === 0 && <p className="search-suggestion-empty">Aucune suggestion. Lancez la recherche pour voir tous les résultats.</p>}
        {searchSuggestions.products.length > 0 && <div className="search-suggestion-group"><span>Produits</span>{searchSuggestions.products.map(product => <button type="button" role="option" aria-selected="false" key={product.id} onClick={() => openProduct(product)}>{product.image ? <img src={productImageSource(product.image, 100)} alt="" /> : <i><FontAwesomeIcon icon={faStore} /></i>}<span><strong>{product.name}</strong><small>{product.shopName || 'Boutique locale'} · {productPrice(product)}</small></span></button>)}</div>}
        {searchSuggestions.shops.length > 0 && <div className="search-suggestion-group"><span>Boutiques</span>{searchSuggestions.shops.map(shop => <button type="button" role="option" aria-selected="false" key={shop.id} onClick={() => openStore(shop.id)}><i><FontAwesomeIcon icon={faStore} /></i><span><strong>{shop.name}</strong></span></button>)}</div>}
        {searchSuggestions.categories.length > 0 && <div className="search-suggestion-group"><span>Catégories</span>{searchSuggestions.categories.map(category => <button type="button" role="option" aria-selected="false" key={category.id} onClick={() => openCategory(category)}><i><FontAwesomeIcon icon={CATEGORY_ICONS[category.id] || faTag} /></i><span><strong>{category.label}</strong></span></button>)}</div>}
        <button className="search-see-all" type="submit">Voir tous les résultats pour « {query.trim()} »<FontAwesomeIcon icon={faArrowRight} /></button>
      </div>}
    </form>
  );
}

export function ShopCard({ shop }) {
  const { openStore, products } = useApp();
  const productCount = products.filter(product => product.shopId === shop.id).length;
  const categoryLabel = CATEGORIES.find(category => category.id === shop.category)?.short
    || MENU_CATEGORIES.find(category => category.shopCategoryId === shop.category)?.label;
  return <button className="shop-card" type="button" key={shop.id} onClick={() => openStore(shop.id)}>
    <span className="shop-card-logo">{shop.logoUrl ? <img src={shop.logoUrl} alt="" loading="lazy" /> : <b>{shop.name?.trim().charAt(0).toUpperCase() || 'B'}</b>}<SellerAvatarMark /></span>
    <span className="shop-card-copy">
      <strong><span className="shop-card-name">{shop.name}</span>{shop.certified && <FontAwesomeIcon icon={faCircleCheck} title="Boutique certifiée" />}</strong>
      <small>{[categoryLabel, shop.location || 'Goma'].filter(Boolean).join(' · ')}</small>
    </span>
    <span className="shop-card-meta">{productCount} produit{productCount > 1 ? 's' : ''}<FontAwesomeIcon icon={faChevronRight} /></span>
  </button>;
}

export function CategoryDrawer() {
  const { adminAccess, expandedCategory, menuOpen, navigate, openCategory, products, setExpandedCategory, setMenuOpen, subcategoryCount } = useApp();
  return (
    <>
      <button className={`drawer-backdrop${menuOpen ? ' is-open' : ''}`} type="button" tabIndex={menuOpen ? 0 : -1} aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />
      <aside className={`category-drawer${menuOpen ? ' is-open' : ''}`} aria-label="Catégories principales" aria-hidden={!menuOpen} inert={!menuOpen}>
        <div className="drawer-heading">
          <img className="drawer-logo" src={logo} alt="SokoTN" />
          <button className="icon-button" type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)}><FontAwesomeIcon icon={faXmark} /></button>
        </div>
        {adminAccess && <button className="drawer-admin" type="button" onClick={() => { setMenuOpen(false); navigate('#/admin'); }}>
          <span className="drawer-admin-icon"><FontAwesomeIcon icon={faShieldHalved} /></span>
          <span><strong>Admin</strong><small>{adminAccess.roleLabel}</small></span>
          <FontAwesomeIcon icon={faChevronRight} />
        </button>}
        <p className="drawer-title">Catégories</p>
        <div className="drawer-list">
          {MENU_CATEGORIES.map(category => {
            const count = products.filter(product => category.products.includes(product.cat)).length;
            const expanded = expandedCategory === category.id;
            return <div className={`drawer-category${expanded ? ' is-expanded' : ''}`} key={category.id}>
              <button className="drawer-category-button" type="button" aria-expanded={expanded} onClick={() => setExpandedCategory(expanded ? '' : category.id)}>
                <span className="drawer-category-icon"><FontAwesomeIcon icon={CATEGORY_ICONS[category.id] || faShoppingBag} /></span>
                <span className="drawer-category-name">{category.label}</span>
                {count > 0 && <span className="count-pill">{count}</span>}
                <FontAwesomeIcon className="drawer-chevron" icon={faChevronDown} />
              </button>
              {expanded && <div className="drawer-subcategories">{category.subcategories.map(child => {
                const childCount = subcategoryCount(category, child);
                return <button key={child} type="button" onClick={() => openCategory(category, child)}><span>{child}</span>{childCount > 0 && <small>{childCount}</small>}</button>;
              })}</div>}
            </div>;
          })}
        </div>
      </aside>
    </>
  );
}

export function SelectedProductDialog() {
  const { addToCart, databaseShops, deliveryLabel, displayCurrency, openConversation, openStore, productEquivalent, productImages, productPrice, productReviews, profile, reviewComment, reviewEligibility, reviewPhotos, reviewRating, reviewStatus, reviewSubmitting, addReviewPhoto, setReviewPhotos, saved, selectedImageIndex, selectedProduct, sellerChat, sellerQuestion, sellerReply, setReviewComment, setReviewRating, setSelectedImageIndex, setSelectedProduct, setSellerChat, setSellerQuestion, setSellerReply, submitProductReview, toggleSaved } = useApp();
  if (!selectedProduct) return null;
  const shop = databaseShops.find(item => item.id === selectedProduct.shopId);
  const unavailable = selectedProduct.stock != null ? Number(selectedProduct.stock) <= 0 : Boolean(supabase);
  const averageRating = productReviews.length
    ? productReviews.reduce((total, review) => total + review.rating, 0) / productReviews.length
    : 0;
  const gallery = productImages(selectedProduct);
  const promotionIsActive = Number(selectedProduct.originalPrice) > Number(selectedProduct.price) && (!selectedProduct.promotionEndsAt || new Date(selectedProduct.promotionEndsAt) > new Date());
  const isSaved = saved.includes(selectedProduct.id);
  const isOwnProduct = profile?.type === 'vendeur' && selectedProduct.shopId === profile.shopId;
  const closeDialog = () => { setSelectedProduct(null); setSellerChat(false); };
  return <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeDialog(); }}>
    <section className="product-dialog" role="dialog" aria-modal="true" aria-label={selectedProduct.name}>
      <button className="icon-button dialog-close" type="button" aria-label="Fermer" onClick={closeDialog}><FontAwesomeIcon icon={faXmark} /></button>
      <div className="product-gallery">
        {gallery.length ? <>
          <img className="gallery-main" src={imageSource(gallery[selectedImageIndex] || gallery[0], 1100)} alt={`${selectedProduct.name}, photo ${selectedImageIndex + 1}`} />
          {gallery.length > 1 && <div className="gallery-thumbnails" aria-label="Photos du produit">{gallery.map((image, index) => <button type="button" className={selectedImageIndex === index ? 'is-active' : ''} aria-label={`Afficher la photo ${index + 1}`} key={image} onClick={() => setSelectedImageIndex(index)}><img src={imageSource(image, 180)} alt="" /></button>)}</div>}
        </> : <div className="product-image-missing is-large"><FontAwesomeIcon icon={faStore} /><small>Aucune photo fournie par le vendeur</small></div>}
      </div>
      <div className="dialog-content">
        <button className="product-shop" type="button" onClick={() => { const shopId = selectedProduct.shopId; closeDialog(); openStore(shopId); }}><FontAwesomeIcon icon={faStore} /><span>{selectedProduct.shopName || shop?.name || 'Boutique locale'}</span>{selectedProduct.certified && <span className="badge badge-success"><FontAwesomeIcon icon={faCircleCheck} /> Certifiée</span>}</button>
        <h2>{selectedProduct.name}</h2>
        {productReviews.length > 0 && <p className="rating-line"><span className="stars" aria-hidden="true">{'★'.repeat(Math.round(averageRating))}{'☆'.repeat(5 - Math.round(averageRating))}</span>{averageRating.toFixed(1)} · {productReviews.length} avis vérifié{productReviews.length > 1 ? 's' : ''}</p>}
        <div className="dialog-price"><strong>{productPrice(selectedProduct)}</strong>{promotionIsActive && <del>{productPrice(selectedProduct, 'original')}</del>}<small>{productEquivalent(selectedProduct)}{selectedProduct.currency === 'USD' || displayCurrency !== 'auto' ? ` · taux du vendeur : 1 $ = ${Math.round(selectedProduct.shopRate || DEFAULT_RATE).toLocaleString('fr-FR')} FC` : ''}</small></div>
        <ul className="dialog-facts">
          <li className={selectedProduct.delivery?.sameDay ? 'is-positive' : ''}><FontAwesomeIcon icon={selectedProduct.delivery?.sameDay ? faBolt : faTruckFast} />{deliveryLabel(selectedProduct, true)}</li>
          <li className={unavailable ? 'is-negative' : 'is-positive'}><FontAwesomeIcon icon={unavailable ? faXmark : faCheck} />{selectedProduct.stock == null ? 'Disponibilité à confirmer avec la boutique' : unavailable ? 'Actuellement épuisé' : Number(selectedProduct.stock) < 5 ? `Plus que ${selectedProduct.stock} en stock` : 'En stock'}</li>
          <li><FontAwesomeIcon icon={faMoneyBillWave} />Paiement cash à la livraison</li>
        </ul>
        {selectedProduct.desc && <div className="dialog-description"><h3>Description</h3><p>{selectedProduct.desc}</p></div>}
        <div className="dialog-actions">
          <button className="button button-primary button-lg" type="button" disabled={unavailable || isOwnProduct} onClick={() => { addToCart(selectedProduct); closeDialog(); }}><FontAwesomeIcon icon={faShoppingCart} /> Ajouter au panier</button>
          <button className={`icon-button icon-button-lg${isSaved ? ' is-saved' : ''}`} type="button" aria-label={isSaved ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-pressed={isSaved} onClick={() => toggleSaved(selectedProduct)}><FontAwesomeIcon icon={faHeart} /></button>
        </div>
        {!isOwnProduct && <div className="dialog-secondary-actions">
          <button className="button button-outline" type="button" onClick={() => { const shopId = selectedProduct.shopId; closeDialog(); openConversation(shopId); }}><FontAwesomeIcon icon={faCommentDots} /> Discuter avec la boutique</button>
          <button className="button button-ghost" type="button" onClick={() => setSellerChat(open => !open)}><FontAwesomeIcon icon={faCircleQuestion} /> Questions fréquentes</button>
        </div>}
        {sellerChat && <form className="faq-box" onSubmit={event => { event.preventDefault(); const question = normalizeSearchText(sellerQuestion); const answer = /confidentialite|donnees/.test(question) ? shop?.privacyPolicy || selectedProduct.shopPrivacyPolicy || 'La boutique n’a pas encore publié sa politique de confidentialité.' : /delai|livraison|livrer/.test(question) ? (shop?.deliveryPolicy || deliveryLabel(selectedProduct, true)) : /prix|combien/.test(question) ? `Le prix affiché est ${money(selectedProduct.price)}.` : /stock|disponible/.test(question) ? (selectedProduct.stock == null ? 'Contactez la boutique pour confirmer la disponibilité.' : `Stock affiché : ${selectedProduct.stock} unité(s).`) : shop?.aiEnabled && shop.aiInstructions ? shop.aiInstructions : `Pour cette question, écrivez directement à ${shop?.name || selectedProduct.shopName || 'la boutique'} via la messagerie.`; setSellerReply(answer); setSellerQuestion(''); }}>
          <p>{sellerReply}</p>
          <div className="inline-field"><input aria-label="Question sur le produit" value={sellerQuestion} onChange={event => setSellerQuestion(event.target.value)} placeholder="Prix, stock, livraison…" /><button className="icon-button" type="submit" aria-label="Envoyer"><FontAwesomeIcon icon={faPaperPlane} /></button></div>
          <small className="muted-text">Réponses fondées sur les informations publiées par la boutique.</small>
        </form>}
        <section className="product-reviews" aria-labelledby="product-reviews-title">
          <h3 id="product-reviews-title">Avis vérifiés</h3>
          {supabase && reviewStatus === 'loading' && <p className="muted-text" role="status">Chargement des avis…</p>}
          {supabase && reviewStatus === 'error' && <p className="muted-text" role="alert">Les avis ne sont pas accessibles pour le moment.</p>}
          {supabase && reviewStatus === 'ready' && !productReviews.length && <p className="muted-text">Aucun avis pour l’instant. Seuls les clients ayant reçu ce produit peuvent en laisser un.</p>}
          {productReviews.length > 0 && <div className="review-list">{productReviews.map(review => <article className="review" key={review.id}>
            <div className="review-author"><span className="avatar-xs">{review.author_avatar ? <img src={review.author_avatar} alt="" loading="lazy" /> : (review.author_name || 'C').slice(0, 1)}</span><strong>{review.author_name || 'Client SokoTN'}</strong><span className="review-verified"><FontAwesomeIcon icon={faCircleCheck} /> Achat vérifié</span></div>
            <div><span className="stars" aria-label={`${review.rating} sur 5`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span><small>{friendlyDate(review.created_at)}</small></div>
            {review.comment && <p>{review.comment}</p>}
            {review.photo_urls?.length > 0 && <div className="review-photos">{review.photo_urls.map(url => <a key={url} href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Photo du client" loading="lazy" /></a>)}</div>}
            {review.seller_reply && <div className="review-reply"><strong><FontAwesomeIcon icon={faStore} /> Réponse de {review.shop_name || 'la boutique'}</strong><p>{review.seller_reply}</p>{review.seller_replied_at && <small>{friendlyDate(review.seller_replied_at)}</small>}</div>}
          </article>)}</div>}
          {supabase && profile?.type === 'client' && reviewEligibility && reviewStatus === 'ready' && <form className="review-form stack" onSubmit={submitProductReview}>
            <label>Votre note<select value={reviewRating} onChange={event => setReviewRating(Number(event.target.value))}><option value="5">★★★★★ Excellent</option><option value="4">★★★★ Très bien</option><option value="3">★★★ Correct</option><option value="2">★★ Décevant</option><option value="1">★ Mauvais</option></select></label>
            <label>Votre commentaire<textarea maxLength="1000" rows="3" value={reviewComment} onChange={event => setReviewComment(event.target.value)} placeholder="Qualité, conformité aux photos, livraison…" /></label>
            <div className="review-photo-picker">
              {reviewPhotos.map((photo, index) => <span key={index} className="review-photo-preview"><img src={photo} alt={`Photo ${index + 1}`} /><button type="button" aria-label="Retirer la photo" onClick={() => setReviewPhotos(current => current.filter((_, position) => position !== index))}><FontAwesomeIcon icon={faXmark} /></button></span>)}
              {reviewPhotos.length < 3 && <label className="review-photo-add"><FontAwesomeIcon icon={faPlus} /><span>Ajouter une photo</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void addReviewPhoto(file); }} /></label>}
            </div>
            <small className="muted-text">Jusqu’à 3 photos du produit reçu. Elles aident les autres clients.</small>
            <button className="button button-primary" type="submit" disabled={reviewSubmitting}>{reviewSubmitting ? 'Publication…' : 'Publier mon avis'}</button>
          </form>}
        </section>
      </div>
    </section>
  </div>;
}

const ASSISTANT_SUGGESTIONS = ['Un téléphone sous 300 000 FC', 'Livré aujourd’hui', 'Un cadeau pour maman', 'Ordinateur portable'];

export function BuyerAssistant() {
  const { askAssistant, assistantOpen, deliveryLabel, openProduct, productPrice, setAssistantOpen } = useApp();
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const bodyRef = useRef(null);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [history, thinking]);

  async function ask(question) {
    const text = String(question || '').trim();
    if (!text || thinking) return;
    setInput('');
    setHistory(current => [...current, { id: crypto.randomUUID(), role: 'user', text }]);
    setThinking(true);
    const result = await askAssistant(text);
    setThinking(false);
    setHistory(current => [...current, { id: crypto.randomUUID(), role: 'assistant', text: result?.reply || 'Je n’ai pas compris. Pouvez-vous reformuler ?', products: result?.products || [] }]);
  }

  return <div className={`buyer-assistant${assistantOpen ? ' is-open' : ''}`}>
    {assistantOpen && <section className="assistant-panel" aria-label="Assistant d’achat">
      <header>
        <span className="assistant-avatar"><FontAwesomeIcon icon={faWandMagicSparkles} /></span>
        <div><strong>Assistant SokoTN</strong><small><i /> Répond en quelques secondes</small></div>
        {history.length > 0 && <button className="assistant-reset" type="button" onClick={() => setHistory([])}>Nouvelle recherche</button>}
        <button className="icon-button" type="button" aria-label="Fermer l’assistant" onClick={() => setAssistantOpen(false)}><FontAwesomeIcon icon={faXmark} /></button>
      </header>
      <div className="assistant-body" ref={bodyRef} aria-live="polite">
        <div className="assistant-welcome">
          <p className="assistant-msg is-assistant">Bonjour 👋 Dites-moi ce que vous cherchez et votre budget : je compare les produits des boutiques de Goma et leurs délais de livraison.</p>
          {!history.length && <div className="assistant-suggestions">{ASSISTANT_SUGGESTIONS.map(item => <button type="button" key={item} onClick={() => void ask(item)}>{item}</button>)}</div>}
        </div>
        {history.map(message => <div key={message.id} className={`assistant-turn is-${message.role}`}>
          <p className={`assistant-msg is-${message.role}`}>{message.text}</p>
          {message.products?.length > 0 && <div className="assistant-products">{message.products.map(product => <button key={product.id} type="button" onClick={() => openProduct(product)}>
            {product.image ? <img src={productImageSource(product.image, 160)} alt="" loading="lazy" /> : <span className="assistant-product-placeholder"><FontAwesomeIcon icon={faStore} /></span>}
            <span><strong>{product.name}</strong><b>{productPrice(product)}</b><small>{product.shopName} · {deliveryLabel(product)}</small></span>
          </button>)}</div>}
        </div>)}
        {thinking && <p className="assistant-msg is-assistant assistant-thinking" aria-label="L’assistant réfléchit"><span className="typing-dots"><i /><i /><i /></span></p>}
      </div>
      <form className="assistant-input" onSubmit={event => { event.preventDefault(); void ask(input); }}>
        <input aria-label="Votre question" value={input} onChange={event => setInput(event.target.value)} placeholder="Ex. chaussures pour homme, budget 40 000 FC" />
        <button type="submit" aria-label="Envoyer" disabled={!input.trim() || thinking}><FontAwesomeIcon icon={faPaperPlane} /></button>
      </form>
    </section>}
    <button className="assistant-launcher" type="button" aria-expanded={assistantOpen} aria-label={assistantOpen ? 'Fermer l’assistant' : 'Ouvrir l’assistant d’achat'} onClick={() => setAssistantOpen(open => !open)}>
      <span className="assistant-launcher-icon"><FontAwesomeIcon icon={assistantOpen ? faXmark : faWandMagicSparkles} /></span><span className="assistant-launcher-label">Besoin d’aide ?</span>
    </button>
  </div>;
}
