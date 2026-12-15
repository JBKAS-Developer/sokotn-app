// Vitrine d'une boutique, présentée comme un site e-commerce.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowDown, faBoxOpen, faBullhorn, faCalendarCheck, faCheck, faCircleCheck, faCommentDots, faLocationDot, faMagnifyingGlass, faMoneyBillWave,
  faPen, faPhone, faShieldHalved, faStore, faTruckFast, faUserPlus, faWandMagicSparkles
} from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES } from '../../data.js';
import { MENU_CATEGORIES, money, openStreetMapEmbed } from '../app/shared.jsx';
import { useApp } from '../app/AppContext.js';
import { supabase } from '../lib/supabase.js';
import { SellerAvatarMark } from '../components/SellerMark.jsx';
import { ProductGrid, SectionHeading } from '../components/ui.jsx';
import { normalizeStorefront, storefrontView } from '../features/storefront/storefront.js';

const StorefrontEditor = lazy(() => import('../features/storefront/StorefrontEditor.jsx'));

const SORTS = [
  { id: 'new', label: 'Nouveautés' },
  { id: 'price-asc', label: 'Prix croissant' },
  { id: 'price-desc', label: 'Prix décroissant' },
  { id: 'popular', label: 'Les plus vus' }
];

export function StorefrontPage() {
  const {
    catalogStatus, certification, databaseShops, followedShops, navigate, openConversation, products, profile, route,
    setAccountView, toggleShopFollow, storefrontEditing, setStorefrontEditing, saveStorefront
  } = useApp();
  const isOwnStore = route.id === profile?.shopId && profile?.type === 'vendeur';
  const remoteShop = databaseShops.find(item => item.id === route.id);
  const shop = isOwnStore ? {
    ...(remoteShop || {}),
    id: profile.shopId, name: profile.shopName, phone: profile.shopPhone, location: profile.shopLocation || 'Goma', address: profile.shopAddress,
    description: profile.shopDescription, services: profile.shopServices, category: profile.shopCategory,
    certified: certification === 'certified', logoUrl: profile.profilePhoto || profile.shopLogo,
    deliveryPolicy: profile.shopDeliveryPolicy, deliveryZones: profile.shopDeliveryZones, privacyPolicy: profile.shopPrivacyPolicy,
    acceptsCash: profile.shopAcceptsCash, acceptsMobileMoney: profile.shopAcceptsMobileMoney,
    acceptsCredit: profile.shopAcceptsCredit, latitude: profile.shopLatitude, longitude: profile.shopLongitude,
    storefront: profile.shopStorefront || remoteShop?.storefront
  } : remoteShop;

  const savedSettings = useMemo(() => normalizeStorefront(shop?.storefront), [shop?.storefront]);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('new');
  const [query, setQuery] = useState('');
  const editing = isOwnStore && storefrontEditing && draft;

  useEffect(() => {
    if (isOwnStore && storefrontEditing && !draft) setDraft({ ...savedSettings, coverFile: null });
    if (!storefrontEditing && draft) setDraft(null);
  }, [isOwnStore, storefrontEditing, draft, savedSettings]);

  useEffect(() => { setCategory('all'); setQuery(''); }, [route.id]);

  // Indicateurs de confiance : note des clients, commandes livrées, ancienneté.
  const [trust, setTrust] = useState(null);
  useEffect(() => {
    if (!supabase || !shop?.id) return undefined;
    let active = true;
    setTrust(null);
    supabase.rpc('get_shop_trust', { p_shop: shop.id }).then(({ data, error }) => { if (active && !error) setTrust(data || null); });
    return () => { active = false; };
  }, [shop?.id]);

  if (!shop) {
    if (catalogStatus === 'loading') return <div className="page-container content-page"><div className="empty-state" role="status"><p>Chargement de la boutique…</p></div></div>;
    return <div className="page-container content-page"><div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faStore} /></span><h2>Boutique introuvable</h2><p>Cette boutique n’existe plus ou n’est plus active.</p><button className="button button-primary" type="button" onClick={() => navigate('#/boutiques')}>Voir les boutiques</button></div></div>;
  }

  const view = storefrontView(shop, editing ? draft : savedSettings);
  const shopProducts = products.filter(product => product.shopId === shop.id);
  const byNewest = [...shopProducts].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  const featured = (view.featuredIds.length
    ? view.featuredIds.map(id => shopProducts.find(product => product.id === id)).filter(Boolean)
    : byNewest).slice(0, 4);
  const productCategories = [...new Set(shopProducts.map(product => product.cat).filter(Boolean))]
    .map(id => ({ id, label: CATEGORIES.find(item => item.id === id)?.short || CATEGORIES.find(item => item.id === id)?.label || id }));
  const searchText = query.trim().toLocaleLowerCase('fr');
  const listed = shopProducts
    .filter(product => category === 'all' || product.cat === category)
    .filter(product => !searchText || `${product.name} ${product.desc || ''}`.toLocaleLowerCase('fr').includes(searchText))
    .sort((a, b) => sort === 'price-asc' ? a.price - b.price
      : sort === 'price-desc' ? b.price - a.price
        : sort === 'popular' ? (b.views || 0) - (a.views || 0)
          : new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  const hasMapLocation = [shop.latitude, shop.longitude].every(value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)));
  const services = (shop.services || '').split(/[,\n]/).map(service => service.trim()).filter(Boolean);
  const phone = (shop.phone || '').replace(/\D/g, '');
  const deliveryZones = Array.isArray(shop.deliveryZones) ? shop.deliveryZones.filter(Boolean) : [];
  const categoryName = CATEGORIES.find(item => item.id === shop.category)?.label
    || MENU_CATEGORIES.find(item => item.shopCategoryId === shop.category)?.label || '';
  const paymentMethods = [shop.acceptsCash !== false && 'Cash à la livraison', shop.acceptsMobileMoney && 'Mobile Money', shop.acceptsCredit && 'Crédit'].filter(Boolean);
  const isFollowing = followedShops.some(item => item.shop_id === shop.id);
  const scrollTo = id => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  async function publish(next) {
    setSaving(true);
    const ok = await saveStorefront(next);
    setSaving(false);
    if (ok) setStorefrontEditing(false);
  }

  return <div className={`storefront-page${editing ? ' is-editing' : ''}`} style={{ '--shop-accent': view.color }}>
    {view.announcement && <div className="storefront-announcement"><FontAwesomeIcon icon={faBullhorn} /> {view.announcement}</div>}

    <section className={`storefront-banner${view.coverUrl ? ' has-cover' : ''}`} id="vitrine-accueil">
      {view.coverUrl && <img className="storefront-banner-image" src={view.coverUrl} alt="" style={{ objectPosition: `center ${view.coverPosition}%` }} />}
      <div className="page-container storefront-banner-inner">
        <div className="storefront-banner-copy">
          <div className="storefront-brand">
            <span className="storefront-logo">{shop.logoUrl ? <img src={shop.logoUrl} alt={`Photo de ${shop.name}`} /> : <b>{shop.name?.trim().charAt(0).toUpperCase()}</b>}<SellerAvatarMark /></span>
            <span>{view.headline !== shop.name ? <strong>{shop.name}</strong> : <strong>{[categoryName, shop.location || 'Goma'].filter(Boolean).join(' · ')}</strong>}{shop.certified && <em><FontAwesomeIcon icon={faCircleCheck} /> Boutique certifiée</em>}</span>
          </div>
          <h1>{view.headline}</h1>
          <p>{view.tagline}</p>
          <div className="storefront-banner-actions">
            <button className="button storefront-cta" type="button" onClick={() => scrollTo('vitrine-produits')}>{view.ctaLabel} <FontAwesomeIcon icon={faArrowDown} /></button>
            {isOwnStore
              ? <>
                {!editing && <button className="button button-light" type="button" onClick={() => setStorefrontEditing(true)}><FontAwesomeIcon icon={faWandMagicSparkles} /> Personnaliser la vitrine</button>}
                <button className="button button-light" type="button" onClick={() => { setAccountView('shop'); navigate('#/compte'); }}><FontAwesomeIcon icon={faPen} /> Infos de la boutique</button>
              </>
              : <>
                <button className="button button-light" type="button" onClick={() => openConversation(shop.id)}><FontAwesomeIcon icon={faCommentDots} /> Écrire</button>
                {profile?.type === 'client' && <button className={`button button-light${isFollowing ? ' is-active' : ''}`} type="button" onClick={() => toggleShopFollow(shop)}><FontAwesomeIcon icon={isFollowing ? faCheck : faUserPlus} /> {isFollowing ? 'Suivie' : 'Suivre'}</button>}
                {phone && <a className="button button-light" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer"><FontAwesomeIcon icon={faPhone} /> WhatsApp</a>}
              </>}
          </div>
        </div>
      </div>
    </section>

    <nav className="storefront-tabs" aria-label="Sections de la vitrine">
      <div className="page-container">
        <button type="button" onClick={() => scrollTo('vitrine-accueil')}>Accueil</button>
        <button type="button" onClick={() => scrollTo('vitrine-produits')}>Produits <b>{shopProducts.length}</b></button>
        <button type="button" onClick={() => scrollTo('vitrine-infos')}>À propos</button>
        <button type="button" onClick={() => scrollTo('vitrine-contact')}>Contact</button>
      </div>
    </nav>

    <div className="page-container storefront-content">
      {trust && <section className="storefront-confidence" aria-label="Confiance">
        <div className="storefront-confidence-score">
          <strong>{trust.reviewCount ? Number(trust.rating).toFixed(1).replace('.', ',') : '—'}</strong>
          <span className="stars" aria-hidden="true">{'★'.repeat(Math.round(trust.rating || 0))}{'☆'.repeat(5 - Math.round(trust.rating || 0))}</span>
          <small>{trust.reviewCount ? `${trust.reviewCount} avis vérifié${trust.reviewCount > 1 ? 's' : ''}` : 'Pas encore d’avis'}</small>
        </div>
        {trust.reviewCount > 0 && <div className="storefront-confidence-bars">{[5, 4, 3, 2, 1].map(star => {
          const count = Number(trust.breakdown?.[star] || 0);
          return <div key={star}><span>{star} ★</span><i><b style={{ width: `${Math.round(count / trust.reviewCount * 100)}%` }} /></i><small>{count}</small></div>;
        })}</div>}
        <ul className="storefront-confidence-facts">
          <li><FontAwesomeIcon icon={faBoxOpen} /><span><b>{trust.deliveredOrders}</b> commande{trust.deliveredOrders > 1 ? 's' : ''} livrée{trust.deliveredOrders > 1 ? 's' : ''}</span></li>
          {trust.replyRate != null && <li><FontAwesomeIcon icon={faCommentDots} /><span>Répond à <b>{trust.replyRate} %</b> des avis</span></li>}
          <li><FontAwesomeIcon icon={faCalendarCheck} /><span>Sur SokoTN depuis {new Date(trust.memberSince).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</span></li>
          <li className={trust.certified ? 'is-ok' : ''}><FontAwesomeIcon icon={trust.certified ? faCircleCheck : faShieldHalved} /><span>{trust.certified ? 'Identité vérifiée par SokoTN' : 'Identité pas encore vérifiée'}</span></li>
        </ul>
      </section>}

      <div className="storefront-trust">
        <span><FontAwesomeIcon icon={faTruckFast} /><b>Livraison</b><small>{deliveryZones.length ? `${deliveryZones.length} quartier(s) desservi(s)` : shop.location || 'Goma'}</small></span>
        <span><FontAwesomeIcon icon={faMoneyBillWave} /><b>Paiement</b><small>{paymentMethods[0] || 'À convenir'}{paymentMethods.length > 1 ? ` +${paymentMethods.length - 1}` : ''}</small></span>
        <span><FontAwesomeIcon icon={faShieldHalved} /><b>{shop.certified ? 'Certifiée' : 'Vendeur local'}</b><small>{categoryName || 'Boutique SokoTN'}</small></span>
        <span><FontAwesomeIcon icon={faLocationDot} /><b>Adresse</b><small>{shop.address || shop.location || 'Goma'}</small></span>
      </div>

      {featured.length > 0 && (view.featuredIds.length > 0 || shopProducts.length > 6) && <section className="storefront-section">
        <SectionHeading eyebrow="Sélection" title={view.featuredIds.length ? 'Coups de cœur' : 'Nouveautés'} action="" />
        <ProductGrid items={featured} />
      </section>}

      <section className="storefront-section" id="vitrine-produits">
        <SectionHeading eyebrow="Catalogue" title="Tous les produits" count={listed.length} action="" />
        {shopProducts.length > 0 && <div className="storefront-toolbar">
          <label className="storefront-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder={`Chercher chez ${shop.name}`} aria-label="Chercher dans la boutique" /></label>
          <select value={sort} onChange={event => setSort(event.target.value)} aria-label="Trier les produits">{SORTS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
          {productCategories.length > 1 && <div className="storefront-chips" role="tablist" aria-label="Catégories">
            <button type="button" role="tab" aria-selected={category === 'all'} className={category === 'all' ? 'is-active' : ''} onClick={() => setCategory('all')}>Tout</button>
            {productCategories.map(item => <button key={item.id} type="button" role="tab" aria-selected={category === item.id} className={category === item.id ? 'is-active' : ''} onClick={() => setCategory(item.id)}>{item.label}</button>)}
          </div>}
        </div>}
        <ProductGrid items={listed} emptyTitle={shopProducts.length ? 'Aucun produit ne correspond' : 'Aucun produit pour le moment'} emptyMessage={shopProducts.length ? 'Essayez un autre mot ou une autre catégorie.' : isOwnStore ? 'Publiez votre premier produit depuis votre espace vendeur.' : 'Cette boutique n’a pas encore publié de produit.'} />
      </section>

      <section className="storefront-section storefront-about" id="vitrine-infos">
        <div className="card">
          <h2>À propos de {shop.name}</h2>
          <p>{shop.description || 'Cette boutique n’a pas encore ajouté de présentation.'}</p>
          {services.length > 0 && <div className="storefront-services">{services.map(service => <span key={service}>{service}</span>)}</div>}
        </div>
        <div className="card">
          <h2>Conditions de vente</h2>
          <dl className="fact-list">
            <div><dt>Paiement</dt><dd>{paymentMethods.length ? paymentMethods.join(', ') : 'À confirmer avec le vendeur'}</dd></div>
            <div><dt>Livraison</dt><dd>{shop.deliveryPolicy || 'Délais et frais à confirmer avec le vendeur.'}</dd></div>
            {deliveryZones.length > 0 && <div><dt>Zones desservies</dt><dd>{deliveryZones.map(zone => typeof zone === 'string' ? zone : `${zone.name}${zone.fee_fc != null ? ` (${money(zone.fee_fc)})` : ''}`).join(', ')}</dd></div>}
            <div><dt>Données personnelles</dt><dd>{shop.privacyPolicy || 'Seules les informations nécessaires à votre commande sont utilisées.'}</dd></div>
          </dl>
        </div>
      </section>

      <section className="storefront-section storefront-contact" id="vitrine-contact">
        <div className="card storefront-contact-card">
          <div>
            <h2>Une question ?</h2>
            <p>{shop.address || shop.location || 'Goma'}{shop.phone ? ` · ${shop.phone}` : ''}</p>
            {!isOwnStore && <div className="button-row">
              <button className="button storefront-cta" type="button" onClick={() => openConversation(shop.id)}><FontAwesomeIcon icon={faCommentDots} /> Écrire à la boutique</button>
              {phone && <a className="button button-outline" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer"><FontAwesomeIcon icon={faPhone} /> WhatsApp</a>}
            </div>}
          </div>
          {hasMapLocation && <iframe title={`Carte de localisation de ${shop.name}`} src={openStreetMapEmbed(shop.latitude, shop.longitude)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />}
        </div>
      </section>
    </div>

    {isOwnStore && !editing && <button className="storefront-edit-fab" type="button" onClick={() => setStorefrontEditing(true)}><FontAwesomeIcon icon={faWandMagicSparkles} /> Personnaliser</button>}
    {editing && <Suspense fallback={null}>
      <StorefrontEditor
        shopName={shop.name}
        draft={draft}
        onChange={setDraft}
        products={byNewest}
        saving={saving}
        onCancel={() => setStorefrontEditing(false)}
        onPublish={publish}
      />
    </Suspense>}
  </div>;
}
