import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import KycUploads from './components/auth/KycUploads.jsx';
import SellerDashboard from './components/seller/SellerDashboard.jsx';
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
  faCircleCheck,
  faCreditCard,
  faCommentDots,
  faHeart,
  faEnvelope,
  faEllipsisVertical,
  faHouse,
  faLocationDot,
  faMagnifyingGlass,
  faMinus,
  faPlus,
  faPhone,
  faPause,
  faPlay,
  faRobot,
  faPaperPlane,
  faShirt,
  faShoppingBag,
  faShoppingCart,
  faStore,
  faTag,
  faTruckFast,
  faUser,
  faUserPlus,
  faWandMagicSparkles,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES, CONFIG, OPERATORS, PRODUCTS, QUARTIERS, SHOPS } from '../data.js';
import logo from '../LOGO1 SOKO SN.jpg.jpeg';
import splashLogo from '../LOGO2 SOKO SN.png';
import '../styles.css';

const STORAGE = {
  cart: 'sokotn_cart',
  saved: 'sokotn_saved',
  profile: 'sokotn_profile',
  customProducts: 'sokotn_custom_products',
  checkout: 'sokotn_checkout',
  certification: 'sokotn_certification',
  stories: 'sokotn_stories',
  conversations: 'sokotn_conversations',
  messageLabels: 'sokotn_message_labels',
  messageCategories: 'sokotn_message_categories',
  deletedConversations: 'sokotn_deleted_conversations',
  currency: 'sokotn_currency'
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

const categoryGalleries = {
  phones: ['photo-1511707171634-5f897ff02aa9', 'photo-1598327105666-5b89351aff97', 'photo-1512499617640-c74ae3a79d37'],
  computers: ['photo-1496181133206-80ce9b88a853', 'photo-1517336714731-489689fd1ca8', 'photo-1588872657578-7efd1f1555ed'],
  clothes: ['photo-1483985988355-763728e1935b', 'photo-1490481651871-ab68de25d43d', 'photo-1485968579580-b6d095142e6e'],
  accessories: ['photo-1505740420928-5e560c06d30e', 'photo-1572569511254-d8f925fe2cbb', 'photo-1606220945770-b5b6c2c55bf1'],
  food: ['photo-1542838132-92c53300491e', 'photo-1547592180-85f173990554', 'photo-1540189549336-e6e99c3679fe'],
  hardware: ['photo-1581147036324-c1c89c2c8a83', 'photo-1504148455328-c376907d081c', 'photo-1581783898377-1c85bf937427']
};

const unsplash = (id, width = 900) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=82`;
const imageSource = (source, width = 900) => /^(https?:\/\/|data:|blob:)/i.test(source || '') ? source : unsplash(source, width);

const MENU_CATEGORIES = [
  { id: 'food', label: 'Alimentation', products: ['food'], subcategories: ['Tout voir', 'Huile de palme', 'Boulangerie', 'Fruits et légumes', 'Riz et céréales'] },
  { id: 'automobile', label: 'Automobile', products: ['automobile'], subcategories: ['Tout voir', 'Voitures', 'Vélos', 'Motos', 'Camions', 'Pièces et accessoires', 'Pneus'] },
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
  { id: 'demo-car', name: 'Citadine compacte', cat: 'automobile', price: 18500000, stock: 2, shopId: 's5', shopName: 'Auto Goma', image: 'photo-1492144534655-ae79c964c9d7', desc: 'Véhicule contrôlé, prêt à prendre la route. Contactez le vendeur pour les détails.' },
  { id: 'demo-bike', name: 'Vélo urbain polyvalent', cat: 'automobile', price: 280000, stock: 8, shopId: 's5', shopName: 'Auto Goma', image: 'photo-1485965120184-e220f721d03e', desc: 'Vélo robuste pour vos déplacements quotidiens en ville.' },
  { id: 'demo-beauty', name: 'Coffret de soins visage', cat: 'beauty', price: 42000, stock: 16, shopId: 's7', shopName: 'Beauté du Kivu', image: 'photo-1596462502278-27bfdc403348', desc: 'Une sélection de soins pour votre routine beauté quotidienne.' },
  { id: 'demo-health', name: 'Trousse de premiers soins', cat: 'health', price: 35000, stock: 24, shopId: 's7', shopName: 'Pharmacie du Centre', image: 'photo-1603398938378-e54eab446dde', desc: 'Trousse pratique pour les petits soins à la maison et en déplacement.' },
  { id: 'demo-fan', name: 'Ventilateur sur pied', cat: 'home', price: 125000, stock: 11, shopId: 's5', shopName: 'Maison & Confort', image: 'photo-1631545806609-4b6c09e9c2c5', desc: 'Ventilateur réglable, plusieurs vitesses et hauteur ajustable.' },
  { id: 'demo-watch', name: 'Montre classique', cat: 'clothes', price: 68000, stock: 9, shopId: 's3', shopName: 'Mode Kivu', image: 'photo-1524805444758-089113d48a6d', desc: 'Montre élégante à porter au quotidien ou pour une occasion spéciale.' },
  { id: 'demo-jewelry', name: 'Collier élégant', cat: 'clothes', price: 29000, stock: 21, shopId: 's3', shopName: 'Mode Kivu', image: 'photo-1611652022419-a9419f74343d', desc: 'Un collier raffiné pour compléter votre tenue.' }
];

const navItems = [
  { id: 'accueil', label: 'Accueil', href: '#/', icon: faHouse },
  { id: 'enregistres', label: 'Favoris', href: '#/enregistres', icon: faHeart },
  { id: 'panier', label: 'Panier', href: '#/panier', icon: faShoppingCart },
  { id: 'messages', label: 'Messages', href: '#/messages', icon: faCommentDots },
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
  return `${new Intl.NumberFormat(CONFIG.locale).format(value)} ${CONFIG.currency}`;
}

const USD_RATE = 2400;
const USD_RATE_DATE = 'Taux fixe SokoTN';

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
  const [orders, setOrders] = useState(() => readStorage('sokotn_orders', []));
  const [saved, setSaved] = useState(() => readStorage(STORAGE.saved, []));
  const [profile, setProfile] = useState(() => readStorage(STORAGE.profile, null));
  const [customProducts, setCustomProducts] = useState(() => readStorage(STORAGE.customProducts, []));
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [accountMode, setAccountMode] = useState('register');
  const [accountType, setAccountType] = useState('client');
  const [notice, setNotice] = useState('');
  const [checkout, setCheckout] = useState(() => readStorage(STORAGE.checkout, { address: '', landmark: '', quartier: '', name: '', phone: '', operator: 'airtel', paymentStage: 'form' }));
  const [certification, setCertification] = useState(() => readStorage(STORAGE.certification, 'none'));
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuery, setAssistantQuery] = useState('');
  const [assistantReply, setAssistantReply] = useState('Bonjour, décrivez ce que vous cherchez et votre budget. Je peux comparer les produits et leurs délais de livraison.');
  const [assistantResults, setAssistantResults] = useState([]);
  const [sellerChat, setSellerChat] = useState(false);
  const [sellerQuestion, setSellerQuestion] = useState('');
  const [sellerReply, setSellerReply] = useState('Bonjour, je suis l’assistant de la boutique. Posez une question sur le prix, le stock ou la livraison.');
  const [splashPhase, setSplashPhase] = useState('visible');
  const [slideIndex, setSlideIndex] = useState(0);
  const [storyViewer, setStoryViewer] = useState(null);
  const [stories, setStories] = useState(() => readStorage(STORAGE.stories, []).map(story => ({ ...story, createdAt: story.createdAt || Date.now() })).filter(story => Date.now() - story.createdAt < 24 * 60 * 60 * 1000));
  const [seenStories, setSeenStories] = useState(() => readStorage('sokotn_seen_stories', []));
  const [displayCurrency, setDisplayCurrency] = useState(() => readStorage(STORAGE.currency, 'FC'));
  const [messageSearch, setMessageSearch] = useState('');
  const [activeConversation, setActiveConversation] = useState(() => getRoute().page === 'messages' ? getRoute().id : '');
  const [conversationMessages, setConversationMessages] = useState(() => readStorage(STORAGE.conversations, {}));
  const [messageLabels, setMessageLabels] = useState(() => readStorage(STORAGE.messageLabels, {}));
  const [messageCategories, setMessageCategories] = useState(() => {
    const stored = readStorage(STORAGE.messageCategories, []);
    const categories = (Array.isArray(stored) ? stored : []).map((category, index) => typeof category === 'string'
      ? { id: `category-${index}`, name: category, shopIds: [] }
      : { ...category, id: category.id || `category-${index}`, name: category.name || 'Catégorie', shopIds: Array.isArray(category.shopIds) ? category.shopIds : [] });
    const legacyLabels = readStorage(STORAGE.messageLabels, {});
    Object.entries(legacyLabels || {}).forEach(([shopId, name], index) => {
      if (!name || name === 'Commandes') return;
      let category = categories.find(item => item.name === name);
      if (!category) { category = { id: `legacy-${index}-${Date.now()}`, name, shopIds: [] }; categories.push(category); }
      if (!category.shopIds.includes(shopId)) category.shopIds.push(shopId);
    });
    return categories;
  });
  const [deletedConversations, setDeletedConversations] = useState(() => readStorage(STORAGE.deletedConversations, []));
  const [selectedConversations, setSelectedConversations] = useState([]);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [categoryComposer, setCategoryComposer] = useState(false);
  const [categoryNameDraft, setCategoryNameDraft] = useState('');
  const [categoryShopDraft, setCategoryShopDraft] = useState([]);
  const [messageDraft, setMessageDraft] = useState('');
  const [messageFilter, setMessageFilter] = useState('all');
  const [profileEditing, setProfileEditing] = useState(false);
  const [storyQueue, setStoryQueue] = useState([]);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [cashOnDelivery, setCashOnDelivery] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [purchaseQuantity, setPurchaseQuantity] = useState(1);
  const [selectedVariants, setSelectedVariants] = useState({});
  const [storyPlaying, setStoryPlaying] = useState(true);
  const [storyReply, setStoryReply] = useState('');
  const storyHoldTimer = useRef(null);
  const storyLongPress = useRef(false);

  useEffect(() => {
    const closeTimer = window.setTimeout(() => setSplashPhase('closing'), 1450);
    const removeTimer = window.setTimeout(() => setSplashPhase('hidden'), 1900);
    return () => { window.clearTimeout(closeTimer); window.clearTimeout(removeTimer); };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const nextRoute = getRoute();
      setRoute(nextRoute);
      if (nextRoute.page === 'messages') setActiveConversation(nextRoute.id);
      setMenuOpen(false);
      setSelectedProduct(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  useEffect(() => {
    const titles = {
      accueil: 'Le marché local',
      catalogue: 'Catalogue',
      categorie: 'Catégories',
      recherche: 'Recherche',
      panier: 'Mon panier',
      compte: 'Mon compte',
      messages: 'Messagerie',
      boutique: 'Boutique',
      enregistres: 'Favoris',
      notifications: 'Notifications'
    };
    document.title = `${profile?.type === 'vendeur' && route.page === 'compte' ? 'Espace vendeur' : selectedProduct?.name || titles[route.page] || 'Le marché local'} — SokoTN`;
  }, [profile?.type, route.page, selectedProduct?.name]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => { localStorage.setItem(STORAGE.cart, JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem('sokotn_orders', JSON.stringify(orders)); }, [orders]);
  useEffect(() => { localStorage.setItem(STORAGE.saved, JSON.stringify(saved)); }, [saved]);
  useEffect(() => { localStorage.setItem(STORAGE.customProducts, JSON.stringify(customProducts)); }, [customProducts]);
  useEffect(() => { localStorage.setItem(STORAGE.checkout, JSON.stringify(checkout)); }, [checkout]);
  useEffect(() => { localStorage.setItem(STORAGE.certification, certification); }, [certification]);
  useEffect(() => { localStorage.setItem(STORAGE.stories, JSON.stringify(stories)); }, [stories]);
  useEffect(() => { localStorage.setItem('sokotn_seen_stories', JSON.stringify(seenStories)); }, [seenStories]);
  useEffect(() => {
    const pruneExpiredStories = () => setStories(current => current.filter(story => Date.now() - (story.createdAt || 0) < 24 * 60 * 60 * 1000));
    const timer = window.setInterval(pruneExpiredStories, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { localStorage.setItem(STORAGE.currency, JSON.stringify(displayCurrency)); }, [displayCurrency]);
  useEffect(() => { localStorage.setItem(STORAGE.conversations, JSON.stringify(conversationMessages)); }, [conversationMessages]);
  useEffect(() => { localStorage.setItem(STORAGE.messageLabels, JSON.stringify(messageLabels)); }, [messageLabels]);
  useEffect(() => { localStorage.setItem(STORAGE.messageCategories, JSON.stringify(messageCategories)); }, [messageCategories]);
  useEffect(() => { localStorage.setItem(STORAGE.deletedConversations, JSON.stringify(deletedConversations)); }, [deletedConversations]);
  useEffect(() => {
    const timer = window.setInterval(() => setSlideIndex(index => (index + 1) % 3), 5200);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!storyViewer) return undefined;
    if (!storyPlaying) return undefined;
    const timer = window.setTimeout(() => moveStory(1), 5000);
    return () => window.clearTimeout(timer);
  }, [storyViewer, storyPlaying, activeStoryIndex, storyQueue.length]);
  useEffect(() => {
    if (profile) localStorage.setItem(STORAGE.profile, JSON.stringify(profile));
    else localStorage.removeItem(STORAGE.profile);
  }, [profile]);

  const products = useMemo(() => [
    ...customProducts.filter(product => !['paused', 'draft'].includes(product.status) && (product.shopId !== 'mine' || (profile?.type === 'vendeur' && profile.kycStatus === 'verified'))),
    ...SAMPLE_PRODUCTS.map((product, index) => ({ ...product, delivery: product.delivery || (index % 2 ? { sameDay: false, min: 1, max: 2 } : { sameDay: true }) })),
    ...PRODUCTS.map(product => ({ ...product, image: categoryImages[product.cat] }))
  ], [customProducts, profile?.type, profile?.kycStatus]);
  const priceLabel = value => displayCurrency === 'USD'
    ? `$${(Number(value || 0) / USD_RATE).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : money(value);
  const productImages = product => [...new Set([product.image || categoryImages[product.cat] || categoryImages.services, ...(product.images || categoryGalleries[product.cat] || categoryGalleries.accessories)])];
  const storyList = [...stories.filter(story => Date.now() - (story.createdAt || 0) < 24 * 60 * 60 * 1000 && (story.shopId !== 'mine' || (profile?.type === 'vendeur' && profile.kycStatus === 'verified'))).map(story => ({ ...story, certified: story.shopId === 'mine' ? profile?.kycStatus === 'verified' : Boolean(SHOPS.find(shop => shop.id === story.shopId)?.certified) })), ...SHOPS.slice(0, 5).map((shop, index) => {
    const item = products.find(product => product.shopId === shop.id) || products[index];
    const sellerPhotos = ['photo-1535713875002-d1d0cf37705e', 'photo-1544005313-94ddf0286df2', 'photo-1500648767791-00dcc994a43e', 'photo-1534528741775-53994a69daeb', 'photo-1506794778202-cad84cf45f1d'];
    return { id: `sample-${shop.id}`, shopId: shop.id, shopName: shop.name, profilePhoto: sellerPhotos[index], image: item?.image || categoryImages.services, text: item?.name || 'Nouveautés du jour', certified: shop.certified };
  })];

  const cartCount = cart.reduce((total, item) => total + item.qty, 0);
  const activeCategory = MENU_CATEGORIES.find(category => category.id === route.id);
  const listedProducts = useMemo(() => {
    let result = [...products];
    if (route.page === 'categorie' && activeCategory) {
      result = result.filter(product => activeCategory.products.includes(product.cat));
      if (subcategory && subcategory !== 'Tout voir') {
        const words = subcategory.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const matches = result.filter(product => {
          const name = `${product.name} ${product.desc || ''}`.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const patterns = {
            'fruits et legumes': /tomate|fruit|legume|haricot/,
            'riz et cereales': /riz|farine|cereale|sucre/,
            'huile de palme': /huile/,
            boulangerie: /gateau|mandazi|pain|boulanger/,
            voitures: /voiture|citadine|auto/,
            velos: /velo/,
            telephones: /telephone|galaxy|iphone|tecno|infinix|redmi|itel/,
            ordinateurs: /ordinateur|laptop|lenovo|dell|hp /,
            ecouteurs: /ecouteur/,
            accessoires: /chargeur|batterie|souris|coque|sac/,
            materiaux: /peinture|materiau/,
            peinture: /peinture/,
            quincaillerie: /marteau|perceuse|outil|cadenas|rallonge/
          };
          return (patterns[words] || new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')).test(name);
        });
        result = matches;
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

  function openStore(shopId) {
    navigate(`#/boutique/${encodeURIComponent(shopId)}`);
  }

  function openStoriesFor(story) {
    const queue = storyList.filter(item => item.shopId === story.shopId);
    setStoryQueue(queue.length ? queue : [story]);
    setActiveStoryIndex(Math.max(0, queue.findIndex(item => item.id === story.id)));
    setStoryViewer(story);
    setSeenStories(current => current.includes(story.id) ? current : [...current, story.id]);
    if (story.shopId === 'mine') setStories(current => current.map(item => item.id === story.id ? { ...item, views: (item.views || 0) + 1 } : item));
    setStoryPlaying(true);
  }

  function moveStory(direction = 1) {
    const nextIndex = activeStoryIndex + direction;
    if (nextIndex < 0) { setActiveStoryIndex(0); return; }
    if (nextIndex >= storyQueue.length) { setStoryViewer(null); setStoryPlaying(false); return; }
    setActiveStoryIndex(nextIndex);
    setStoryViewer(storyQueue[nextIndex]);
    setSeenStories(current => current.includes(storyQueue[nextIndex].id) ? current : [...current, storyQueue[nextIndex].id]);
    if (storyQueue[nextIndex].shopId === 'mine') setStories(current => current.map(item => item.id === storyQueue[nextIndex].id ? { ...item, views: (item.views || 0) + 1 } : item));
    setStoryPlaying(true);
  }

  function openStoryContext(story) {
    if (!story) return;
    const currentStory = storyList.find(item => item.id === story.id);
    if (currentStory) { openStoriesFor(currentStory); return; }
    setStoryQueue([story]);
    setActiveStoryIndex(0);
    setStoryViewer(story);
    setStoryPlaying(true);
  }

  function handleStoryPointerDown() {
    storyLongPress.current = false;
    window.clearTimeout(storyHoldTimer.current);
    setStoryPlaying(false);
    storyHoldTimer.current = window.setTimeout(() => { storyLongPress.current = true; }, 350);
  }

  function handleStoryPointerUp() {
    window.clearTimeout(storyHoldTimer.current);
    setStoryPlaying(true);
  }

  function handleStoryZoneClick(direction) {
    if (storyLongPress.current) {
      storyLongPress.current = false;
      return;
    }
    moveStory(direction);
  }

  function sendStoryReply(event) {
    event.preventDefault();
    const text = storyReply.trim();
    if (!text || !storyViewer?.shopId) return;
    const shopId = storyViewer.shopId;
    const storyContext = {
      id: storyViewer.id,
      shopId,
      shopName: storyViewer.shopName,
      profilePhoto: storyViewer.profilePhoto,
      image: storyViewer.image || categoryImages.services,
      video: storyViewer.video || '',
      text: storyViewer.text || '',
      productId: storyViewer.productId || '',
      createdAt: storyViewer.createdAt || Date.now(),
      certified: Boolean(storyViewer.certified)
    };
    setConversationMessages(current => ({
      ...current,
      [shopId]: {
        ...(current[shopId] || {}),
        unread: (current[shopId]?.unread || 0) + 1,
        items: [...(current[shopId]?.items || []), { role: 'client', text, at: new Date().toISOString(), storyId: storyContext.id, storyContext }]
      }
    }));
    setStoryReply('');
    setNotice('Message envoyé à la boutique.');
  }

  function readStoryPhoto(file) {
    if (!file || !file.size) return Promise.resolve('');
    if (!file.type.startsWith('image/')) return Promise.reject(new Error('Choisissez une image.'));
    if (file.size > 8 * 1024 * 1024) return Promise.reject(new Error('La photo doit faire moins de 8 Mo.'));
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Impossible de lire cette photo.'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('Cette image ne peut pas être affichée.'));
        image.onload = () => {
          const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function subcategoryCount(category, child) {
    const categoryProducts = products.filter(product => category.products.includes(product.cat));
    if (child === 'Tout voir') return categoryProducts.length;
    const termMap = {
      'Fruits et légumes': /tomate|fruit|legume|haricot/i,
      'Riz et céréales': /riz|farine|cereale|sucre/i,
      'Huile de palme': /huile/i,
      'Boulangerie': /gateau|mandazi|pain|boulanger/i,
      'Voitures': /voiture|citadine|auto/i,
      'Vélos': /velo/i,
      'Téléphones': /telephone|galaxy|iphone|tecno|infinix|redmi|itel/i,
      'Ordinateurs': /ordinateur|laptop|lenovo|dell|hp /i,
      'Écouteurs': /ecouteur/i,
      'Accessoires': /chargeur|batterie|souris|coque|sac/i,
      'Matériaux': /peinture|materiau/i,
      'Peinture': /peinture/i,
      'Quincaillerie': /marteau|perceuse|outil|cadenas|rallonge/i
    };
    const expression = termMap[child] || new RegExp(child.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    return categoryProducts.filter(product => expression.test(`${product.name} ${product.desc || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '') || product.cat === child.toLowerCase())).length;
  }

  function openProduct(product) {
    setSelectedImageIndex(0);
    setPurchaseQuantity(1);
    setSelectedVariants({});
    setSelectedProduct(product);
  }

  function openConversation(shopId) {
    setActiveConversation(shopId);
    setDeletedConversations(current => current.filter(id => id !== shopId));
    setConversationMessages(current => ({ ...current, [shopId]: { ...(current[shopId] || {}), unread: 0 } }));
    navigate(`#/messages/${shopId}`);
  }

  function sendConversationMessage(event) {
    event.preventDefault();
    const text = messageDraft.trim();
    if (!text || !activeConversation) return;
    const shop = activeConversation === 'mine' ? { name: profile?.shopName || 'Ma boutique', aiEnabled: profile?.shopAI?.enabled } : SHOPS.find(item => item.id === activeConversation);
    setConversationMessages(current => ({ ...current, [activeConversation]: { ...(current[activeConversation] || {}), unread: 0, items: [...(current[activeConversation]?.items || []), { role: 'client', text, at: new Date().toISOString() }] } }));
    setMessageDraft('');
    if (shop && (activeConversation !== 'mine' || shop.aiEnabled)) window.setTimeout(() => {
      const lower = text.toLocaleLowerCase('fr');
      const item = products.find(product => product.shopId === activeConversation);
      const answer = /livraison|delai|livrer/.test(lower) ? (item?.delivery?.sameDay ? `La livraison est possible le jour même avant ${CONFIG.sameDayCutoff}.` : `Le délai annoncé est de ${item?.delivery?.min || 1} à ${item?.delivery?.max || 1} jours.`) : /prix|combien/.test(lower) && item ? `Le prix de ${item.name} est ${money(item.price)}.` : /confidentialite|donnees/.test(lower) ? (profile?.shopAI?.policy || 'Vos informations servent uniquement à traiter la commande et la livraison.') : item ? `${item.name} : ${item.desc} ${item.delivery?.sameDay ? 'Livraison le jour même.' : `Délai estimé : ${item.delivery?.min || 1} à ${item.delivery?.max || 1} jours.`}` : (profile?.shopAI?.instructions || `Bonjour, ${shop?.name || 'la boutique'} vous répondra dès que possible.`);
      setConversationMessages(current => ({ ...current, [activeConversation]: { ...(current[activeConversation] || {}), unread: 0, items: [...(current[activeConversation]?.items || []), { role: 'seller', text: answer, at: new Date().toISOString(), ai: true }] } }));
    }, 700);
  }

  function addToCart(product, quantity = 1, variants = {}) {
    if (Number(product.stock) < 1) {
      setNotice('Ce produit est actuellement en rupture de stock.');
      return;
    }
    setCart(current => {
      const variantKey = JSON.stringify(variants);
      const found = current.find(item => item.id === product.id && JSON.stringify(item.variants || {}) === variantKey);
      if (found && found.qty + quantity > Number(product.stock)) {
        setNotice('La quantité maximale disponible est déjà dans votre panier.');
        return current;
      }
      if (found) return current.map(item => item.id === product.id && JSON.stringify(item.variants || {}) === variantKey ? { ...item, qty: item.qty + quantity } : item);
      return [...current, { id: product.id, qty: quantity, variants }];
    });
    setNotice('Produit ajouté au panier');
  }

  function placeDemoOrder(paymentMethod) {
    const groups = Object.values(cartProducts.reduce((shops, item) => {
      const shopId = item.product.shopId || 'local';
      shops[shopId] ||= { shopId, items: [] };
      shops[shopId].items.push(item);
      return shops;
    }, {}));
    const newOrders = groups.map(({ shopId, items }) => {
      const subtotal = items.reduce((sum, item) => sum + item.product.price * item.qty, 0);
      const hasStandardDelivery = items.some(item => !item.product.delivery?.sameDay);
      const deliveryFee = hasStandardDelivery ? CONFIG.deliveryFees.standard : CONFIG.deliveryFees.sameDay;
      const shop = SHOPS.find(item => item.id === shopId);
      return {
        id: `order-${Date.now()}-${shopId}`,
        shopId,
        shopName: shop?.name || (shopId === 'mine' ? profile?.shopName : 'Boutique locale') || 'Boutique locale',
        customerName: checkout.name || profile?.name || 'Client',
        items: items.map(({ product, qty, variants }) => ({ productId: product.id, name: product.name, qty, unitPrice: product.price, variants })),
        subtotal,
        deliveryFee,
        total: subtotal + deliveryFee,
        paymentMethod,
        status: paymentMethod === 'Cash à la livraison' ? 'Confirmée' : 'En attente',
        createdAt: new Date().toISOString()
      };
    });
    setOrders(current => [...newOrders, ...current]);
    setCart([]);
    setCheckout(current => ({ ...current, paymentStage: paymentMethod === 'Cash à la livraison' ? 'cash-confirmed' : 'pending' }));
    setNotice('Commande de démonstration enregistrée.');
  }

  function updateOrderStatus(orderId, status) {
    setOrders(current => current.map(order => order.id === orderId ? { ...order, status } : order));
  }

  function toggleSaved(product) {
    const exists = saved.includes(product.id);
    setSaved(current => exists ? current.filter(id => id !== product.id) : [...current, product.id]);
    setNotice(exists ? 'Produit retiré des enregistrés' : 'Produit enregistré');
  }

  function changeQuantity(productId, delta, variants = {}) {
    const product = products.find(item => item.id === productId);
    const variantKey = JSON.stringify(variants);
    setCart(current => current
      .map(item => item.id === productId && JSON.stringify(item.variants || {}) === variantKey ? { ...item, qty: Math.min(Number(product?.stock) || item.qty, item.qty + delta) } : item)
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
      type: accountType,
      shopName: String(form.get('shopName') || '').trim(),
      shopPhone: String(form.get('shopPhone') || '').trim(),
      shopMoney: String(form.get('shopMoney') || '').trim(),
      shopLocation: String(form.get('shopLocation') || '').trim(),
      shopAddress: String(form.get('shopAddress') || '').trim(),
      shopCategory: String(form.get('shopCategory') || '').trim(),
      shopDescription: String(form.get('shopDescription') || '').trim(),
      shopBusinessId: String(form.get('shopBusinessId') || '').trim(),
      phone: String(form.get('phone') || '').trim(),
      homeAddress: String(form.get('homeAddress') || '').trim(),
      shopServices: String(form.get('shopServices') || '').trim(),
      sellerStatus: accountType === 'vendeur' ? 'review' : undefined,
      kycStatus: accountType === 'vendeur' ? 'pending' : undefined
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
      shopName: profile?.shopName || profile?.name || 'Ma boutique',
      desc: String(form.get('description') || ''),
      image: categoryImages[String(form.get('cat'))] || categoryImages.services,
      images: String(form.get('images') || '').split(',').map(image => image.trim()).filter(Boolean),
      delivery: form.get('delivery') === 'same' ? { sameDay: true } : { sameDay: false, min: Number(form.get('min')) || 1, max: Number(form.get('max')) || Number(form.get('min')) || 1 }
    }, ...current]);
    event.currentTarget.reset();
    setNotice('Votre produit est publié dans le catalogue.');
  }

  function submitAssistant(event) {
    event.preventDefault();
    const text = assistantQuery.trim().toLocaleLowerCase('fr');
    const normalizedText = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const budget = Number(text.match(/\d[\d\s]*/)?.[0]?.replace(/\s/g, ''));
    const foundCategory = CATEGORIES.find(category => category.keywords.some(word => normalizedText.includes(word.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))));
    const matches = products.filter(product => (!foundCategory || product.cat === foundCategory.id) && (!budget || product.price <= budget)).sort((a, b) => a.price - b.price).slice(0, 3);
    setAssistantResults(matches);
    setAssistantReply(matches.length ? `Voici ${matches.length} suggestion${matches.length > 1 ? 's' : ''}${budget ? ` sous ${money(budget)}` : ''}, avec leur délai indiqué ci-dessous.` : 'Je n’ai pas trouvé de produit correspondant. Essayez une catégorie ou un budget différent.');
  }

  function useDeviceLocation() {
    if (!navigator.geolocation) { setNotice('La géolocalisation n’est pas disponible sur cet appareil.'); return; }
    navigator.geolocation.getCurrentPosition(position => {
      const nearest = QUARTIERS.reduce((best, area) => Math.hypot(area.lat - position.coords.latitude, area.lng - position.coords.longitude) < Math.hypot(best.lat - position.coords.latitude, best.lng - position.coords.longitude) ? area : best, QUARTIERS[0]);
      setCheckout(current => ({ ...current, quartier: nearest.name, landmark: `Position GPS ${position.coords.latitude.toFixed(4)}, ${position.coords.longitude.toFixed(4)}` }));
      setNotice(`Position repérée près de ${nearest.name}. Précisez votre adresse.`);
    }, () => setNotice('Position indisponible. Saisissez votre quartier et votre adresse.'), { enableHighAccuracy: true, timeout: 10000 });
  }

  const cartProducts = cart.map(item => ({
    ...item,
    product: products.find(product => product.id === item.id)
  })).filter(item => item.product);
  const activeStoryProduct = storyViewer
    ? products.find(product => product.id === storyViewer.productId) || products.find(product => product.shopId === storyViewer.shopId)
    : null;

  function ProductCard({ product, compact = false }) {
    const shop = SHOPS.find(item => item.id === product.shopId);
    const sameDay = product.delivery?.sameDay;
    const verified = shop?.certified || (product.shopId === 'mine' && profile?.kycStatus === 'verified');
    return (
      <article className={`product-card${compact ? ' product-card-compact' : ''}`}>
        <button className="product-photo" type="button" onClick={() => openProduct(product)} aria-label={`Voir ${product.name}`}>
          <img src={imageSource(product.image || categoryImages.services, 700)} alt={product.name} loading="lazy" />
          <span className={`product-tag ${sameDay ? '' : 'product-tag-delay'}`}><FontAwesomeIcon icon={sameDay ? faBolt : faClock} /> {sameDay ? 'Livré le jour même' : `Délai : ${product.delivery?.min || 1} à ${product.delivery?.max || product.delivery?.min || 1} jours`}</span>
        </button>
        <button className={`save-product${saved.includes(product.id) ? ' is-saved' : ''}`} type="button" aria-label="Enregistrer le produit" onClick={() => toggleSaved(product)}>
          <FontAwesomeIcon icon={faBookmark} />
        </button>
        <div className="product-content">
          <p className="product-shop"><button type="button" onClick={() => openStore(product.shopId)}>{product.shopName || shop?.name || 'Boutique locale'}</button> {verified && <span className="verified-badge" title="Boutique certifiée"><FontAwesomeIcon icon={faCircleCheck} /> Certifiée</span>}</p>
          <button className="product-name" type="button" onClick={() => openProduct(product)}>{product.name}</button>
          <div className="product-card-bottom">
            <span className="product-price-wrap"><strong className="product-price">{priceLabel(product.price)}</strong>{product.originalPrice > product.price && <del>{priceLabel(product.originalPrice)}</del>}{Number(product.stock) < 1 && <small className="stock-status">Rupture</small>}</span>
            <button className="add-button" type="button" aria-label={`Ajouter ${product.name} au panier`} disabled={Number(product.stock) < 1} onClick={() => addToCart(product)}>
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
                  <span className="drawer-category-name"><span className="drawer-category-icon"><FontAwesomeIcon icon={category.id === 'automobile' ? faCarSide : category.id === 'clothes' ? faShirt : category.id === 'health' ? faCircleCheck : category.id === 'construction' ? faWandMagicSparkles : faShoppingBag} /></span>{category.label}</span><span className="category-count">{category.subcategories.length - 1}</span><FontAwesomeIcon icon={faChevronDown} />
                </button>
                {expandedCategory === category.id && <div className="drawer-subcategories">{category.subcategories.map(child => <button key={child} type="button" onClick={() => openCategory(category, child)}><span>{child}</span><span className="subcategory-count">{subcategoryCount(category, child)}</span><FontAwesomeIcon icon={faChevronRight} /></button>)}</div>}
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
    const slides = [
      { kicker: 'Nouveautés locales', title: 'Les arrivages de la semaine', product: featuredProducts[0], image: featuredProducts[0]?.image || categoryImages.phones, action: 'Voir le produit' },
      { kicker: 'Livraison pratique', title: 'Les essentiels livrés aujourd’hui', product: products.find(item => item.delivery?.sameDay) || featuredProducts[1], image: categoryImages.delivery, action: 'Découvrir' },
      { kicker: 'Vendeurs locaux', title: 'Trouvez votre prochaine boutique', product: null, image: categoryImages.services, action: 'Ouvrir un compte vendeur' }
    ];
    const slide = slides[slideIndex];
    return (
      <>
        <div className="page-container home-content home-feed">
          <section className="stories-section"><div className="section-heading"><div><p className="eyebrow">À voir maintenant</p><h2>Stories des boutiques</h2></div><span className="story-hint">Nouveautés à Goma</span></div><div className="stories-row"><button className="story-card add-story" type="button" onClick={() => navigate('#/compte')}><span className="story-preview add-preview"><span className="story-add-icon"><FontAwesomeIcon icon={faPlus} /></span><strong>Votre boutique</strong><small>Publier une story</small></span></button>{storyList.map(item => <button className={`story-card${seenStories.includes(item.id) ? ' is-seen' : ''}`} type="button" key={item.id} onClick={() => openStoriesFor(item)}><span className="story-preview"><img className="story-preview-image" src={imageSource(item.image || categoryImages.services, 320)} alt="" /><span className="story-avatar-ring"><img className="story-preview-avatar" src={imageSource(item.profilePhoto || categoryImages.services, 100)} alt="" /></span>{item.certified && <span className="story-verified" aria-label="Boutique vérifiée"><FontAwesomeIcon icon={faCircleCheck} /></span>}<strong>{item.shopName}</strong><small>{item.text}</small></span></button>)}</div></section>

          <form className="home-search" role="search" onSubmit={submitSearch}><FontAwesomeIcon icon={faMagnifyingGlass} /><input aria-label="Rechercher un produit" placeholder="Rechercher un produit ou une boutique…" value={query} onChange={event => setQuery(event.target.value)} /><button type="submit">Rechercher</button></form>

          <section className="compact-slider" aria-label="Offres et nouveautés"><img key={slideIndex} src={unsplash(slide.image, 1200)} alt="" /><div className="compact-slider-shade" /><div className="compact-slide-copy"><span>{slide.kicker}</span><h1>{slide.title}</h1><button type="button" onClick={() => slide.product ? openProduct(slide.product) : (setAccountType('vendeur'), navigate('#/compte'))}>{slide.action}<FontAwesomeIcon icon={faArrowRight} /></button></div><div className="slider-controls"><button aria-label="Slide précédent" type="button" onClick={() => setSlideIndex(index => (index + 2) % 3)}><FontAwesomeIcon icon={faChevronRight} /></button><div>{slides.map((item, index) => <button aria-label={`Aller au slide ${index + 1}`} className={index === slideIndex ? 'active' : ''} type="button" key={item.title} onClick={() => setSlideIndex(index)} />)}</div><button aria-label="Slide suivant" type="button" onClick={() => setSlideIndex(index => (index + 1) % 3)}><FontAwesomeIcon icon={faChevronRight} /></button></div></section>

          <section className="product-section">
            <SectionHeading eyebrow="Les favoris du marché" title="Produits les plus vendus" action="Voir le catalogue" onAction={() => navigate('#/catalogue')} />
            <p className="section-note">Une sélection de démonstration parmi les produits appréciés des clients.</p>
            <ProductGrid items={featuredProducts} />
          </section>

          <section className="category-section"><SectionHeading eyebrow="À vous de choisir" title="Parcourez les catégories" /><div className="category-pills">{MENU_CATEGORIES.map(category => <button type="button" key={category.id} onClick={() => openCategory(category)}>{category.label}<FontAwesomeIcon icon={faArrowRight} /></button>)}</div></section>

          <section className="product-section affordable-section">
            <SectionHeading eyebrow="Bonnes affaires" title="Les produits les moins chers" action="Trier par prix" onAction={() => { setSort('cheap'); navigate('#/catalogue'); }} />
            <ProductGrid items={cheapProducts} />
          </section>

          <section className="seller-banner seller-banner-compact"><div><p className="eyebrow">Vous avez une boutique ?</p><h2>Rejoignez le marché local.</h2><button className="button button-white" type="button" onClick={() => { setAccountType('vendeur'); navigate('#/compte'); }}>Ouvrir mon espace vendeur<FontAwesomeIcon icon={faArrowRight} /></button></div></section>
        </div>
      </>
    );
  }

  function StorefrontPage() {
    const isOwnStore = route.id === 'mine';
    const shop = isOwnStore && profile?.type === 'vendeur' ? {
      id: 'mine', name: profile.shopName, phone: profile.shopPhone, location: 'Goma', address: profile.shopAddress,
      description: profile.shopDescription, services: profile.shopServices, category: profile.shopCategory,
      certified: profile.kycStatus === 'verified', image: profile.shopCoverImage
    } : SHOPS.find(item => item.id === route.id);
    if (!shop) return <div className="page-container content-page"><div className="empty-state"><FontAwesomeIcon icon={faStore} /><h2>Boutique introuvable</h2><button className="button button-primary" type="button" onClick={() => navigate('#/')}>Retour à l’accueil</button></div></div>;
    const shopProducts = products.filter(product => product.shopId === shop.id);
    const heroImage = shop.image || shopProducts[0]?.image || categoryImages.services;
    const services = (shop.services || '').split(/[,\n]/).map(service => service.trim()).filter(Boolean);
    const phone = (shop.phone || '').replace(/\D/g, '');
    return <div className="storefront-page">
      <section className="storefront-hero" style={{ backgroundImage: `linear-gradient(90deg, #171717e8 0%, #171717a8 62%, #17171732 100%), url("${imageSource(heroImage, 1500)}")` }}>
        <div className="page-container storefront-hero-content"><div className="storefront-avatar">{profile?.profilePhoto && isOwnStore ? <img src={profile.profilePhoto} alt="" /> : <FontAwesomeIcon icon={faStore} />}</div><div><p className="eyebrow">Boutique à Goma</p><h1>{shop.name}</h1><p>{shop.description || `Découvrez les produits et services de ${shop.name}.`}</p><span className="store-address"><FontAwesomeIcon icon={faLocationDot} /> {shop.address || shop.location || 'Goma'}</span>{shop.certified && <span className="verified-badge"><FontAwesomeIcon icon={faCircleCheck} /> Boutique certifiée</span>}</div><div className="storefront-actions"><button className="button button-white" type="button" onClick={() => openConversation(shop.id)}><FontAwesomeIcon icon={faCommentDots} /> Discuter avec la boutique</button>{phone && <a className="button button-outline" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer"><FontAwesomeIcon icon={faPhone} /> Contacter</a>}</div></div>
      </section>
      <div className="page-container storefront-body"><div className="store-details-grid"><section className="store-details-card"><h2>À propos de la boutique</h2><p>{shop.description || 'Boutique locale de Goma.'}</p><p><strong>Adresse :</strong> {shop.address || shop.location || 'Goma'}</p><p><strong>Contact :</strong> {shop.phone || 'Consulter la messagerie'}</p><p><strong>Horaires :</strong> {shop.hours || 'Horaires communiqués par la boutique'}</p></section><section className="store-details-card"><h2>Services proposés</h2>{services.length ? <ul>{services.map((service, index) => <li key={`${service}-${index}`}>{service}</li>)}</ul> : <p>{shopProducts.length ? `Vente de ${[...new Set(shopProducts.map(product => product.cat))].map(cat => CATEGORIES.find(category => category.id === cat)?.short || cat).join(', ')}.` : 'Contactez la boutique pour connaître les services disponibles.'}</p>}<p><strong>Livraison :</strong> Goma et environs. Le délai est indiqué sur chaque produit.</p></section></div>
        <div className="section-heading"><div><p className="eyebrow">Catalogue de la boutique</p><h2>Produits disponibles <span className="title-count">{shopProducts.length}</span></h2></div></div><ProductGrid items={shopProducts} />
      </div>
    </div>;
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

  function MessagesPage() {
    const knownShops = [...SHOPS, ...(profile?.type === 'vendeur' ? [{ id: 'mine', name: profile.shopName || 'Ma boutique', location: 'Goma', aiEnabled: profile.shopAI?.enabled }] : [])];
    const messageShops = knownShops.filter(shop => !deletedConversations.includes(shop.id));
    const discussedShops = messageShops.filter(shop => (conversationMessages[shop.id]?.items || []).length > 0);
    const visibleShops = messageShops
      .filter(shop => `${shop.name} ${shop.location || ''}`.toLocaleLowerCase('fr').includes(messageSearch.toLocaleLowerCase('fr')))
      .sort((a, b) => {
        const aTime = Date.parse(conversationMessages[a.id]?.items?.at(-1)?.at || '') || 0;
        const bTime = Date.parse(conversationMessages[b.id]?.items?.at(-1)?.at || '') || 0;
        return bTime - aTime || a.name.localeCompare(b.name, 'fr');
      });
    const activeShop = messageShops.find(shop => shop.id === (route.id || activeConversation));
    const thread = conversationMessages[activeShop?.id]?.items || [];
    const unreadFor = shop => Number(conversationMessages[shop.id]?.unread || 0);
    const categoryId = messageFilter.startsWith('category:') ? messageFilter.slice(9) : '';
    const selectedCategory = messageCategories.find(category => category.id === categoryId);
    const filteredShops = visibleShops.filter(shop => {
      if (messageFilter === 'unread') return unreadFor(shop) > 0;
      if (messageFilter === 'orders') return messageLabels[shop.id] === 'Commandes' || /commande|achat|livraison/i.test(conversationMessages[shop.id]?.items?.at(-1)?.text || '');
      if (selectedCategory) return selectedCategory.shopIds.includes(shop.id);
      return true;
    });
    const toggleSelected = shopId => setSelectedConversations(current => current.includes(shopId) ? current.filter(id => id !== shopId) : [...current, shopId]);
    const startCategoryCreation = (shopIds = []) => {
      setCategoryShopDraft(shopIds.filter(id => discussedShops.some(shop => shop.id === id)));
      setCategoryNameDraft('');
      setCategoryComposer(true);
      setBulkMenuOpen(false);
    };
    const saveCategory = event => {
      event.preventDefault();
      const name = categoryNameDraft.trim();
      if (!name || !categoryShopDraft.length) return;
      const category = { id: `category-${Date.now()}`, name, shopIds: [...new Set(categoryShopDraft)] };
      setMessageCategories(current => [...current, category]);
      setMessageFilter(`category:${category.id}`);
      setCategoryComposer(false);
      setSelectedConversations([]);
      setNotice(`Catégorie « ${name} » créée.`);
    };
    const assignSelected = categoryIdToUpdate => {
      setMessageCategories(current => current.map(category => category.id === categoryIdToUpdate ? { ...category, shopIds: [...new Set([...category.shopIds, ...selectedConversations])] } : category));
      setBulkMenuOpen(false);
      setSelectedConversations([]);
    };
    const deleteSelected = () => {
      const removed = [...selectedConversations];
      setConversationMessages(current => Object.fromEntries(Object.entries(current).filter(([shopId]) => !removed.includes(shopId))));
      setMessageCategories(current => current.map(category => ({ ...category, shopIds: category.shopIds.filter(shopId => !removed.includes(shopId)) })));
      setMessageLabels(current => Object.fromEntries(Object.entries(current).filter(([shopId]) => !removed.includes(shopId))));
      setDeletedConversations(current => [...new Set([...current, ...removed])]);
      setSelectedConversations([]);
      setBulkMenuOpen(false);
      setNotice(removed.length === 1 ? 'Discussion supprimée.' : `${removed.length} discussions supprimées.`);
    };
    return <div className={`page-container content-page messages-page${activeShop ? ' has-active' : ''}`}>
      <p className="eyebrow">Vos échanges</p><h1>Messagerie</h1>
      <div className="messenger-layout">
        <aside className="conversation-list">
          <label className="conversation-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input aria-label="Rechercher un fournisseur" value={messageSearch} onChange={event => setMessageSearch(event.target.value)} placeholder="Chercher un fournisseur" /></label>
          <div className="message-filter-tabs">
            <button type="button" className={messageFilter === 'all' ? 'active' : ''} onClick={() => setMessageFilter('all')}>TOUTES</button>
            <button type="button" className={messageFilter === 'unread' ? 'active' : ''} onClick={() => setMessageFilter('unread')}>NON LUES</button>
            <button type="button" className={messageFilter === 'orders' ? 'active' : ''} onClick={() => setMessageFilter('orders')}>COMMANDES</button>
            {messageCategories.map(category => <button type="button" className={messageFilter === `category:${category.id}` ? 'active' : ''} key={category.id} onClick={() => setMessageFilter(`category:${category.id}`)}>{category.name}</button>)}
            <button type="button" className="add-filter-button" aria-label="Créer une catégorie de discussions" title="Ajouter une catégorie" onClick={() => startCategoryCreation([])}><FontAwesomeIcon icon={faPlus} /></button>
          </div>
          {selectedConversations.length > 0 && <div className="message-selection-toolbar"><span>{selectedConversations.length} sélectionnée{selectedConversations.length > 1 ? 's' : ''}</span><button type="button" className="bulk-menu-trigger" aria-label="Actions sur les discussions sélectionnées" aria-expanded={bulkMenuOpen} onClick={() => setBulkMenuOpen(open => !open)}><FontAwesomeIcon icon={faEllipsisVertical} /></button>{bulkMenuOpen && <div className="bulk-menu"><strong>Ajouter à une catégorie</strong>{messageCategories.map(category => <button type="button" key={category.id} onClick={() => assignSelected(category.id)}>{category.name}</button>)}<button type="button" onClick={() => startCategoryCreation(selectedConversations)}>Créer une catégorie…</button><button className="danger-action" type="button" onClick={deleteSelected}>Supprimer les discussions</button></div>}</div>}
          {categoryComposer && <form className="category-composer" onSubmit={saveCategory}><div className="category-composer-heading"><strong>Nouvelle catégorie</strong><button type="button" aria-label="Fermer" onClick={() => setCategoryComposer(false)}><FontAwesomeIcon icon={faXmark} /></button></div><label>Nom de la catégorie<input autoFocus maxLength="32" value={categoryNameDraft} onChange={event => setCategoryNameDraft(event.target.value)} placeholder="Ex. À contacter, Favoris…" /></label><p>Choisissez les vendeurs avec lesquels vous avez déjà discuté.</p><div className="category-vendor-picker">{discussedShops.length ? discussedShops.map(shop => <label key={shop.id}><input type="checkbox" checked={categoryShopDraft.includes(shop.id)} onChange={() => setCategoryShopDraft(current => current.includes(shop.id) ? current.filter(id => id !== shop.id) : [...current, shop.id])} /><span>{shop.name}</span></label>) : <small>Aucune discussion existante. Envoyez d’abord un message à une boutique.</small>}</div><button className="button button-primary" type="submit" disabled={!categoryNameDraft.trim() || !categoryShopDraft.length}>Créer la catégorie</button></form>}
          {filteredShops.map(shop => {
            const items = conversationMessages[shop.id]?.items || [];
            const lastMessage = items.at(-1);
            const shopCategories = messageCategories.filter(category => category.shopIds.includes(shop.id));
            return <article className={`conversation-preview${activeShop?.id === shop.id ? ' active' : ''}${selectedConversations.includes(shop.id) ? ' selected' : ''}`} key={shop.id}>
              <input className="conversation-select" type="checkbox" aria-label={`Sélectionner la discussion avec ${shop.name}`} checked={selectedConversations.includes(shop.id)} disabled={!items.length} onChange={() => toggleSelected(shop.id)} />
              <button className="conversation-open" type="button" onClick={() => openConversation(shop.id)}><span className="conversation-avatar">{shop.name.slice(0, 1)}</span><span className="conversation-info"><strong>{shop.name}</strong><small>{lastMessage?.storyContext ? `Réponse à la story : ${lastMessage.storyContext.text}` : lastMessage?.text || 'Aucun message pour le moment'}</small>{shopCategories.map(category => <em key={category.id}>{category.name}</em>)}</span>{unreadFor(shop) > 0 && <b className="unread-count">{unreadFor(shop)}</b>}</button>
            </article>;
          })}
        </aside>
        <section className="conversation-thread">
          {!activeShop ? <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><h2>Vos conversations</h2><p>Choisissez une boutique dans la liste pour ouvrir vos messages.</p></div> : <>
            <header className="thread-header"><button className="thread-back" type="button" onClick={() => navigate('#/messages')} aria-label="Retour aux conversations"><FontAwesomeIcon icon={faArrowRight} /></button><span className="conversation-avatar">{activeShop.name.slice(0, 1)}</span><div><strong>{activeShop.name}</strong><small>{activeShop.location || 'Goma'} · {activeShop.id === 'mine' ? (activeShop.aiEnabled ? 'Assistant IA activé' : 'Réponse manuelle') : 'Messagerie boutique'}</small></div></header>
            <div className="thread-messages">{thread.length ? thread.map((message, index) => <article className={`chat-bubble ${message.role}`} key={`${message.at}-${index}`}>
              {message.storyContext && <button className="story-message-card" type="button" onClick={() => openStoryContext(message.storyContext)}><img src={imageSource(message.storyContext.image, 220)} alt="" /><span><strong>Story de {message.storyContext.shopName}</strong><small>{message.storyContext.text || 'Ouvrir la story partagée'}</small><em>Voir la story</em></span></button>}
              <span>{message.text}</span>{message.ai && <small>Assistant IA de la boutique</small>}
            </article>) : <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><p>Envoyez un message à cette boutique. {activeShop.id === 'mine' && activeShop.aiEnabled ? 'Son assistant IA répond automatiquement.' : ''}</p></div>}</div>
            <form className="thread-composer" onSubmit={sendConversationMessage}><input value={messageDraft} onChange={event => setMessageDraft(event.target.value)} placeholder="Écrire un message…" aria-label="Message" /><button type="submit" aria-label="Envoyer le message"><FontAwesomeIcon icon={faPaperPlane} /></button></form>
          </>}
        </section>
      </div>
    </div>;
  }
  function CartPage() {
    const total = cartProducts.reduce((sum, item) => sum + item.product.price * item.qty, 0);
    const shippingFee = Object.values(cartProducts.reduce((shops, item) => {
      const key = item.product.shopId || 'local';
      shops[key] ||= { hasStandardDelivery: false };
      if (!item.product.delivery?.sameDay) shops[key].hasStandardDelivery = true;
      return shops;
    }, {})).reduce((sum, shop) => sum + (shop.hasStandardDelivery ? CONFIG.deliveryFees.standard : CONFIG.deliveryFees.sameDay), 0);
    return <div className="page-container content-page"><p className="eyebrow">Votre commande</p><h1>Mon panier <span className="title-count">{cartCount}</span></h1>
      {!cartProducts.length ? <div className="empty-state"><FontAwesomeIcon icon={faShoppingCart} /><h3>Votre panier est vide</h3><p>Parcourez les produits et ajoutez vos coups de cœur.</p><button className="button button-primary" type="button" onClick={() => navigate('#/')}>Explorer le marché</button></div> :
        <div className="cart-layout"><div className="cart-lines">{cartProducts.map(({ product, qty, variants = {} }) => <article className="cart-line" key={`${product.id}-${JSON.stringify(variants)}`}><img src={imageSource(product.image || categoryImages.services, 300)} alt={product.name} /><div className="cart-line-info"><strong>{product.name}</strong><span>{priceLabel(product.price)} · {money(product.price)}</span>{Object.keys(variants).length > 0 && <small>{Object.entries(variants).map(([name, value]) => `${name} : ${value}`).join(' · ')}</small>}<small>{product.delivery?.sameDay ? 'Livraison le jour même' : `Délai : ${product.delivery?.min || 1} à ${product.delivery?.max || 1} jours`}</small><div className="quantity-control"><button type="button" aria-label="Retirer une unité" onClick={() => changeQuantity(product.id, -1, variants)}><FontAwesomeIcon icon={faMinus} /></button><span>{qty}</span><button type="button" aria-label="Ajouter une unité" disabled={qty >= product.stock} onClick={() => changeQuantity(product.id, 1, variants)}><FontAwesomeIcon icon={faPlus} /></button></div></div><button className="remove-line" type="button" onClick={() => setCart(current => current.filter(item => !(item.id === product.id && JSON.stringify(item.variants || {}) === JSON.stringify(variants))))}>Supprimer</button></article>)}</div>
          <aside className="order-summary"><h2>Récapitulatif</h2><div><span>Sous-total</span><strong>{priceLabel(total)} · {money(total)}</strong></div><div><span>Livraison estimée</span><span>{money(shippingFee)}</span></div><div className="summary-total"><span>Total</span><strong>{priceLabel(total + shippingFee)} · {money(total + shippingFee)}</strong></div>
          <form className="checkout-form" onSubmit={event => { event.preventDefault(); if (cashOnDelivery) placeDemoOrder('Cash à la livraison'); else if (checkout.paymentStage === 'ready') placeDemoOrder(`Mobile Money · ${checkout.operator}`); else setCheckout(current => ({ ...current, paymentStage: 'ready' })); }}>
              <h3>Livraison à domicile</h3><label>Nom complet<input required autoComplete="name" placeholder="Nom du destinataire" value={checkout.name || ''} onChange={event => setCheckout(current => ({ ...current, name: event.target.value }))} /></label><label>Téléphone de contact<input required type="tel" autoComplete="tel" placeholder="+243…" value={checkout.phone || ''} onChange={event => setCheckout(current => ({ ...current, phone: event.target.value }))} /></label>
              <label>Quartier<select required value={checkout.quartier} onChange={event => setCheckout(current => ({ ...current, quartier: event.target.value }))}><option value="">Choisir un quartier</option>{QUARTIERS.map(area => <option key={area.name}>{area.name}</option>)}</select></label>
              <label>Adresse<input required placeholder="Avenue, numéro, commune" value={checkout.address} onChange={event => setCheckout(current => ({ ...current, address: event.target.value }))} /></label><label>Repère à proximité<input required placeholder="École, pharmacie, arrêt…" value={checkout.landmark} onChange={event => setCheckout(current => ({ ...current, landmark: event.target.value }))} /></label>
              <button className="button button-outline" type="button" onClick={useDeviceLocation}><FontAwesomeIcon icon={faLocationDot} /> Utiliser ma position</button>
              <h3>Mode de paiement</h3><div className="payment-options"><label><input type="radio" name="payment" checked={!cashOnDelivery} onChange={() => setCashOnDelivery(false)} /> Mobile Money avec Getapay</label><label><input type="radio" name="payment" checked={cashOnDelivery} onChange={() => setCashOnDelivery(true)} /> Cash à la livraison</label></div>
              {!cashOnDelivery && <label>Opérateur<select value={checkout.operator} onChange={event => setCheckout(current => ({ ...current, operator: event.target.value }))}>{OPERATORS.map(operator => <option value={operator.id} key={operator.id}>{operator.name}</option>)}</select></label>}
              <button className="button button-primary" type="submit"><FontAwesomeIcon icon={cashOnDelivery ? faTruckFast : faCreditCard} /> {cashOnDelivery ? 'Confirmer la commande · paiement cash' : checkout.paymentStage === 'ready' ? `Simuler le paiement ${money(total + shippingFee)} avec Getapay` : 'Continuer avec Getapay'}</button>
              {checkout.paymentStage === 'cash-confirmed' && <p className="checkout-confirmation">Commande enregistrée en démonstration. Préparez le paiement cash à la livraison.</p>}
              {!cashOnDelivery && checkout.paymentStage !== 'form' && <p className="demo-disclaimer">{checkout.paymentStage === 'pending' ? 'Commande enregistrée : le paiement Getapay est simulé, aucun débit réel n’a lieu.' : 'Paiement de démonstration : l’intégration réelle nécessite les identifiants API Getapay côté serveur.'}</p>}
              <small className="rate-note">Taux de conversion SokoTN : 1 USD = {USD_RATE.toLocaleString('fr-FR')} FC. Le montant débité reste en FC.</small>
            </form>
          </aside>
        </div>}
    </div>;
  }

  function AccountPage() {
    if (profile?.type === 'vendeur') return <div className="page-container content-page account-page">
      <div className="profile-card"><div className="profile-avatar"><FontAwesomeIcon icon={faStore} /></div><div><strong>{profile.name}</strong><span>{profile.email}</span><span className="role-pill">Compte vendeur</span></div><button className="button button-outline" type="button" onClick={() => { setProfile(null); setAccountType('client'); setNotice('Vous êtes déconnecté.'); }}>Se déconnecter</button></div>
      <SellerDashboard
        profile={profile}
        products={customProducts.filter(product => product.shopId === 'mine')}
        stories={stories.filter(story => story.shopId === 'mine')}
        orders={orders.filter(order => order.shopId === 'mine')}
        kycStatus={profile.kycStatus || 'none'}
        onProfileChange={setProfile}
        onSaveProduct={product => {
          setCustomProducts(current => current.some(item => item.id === product.id)
            ? current.map(item => item.id === product.id ? product : item)
            : [product, ...current]);
          setNotice('Produit enregistré dans votre catalogue.');
        }}
        onDeleteProduct={productId => {
          setCustomProducts(current => current.filter(item => item.id !== productId));
          setNotice('Produit supprimé.');
        }}
        onCreateStory={async ({ file, text, productId }) => {
          const image = await readStoryPhoto(file);
          if (!image) throw new Error('Choisissez une photo pour publier la story.');
          const product = products.find(item => item.id === productId);
          setStories(current => [{
            id: `story-${Date.now()}`,
            shopId: 'mine',
            shopName: profile.shopName || profile.name,
            profilePhoto: profile.profilePhoto || '',
            image,
            text: text || product?.name || 'Nouveauté du jour',
            productId: product?.id,
            createdAt: Date.now(),
            views: 0
          }, ...current]);
          setNotice('Story publiée. Elle expirera dans 24 heures.');
        }}
        onDeleteStory={storyId => {
          setStories(current => current.filter(story => story.id !== storyId));
          setNotice('Story supprimée.');
        }}
        onUpdateOrderStatus={updateOrderStatus}
        onOpenMessages={() => openConversation('mine')}
      />
      <p className="demo-disclaimer">Espace vendeur de démonstration : données locales à cet appareil, sans commandes ni paiements réels.</p>
    </div>;
    if (profile) return <div className="page-container content-page account-page"><p className="eyebrow">Espace personnel</p><h1>Bonjour {profile.name}</h1>
      <div className="profile-card"><div className="profile-avatar">{profile.profilePhoto ? <img src={profile.profilePhoto} alt="Photo de profil" /> : <FontAwesomeIcon icon={profile.type === 'vendeur' ? faStore : faUser} />}</div><div><strong>{profile.name}</strong><span>{profile.email}</span><span className="role-pill">{profile.type === 'vendeur' ? 'Compte vendeur' : 'Compte client'}</span></div><button className="button button-outline" type="button" onClick={() => setProfileEditing(editing => !editing)}>{profileEditing ? 'Fermer la modification' : 'Modifier mon profil'}</button><button className="button button-outline" type="button" onClick={() => { setProfile(null); setAccountType('client'); setNotice('Vous êtes déconnecté.'); }}>Se déconnecter</button></div>
      <section className="buyer-orders-panel"><div className="section-heading"><div><p className="eyebrow">Achats récents</p><h2>Mes commandes</h2></div></div>{orders.filter(order => order.customerName === profile.name).length ? orders.filter(order => order.customerName === profile.name).map(order => <article className="buyer-order-row" key={order.id}><div><strong>{order.shopName}</strong><small>{order.items.map(item => `${item.name} × ${item.qty}`).join(', ')}</small></div><span className="order-status">{order.status}</span><b>{order.total.toLocaleString('fr-FR')} FC</b></article>) : <p className="seller-demo-note">Vos commandes confirmées apparaîtront ici.</p>}</section>
      {profileEditing && <form className="profile-edit-form" onSubmit={async event => { event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement); const newPassword = String(form.get('newPassword') || ''); const confirmPassword = String(form.get('confirmPassword') || ''); if (newPassword && (newPassword.length < 8 || newPassword !== confirmPassword)) { setNotice(newPassword.length < 8 ? 'Le nouveau mot de passe doit contenir au moins 8 caractères.' : 'Les deux mots de passe ne correspondent pas.'); return; } try { const photoFile = form.get('profilePhoto'); const profilePhoto = await readStoryPhoto(photoFile); setProfile(current => ({ ...current, name: String(form.get('name') || '').trim(), phone: String(form.get('phone') || '').trim(), homeAddress: String(form.get('homeAddress') || '').trim(), ...(profile.type === 'vendeur' ? { shopName: String(form.get('shopName') || '').trim(), shopPhone: String(form.get('shopPhone') || '').trim(), shopAddress: String(form.get('shopAddress') || '').trim(), shopLocation: 'Goma', shopCategory: String(form.get('shopCategory') || '').trim(), shopDescription: String(form.get('shopDescription') || '').trim(), shopServices: String(form.get('shopServices') || '').trim() } : {}), ...(profilePhoto ? { profilePhoto } : {}) })); setProfileEditing(false); setNotice(newPassword ? 'Profil modifié. Le changement de mot de passe nécessite le service sécurisé.' : 'Profil modifié.'); formElement.reset(); } catch (error) { setNotice(error.message); } }}><div className="form-section-heading"><span className="account-icon"><FontAwesomeIcon icon={faUser} /></span><div><h2>Modifier mon profil</h2><p>Mettez à jour vos coordonnées et votre photo.</p></div></div><div className="profile-form-grid"><label>Nom complet<input name="name" required defaultValue={profile.name} autoComplete="name" /></label><label>Téléphone<input name="phone" type="tel" defaultValue={profile.phone || ''} autoComplete="tel" placeholder="+243…" /></label><label className="profile-photo-field">Photo de profil<input name="profilePhoto" type="file" accept="image/*" /></label><label className="profile-address-field">Adresse de domicile<input name="homeAddress" defaultValue={profile.homeAddress || ''} placeholder="Avenue, numéro, repère · Goma" /></label>{profile.type === 'vendeur' && <><label>Nom de la boutique<input name="shopName" required defaultValue={profile.shopName || ''} /></label><label>Téléphone de la boutique<input name="shopPhone" type="tel" defaultValue={profile.shopPhone || ''} /></label><label>Adresse de la boutique<input name="shopAddress" defaultValue={profile.shopAddress || ''} placeholder="Adresse et repère à Goma" /></label><label>Catégorie<select name="shopCategory" defaultValue={profile.shopCategory || ''}><option value="">Choisir une catégorie</option>{CATEGORIES.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label><label className="profile-address-field">Présentation de la boutique<textarea name="shopDescription" rows="3" defaultValue={profile.shopDescription || ''} /></label><label className="profile-address-field">Services proposés<textarea name="shopServices" rows="2" defaultValue={profile.shopServices || ''} /></label></>}</div><details className="password-edit"><summary>Changer mon mot de passe</summary><div className="profile-form-grid"><label>Nouveau mot de passe<input name="newPassword" type="password" minLength="8" autoComplete="new-password" placeholder="8 caractères minimum" /></label><label>Confirmer le mot de passe<input name="confirmPassword" type="password" minLength="8" autoComplete="new-password" placeholder="Répéter le mot de passe" /></label></div><small>La modification réelle du mot de passe sera activée avec la connexion sécurisée.</small></details><div className="profile-form-actions"><button className="button button-primary" type="submit">Enregistrer les modifications</button><button className="button button-outline" type="button" onClick={() => setProfileEditing(false)}>Annuler</button></div></form>}
      {profile.type === 'vendeur' ? <section className="seller-dashboard">
        <div className="section-heading"><div><p className="eyebrow">Espace vendeur</p><h2>{profile.shopName || 'Ma boutique'}</h2></div></div><p className="page-intro">{profile.shopLocation} · {profile.shopPhone}</p><p className="page-intro">Gérez vos produits, vos stories, vos délais, votre certification et les réponses de votre assistant.</p>
        <section className="certification-card"><div><span className="eyebrow">Certification SokoTN</span><strong>{certification === 'certified' ? 'Boutique certifiée' : certification === 'review' ? 'Demande en cours d’examen' : 'Boutique non certifiée'}</strong><small>Le badge bleu apparaît après vérification de vos informations commerciales.</small></div><span className="certification-indicator"><FontAwesomeIcon icon={faCircleCheck} /></span><form onSubmit={event => { event.preventDefault(); setCertification('review'); setNotice('Demande de certification envoyée pour examen.'); }}><label>Numéro d’enregistrement<input required placeholder="Numéro ou référence officielle" /></label><button className="button button-outline" type="submit" disabled={certification === 'review' || certification === 'certified'}>{certification === 'none' ? 'Demander le badge bleu' : certification === 'review' ? 'Examen en cours' : 'Certification validée'}</button></form></section>

        <section className="seller-ai-settings"><div><p className="eyebrow">Assistant de la boutique</p><h3>Répondre automatiquement aux clients</h3><p>Décrivez vos produits, services, délais, horaires et règles de confidentialité pour guider les réponses de démonstration.</p></div><label className="ai-toggle"><input type="checkbox" checked={Boolean(profile.shopAI?.enabled)} onChange={event => setProfile(current => ({ ...current, shopAI: { ...current.shopAI, enabled: event.target.checked } }))} /> Activer les réponses IA dans la messagerie</label><label>Produits, services, livraison et politiques<textarea rows="4" value={profile.shopAI?.instructions || ''} onChange={event => setProfile(current => ({ ...current, shopAI: { ...current.shopAI, instructions: event.target.value } }))} placeholder="Ex. Livraison à Goma, ouvert de 8 h à 18 h, retours sous 3 jours…" /></label><label>Confidentialité des données<textarea rows="2" value={profile.shopAI?.policy || ''} onChange={event => setProfile(current => ({ ...current, shopAI: { ...current.shopAI, policy: event.target.value } }))} placeholder="Expliquez comment vous utilisez les données client…" /></label></section>

        <form className="story-publish" onSubmit={async event => { event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement); const item = products.find(product => product.id === form.get('product')); const file = form.get('photo'); try { const photo = await readStoryPhoto(file); if (!photo && !item) { setNotice('Ajoutez une photo ou choisissez un produit.'); return; } const story = { id: `story-${Date.now()}`, shopId: 'mine', shopName: profile.shopName || profile.name, profilePhoto: profile.profilePhoto || '', image: photo || item.image || categoryImages.services, text: String(form.get('text')).trim() || item?.name || 'Nouveauté du jour', productId: item?.id, createdAt: Date.now() }; setStories(current => [story, ...current]); formElement.reset(); setNotice('Story publiée. Elle est visible pendant 5 secondes par séquence.'); } catch (error) { setNotice(error.message); } }}><div className="story-form-heading"><span className="story-form-icon"><FontAwesomeIcon icon={faWandMagicSparkles} /></span><div><h3>Publier une story</h3><small>Partagez une nouveauté de votre boutique.</small></div></div><label>Photo de la story<input name="photo" type="file" accept="image/*" /><small>Image compressée automatiquement. Maximum 8 Mo.</small></label><label>Message court<input name="text" maxLength="100" placeholder="Ex. Nouveau stock disponible" /></label><label>Produit associé<select name="product"><option value="">Choisir un produit (facultatif si photo)</option>{customProducts.filter(item => item.shopId === 'mine').map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><button className="button button-primary" type="submit"><FontAwesomeIcon icon={faPlus} /> Publier la story</button></form>

        <form className="seller-product-form" onSubmit={submitProduct}><h3>Publier un produit</h3><label>Nom du produit<input name="name" required placeholder="Ex. Huile de palme (5 L)" /></label><div className="form-row"><label>Catégorie<select name="cat">{CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label><label>Prix (FC)<input name="price" type="number" min="1" required placeholder="Ex. 25000" /></label><label>Stock<input name="stock" type="number" min="1" defaultValue="1" /></label></div><label>Description<textarea name="description" rows="3" placeholder="Présentez votre produit…" /></label><label>Photos supplémentaires<input name="images" placeholder="URLs de photos séparées par des virgules" /><small>Ajoutez plusieurs vues ou couleurs pour la galerie du produit.</small></label><fieldset className="delivery-choice"><legend>Délai de livraison affiché</legend><label><input type="radio" name="delivery" value="same" defaultChecked /> Le jour même</label><label><input type="radio" name="delivery" value="custom" /> Délai estimé</label><input aria-label="Délai estimé en jours" name="min" type="number" min="1" defaultValue="2" /><span>à</span><input aria-label="Délai maximum en jours" name="max" type="number" min="1" defaultValue="3" /><span>jours</span></fieldset><button className="button button-primary" type="submit">Publier dans le catalogue</button></form>
        <div className="seller-product-list"><h3>Mes produits publiés</h3>{customProducts.filter(item => item.shopId === 'mine').map(item => <p key={item.id}>{item.name} · {priceLabel(item.price)} · {item.delivery?.sameDay ? 'Jour même' : `Délai : ${item.delivery?.min} à ${item.delivery?.max} jours`}</p>)}</div>
      </section> : <div className="seller-invite"><FontAwesomeIcon icon={faStore} /><div><strong>Vous vendez aussi ?</strong><p>Créez un espace vendeur pour présenter vos produits sur SokoTN.</p></div><button className="button button-outline" type="button" onClick={() => { setProfile(null); setAccountType('vendeur'); setAccountMode('register'); }}>Créer un compte vendeur</button></div>}
      <p className="demo-disclaimer">Compte de démonstration : le profil reste sur cet appareil. La vraie authentification et les réponses d’IA nécessitent un service serveur.</p></div>;
    return <div className="page-container content-page account-page"><div className="account-card"><div className="account-intro"><span className="account-icon"><FontAwesomeIcon icon={faUserPlus} /></span><p className="eyebrow">Rejoignez SokoTN</p><h1>{accountMode === 'register' ? 'Créez votre compte' : 'Heureux de vous revoir'}</h1><p>Accédez à vos commandes, enregistrez vos favoris ou ouvrez votre boutique.</p><img src={unsplash('photo-1556742049-0cfed4f6a45d', 900)} alt="" /></div>
        <div className="account-form-wrap"><div className="account-tabs"><button type="button" className={accountMode === 'register' ? 'active' : ''} onClick={() => setAccountMode('register')}>Créer un compte</button><button type="button" className={accountMode === 'login' ? 'active' : ''} onClick={() => setAccountMode('login')}>Se connecter</button></div>
          <form className="account-form" onSubmit={submitAccount}>
            {accountMode === 'register' && <><label className="account-field-full">Nom complet<input name="name" autoComplete="name" required placeholder="Votre nom" /></label><label className="account-field-full">Téléphone<input name="phone" type="tel" autoComplete="tel" required placeholder="+243…" /></label></>}
            {accountMode === 'register' && accountType === 'vendeur' && <><div className="account-field-full form-section-heading"><span className="account-icon"><FontAwesomeIcon icon={faStore} /></span><div><h2>Étape 1 · Informations de la boutique</h2><p>Ces informations seront visibles sur votre vitrine après validation.</p></div></div><label className="account-field-full">Nom de la boutique<input name="shopName" required placeholder="Ex. Boutique du Centre" /></label><label>Téléphone de la boutique<input name="shopPhone" type="tel" required placeholder="+243…" /></label><label>Catégorie principale<select name="shopCategory" required defaultValue=""><option value="" disabled>Choisir une catégorie</option>{CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label><label>Ville<input name="shopLocation" required defaultValue="Goma" /></label><label>Quartier<input name="shopAddress" required placeholder="Ex. Himbi, avenue et repère" /></label><label className="account-field-full">Numéro Mobile Money pour les retraits<input name="shopMoney" type="tel" required placeholder="+243…" /></label><label className="account-field-full">Présentation de la boutique<textarea name="shopDescription" rows="3" required placeholder="Présentez vos produits, votre expérience et vos horaires…" /></label><KycUploads /></>}
            <label className="account-field-full">Adresse e-mail<input name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" /></label><label className="account-field-full">Mot de passe<input name="password" type="password" autoComplete={accountMode === 'register' ? 'new-password' : 'current-password'} minLength="8" required placeholder="8 caractères minimum" /></label><button className="button button-primary account-field-full" type="submit">{accountMode === 'register' ? `Créer mon compte ${accountType}` : 'Se connecter'}<FontAwesomeIcon icon={faArrowRight} /></button>
          </form>
          {accountMode === 'register' && accountType === 'client' && <button className="seller-signup-link" type="button" onClick={() => setAccountType('vendeur')}><FontAwesomeIcon icon={faStore} /> Vous vendez ? <strong>Ouvrir une boutique sur SokoTN</strong></button>}
          {accountMode === 'register' && accountType === 'vendeur' && <button className="seller-signup-link" type="button" onClick={() => setAccountType('client')}>Revenir à l’inscription client</button>}
          <p className="demo-disclaimer">Prototype : les mots de passe ne sont pas transmis ni enregistrés. La connexion réelle nécessitera un service d’authentification sécurisé.</p>
        </div></div></div>;
  }

  function NotificationsPage() {
    return <div className="page-container content-page"><p className="eyebrow">Restez informé</p><h1>Notifications</h1><div className="notification-card"><span><FontAwesomeIcon icon={faBell} /></span><div><strong>Bienvenue sur SokoTN</strong><p>Les nouveautés du marché et vos mises à jour apparaîtront ici.</p></div><time>Maintenant</time></div></div>;
  }

  function SelectedProductDialog() {
    if (!selectedProduct) return null;
    const shop = SHOPS.find(item => item.id === selectedProduct.shopId);
    const sameDay = selectedProduct.delivery?.sameDay;
    const verified = shop?.certified || (selectedProduct.shopId === 'mine' && profile?.kycStatus === 'verified');
    const gallery = productImages(selectedProduct);
    const variantGroups = (selectedProduct.variants || '').split(/[|;·]/).map(group => {
      const [name, values] = group.split(':');
      return name && values ? { name: name.trim(), values: values.split(/[,/]/).map(value => value.trim()).filter(Boolean) } : null;
    }).filter(Boolean);
    return <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedProduct(null); }}>
      <section className="product-dialog" role="dialog" aria-modal="true" aria-label={selectedProduct.name}>
        <button className="icon-button dialog-close" type="button" aria-label="Fermer" onClick={() => { setSelectedProduct(null); setSellerChat(false); }}><FontAwesomeIcon icon={faXmark} /></button>
        <div className="product-gallery"><img className="gallery-main" src={imageSource(gallery[selectedImageIndex] || gallery[0], 1100)} alt={`${selectedProduct.name}, vue ${selectedImageIndex + 1}`} /><div className="gallery-thumbnails" aria-label="Photos du produit">{gallery.map((image, index) => <button type="button" className={selectedImageIndex === index ? 'active' : ''} aria-label={`Afficher la photo ${index + 1}`} key={image} onClick={() => setSelectedImageIndex(index)}><img src={imageSource(image, 180)} alt="" /></button>)}</div></div>
        <div className="dialog-content">
          <p className="eyebrow">{selectedProduct.shopName || shop?.name || 'Boutique locale'} {verified && <span className="verified-badge"><FontAwesomeIcon icon={faCircleCheck} /> Certifiée</span>}</p>
          <h2>{selectedProduct.name}</h2><strong className="dialog-price">{priceLabel(selectedProduct.price)} <small>({money(selectedProduct.price)})</small></strong>
          <span className={`delivery-detail ${sameDay ? 'same' : ''}`}><FontAwesomeIcon icon={sameDay ? faBolt : faClock} /> {sameDay ? `Livraison le jour même avant ${CONFIG.sameDayCutoff}` : `Délai estimé : ${selectedProduct.delivery?.min || 1} à ${selectedProduct.delivery?.max || 1} jours`}</span>
          {selectedProduct.stock !== undefined && <span className="product-stock-detail">{Number(selectedProduct.stock) > 0 ? `${selectedProduct.stock} disponible(s)` : 'Actuellement en rupture de stock'}</span>}
          {selectedProduct.variants && <p className="product-variants"><strong>Variantes :</strong> {selectedProduct.variants}</p>}
          {variantGroups.length > 0 && <div className="product-variant-selectors">{variantGroups.map(group => <label key={group.name}>{group.name}<select value={selectedVariants[group.name] || ''} onChange={event => setSelectedVariants(current => ({ ...current, [group.name]: event.target.value }))} required><option value="">Choisir {group.name.toLocaleLowerCase('fr')}</option>{group.values.map(value => <option key={value}>{value}</option>)}</select></label>)}</div>}
          <div className="product-purchase-quantity"><span>Quantité</span><div className="quantity-control"><button type="button" aria-label="Retirer une unité" disabled={purchaseQuantity <= 1} onClick={() => setPurchaseQuantity(quantity => Math.max(1, quantity - 1))}><FontAwesomeIcon icon={faMinus} /></button><span>{purchaseQuantity}</span><button type="button" aria-label="Ajouter une unité" disabled={purchaseQuantity >= Number(selectedProduct.stock || 1)} onClick={() => setPurchaseQuantity(quantity => Math.min(Number(selectedProduct.stock || 1), quantity + 1))}><FontAwesomeIcon icon={faPlus} /></button></div><strong>{priceLabel(selectedProduct.price * purchaseQuantity)}</strong></div>
          <p>{selectedProduct.desc || 'Un produit proposé par les boutiques du marché local.'}</p>
          <div className="dialog-actions"><button className="button button-primary" type="button" disabled={Number(selectedProduct.stock) < 1} onClick={() => { const missingVariant = variantGroups.some(group => !selectedVariants[group.name]); if (missingVariant) { setNotice('Choisissez les variantes du produit.'); return; } addToCart(selectedProduct, purchaseQuantity, selectedVariants); setSelectedProduct(null); }}>Ajouter au panier</button><button className={`button button-outline favorite-button${saved.includes(selectedProduct.id) ? ' is-saved' : ''}`} type="button" aria-label="Ajouter aux favoris" title="Ajouter aux favoris" onClick={() => toggleSaved(selectedProduct)}><FontAwesomeIcon icon={faHeart} /></button><button className="button button-outline" type="button" onClick={() => { const shopId = selectedProduct.shopId; setSelectedProduct(null); openConversation(shopId); }}><FontAwesomeIcon icon={faCommentDots} /> Discuter avec la boutique</button><button className="button button-outline" type="button" onClick={() => setSellerChat(open => !open)}><FontAwesomeIcon icon={faRobot} /> Conseiller IA</button></div>
          {sellerChat && <form className="seller-chat" onSubmit={event => { event.preventDefault(); const question = sellerQuestion.toLocaleLowerCase('fr'); const answer = /delai|livraison|livrer/.test(question) ? (sameDay ? `Cet article peut être livré aujourd’hui avant ${CONFIG.sameDayCutoff}.` : `Le délai estimé est de ${selectedProduct.delivery?.min || 1} à ${selectedProduct.delivery?.max || 1} jours.`) : /prix|combien/.test(question) ? `Le prix affiché est ${money(selectedProduct.price)}.` : /stock|disponible/.test(question) ? `Stock disponible : ${selectedProduct.stock || 1} unité(s).` : `La boutique ${shop?.name || selectedProduct.shopName || 'vendeuse'} pourra vous aider. Je peux renseigner sur le prix, le stock et la livraison.`; setSellerReply(answer); setSellerQuestion(''); }}><p>{sellerReply}</p><div><input aria-label="Question à la boutique" value={sellerQuestion} onChange={event => setSellerQuestion(event.target.value)} placeholder="Question sur le prix, le stock…" /><button type="submit" aria-label="Envoyer"><FontAwesomeIcon icon={faPaperPlane} /></button></div><small>Réponses automatiques de démonstration.</small></form>}
        </div>
      </section>
    </div>;
  }

  function BuyerAssistant() {
    return <div className="buyer-assistant"><button className="assistant-launcher" type="button" aria-expanded={assistantOpen} onClick={() => setAssistantOpen(open => !open)}><FontAwesomeIcon icon={assistantOpen ? faXmark : faRobot} /><span>{assistantOpen ? 'Fermer' : 'Assistant achat'}</span></button>{assistantOpen && <section className="assistant-panel"><div className="assistant-panel-heading"><FontAwesomeIcon icon={faWandMagicSparkles} /><div><strong>Assistant SokoTN</strong><small>Recherche et comparaison guidées</small></div></div><p>{assistantReply}</p><div className="assistant-results">{assistantResults.map(product => <button key={product.id} type="button" onClick={() => openProduct(product)}>{product.name} · {priceLabel(product.price)}<small>{product.delivery?.sameDay ? 'Livré le jour même' : `Délai estimé : ${product.delivery?.min || 1} à ${product.delivery?.max || 1} jours`}</small></button>)}</div><form onSubmit={submitAssistant}><input value={assistantQuery} onChange={event => setAssistantQuery(event.target.value)} placeholder="Ex. téléphone sous 400000 FC" /><button aria-label="Rechercher avec l’assistant"><FontAwesomeIcon icon={faPaperPlane} /></button></form></section>}</div>;
  }

  function MainContent() {
    if (route.page === 'accueil' || !route.page) return HomePage();
    if (route.page === 'panier') return CartPage();
    if (route.page === 'compte') return AccountPage();
    if (route.page === 'enregistres') return SavedPage();
    if (route.page === 'notifications') return NotificationsPage();
    if (route.page === 'messages') return MessagesPage();
    if (route.page === 'boutique') return StorefrontPage();
    if (['categorie', 'catalogue', 'recherche'].includes(route.page)) return ListingPage();
    return HomePage();
  }

  return <>
    <a className="skip-link" href="#main-content">Aller au contenu</a>
    <header className="app-header">
      <div className="header-main page-container">
        <div className="header-brand-group"><button className="menu-trigger" type="button" aria-label="Ouvrir le menu des catégories" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><FontAwesomeIcon icon={faBars} /></button><a className="brand logo-brand" href="#/" aria-label="SokoTN, accueil"><img className="brand-logo" src={logo} alt="SokoTN, boutique en ligne" /></a></div>
        <form className="header-search" role="search" onSubmit={submitSearch}><FontAwesomeIcon icon={faMagnifyingGlass} /><input aria-label="Rechercher" placeholder="Rechercher un produit, une boutique…" value={query} onChange={event => setQuery(event.target.value)} /><button type="submit" aria-label="Lancer la recherche"><FontAwesomeIcon icon={faArrowRight} /></button></form>
        <a className="header-location" href="#/compte"><FontAwesomeIcon icon={faLocationDot} /><span>Livrer à<small>Goma</small></span></a>
        <label className="currency-switch" title={`Taux SokoTN : 1 USD = ${USD_RATE.toLocaleString('fr-FR')} FC`}><FontAwesomeIcon icon={faCreditCard} /><select aria-label="Devise affichée" value={displayCurrency} onChange={event => setDisplayCurrency(event.target.value)}><option value="FC">FC</option><option value="USD">USD</option></select></label>
        <button className="header-notifications" type="button" aria-label="Notifications" onClick={() => navigate('#/notifications')}><FontAwesomeIcon icon={faBell} /></button>
        <button className="header-account" type="button" onClick={() => navigate('#/compte')}><FontAwesomeIcon icon={faUser} /><span>{profile ? profile.name.split(' ')[0] : 'Mon compte'}</span></button>
      </div>
      <nav className="desktop-nav page-container" aria-label="Navigation principale">{navItems.map(item => <a key={item.id} className={route.page === (item.id === 'accueil' ? 'accueil' : item.id) ? 'active' : ''} href={item.href}><FontAwesomeIcon icon={item.icon} /><span>{item.label}</span>{item.id === 'panier' && cartCount > 0 && <b className="nav-count">{cartCount}</b>}{item.id === 'compte' && profile && <small>{profile.type === 'vendeur' ? 'Vendeur' : 'Client'}</small>}</a>)}</nav>
    </header>

    {CategoryDrawer()}
    <main id="main-content">{MainContent()}</main>
    <footer className="site-footer"><div className="page-container footer-inner"><a className="brand footer-brand logo-brand" href="#/" aria-label="SokoTN, accueil"><img className="brand-logo" src={logo} alt="SokoTN, boutique en ligne" /></a><p>Achetez local. Découvrez les boutiques près de chez vous.</p><nav className="footer-links" aria-label="Liens utiles"><a href="#/">Accueil</a><a href="#/catalogue">Catalogue</a><a href="#/messages">Messagerie</a><a href="#/compte">Espace vendeur</a></nav><span>© 2026 SokoTN · Support local</span></div></footer>
    <nav className="mobile-nav" aria-label="Navigation mobile">{navItems.map(item => <a key={item.id} className={route.page === (item.id === 'accueil' ? 'accueil' : item.id) ? 'active' : ''} href={item.href}><span className="mobile-nav-icon"><FontAwesomeIcon icon={item.icon} />{item.id === 'panier' && cartCount > 0 && <b className="nav-count">{cartCount}</b>}</span><small>{item.label}</small></a>)}</nav>
    {SelectedProductDialog()}
    {BuyerAssistant()}
    {storyViewer && <div className="story-viewer" role="dialog" aria-modal="true" aria-label={`Story de ${storyViewer.shopName}`}>
      <div className="story-viewer-card">
        <div className={`story-progress${storyPlaying ? '' : ' is-paused'}`}>{storyQueue.map((item, index) => <span className={index < activeStoryIndex ? 'done' : index === activeStoryIndex ? 'current' : ''} key={item.id}><i /></span>)}</div>
        <header className="story-profile"><img src={imageSource(storyViewer.profilePhoto || storyViewer.image || categoryImages.services, 100)} alt="" /><strong>{storyViewer.shopName}</strong>{storyViewer.certified && <span className="story-profile-verified"><FontAwesomeIcon icon={faCircleCheck} /> Vérifiée</span>}<button className="icon-button story-play-toggle" type="button" aria-label={storyPlaying ? 'Mettre la story en pause' : 'Reprendre la story'} onClick={() => setStoryPlaying(playing => !playing)}><FontAwesomeIcon icon={storyPlaying ? faPause : faPlay} /></button><button className="icon-button story-viewer-close" type="button" aria-label="Fermer la story" onClick={() => { window.clearTimeout(storyHoldTimer.current); setStoryViewer(null); setStoryPlaying(false); }}><FontAwesomeIcon icon={faXmark} /></button></header>
        <img className="story-photo" src={imageSource(storyViewer.image || categoryImages.services, 900)} alt={storyViewer.text || `Story de ${storyViewer.shopName}`} />
        <button className="story-zone story-zone-previous" type="button" aria-label="Story précédente" onPointerDown={handleStoryPointerDown} onPointerUp={handleStoryPointerUp} onPointerCancel={handleStoryPointerUp} onClick={() => handleStoryZoneClick(-1)} />
        <button className="story-next-zone" type="button" aria-label="Story suivante" onPointerDown={handleStoryPointerDown} onPointerUp={handleStoryPointerUp} onPointerCancel={handleStoryPointerUp} onClick={() => handleStoryZoneClick(1)} />
        <div className="story-actions"><p>{storyViewer.text}</p><div className="story-action-buttons">{activeStoryProduct && <><button className="button button-primary" type="button" onClick={() => { const item = activeStoryProduct; setStoryViewer(null); openProduct(item); }}>Voir le produit</button><button className="button button-primary" type="button" onClick={() => addToCart(activeStoryProduct)}>Commander</button></>}<button className="button button-outline favorite-button" type="button" aria-label="Ajouter aux favoris" onClick={() => activeStoryProduct && toggleSaved(activeStoryProduct)}><FontAwesomeIcon icon={faHeart} /></button><button className="button button-outline" type="button" onClick={() => { const shopId = storyViewer.shopId; setStoryViewer(null); openConversation(shopId); }}><FontAwesomeIcon icon={faCommentDots} /> Discuter</button></div><form className="story-quick-reply" onSubmit={sendStoryReply}><input aria-label="Message rapide à la boutique" value={storyReply} onChange={event => setStoryReply(event.target.value)} placeholder="Envoyer un message à la boutique…" /><button type="submit" aria-label="Envoyer le message" disabled={!storyReply.trim()}><FontAwesomeIcon icon={faPaperPlane} /></button></form></div>
      </div>
    </div>}
    {splashPhase !== 'hidden' && <div className={`startup-splash ${splashPhase === 'closing' ? 'is-closing' : ''}`} role="status" aria-label="Ouverture de SokoTN"><div className="splash-orbit splash-orbit-one" /><div className="splash-orbit splash-orbit-two" /><img className="splash-logo" src={splashLogo} alt="SokoTN Online Shop" /><span className="splash-caption">LE MARCHÉ LOCAL</span><span className="splash-progress" /><small className="splash-copyright">Copyright 2026, by Aurcops</small></div>}
    {notice && <div className="toast-message" role="status">{notice}</div>}
  </>;
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Élément racine React introuvable.');
createRoot(rootElement).render(<App />);
