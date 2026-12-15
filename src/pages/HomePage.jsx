// Généré à partir de main.jsx : HomePage.
import { CONFIG } from '../../data.js';
import { CATEGORY_ICONS, MENU_CATEGORIES, categoryImages, imageSource, productImageSource } from '../app/shared.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight, faChevronLeft, faChevronRight, faCircleCheck, faMoneyBillWave, faPlus, faShieldHalved, faShoppingBag, faStore, faTruckFast } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../app/AppContext.js';
import { ProductGrid, SectionHeading, ShopCard } from '../components/ui.jsx';

export function HomePage() {
  const { catalogStatus, databaseShops, featuredProducts, navigate, openCategory, openStoriesFor, products, profile, resetAuthForm, seenStoryIds, setAccountView, setDeliveryFilter, setSellerView, setSlideIndex, setStoryComposerOpen, slideIndex, storiesLoading, storyGroups } = useApp();
  const slides = [
    { kicker: 'Le marché local de Goma', title: 'Achetez auprès des boutiques près de chez vous', text: 'Comparez les prix, discutez avec les vendeurs et payez cash à la livraison.', image: 'photo-1556742049-0cfed4f6a45d', action: 'Explorer le catalogue', onAction: () => navigate('#/catalogue') },
    { kicker: 'Livraison rapide', title: 'Des produits livrés le jour même', text: `Commandez avant ${CONFIG.sameDayCutoff} auprès des boutiques qui proposent la livraison express.`, image: categoryImages.delivery, action: 'Voir les offres express', onAction: () => { setDeliveryFilter('same-day'); navigate('#/catalogue'); } },
    profile?.type === 'vendeur'
      ? { kicker: 'Espace vendeur', title: 'Développez votre boutique en ligne', text: 'Publiez vos produits, partagez des stories et suivez vos commandes.', image: categoryImages.services, action: 'Gérer ma boutique', onAction: () => { setSellerView('overview'); setAccountView('seller'); navigate('#/compte'); } }
      : { kicker: 'Vous êtes commerçant ?', title: 'Vendez en ligne avec SokoTN', text: 'Créez votre boutique gratuitement et touchez de nouveaux clients à Goma.', image: categoryImages.services, action: 'Ouvrir ma boutique', onAction: () => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); } }
  ];
  const slide = slides[slideIndex % slides.length];
  const featuredShops = databaseShops.slice(0, 6);
  const showStories = storyGroups.length > 0 || storiesLoading || profile?.type === 'vendeur';
  return (
    <div className="page-container home-page">
      {catalogStatus === 'unconfigured' && <p className="notice-banner" role="status"><FontAwesomeIcon icon={faCircleCheck} />Les offres du marché ne sont pas disponibles pour le moment.</p>}

      {showStories && <section className="stories-section" aria-label="Stories des boutiques">
        <div className="stories-heading">
          <h2>Stories des boutiques</h2>
          {profile?.type === 'vendeur' && <button className="text-link" type="button" onClick={() => { setSellerView('stories'); setAccountView('seller'); navigate('#/compte'); }}>Gérer mes stories<FontAwesomeIcon icon={faArrowRight} /></button>}
        </div>
        <div className="stories-row" role="list">
          {profile?.type === 'vendeur' && <button className="story-bubble story-bubble-create" type="button" role="listitem" onClick={() => setStoryComposerOpen(true)} aria-label="Ajouter une story pour ma boutique">
            <span className="story-ring"><span className="story-avatar">{profile.shopLogo ? <img src={profile.shopLogo} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span><i><FontAwesomeIcon icon={faPlus} /></i></span>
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

      <section className="home-hero" aria-label="À la une">
        <img key={slide.image} className="home-hero-image" src={productImageSource(slide.image, 1600)} alt="" />
        <div className="home-hero-copy">
          <span className="home-hero-kicker">{slide.kicker}</span>
          <h1>{slide.title}</h1>
          <p>{slide.text}</p>
          <button className="button button-primary button-lg" type="button" onClick={slide.onAction}>{slide.action}<FontAwesomeIcon icon={faArrowRight} /></button>
        </div>
        <div className="home-hero-controls">
          <button type="button" aria-label="Diapositive précédente" onClick={() => setSlideIndex(index => (index + slides.length - 1) % slides.length)}><FontAwesomeIcon icon={faChevronLeft} /></button>
          <div className="home-hero-dots">{slides.map((item, index) => <button aria-label={`Afficher la diapositive ${index + 1}`} aria-current={index === slideIndex % slides.length} className={index === slideIndex % slides.length ? 'is-active' : ''} type="button" key={item.title} onClick={() => setSlideIndex(index)} />)}</div>
          <button type="button" aria-label="Diapositive suivante" onClick={() => setSlideIndex(index => (index + 1) % slides.length)}><FontAwesomeIcon icon={faChevronRight} /></button>
        </div>
      </section>

      <section className="trust-strip" aria-label="Pourquoi SokoTN">
        <div><span><FontAwesomeIcon icon={faStore} /></span><p><strong>Boutiques locales</strong><small>Des vendeurs de Goma</small></p></div>
        <div><span><FontAwesomeIcon icon={faTruckFast} /></span><p><strong>Livraison à domicile</strong><small>Délais affichés par produit</small></p></div>
        <div><span><FontAwesomeIcon icon={faMoneyBillWave} /></span><p><strong>Paiement à la livraison</strong><small>Payez cash à réception</small></p></div>
        <div><span><FontAwesomeIcon icon={faShieldHalved} /></span><p><strong>Avis vérifiés</strong><small>Uniquement après achat</small></p></div>
      </section>

      <section className="home-section">
        {<SectionHeading eyebrow="Explorer" title="Catégories" />}
        <div className="category-grid">
          {MENU_CATEGORIES.map(category => {
            const count = products.filter(product => category.products.includes(product.cat)).length;
            return <button className="category-tile" type="button" key={category.id} onClick={() => openCategory(category)}>
              <span className="category-tile-icon"><FontAwesomeIcon icon={CATEGORY_ICONS[category.id] || faShoppingBag} /></span>
              <span className="category-tile-label">{category.label}</span>
              <small>{count ? `${count} produit${count > 1 ? 's' : ''}` : 'Bientôt'}</small>
            </button>;
          })}
        </div>
      </section>

      <section className="home-section">
        {<SectionHeading eyebrow="Nouveautés" title="Produits récents" action="Voir tout le catalogue" onAction={() => navigate('#/catalogue')} />}
        {<ProductGrid items={featuredProducts} emptyTitle="Aucun produit publié pour le moment" emptyMessage="Les offres des boutiques inscrites apparaîtront ici." />}
      </section>

      {featuredShops.length > 0 && <section className="home-section">
        {<SectionHeading eyebrow="Vendeurs" title="Boutiques à découvrir" action="Toutes les boutiques" onAction={() => navigate('#/boutiques')} />}
        <div className="shop-grid">{featuredShops.map(shop => <ShopCard key={(shop)?.id} shop={shop} />)}</div>
      </section>}

      {profile?.type !== 'vendeur' && <section className="seller-cta">
        <div>
          <p className="eyebrow">Espace vendeur</p>
          <h2>Vous avez une boutique à Goma ?</h2>
          <p>Publiez vos produits, recevez des commandes et échangez avec vos clients depuis un seul espace.</p>
        </div>
        <button className="button button-white button-lg" type="button" onClick={() => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); }}>Créer ma boutique<FontAwesomeIcon icon={faArrowRight} /></button>
      </section>}
    </div>
  );
}
