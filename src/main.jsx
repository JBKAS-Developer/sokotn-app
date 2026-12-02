import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRight,
  faBars,
  faBell,
  faBolt,
  faBookmark,
  faCarSide,
  faCheck,
  faChevronDown,
  faChevronRight,
  faCircleUser,
  faClock,
  faHouse,
  faLocationDot,
  faMagnifyingGlass,
  faMinus,
  faPlus,
  faShirt,
  faShoppingBag,
  faShoppingCart,
  faStore,
  faTruckFast,
  faUser,
  faUserPlus,
  faWandMagicSparkles,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES, PRODUCTS, SHOPS } from '../data.js';
import '../styles.css';

const STORAGE = {
  cart: 'sokotn_cart',
  saved: 'sokotn_saved',
  profile: 'sokotn_profile',
  customProducts: 'sokotn_custom_products'
};

const categoryImages = {
  food: 'photo-1542838132-92c53300491e',
  clothes: 'photo-1483985988355-763728e1935b',
  phones: 'photo-1511707171634-5f897ff02aa9',
  computers: 'photo-1496181133206-80ce9b88a853',
  accessories: 'photo-1505740420928-5e560c06d30e',
  hardware: 'photo-1581147036324-c1c89c2c8a83',
  automobile: 'photo-1492144534655-ae79c964c9d7',
  beauty: 'photo-1596462502278-27bfdc403348',
  health: 'photo-1576091160399-112ba8d25d1d',
  home: 'photo-1584568694244-14fbdf83bd30',
  delivery: 'photo-1601584115197-04ecc0da31d7',
  taxi: 'photo-1512453979798-5ea266f8880c',
  services: 'photo-1521737711867-e3b97375f902'
};

const unsplash = (id, width = 900) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=82`;

const MENU_CATEGORIES = [
  { id: 'food', label: 'Alimentation', products: ['food'], subcategories: ['Tout voir', 'Huile de palme', 'Boulangerie', 'Fruits et légumes', 'Riz et céréales'] },
  { id: 'automobile', label: 'Automobile', products: ['automobile'], subcategories: ['Tout voir', 'Voitures', 'Vélos', 'Motos', 'Pièces et accessoires'] },
  { id: 'beauty', label: 'Beauté', products: ['beauty'], subcategories: ['Tout voir', 'Soins du visage', 'Maquillage', 'Parfums', 'Coiffure'] },
  { id: 'construction', label: 'Construction', products: ['hardware', 'construction'], subcategories: ['Tout voir', 'Outils', 'Matériaux', 'Peinture', 'Quincaillerie'] },
  { id: 'health', label: 'Santé', products: ['health'], subcategories: ['Tout voir', 'Pharmacie', 'Hygiène', 'Bien-être', 'Équipements'] },
  { id: 'clothes', label: 'Vêtements', products: ['clothes'], subcategories: ['Tout voir', 'Mode femme', 'Mode homme', 'Chaussures', 'Bijoux', 'Ceintures', 'Montres'] },
  { id: 'home', label: 'Électroménager', products: ['home'], subcategories: ['Tout voir', 'Ventilateurs', 'Cuisine', 'Réfrigérateurs', 'Maison'] },
  { id: 'electronics', label: 'Électronique', products: ['phones', 'computers', 'accessories'], subcategories: ['Tout voir', 'Téléphones', 'Ordinateurs', 'Écouteurs', 'Accessoires'] }
];

const SERVICE_CARDS = [
  { id: 'services', title: 'Services', subtitle: 'Trouvez un professionnel', image: categoryImages.services },
  { id: 'automobile', title: 'Automobile', subtitle: 'Véhicules et accessoires', image: categoryImages.automobile },
  { id: 'delivery', title: 'Livraison', subtitle: 'Faites-vous livrer', image: categoryImages.delivery },
  { id: 'taxi', title: 'Taxi', subtitle: 'Déplacez-vous facilement', image: categoryImages.taxi }
];

const SAMPLE_PRODUCTS = [
  { id: 'demo-car', name: 'Citadine compacte', cat: 'automobile', price: 18500000, stock: 2, shopId: 's5', shopName: 'Auto Lubumbashi', image: 'photo-1492144534655-ae79c964c9d7', desc: 'Véhicule contrôlé, prêt à prendre la route. Contactez le vendeur pour les détails.' },
  { id: 'demo-bike', name: 'Vélo urbain polyvalent', cat: 'automobile', price: 280000, stock: 8, shopId: 's5', shopName: 'Auto Lubumbashi', image: 'photo-1485965120184-e220f721d03e', desc: 'Vélo robuste pour vos déplacements quotidiens en ville.' },
  { id: 'demo-beauty', name: 'Coffret de soins visage', cat: 'beauty', price: 42000, stock: 16, shopId: 's7', shopName: 'Beauté du Katanga', image: 'photo-1596462502278-27bfdc403348', desc: 'Une sélection de soins pour votre routine beauté quotidienne.' },
  { id: 'demo-health', name: 'Trousse de premiers soins', cat: 'health', price: 35000, stock: 24, shopId: 's7', shopName: 'Pharmacie du Centre', image: 'photo-1603398938378-e54eab446dde', desc: 'Trousse pratique pour les petits soins à la maison et en déplacement.' },
  { id: 'demo-fan', name: 'Ventilateur sur pied', cat: 'home', price: 125000, stock: 11, shopId: 's5', shopName: 'Maison & Confort', image: 'photo-1631545806609-4b6c09e9c2c5', desc: 'Ventilateur réglable, plusieurs vitesses et hauteur ajustable.' },
  { id: 'demo-watch', name: 'Montre classique', cat: 'clothes', price: 68000, stock: 9, shopId: 's3', shopName: 'Mode Katanga', image: 'photo-1524805444758-089113d48a6d', desc: 'Montre élégante à porter au quotidien ou pour une occasion spéciale.' },
  { id: 'demo-jewelry', name: 'Collier élégant', cat: 'clothes', price: 29000, stock: 21, shopId: 's3', shopName: 'Mode Katanga', image: 'photo-1611652022419-a9419f74343d', desc: 'Un collier raffiné pour compléter votre tenue.' }
];

const navItems = [
  { id: 'accueil', label: 'Accueil', href: '#/', icon: faHouse },
  { id: 'enregistres', label: 'Enregistrés', href: '#/enregistres', icon: faBookmark },
  { id: 'panier', label: 'Panier', href: '#/panier', icon: faShoppingCart },
  { id: 'notifications', label: 'Notifications', href: '#/notifications', icon: faBell },
  { id: 'compte', label: 'Comptes', href: '#/compte', icon: faCircleUser }
];

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function money(value) {
  return `${new Intl.NumberFormat('fr-FR').format(value)} FC`;
}

function getRoute() {
  const [page = '', id = ''] = location.hash.replace(/^#\/?/, '').split('/');
  return { page: page || 'accueil', id: decodeURIComponent(id) };
}

function App() {
  const [route, setRoute] = useState(getRoute);
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [sort, setSort] = useState('popular');
  const [cart, setCart] = useState(() => readStorage(STORAGE.cart, []));
  const [saved, setSaved] = useState(() => readStorage(STORAGE.saved, []));
  const [profile, setProfile] = useState(() => readStorage(STORAGE.profile, null));
  const [customProducts, setCustomProducts] = useState(() => readStorage(STORAGE.customProducts, []));
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [accountMode, setAccountMode] = useState('register');
  const [accountType, setAccountType] = useState('client');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const onHashChange = () => {
      setRoute(getRoute());
      setMenuOpen(false);
      setSelectedProduct(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => { localStorage.setItem(STORAGE.cart, JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem(STORAGE.saved, JSON.stringify(saved)); }, [saved]);
  useEffect(() => { localStorage.setItem(STORAGE.customProducts, JSON.stringify(customProducts)); }, [customProducts]);
  useEffect(() => {
    if (profile) localStorage.setItem(STORAGE.profile, JSON.stringify(profile));
    else localStorage.removeItem(STORAGE.profile);
  }, [profile]);

  const products = useMemo(() => [
    ...customProducts,
    ...SAMPLE_PRODUCTS,
    ...PRODUCTS.map(product => ({ ...product, image: categoryImages[product.cat] }))
  ], [customProducts]);

  const cartCount = cart.reduce((total, item) => total + item.qty, 0);
  const activeCategory = MENU_CATEGORIES.find(category => category.id === route.id);
  const listedProducts = useMemo(() => {
    let result = [...products];
    if (route.page === 'categorie' && activeCategory) {
      result = result.filter(product => activeCategory.products.includes(product.cat));
      if (subcategory && subcategory !== 'Tout voir') {
        const words = subcategory.toLocaleLowerCase('fr');
        const matches = result.filter(product => product.name.toLocaleLowerCase('fr').includes(words));
        if (matches.length) result = matches;
        else if (subcategory === 'Boulangerie') result = result.filter(product => /gâteau|mandazi/i.test(product.name));
        else if (subcategory === 'Huile de palme') result = result.filter(product => /huile de palme/i.test(product.name));
        else if (subcategory === 'Écouteurs') result = result.filter(product => /écouteur/i.test(product.name));
        else result = [];
      }
    }
    if (route.page === 'recherche') {
      const normalized = query.trim().toLocaleLowerCase('fr');
      result = result.filter(product => `${product.name} ${product.desc || ''}`.toLocaleLowerCase('fr').includes(normalized));
    }
    if (sort === 'cheap') result.sort((a, b) => a.price - b.price);
    if (sort === 'expensive') result.sort((a, b) => b.price - a.price);
    return result;
  }, [activeCategory, products, query, route.id, route.page, sort, subcategory]);

  const featuredProducts = useMemo(() => [
    ...products.filter(product => ['p5', 'p14', 'p24', 'demo-bike'].includes(product.id)),
    ...products.filter(product => !['p5', 'p14', 'p24', 'demo-bike'].includes(product.id))
  ].slice(0, 4), [products]);

  function navigate(href) {
    if (location.hash === href) setRoute(getRoute());
    else location.hash = href;
  }

  function openCategory(category, child = 'Tout voir') {
    setSubcategory(child);
    setSort('popular');
    navigate(`#/categorie/${category.id}`);
  }

  function addToCart(product) {
    setCart(current => {
      const found = current.find(item => item.id === product.id);
      if (found) return current.map(item => item.id === product.id ? { ...item, qty: item.qty + 1 } : item);
      return [...current, { id: product.id, qty: 1 }];
    });
    setNotice('Produit ajouté au panier');
  }

  function toggleSaved(product) {
    const exists = saved.includes(product.id);
    setSaved(current => exists ? current.filter(id => id !== product.id) : [...current, product.id]);
    setNotice(exists ? 'Produit retiré des enregistrés' : 'Produit enregistré');
  }

  function changeQuantity(productId, delta) {
    setCart(current => current
      .map(item => item.id === productId ? { ...item, qty: item.qty + delta } : item)
      .filter(item => item.qty > 0));
  }

  function submitSearch(event) {
    event.preventDefault();
    navigate('#/recherche');
  }

  function submitAccount(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setProfile({
      name: String(form.get('name') || form.get('email').split('@')[0]).trim(),
      email: String(form.get('email')).trim(),
      type: accountType
    });
    setNotice(accountMode === 'register' ? 'Votre compte de démonstration est créé.' : 'Vous êtes connecté.');
  }

  function submitProduct(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    const price = Number(form.get('price'));
    if (!name || !Number.isFinite(price) || price <= 0) return;
    setCustomProducts(current => [{
      id: `seller-${Date.now()}`,
      name,
      price,
      stock: Math.max(1, Number(form.get('stock')) || 1),
      cat: String(form.get('cat')),
      shopId: 'mine',
      shopName: profile?.name || 'Ma boutique',
      desc: String(form.get('description') || ''),
      image: categoryImages[String(form.get('cat'))] || categoryImages.services
    }, ...current]);
    event.currentTarget.reset();
    setNotice('Votre produit est publié dans le catalogue.');
  }

  const cartProducts = cart.map(item => ({
    ...item,
    product: products.find(product => product.id === item.id)
  })).filter(item => item.product);

  function ProductCard({ product, compact = false }) {
    const shop = SHOPS.find(item => item.id === product.shopId);
    return (
      <article className={`product-card${compact ? ' product-card-compact' : ''}`}>
        <button className="product-photo" type="button" onClick={() => setSelectedProduct(product)} aria-label={`Voir ${product.name}`}>
          <img src={unsplash(product.image || categoryImages.services, 700)} alt={product.name} loading="lazy" />
          {product.delivery?.sameDay && <span className="product-tag"><FontAwesomeIcon icon={faBolt} /> Aujourd’hui</span>}
        </button>
        <button className={`save-product${saved.includes(product.id) ? ' is-saved' : ''}`} type="button" aria-label="Enregistrer le produit" onClick={() => toggleSaved(product)}>
          <FontAwesomeIcon icon={faBookmark} />
        </button>
        <div className="product-content">
          <p className="product-shop">{product.shopName || shop?.name || 'Boutique locale'}</p>
          <button className="product-name" type="button" onClick={() => setSelectedProduct(product)}>{product.name}</button>
          <div className="product-card-bottom">
            <strong className="product-price">{money(product.price)}</strong>
            <button className="add-button" type="button" aria-label={`Ajouter ${product.name} au panier`} onClick={() => addToCart(product)}>
              <FontAwesomeIcon icon={faPlus} />
            </button>
          </div>
        </div>
      </article>
    );
  }

  function ProductGrid({ items, compact = false }) {
    if (!items.length) {
      return <div className="empty-state"><FontAwesomeIcon icon={faMagnifyingGlass} /><h3>Aucun produit pour le moment</h3><p>Essayez un autre mot-clé ou explorez une autre catégorie.</p></div>;
    }
    return <div className={compact ? 'product-grid product-grid-compact' : 'product-grid'}>{items.map(product => <ProductCard key={product.id} product={product} compact={compact} />)}</div>;
  }

  function SectionHeading({ eyebrow, title, action = 'Tout voir', onAction }) {
    return (
      <div className="section-heading">
        <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
        {onAction && <button className="text-link" type="button" onClick={onAction}>{action}<FontAwesomeIcon icon={faArrowRight} /></button>}
      </div>
    );
  }

  function CategoryDrawer() {
    return (
      <>
        <button className={`drawer-backdrop${menuOpen ? ' is-open' : ''}`} type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />
        <aside className={`category-drawer${menuOpen ? ' is-open' : ''}`} aria-label="Catégories principales" aria-hidden={!menuOpen}>
          <div className="drawer-heading"><div><p className="eyebrow">Catalogue</p><h2>Toutes les catégories</h2></div><button className="icon-button" type="button" aria-label="Fermer" onClick={() => setMenuOpen(false)}><FontAwesomeIcon icon={faXmark} /></button></div>
          <button className="drawer-all" type="button" onClick={() => navigate('#/')}>Découvrir tout le marché<FontAwesomeIcon icon={faArrowRight} /></button>
          <div className="drawer-list">
            {MENU_CATEGORIES.map(category => (
              <div className={`drawer-category${expandedCategory === category.id ? ' expanded' : ''}`} key={category.id}>
                <button className="drawer-category-button" type="button" aria-expanded={expandedCategory === category.id} onClick={() => setExpandedCategory(expandedCategory === category.id ? '' : category.id)}>
                  <span>{category.label}</span><FontAwesomeIcon icon={faChevronDown} />
                </button>
                {expandedCategory === category.id && <div className="drawer-subcategories">{category.subcategories.map(child => <button key={child} type="button" onClick={() => openCategory(category, child)}>{child}<FontAwesomeIcon icon={faChevronRight} /></button>)}</div>}
              </div>
            ))}
          </div>
          <div className="drawer-help"><FontAwesomeIcon icon={faStore} /><div><strong>Vous vendez ?</strong><span>Créez un compte vendeur</span></div><button type="button" onClick={() => navigate('#/compte')} aria-label="Créer un compte vendeur"><FontAwesomeIcon icon={faArrowRight} /></button></div>
        </aside>
      </>
    );
  }

  function HomePage() {
    const cheapProducts = [...products].sort((a, b) => a.price - b.price).slice(0, 4);
    return (
      <>
        <section className="hero">
          <img className="hero-image" src={unsplash('photo-1441986300917-64674bd600d8', 1800)} alt="" />
          <div className="hero-shade" />
          <div className="hero-content">
            <span className="hero-kicker"><FontAwesomeIcon icon={faLocationDot} /> Le marché local, près de chez vous</span>
            <h1>Le meilleur du marché,<br /><span>à portée de main.</span></h1>
            <p>Explorez les boutiques de votre ville et trouvez tout ce qu’il vous faut au même endroit.</p>
            <form className="hero-search" role="search" onSubmit={submitSearch}>
              <FontAwesomeIcon icon={faMagnifyingGlass} />
              <input aria-label="Rechercher un produit" placeholder="Que recherchez-vous aujourd’hui ?" value={query} onChange={event => setQuery(event.target.value)} />
              <button type="submit">Rechercher</button>
            </form>
            <div className="hero-assurances"><span><FontAwesomeIcon icon={faCheck} /> Boutiques locales</span><span><FontAwesomeIcon icon={faCheck} /> Livraison pratique</span></div>
          </div>
        </section>

        <div className="page-container home-content">
          <section className="service-section">
            <SectionHeading eyebrow="Tout près de vous" title="Explorez les services" />
            <div className="service-grid">{SERVICE_CARDS.map(card => <button type="button" className="service-card" key={card.id} onClick={() => card.id === 'automobile' ? openCategory(MENU_CATEGORIES.find(item => item.id === card.id)) : setNotice(`${card.title} : bientôt disponible`)}>
              <img src={unsplash(card.image, 600)} alt="" loading="lazy" /><span className="service-overlay" /><span className="service-copy"><strong>{card.title}</strong><small>{card.subtitle}</small></span><span className="service-arrow"><FontAwesomeIcon icon={faArrowRight} /></span>
            </button>)}</div>
          </section>

          <section className="category-section">
            <SectionHeading eyebrow="À vous de choisir" title="Parcourez les catégories" />
            <div className="category-pills">{MENU_CATEGORIES.map(category => <button type="button" key={category.id} onClick={() => openCategory(category)}>{category.label}<FontAwesomeIcon icon={faArrowRight} /></button>)}</div>
          </section>

          <section className="product-section">
            <SectionHeading eyebrow="Les favoris du marché" title="Produits les plus vendus" action="Voir le catalogue" onAction={() => navigate('#/catalogue')} />
            <p className="section-note">Une sélection de démonstration parmi les produits appréciés des clients.</p>
            <ProductGrid items={featuredProducts} />
          </section>

          <section className="product-section affordable-section">
            <SectionHeading eyebrow="Bonnes affaires" title="Les produits les moins chers" action="Trier par prix" onAction={() => { setSort('cheap'); navigate('#/catalogue'); }} />
            <ProductGrid items={cheapProducts} />
          </section>

          <section className="seller-banner">
            <div><p className="eyebrow">Vous avez une boutique ?</p><h2>Faites découvrir vos produits à toute la ville.</h2><p>Créez votre espace vendeur et rejoignez le marché local.</p><button className="button button-white" type="button" onClick={() => { setAccountType('vendeur'); navigate('#/compte'); }}>Ouvrir mon espace vendeur<FontAwesomeIcon icon={faArrowRight} /></button></div>
            <img src={unsplash('photo-1556742049-0cfed4f6a45d', 900)} alt="Commerçant préparant une commande" loading="lazy" />
          </section>
        </div>
      </>
    );
  }

  function ListingPage() {
    const title = route.page === 'categorie' ? `${activeCategory?.label || 'Catégorie'}${subcategory && subcategory !== 'Tout voir' ? ` · ${subcategory}` : ''}` : route.page === 'recherche' ? `Résultats pour « ${query} »` : 'Tous les produits';
    return <div className="page-container listing-page">
      <div className="breadcrumbs"><button type="button" onClick={() => navigate('#/')}>Accueil</button><FontAwesomeIcon icon={faChevronRight} /><span>{title}</span></div>
      <div className="listing-heading"><div><p className="eyebrow">Le marché SokoTN</p><h1>{title}</h1><p>{listedProducts.length} produit{listedProducts.length > 1 ? 's' : ''} à découvrir</p></div><label className="sort-control">Trier par<select value={sort} onChange={event => setSort(event.target.value)}><option value="popular">Pertinence</option><option value="cheap">Prix croissant</option><option value="expensive">Prix décroissant</option></select></label></div>
      {route.page === 'categorie' && activeCategory && <div className="subcategory-row">{activeCategory.subcategories.map(child => <button type="button" className={subcategory === child ? 'selected' : ''} key={child} onClick={() => setSubcategory(child)}>{child}</button>)}</div>}
      <ProductGrid items={listedProducts} />
    </div>;
  }

  function SavedPage() {
    const savedProducts = products.filter(product => saved.includes(product.id));
    return <div className="page-container content-page"><p className="eyebrow">Votre sélection</p><h1>Produits enregistrés</h1><p className="page-intro">Retrouvez ici les articles que vous souhaitez garder de côté.</p><ProductGrid items={savedProducts} /></div>;
  }

  function CartPage() {
    const total = cartProducts.reduce((sum, item) => sum + item.product.price * item.qty, 0);
    return <div className="page-container content-page"><p className="eyebrow">Votre commande</p><h1>Mon panier <span className="title-count">{cartCount}</span></h1>
      {!cartProducts.length ? <div className="empty-state"><FontAwesomeIcon icon={faShoppingCart} /><h3>Votre panier est vide</h3><p>Parcourez les produits et ajoutez vos coups de cœur.</p><button className="button button-primary" type="button" onClick={() => navigate('#/')}>Explorer le marché</button></div> :
        <div className="cart-layout"><div className="cart-lines">{cartProducts.map(({ product, qty }) => <article className="cart-line" key={product.id}><img src={unsplash(product.image || categoryImages.services, 300)} alt="" /><div className="cart-line-info"><strong>{product.name}</strong><span>{money(product.price)}</span><div className="quantity-control"><button type="button" aria-label="Retirer une unité" onClick={() => changeQuantity(product.id, -1)}><FontAwesomeIcon icon={faMinus} /></button><span>{qty}</span><button type="button" aria-label="Ajouter une unité" onClick={() => changeQuantity(product.id, 1)}><FontAwesomeIcon icon={faPlus} /></button></div></div><button className="remove-line" type="button" onClick={() => setCart(current => current.filter(item => item.id !== product.id))}>Supprimer</button></article>)}</div>
          <aside className="order-summary"><h2>Récapitulatif</h2><div><span>Sous-total</span><strong>{money(total)}</strong></div><div><span>Livraison</span><span>Calculée à la commande</span></div><div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div><button className="button button-primary" type="button" onClick={() => { if (!profile) navigate('#/compte'); else setNotice('La validation de commande sera activée prochainement.'); }}>{profile ? 'Continuer ma commande' : 'Créer un compte pour commander'}</button><p>Paiement sécurisé à la livraison ou par Mobile Money.</p></aside>
        </div>}
    </div>;
  }

  function AccountPage() {
    if (profile) return <div className="page-container content-page account-page"><p className="eyebrow">Espace personnel</p><h1>Bonjour {profile.name}</h1><div className="profile-card"><div className="profile-avatar"><FontAwesomeIcon icon={profile.type === 'vendeur' ? faStore : faUser} /></div><div><strong>{profile.name}</strong><span>{profile.email}</span><span className="role-pill">{profile.type === 'vendeur' ? 'Compte vendeur' : 'Compte client'}</span></div><button className="button button-outline" type="button" onClick={() => { setProfile(null); setNotice('Vous êtes déconnecté.'); }}>Se déconnecter</button></div>
      {profile.type === 'vendeur' ? <section className="seller-dashboard"><div className="section-heading"><div><p className="eyebrow">Espace vendeur</p><h2>Ma boutique</h2></div></div><p className="page-intro">Ajoutez vos articles au catalogue local. Votre compte et vos produits de démonstration restent enregistrés sur cet appareil.</p><form className="seller-product-form" onSubmit={submitProduct}><h3>Publier un produit</h3><label>Nom du produit<input name="name" required placeholder="Ex. Huile de palme (5 L)" /></label><div className="form-row"><label>Catégorie<select name="cat"><option value="food">Alimentation</option><option value="clothes">Vêtements</option><option value="phones">Électronique</option><option value="home">Électroménager</option><option value="automobile">Automobile</option><option value="beauty">Beauté</option></select></label><label>Prix (FC)<input name="price" type="number" min="1" required placeholder="Ex. 25000" /></label><label>Stock<input name="stock" type="number" min="1" defaultValue="1" /></label></div><label>Description<textarea name="description" rows="3" placeholder="Présentez votre produit…" /></label><button className="button button-primary" type="submit">Publier dans le catalogue</button></form></section> : <div className="seller-invite"><FontAwesomeIcon icon={faStore} /><div><strong>Vous vendez aussi ?</strong><p>Créez un espace vendeur pour présenter vos produits sur SokoTN.</p></div><button className="button button-outline" type="button" onClick={() => setProfile(current => ({ ...current, type: 'vendeur' }))}>Activer mon espace vendeur</button></div>}
      <p className="demo-disclaimer">Compte de démonstration : le profil est conservé sur cet appareil. Une authentification sécurisée nécessite un serveur dédié avant la mise en production.</p></div>;
    return <div className="page-container content-page account-page"><div className="account-card"><div className="account-intro"><span className="account-icon"><FontAwesomeIcon icon={faUserPlus} /></span><p className="eyebrow">Rejoignez SokoTN</p><h1>{accountMode === 'register' ? 'Créez votre compte' : 'Heureux de vous revoir'}</h1><p>Accédez à vos commandes, enregistrez vos favoris ou ouvrez votre boutique.</p><img src={unsplash('photo-1556742049-0cfed4f6a45d', 900)} alt="" /></div>
        <div className="account-form-wrap"><div className="account-tabs"><button type="button" className={accountMode === 'register' ? 'active' : ''} onClick={() => setAccountMode('register')}>Créer un compte</button><button type="button" className={accountMode === 'login' ? 'active' : ''} onClick={() => setAccountMode('login')}>Se connecter</button></div>
          <div className="role-selector" aria-label="Type de compte"><button type="button" className={accountType === 'client' ? 'active' : ''} onClick={() => setAccountType('client')}><FontAwesomeIcon icon={faUser} /> Client</button><button type="button" className={accountType === 'vendeur' ? 'active' : ''} onClick={() => setAccountType('vendeur')}><FontAwesomeIcon icon={faStore} /> Vendeur</button></div>
          <form className="account-form" onSubmit={submitAccount}>{accountMode === 'register' && <label>Nom complet<input name="name" autoComplete="name" required placeholder="Votre nom" /></label>}<label>Adresse e-mail<input name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" /></label><label>Mot de passe<input name="password" type="password" autoComplete={accountMode === 'register' ? 'new-password' : 'current-password'} minLength="8" required placeholder="8 caractères minimum" /></label><button className="button button-primary" type="submit">{accountMode === 'register' ? `Créer mon compte ${accountType}` : 'Se connecter'}<FontAwesomeIcon icon={faArrowRight} /></button></form>
          <p className="demo-disclaimer">Prototype : les mots de passe ne sont pas transmis ni enregistrés. La connexion réelle nécessitera un service d’authentification sécurisé.</p>
        </div></div></div>;
  }

  function NotificationsPage() {
    return <div className="page-container content-page"><p className="eyebrow">Restez informé</p><h1>Notifications</h1><div className="notification-card"><span><FontAwesomeIcon icon={faBell} /></span><div><strong>Bienvenue sur SokoTN</strong><p>Les nouveautés du marché et vos mises à jour apparaîtront ici.</p></div><time>Maintenant</time></div></div>;
  }

  function SelectedProductDialog() {
    if (!selectedProduct) return null;
    const shop = SHOPS.find(item => item.id === selectedProduct.shopId);
    return <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedProduct(null); }}><section className="product-dialog" role="dialog" aria-modal="true" aria-label={selectedProduct.name}><button className="icon-button dialog-close" type="button" aria-label="Fermer" onClick={() => setSelectedProduct(null)}><FontAwesomeIcon icon={faXmark} /></button><img src={unsplash(selectedProduct.image || categoryImages.services, 1100)} alt={selectedProduct.name} /><div className="dialog-content"><p className="eyebrow">{selectedProduct.shopName || shop?.name || 'Boutique locale'}</p><h2>{selectedProduct.name}</h2><strong className="dialog-price">{money(selectedProduct.price)}</strong><p>{selectedProduct.desc || 'Un produit proposé par les boutiques du marché local.'}</p><div className="dialog-actions"><button className="button button-primary" type="button" onClick={() => { addToCart(selectedProduct); setSelectedProduct(null); }}>Ajouter au panier</button><button className="button button-outline" type="button" onClick={() => toggleSaved(selectedProduct)}><FontAwesomeIcon icon={faBookmark} /> Enregistrer</button></div></div></section></div>;
  }

  function MainContent() {
    if (route.page === 'accueil' || !route.page) return <HomePage />;
    if (route.page === 'panier') return <CartPage />;
    if (route.page === 'compte') return <AccountPage />;
    if (route.page === 'enregistres') return <SavedPage />;
    if (route.page === 'notifications') return <NotificationsPage />;
    if (['categorie', 'catalogue', 'recherche'].includes(route.page)) return <ListingPage />;
    return <HomePage />;
  }

  return <>
    <a className="skip-link" href="#main-content">Aller au contenu</a>
    <header className="app-header">
      <div className="header-main page-container">
        <div className="header-brand-group"><button className="menu-trigger" type="button" aria-label="Ouvrir le menu des catégories" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><FontAwesomeIcon icon={faBars} /></button><a className="brand" href="#/" aria-label="SokoTN, accueil"><span className="brand-mark">S</span><span>Soko<strong>TN</strong><small>LE MARCHÉ LOCAL</small></span></a></div>
        <form className="header-search" role="search" onSubmit={submitSearch}><FontAwesomeIcon icon={faMagnifyingGlass} /><input aria-label="Rechercher" placeholder="Rechercher un produit, une boutique…" value={query} onChange={event => setQuery(event.target.value)} /><button type="submit" aria-label="Lancer la recherche"><FontAwesomeIcon icon={faArrowRight} /></button></form>
        <a className="header-location" href="#/compte"><FontAwesomeIcon icon={faLocationDot} /><span>Livrer à<small>Lubumbashi</small></span></a>
        <button className="header-account" type="button" onClick={() => navigate('#/compte')}><FontAwesomeIcon icon={faUser} /><span>{profile ? profile.name.split(' ')[0] : 'Mon compte'}</span></button>
      </div>
      <nav className="desktop-nav page-container" aria-label="Navigation principale">{navItems.map(item => <a key={item.id} className={route.page === (item.id === 'accueil' ? 'accueil' : item.id) ? 'active' : ''} href={item.href}><FontAwesomeIcon icon={item.icon} /><span>{item.label}</span>{item.id === 'panier' && cartCount > 0 && <b className="nav-count">{cartCount}</b>}{item.id === 'compte' && profile && <small>{profile.type === 'vendeur' ? 'Vendeur' : 'Client'}</small>}</a>)}</nav>
    </header>

    <CategoryDrawer />
    <main id="main-content"><MainContent /></main>
    <footer className="site-footer"><div className="page-container footer-inner"><a className="brand footer-brand" href="#/"><span className="brand-mark">S</span><span>Soko<strong>TN</strong><small>LE MARCHÉ LOCAL</small></span></a><p>Achetez local. Découvrez les boutiques près de chez vous.</p><span>© 2026 SokoTN</span></div></footer>
    <nav className="mobile-nav" aria-label="Navigation mobile">{navItems.map(item => <a key={item.id} className={route.page === (item.id === 'accueil' ? 'accueil' : item.id) ? 'active' : ''} href={item.href}><span className="mobile-nav-icon"><FontAwesomeIcon icon={item.icon} />{item.id === 'panier' && cartCount > 0 && <b className="nav-count">{cartCount}</b>}</span><small>{item.label}</small></a>)}</nav>
    <SelectedProductDialog />
    {notice && <div className="toast-message" role="status">{notice}</div>}
  </>;
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Élément racine React introuvable.');
createRoot(rootElement).render(<App />);
