// Page d'accueil.
import { CATEGORY_ICONS, MENU_CATEGORIES, categoryImages, imageSource, money, productImageSource } from '../app/shared.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRight, faBolt, faCircleCheck, faMoneyBillWave, faPlus, faShieldHalved, faShoppingBag, faStore, faTag, faTruckFast
} from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../app/AppContext.js';
import { SellerAvatarMark } from '../components/SellerMark.jsx';
import { ProductGrid, SectionHeading } from '../components/ui.jsx';
import { HomePhoneBanner } from '../components/InstallApp.jsx';
import { normalizeStorefront, themeColor } from '../features/storefront/storefront.js';
import { CATEGORIES } from '../../data.js';

const CATEGORY_HUES = [356, 214, 28, 152, 280, 330, 190, 45, 260, 10];

function ShopShowcase({ shop, productCount, onOpen }) {
  const settings = normalizeStorefront(shop.storefront);
  const color = themeColor(settings.theme);
  const category = CATEGORIES.find(item => item.id === shop.category)?.short
    || MENU_CATEGORIES.find(item => item.shopCategoryId === shop.category)?.label || 'Boutique';
  return <button type="button" className="shop-showcase" onClick={() => onOpen(shop.id)} style={{ '--shop-accent': color }}>
    <span className="shop-showcase-cover">{settings.coverUrl ? <img src={settings.coverUrl} alt="" loading="lazy" /> : null}</span>
    <span className="shop-showcase-avatar">{shop.logoUrl ? <img src={shop.logoUrl} alt="" loading="lazy" /> : <b>{shop.name?.trim().charAt(0).toUpperCase()}</b>}<SellerAvatarMark /></span>
    <span className="shop-showcase-body">
      <strong>{shop.name}{shop.certified && <FontAwesomeIcon icon={faCircleCheck} title="Boutique certifiée" />}</strong>
      <small>{settings.tagline || [category, shop.location || 'Goma'].join(' · ')}</small>
      <em>{productCount} produit{productCount > 1 ? 's' : ''} <FontAwesomeIcon icon={faArrowRight} /></em>
    </span>
  </button>;
}

export function HomePage() {
  const { appSettings, catalogStatus, databaseShops, featuredProducts, navigate, openCategory, openProduct, openStore, openStoriesFor, productPrice, products, profile, resetAuthForm, seenStoryIds, setAccountView, setDeliveryFilter, setSellerView, setSlideIndex, setStoryComposerOpen, slideIndex, storiesLoading, storyGroups } = useApp();
  const deliveryFee = Number(appSettings?.delivery?.feeFc ?? 2500);
  const productSlides = [...products.filter(product => product.image && product.originalPrice > product.price), ...featuredProducts.filter(product => product.image)]
    .filter((product, index, list) => list.findIndex(item => item.id === product.id) === index).slice(0, 3)
    .map(product => {
      const discount = product.originalPrice > product.price ? Math.round((1 - product.price / product.originalPrice) * 100) : 0;
      return { id: `p-${product.id}`, icon: discount ? faTag : faStore, kicker: discount ? `Promo −${discount} %` : `Nouveau · ${product.shopName || 'Boutique locale'}`, title: product.name, text: discount ? `${productPrice(product)} au lieu de ${Number(product.originalPrice).toLocaleString('fr-FR')} FC chez ${product.shopName || 'une boutique locale'}.` : `${productPrice(product)} · disponible à Goma.`, image: product.image, cta: 'Voir l’offre', action: () => openProduct(product), product };
    });
  const slides = [
    { id: 'market', icon: faShoppingBag, kicker: 'Le marché local de Goma', title: 'Tout Goma dans votre poche', text: 'Comparez les prix, discutez avec les boutiques et payez cash à la livraison.', image: 'photo-1556742049-0cfed4f6a45d', cta: 'Explorer le catalogue', action: () => navigate('#/catalogue') },
    ...productSlides.slice(0, 1),
    { id: 'delivery', icon: faTruckFast, kicker: 'Livraison partout à Goma', title: `Livraison à ${money(deliveryFee)}, où que vous soyez`, text: 'Un seul prix pour tout Goma, quel que soit votre quartier. Vous payez à la réception.', image: categoryImages.delivery, cta: 'Voir le catalogue', action: () => navigate('#/catalogue') },
    ...productSlides.slice(1),
    profile?.type === 'vendeur'
      ? { id: 'seller', icon: faStore, kicker: 'Espace boutique', title: 'Votre boutique, ouverte 24 h/24', text: 'Publiez vos produits, partagez des stories et suivez vos commandes.', image: categoryImages.services, cta: 'Gérer ma boutique', action: () => { setAccountView('seller'); navigate('#/compte'); } }
      : { id: 'seller', icon: faStore, kicker: 'Vous êtes commerçant ?', title: 'Vendez en ligne, sans frais d’ouverture', text: 'Créez votre boutique gratuitement et touchez de nouveaux clients à Goma.', image: categoryImages.services, cta: 'Créer ma boutique', action: () => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); } }
  ];
  const active = slideIndex % slides.length;
  const slide = slides[active];
  const deals = products.filter(product => product.originalPrice && product.originalPrice > product.price)
    .sort((a, b) => (b.originalPrice - b.price) / b.originalPrice - (a.originalPrice - a.price) / a.originalPrice).slice(0, 8);
  const sameDay = products.filter(product => product.delivery?.sameDay).slice(0, 8);
  const featuredShops = databaseShops.slice(0, 6);
  const showStories = storyGroups.length > 0 || storiesLoading || profile?.type === 'vendeur';
  const productCountFor = shopId => products.filter(product => product.shopId === shopId).length;

  return (
    <div className="page-container home-page">
      {catalogStatus === 'unconfigured' && <p className="notice-banner" role="status"><FontAwesomeIcon icon={faCircleCheck} />Les offres du marché ne sont pas disponibles pour le moment.</p>}

      <section className="home-banner" aria-roledescription="carrousel" aria-label="Annonces à la une">
        <div className="home-banner-photos" aria-hidden="true">
          {slides.map((item, index) => <img key={item.id} className={`${index === active ? 'is-active' : ''}${item.product ? ' is-soft' : ''}`} src={productImageSource(item.image, item.product ? 600 : 1400)} alt="" loading={index === 0 ? 'eager' : 'lazy'} />)}
        </div>
        <div className="home-banner-content" key={slide.id} aria-live="polite">
          <span className="home-banner-kicker"><FontAwesomeIcon icon={slide.icon} /> {slide.kicker}</span>
          <h1>{slide.title}</h1>
          <p>{slide.text}</p>
          <button className="home-banner-cta" type="button" onClick={slide.action}>{slide.cta} <FontAwesomeIcon icon={faArrowRight} /></button>
        </div>
        {slide.product && <button className="home-banner-product" type="button" key={`img-${slide.id}`} onClick={slide.action} aria-label={`Voir ${slide.product.name}`}><img src={productImageSource(slide.product.image, 500)} alt="" /><span>{productPrice(slide.product)}</span></button>}
        <div className="home-banner-dots" role="tablist" aria-label="Choisir une annonce">
          {slides.map((item, index) => <button role="tab" type="button" key={item.id} aria-label={item.kicker} aria-selected={index === active} className={index === active ? 'is-active' : ''} onClick={() => setSlideIndex(index)}><i key={index === active ? slideIndex : 'idle'} /></button>)}
        </div>
      </section>

      <HomePhoneBanner />

      {showStories && <section className="stories-section" aria-label="Stories des boutiques">
        <div className="stories-heading">
          <h2>Stories des boutiques</h2>
          {profile?.type === 'vendeur' && <button className="text-link" type="button" onClick={() => { setSellerView('stories'); setAccountView('seller'); navigate('#/compte'); }}>Gérer mes stories<FontAwesomeIcon icon={faArrowRight} /></button>}
        </div>
        <div className="stories-row" role="list">
          {profile?.type === 'vendeur' && <button className="story-bubble story-bubble-create" type="button" role="listitem" onClick={() => setStoryComposerOpen(true)} aria-label="Ajouter une story pour ma boutique">
            <span className="story-ring"><span className="story-avatar">{profile.profilePhoto || profile.shopLogo ? <img src={profile.profilePhoto || profile.shopLogo} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span><i><FontAwesomeIcon icon={faPlus} /></i></span>
            <small>Ma story</small>
          </button>}
          {storyGroups.map(group => {
            const item = group[group.length - 1];
            const unseenCount = group.filter(story => !seenStoryIds.includes(story.id)).length;
            return <button className={`story-bubble${unseenCount ? ' has-unseen' : ''}`} type="button" role="listitem" key={item.shopId} onClick={() => openStoriesFor(group[0])} aria-label={`Stories de ${item.shopName}${unseenCount ? `, ${unseenCount} non vue${unseenCount > 1 ? 's' : ''}` : ''}`}>
              <span className="story-ring"><span className="story-avatar">{item.profilePhoto
                ? <img src={imageSource(item.profilePhoto, 120)} alt="" />
                : item.mediaType === 'video' ? <FontAwesomeIcon icon={faStore} /> : <img src={imageSource(item.image, 160)} alt="" loading="lazy" />}</span></span>
              <small>{item.shopName}</small>
            </button>;
          })}
          {storiesLoading && Array.from({ length: 4 }, (_, index) => <span className="story-bubble is-loading" aria-hidden="true" key={index}><span className="story-ring"><span className="story-avatar" /></span><small /></span>)}
        </div>
      </section>}

      <section className="home-section">
        <SectionHeading eyebrow="Explorer" title="Que cherchez-vous ?" />
        <div className="category-rail">
          {MENU_CATEGORIES.map((category, index) => {
            const count = products.filter(product => category.products.includes(product.cat)).length;
            return <button className="category-pill" type="button" key={category.id} style={{ '--hue': CATEGORY_HUES[index % CATEGORY_HUES.length] }} onClick={() => openCategory(category)}>
              <span className="category-pill-icon"><FontAwesomeIcon icon={CATEGORY_ICONS[category.id] || faShoppingBag} /></span>
              <span className="category-pill-label">{category.label}</span>
              <small>{count ? `${count} produit${count > 1 ? 's' : ''}` : 'Bientôt'}</small>
            </button>;
          })}
        </div>
      </section>

      {deals.length > 0 && <section className="home-section home-deals">
        <SectionHeading eyebrow="Promotions" title={<><FontAwesomeIcon icon={faTag} /> Bonnes affaires</>} action="Tout voir" onAction={() => navigate('#/catalogue')} />
        <ProductGrid items={deals} />
      </section>}

      <section className="home-section">
        <SectionHeading eyebrow="Nouveautés" title="Arrivés récemment" action="Voir tout le catalogue" onAction={() => navigate('#/catalogue')} />
        <ProductGrid items={featuredProducts} emptyTitle="Aucun produit publié pour le moment" emptyMessage="Les offres des boutiques inscrites apparaîtront ici." />
      </section>

      {sameDay.length > 2 && <section className="home-section">
        <SectionHeading eyebrow="Express" title={<><FontAwesomeIcon icon={faBolt} /> Livrés aujourd’hui</>} action="Voir les offres express" onAction={() => { setDeliveryFilter('same-day'); navigate('#/catalogue'); }} />
        <ProductGrid items={sameDay} />
      </section>}

      {featuredShops.length > 0 && <section className="home-section">
        <SectionHeading eyebrow="Vendeurs" title="Boutiques à découvrir" action="Toutes les boutiques" onAction={() => navigate('#/boutiques')} />
        <div className="shop-showcase-grid">{featuredShops.map(shop => <ShopShowcase key={shop.id} shop={shop} productCount={productCountFor(shop.id)} onOpen={openStore} />)}</div>
      </section>}

      <section className="home-why" aria-label="Pourquoi SokoTN">
        <h2>Acheter local, en toute confiance</h2>
        <div>
          <article><span><FontAwesomeIcon icon={faStore} /></span><strong>Boutiques de Goma</strong><p>Des commerçants près de chez vous, joignables par message.</p></article>
          <article><span><FontAwesomeIcon icon={faTruckFast} /></span><strong>Livraison à {money(deliveryFee)}</strong><p>Un seul prix partout à Goma, affiché avant de commander.</p></article>
          <article><span><FontAwesomeIcon icon={faMoneyBillWave} /></span><strong>Payez à la réception</strong><p>Cash à la livraison : vous payez quand vous recevez.</p></article>
          <article><span><FontAwesomeIcon icon={faShieldHalved} /></span><strong>Avis vérifiés</strong><p>Seuls les clients qui ont reçu le produit peuvent noter.</p></article>
        </div>
      </section>

      {profile?.type !== 'vendeur' && <section className="seller-cta">
        <div>
          <p className="eyebrow">Espace vendeur</p>
          <h2>Vous avez une boutique à Goma ?</h2>
          <p>Créez votre vitrine en quelques minutes, publiez vos produits et recevez des commandes.</p>
        </div>
        <button className="button button-white button-lg" type="button" onClick={() => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); }}>Créer ma boutique<FontAwesomeIcon icon={faArrowRight} /></button>
      </section>}
    </div>
  );
}
