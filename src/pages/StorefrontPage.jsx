// Généré à partir de main.jsx : StorefrontPage.
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faCircleCheck, faCommentDots, faPen, faPhone, faStore, faUserPlus } from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES } from '../../data.js';
import { MENU_CATEGORIES, money, openStreetMapEmbed } from '../app/shared.jsx';
import { useApp } from '../app/AppContext.js';
import { ProductGrid, SectionHeading } from '../components/ui.jsx';

export function StorefrontPage() {
  const { catalogStatus, certification, databaseShops, followedShops, navigate, openConversation, products, profile, route, setAccountView, toggleShopFollow } = useApp();
  const isOwnStore = route.id === profile?.shopId && profile?.type === 'vendeur';
  const remoteShop = databaseShops.find(item => item.id === route.id);
  const shop = isOwnStore ? {
    ...(remoteShop || {}),
    id: profile.shopId, name: profile.shopName, phone: profile.shopPhone, location: profile.shopLocation || 'Goma', address: profile.shopAddress,
    description: profile.shopDescription, services: profile.shopServices, category: profile.shopCategory,
    certified: certification === 'certified', logoUrl: profile.shopLogo,
    deliveryPolicy: profile.shopDeliveryPolicy, deliveryZones: profile.shopDeliveryZones, privacyPolicy: profile.shopPrivacyPolicy,
    acceptsCash: profile.shopAcceptsCash, acceptsMobileMoney: profile.shopAcceptsMobileMoney,
    acceptsCredit: profile.shopAcceptsCredit, latitude: profile.shopLatitude, longitude: profile.shopLongitude
  } : remoteShop;
  if (!shop) {
    if (catalogStatus === 'loading') return <div className="page-container content-page"><div className="empty-state" role="status"><p>Chargement de la boutique…</p></div></div>;
    return <div className="page-container content-page"><div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faStore} /></span><h2>Boutique introuvable</h2><p>Cette boutique n’existe plus ou n’est plus active.</p><button className="button button-primary" type="button" onClick={() => navigate('#/boutiques')}>Voir les boutiques</button></div></div>;
  }
  const shopProducts = products.filter(product => product.shopId === shop.id);
  const hasMapLocation = shop.latitude !== null && shop.latitude !== undefined && shop.latitude !== '' && shop.longitude !== null && shop.longitude !== undefined && shop.longitude !== '' && Number.isFinite(Number(shop.latitude)) && Number.isFinite(Number(shop.longitude));
  const services = (shop.services || '').split(/[,\n]/).map(service => service.trim()).filter(Boolean);
  const phone = (shop.phone || '').replace(/\D/g, '');
  const deliveryZones = Array.isArray(shop.deliveryZones) ? shop.deliveryZones.filter(Boolean) : [];
  const categoryName = CATEGORIES.find(category => category.id === shop.category)?.label
    || MENU_CATEGORIES.find(category => category.shopCategoryId === shop.category)?.label || '';
  const paymentMethods = [shop.acceptsCash !== false && 'Cash à la livraison', shop.acceptsMobileMoney && 'Mobile Money', shop.acceptsCredit && 'Crédit'].filter(Boolean);
  const isFollowing = followedShops.some(item => item.shop_id === shop.id);
  return <div className="storefront-page">
    <section className="storefront-hero">
      <div className="page-container storefront-hero-inner">
        <div className="storefront-logo">{shop.logoUrl ? <img src={shop.logoUrl} alt={`Logo de ${shop.name}`} /> : <b>{shop.name?.trim().charAt(0).toUpperCase()}</b>}</div>
        <div className="storefront-identity">
          <h1>{shop.name}{shop.certified && <span className="badge badge-success"><FontAwesomeIcon icon={faCircleCheck} /> Certifiée</span>}</h1>
          <p className="storefront-meta">{[categoryName, shop.location || 'Goma'].filter(Boolean).join(' · ')} · {shopProducts.length} produit{shopProducts.length > 1 ? 's' : ''}</p>
          {shop.description && <p className="storefront-description">{shop.description}</p>}
        </div>
        <div className="storefront-actions">
          {isOwnStore
            ? <button className="button button-primary" type="button" onClick={() => { setAccountView('shop'); navigate('#/compte'); }}><FontAwesomeIcon icon={faPen} /> Modifier ma boutique</button>
            : <>
              <button className="button button-primary" type="button" onClick={() => openConversation(shop.id)}><FontAwesomeIcon icon={faCommentDots} /> Écrire à la boutique</button>
              {profile?.type === 'client' && <button className={`button button-outline${isFollowing ? ' is-active' : ''}`} type="button" onClick={() => toggleShopFollow(shop)}><FontAwesomeIcon icon={isFollowing ? faCheck : faUserPlus} /> {isFollowing ? 'Suivie' : 'Suivre'}</button>}
              {phone && <a className="button button-outline" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer"><FontAwesomeIcon icon={faPhone} /> WhatsApp</a>}
            </>}
        </div>
      </div>
    </section>
    <div className="page-container storefront-body">
      <section className="storefront-products">
        {<SectionHeading eyebrow="Catalogue" title="Produits de la boutique" count={shopProducts.length} />}
        {<ProductGrid items={shopProducts} emptyTitle="Aucun produit pour le moment" emptyMessage={isOwnStore ? 'Publiez votre premier produit depuis votre espace vendeur.' : 'Cette boutique n’a pas encore publié de produit.'} />}
      </section>
      <aside className="storefront-aside">
        <section className="card">
          <h3>À propos</h3>
          <dl className="fact-list">
            {categoryName && <div><dt>Activité</dt><dd>{categoryName}</dd></div>}
            <div><dt>Services</dt><dd>{services.length ? services.join(' · ') : 'Non renseignés'}</dd></div>
            <div><dt>Adresse</dt><dd>{shop.address || shop.location || 'Goma'}</dd></div>
            <div><dt>Téléphone</dt><dd>{shop.phone || 'Via la messagerie SokoTN'}</dd></div>
          </dl>
        </section>
        <section className="card">
          <h3>Conditions de vente</h3>
          <dl className="fact-list">
            <div><dt>Paiement</dt><dd>{paymentMethods.length ? paymentMethods.join(', ') : 'À confirmer avec le vendeur'}</dd></div>
            <div><dt>Livraison</dt><dd>{shop.deliveryPolicy || 'Délais et frais à confirmer avec le vendeur.'}</dd></div>
            {deliveryZones.length > 0 && <div><dt>Zones desservies</dt><dd>{deliveryZones.map(zone => typeof zone === 'string' ? zone : `${zone.name}${zone.fee_fc != null ? ` (${money(zone.fee_fc)})` : ''}`).join(', ')}</dd></div>}
            <div><dt>Données personnelles</dt><dd>{shop.privacyPolicy || 'Seules les informations nécessaires à votre commande sont utilisées.'}</dd></div>
          </dl>
        </section>
        {hasMapLocation && <section className="card storefront-map"><h3>Localisation</h3><iframe title={`Carte de localisation de ${shop.name}`} src={openStreetMapEmbed(shop.latitude, shop.longitude)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></section>}
      </aside>
    </div>
  </div>;
}
