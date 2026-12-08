import { Component, useEffect, useMemo, useRef, useState } from 'react';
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
  faCircleCheck,
  faCreditCard,
  faCommentDots,
  faHeart,
  faEnvelope,
  faEllipsisVertical,
  faEye,
  faEyeSlash,
  faHouse,
  faLocationDot,
  faMagnifyingGlass,
  faMinus,
  faPlus,
  faPhone,
  faRobot,
  faPaperPlane,
  faShirt,
  faShoppingBag,
  faShoppingCart,
  faStore,
  faTag,
  faTrash,
  faTruckFast,
  faUser,
  faUserPlus,
  faWandMagicSparkles,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES, CONFIG, QUARTIERS } from '../data.js';
import { fetchProducts, fetchShops, isSupabaseConfigured, mapProduct, supabase } from './lib/supabase.js';
import { AddressBook, AddressPicker, CouponWallet, ReturnCenter, SavedMobileWallets, SellerCouponManager, SellerPayoutCenter } from './components/marketplace/MarketplaceTools.jsx';
import KycUploads from './components/auth/KycUploads.jsx';
import logo from '../LOGO1 SOKO SN.jpg.jpeg';
import splashLogo from '../LOGO2 SOKO SN.png';
import '../styles.css';

const STORAGE = {
  cart: 'sokotn_cart',
  saved: 'sokotn_saved',
  profile: 'sokotn_profile',
  checkout: 'sokotn_checkout',
  certification: 'sokotn_certification',
  stories: 'sokotn_stories',
  conversations: 'sokotn_conversations',
  messageLabels: 'sokotn_message_labels',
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

const unsplash = (id, width = 900) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=82`;
const imageSource = (source, width = 900) => /^https?:\/\//i.test(source || '') ? source : unsplash(source, width);
const isDatabaseId = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || '');

function parseDeliveryZones(value) {
  const lines = String(value || '').split('\n').map(line => line.trim()).filter(Boolean);
  const zones = lines.map(line => {
    const match = line.match(/^(.+?)\s*(?::|=|—|–)\s*(\d+(?:[.,]\d+)?)\s*$/);
    if (!match) throw new Error('Chaque zone doit respecter le format « Quartier : frais en FC ».');
    const name = match[1].trim();
    const fee_fc = Number(match[2].replace(',', '.'));
    if (!name || !Number.isFinite(fee_fc) || fee_fc < 0) throw new Error('Vérifiez les quartiers et les frais de livraison.');
    return { name, fee_fc };
  });
  const unique = new Set(zones.map(zone => zone.name.toLocaleLowerCase('fr')));
  if (unique.size !== zones.length) throw new Error('Chaque quartier ne peut apparaître qu’une seule fois.');
  return zones;
}

function formatDeliveryZones(zones = []) {
  return zones.map(zone => `${zone.name} : ${zone.fee_fc}`).join('\n');
}

const productImageSource = (image, width = 900) =>
  /^(data:|blob:|https?:\/\/)/i.test(image || '') ? image : unsplash(image || categoryImages.services, width);

function getProductImages(product) {
  const images = Array.isArray(product.images)
    ? product.images.filter(image => typeof image === 'string' && image.length > 0).slice(0, 2)
    : [];
  return images.length ? images : [product.image || categoryImages[product.cat] || categoryImages.services];
}

async function submitCertification(event, { supabase, profile, setNotice, setCertification, setProfile }) {
  event.preventDefault();
  if (!supabase || !profile?.id || !profile.shopId) {
    setNotice('Connectez-vous avec un compte vendeur pour demander la certification.');
    return;
  }
  const form = new FormData(event.currentTarget);
  const businessId = String(form.get('businessId') || '').trim();
  try {
    const documents = ['kycFront', 'kycBack', 'kycSelfie'].map(name => [name, form.get(name)]);
    if (documents.some(([, file]) => !(file instanceof File) || !file.size)) throw new Error('Ajoutez les trois documents demandés.');
    if (documents.some(([, file]) => file.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'application/pdf'].includes(file.type))) throw new Error('Chaque document doit être une image JPEG/PNG ou un PDF de 10 Mo maximum.');
    const documentPaths = [];
    for (const [label, file] of documents) {
      const path = `${profile.id}/${crypto.randomUUID()}/${label}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: uploadError } = await supabase.storage.from('seller-kyc-documents').upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      documentPaths.push(path);
    }
    const { error } = await supabase.from('certification_requests').insert({
      shop_id: profile.shopId,
      business_id: businessId,
      document_paths: documentPaths
    });
    if (error) throw error;
    setCertification('review');
    setProfile(current => ({ ...current, sellerStatus: 'review', shopBusinessId: businessId }));
    setNotice('Demande de certification envoyée.');
  } catch (error) {
    console.error('Impossible de soumettre la demande de certification.', error);
    setNotice(error.message || 'La demande de certification a échoué.');
  }
}

async function publishStory(event, { supabase, profile, databaseProducts, setNotice, readStoryPhoto, imageSource, categoryImages, setStories }) {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  if (!supabase || !profile?.id || !profile.shopId) {
    setNotice('Connectez-vous avec un compte vendeur pour publier une story.');
    return;
  }
  const item = databaseProducts.find(product => product.id === form.get('product'));
  try {
    const photo = await readStoryPhoto(form.get('photo'));
    if (!photo && !item) {
      setNotice('Ajoutez une photo ou choisissez un produit.');
      return;
    }
    let imageUrl = item?.image ? imageSource(item.image) : imageSource(categoryImages.services);
    if (photo) {
      const blob = await fetch(photo).then(response => response.blob());
      const path = `${profile.id}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage.from('story-images').upload(path, blob, { contentType: 'image/jpeg' });
      if (uploadError) throw uploadError;
      imageUrl = supabase.storage.from('story-images').getPublicUrl(path).data.publicUrl;
    }
    const { data, error } = await supabase
      .from('stories')
      .insert({
        shop_id: profile.shopId,
        product_id: item?.id || null,
        image_url: imageUrl,
        text: String(form.get('text')).trim() || item?.name || 'Nouveauté du jour'
      })
      .select('*, shops!stories_shop_id_fkey(id, name)')
      .single();
    if (error) throw error;
    setStories(current => [{
      id: data.id,
      shopId: data.shop_id,
      shopName: data.shops?.name || profile.shopName || profile.name,
      profilePhoto: profile.profilePhoto || '',
      image: data.image_url,
      text: data.text,
      productId: data.product_id,
      views: Number(data.view_count || 0),
      createdAt: new Date(data.created_at).getTime()
    }, ...current]);
    formElement.reset();
    setNotice('Story publiée.');
  } catch (error) {
    console.error('Impossible de publier la story dans Supabase.', error);
    setNotice(error.message || 'La publication de la story a échoué.');
  }
}

async function submitCheckout(event, {
  orderSubmitting,
  setNotice,
  supabase,
  profile,
  cartProducts,
  setDatabaseOrders,
  setDatabaseNotifications,
  setOrderSubmitting,
  checkout,
  cashOnDelivery,
  appliedCoupon,
  setAppliedCoupon,
  setCouponCode,
  setCheckout,
  setCart
}) {
  event.preventDefault();
  if (orderSubmitting) return;
  if (!supabase || !profile?.id) {
    setNotice('Connectez-vous pour enregistrer votre commande.');
    return;
  }
  if (!cartProducts.length) {
    setNotice('Votre panier est vide.');
    return;
  }
  if (cartProducts.some(item => !isDatabaseId(item.product.id))) {
    setNotice('Le panier contient des produits de démonstration qui ne peuvent pas encore être commandés.');
    return;
  }
  if (!cashOnDelivery) {
    setNotice('Le paiement Mobile Money n’est pas encore disponible. Choisissez le paiement cash à la livraison.');
    return;
  }
  setOrderSubmitting(true);
  try {
    const { data: orderId, error } = await supabase.rpc('create_order_with_coupon', {
      p_items: cartProducts.map(item => ({ product_id: item.product.id, quantity: item.qty })),
      p_recipient_name: checkout.name,
      p_recipient_phone: checkout.phone,
      p_neighborhood: checkout.quartier,
      p_street_address: checkout.address,
      p_landmark: checkout.landmark,
      p_payment_method: cashOnDelivery ? 'cash' : 'mobile_money',
      p_operator: cashOnDelivery ? null : checkout.operator,
      p_coupon_code: appliedCoupon?.code || null
    });
    if (error) throw error;
    const [orderResult, notificationsResult] = await Promise.all([
      supabase.from('orders').select('*, order_items!order_items_order_id_fkey(*, products!order_items_product_id_fkey(shop_id))').eq('id', orderId).single(),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)
    ]);
    if (orderResult.error) {
      console.error('La commande est enregistrée, mais son résumé est indisponible.', orderResult.error);
    }
    setCheckout(current => ({
      ...current,
      orderId,
      paymentStage: cashOnDelivery ? 'cash-confirmed' : 'pending'
    }));
    if (orderResult.data) setDatabaseOrders(current => [orderResult.data, ...current.filter(order => order.id !== orderId)]);
    if (!notificationsResult.error) setDatabaseNotifications(notificationsResult.data);
    setCart([]);
    setAppliedCoupon(null);
    setCouponCode('');
    setNotice('Votre commande a été enregistrée.');
  } catch (error) {
    console.error('Impossible d’enregistrer la commande dans Supabase.', error);
    setNotice(error.message || 'La commande n’a pas pu être enregistrée.');
  } finally {
    setOrderSubmitting(false);
  }
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Le fichier image est illisible.'));
    };
    reader.onerror = () => reject(reader.error || new Error('Impossible de lire ce fichier image.'));
    reader.readAsDataURL(file);
  });
}

async function prepareProductImage(file) {
  const source = await readImageFile(file);
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error('Impossible de décoder cette image.'));
    image.src = source;
  });
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('Les dimensions de cette image sont invalides.');

  const maxDimension = 1200;
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Le traitement des images est indisponible.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.78);
}

function ProductStatusStory({ product, isDuplicate, onOpen }) {
  const images = getProductImages(product);
  const [imageIndex, setImageIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const shopName = product.shopName || 'Boutique';

  useEffect(() => {
    if (images.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = window.setInterval(() => {
      setImageIndex(index => (index + 1) % images.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [images.length, paused, product.id]);

  return (
    <button
      className="status-item"
      type="button"
      role="listitem"
      tabIndex={isDuplicate ? -1 : undefined}
      aria-label={`Voir le statut de ${product.name}, ${money(product.price)}${images.length > 1 ? `, ${images.length} photos` : ''}`}
      onClick={() => onOpen(product)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="status-story">
        <img
          key={`${product.id}-${imageIndex}`}
          className="status-story-image"
          src={productImageSource(images[imageIndex], 400)}
          alt=""
          loading="lazy"
          onError={event => {
            if (event.currentTarget.dataset.fallback) return;
            event.currentTarget.dataset.fallback = 'true';
            event.currentTarget.src = productImageSource(categoryImages[product.cat] || categoryImages.services, 400);
          }}
        />
        <span className="status-story-shade" />
        <span className="status-story-progress" aria-hidden="true">
          {images.map((image, index) => (
            <i className={index === imageIndex ? 'is-active' : index < imageIndex ? 'is-viewed' : ''} key={`${product.id}-${index}`}><span /></i>
          ))}
        </span>
        <span className="status-story-shop">
          <span className="status-shop-mark">{shopName.charAt(0)}</span>
          <span>{shopName}</span>
        </span>
        <span className="status-story-copy">
          <span className="status-story-label">À découvrir</span>
          <span className="status-story-name">{product.name}</span>
          <span className="status-story-price">{money(product.price)}</span>
        </span>
      </span>
    </button>
  );
}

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

function normalizeSearchText(value) {
  return String(value || '').toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function normalizeDrcPhone(value) {
  const compact = String(value || '').trim().replace(/[\s().-]/g, '');
  if (!/^\+?\d+$/.test(compact)) return '';

  const digits = compact.replace(/^\+/, '');
  if (/^243\d{9}$/.test(digits)) return `+${digits}`;
  if (/^0\d{9}$/.test(digits)) return `+243${digits.slice(1)}`;
  if (/^\d{9}$/.test(digits)) return `+243${digits}`;
  return '';
}

function isEmailDeliveryError(error) {
  const detail = `${error?.code || ''} ${error?.message || ''}`.toLowerCase();
  return /error sending confirmation email|could not send email/.test(detail)
    || (error?.code === 'unexpected_failure' && error?.status === 500);
}

function PasswordField({ label, id, className = '', ...inputProps }) {
  const [visible, setVisible] = useState(false);
  return <div className={`auth-password-field ${className}`.trim()}>
    <label htmlFor={id}>{label}</label>
    <span className="auth-password-control">
      <input {...inputProps} id={id} type={visible ? 'text' : 'password'} />
      <button
        className="auth-password-toggle"
        type="button"
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        aria-pressed={visible}
        aria-controls={id}
        onClick={() => setVisible(current => !current)}
      >
        <FontAwesomeIcon icon={visible ? faEyeSlash : faEye} />
      </button>
    </span>
  </div>;
}

async function fetchUserProfile(user) {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();
  if (error) throw error;

  let shop = null;
  if (profile.role === 'vendeur') {
    const result = await supabase.from('shops').select('*').eq('owner_id', user.id).single();
    if (result.error) throw result.error;
    shop = result.data;
  }

  return {
    id: user.id,
    name: profile.full_name,
    email: user.email,
    type: profile.role,
    phone: profile.phone,
    authProvider: user.identities?.some(identity => identity.provider === 'google')
      ? 'google'
      : user.app_metadata?.provider || '',
    homeAddress: profile.home_address,
    profilePhoto: profile.avatar_url || '',
    shopName: shop?.name || '',
    shopId: shop?.id || '',
    shopPhone: shop?.phone || '',
    shopLocation: shop?.location || '',
    shopAddress: shop?.address || '',
    shopCategory: shop?.category_id || '',
    shopDescription: shop?.description || '',
    shopServices: shop?.services || '',
    shopLogo: shop?.logo_url || '',
    shopDeliveryPolicy: shop?.delivery_policy || '',
    shopDeliveryZones: Array.isArray(shop?.delivery_zones) ? shop.delivery_zones : [],
    shopPrivacyPolicy: shop?.privacy_policy || '',
    shopAcceptsCash: shop?.accepts_cash ?? true,
    shopAcceptsMobileMoney: Boolean(shop?.accepts_mobile_money),
    shopAcceptsCredit: Boolean(shop?.accepts_credit),
    shopLatitude: shop?.latitude ?? null,
    shopLongitude: shop?.longitude ?? null,
    shopBusinessId: shop?.business_id || '',
    sellerStatus: shop?.certification_status || 'none',
    shopAI: {
      enabled: Boolean(shop?.ai_enabled),
      instructions: shop?.ai_instructions || '',
      policy: shop?.ai_privacy_policy || ''
    }
  };
}

const USD_RATE = 2400;
const USD_RATE_DATE = 'Taux fixe SokoTN';

function openStreetMapEmbed(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  const span = 0.018;
  const bbox = `${lon - span},${lat - span},${lon + span},${lat + span}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat},${lon}`;
}

function getRoute() {
  const hash = location.hash.replace(/^#/, '');
  const hashQuery = hash.startsWith('/')
    ? hash.slice(hash.indexOf('?') + 1)
    : hash;
  const callbackParams = new URLSearchParams(`${location.search.replace(/^\?/, '')}&${hashQuery}`);
  if (['access_token', 'refresh_token', 'error', 'error_description', 'code'].some(key => callbackParams.has(key))
    || callbackParams.get('type') === 'recovery') {
    return { page: 'compte', id: '' };
  }
  const [page = '', id = ''] = location.hash.replace(/^#\/?/, '').split('/');
  return { page: page || 'accueil', id: decodeURIComponent(id) };
}

function getAuthCallbackNotice() {
  const hash = location.hash.replace(/^#/, '');
  const hashQuery = hash.startsWith('/')
    ? hash.slice(hash.indexOf('?') + 1)
    : hash;
  const callbackParams = new URLSearchParams(`${location.search.replace(/^\?/, '')}&${hashQuery}`);
  const error = callbackParams.get('error');
  if (!error) return '';
  return error === 'access_denied'
    ? 'Connexion Google annulée. Vous pouvez réessayer ou utiliser votre adresse e-mail.'
    : 'Google n’a pas pu connecter votre compte. Réessayez ou utilisez votre adresse e-mail.';
}

function App() {
  const [route, setRoute] = useState(getRoute);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchBox, setActiveSearchBox] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [sort, setSort] = useState('popular');
  const [cart, setCart] = useState([]);
  const [saved, setSaved] = useState([]);
  const [profile, setProfile] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(Boolean(supabase));
  const [accountSubmitting, setAccountSubmitting] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const [confirmationResending, setConfirmationResending] = useState(false);
  const [confirmationCode, setConfirmationCode] = useState('');
  const [confirmationSubmitting, setConfirmationSubmitting] = useState(false);
  const [confirmationError, setConfirmationError] = useState('');
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState('');
  const [databaseProducts, setDatabaseProducts] = useState([]);
  const [databaseShops, setDatabaseShops] = useState([]);
  const [databaseAddresses, setDatabaseAddresses] = useState([]);
  const [followedShops, setFollowedShops] = useState([]);
  const [savedMobileWallets, setSavedMobileWallets] = useState([]);
  const [activeCoupons, setActiveCoupons] = useState([]);
  const [accountReturns, setAccountReturns] = useState([]);
  const [sellerPayoutRequests, setSellerPayoutRequests] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState(supabase ? 'loading' : 'unconfigured');
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [selectedShop, setSelectedShop] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [deliveryFilter, setDeliveryFilter] = useState('');
  const [databaseConversations, setDatabaseConversations] = useState([]);
  const databaseConversationsRef = useRef(databaseConversations);
  databaseConversationsRef.current = databaseConversations;
  const [databaseOrders, setDatabaseOrders] = useState([]);
  const [ordersRefreshing, setOrdersRefreshing] = useState(false);
  const [orderUpdatingId, setOrderUpdatingId] = useState('');
  const [databaseNotifications, setDatabaseNotifications] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productReviews, setProductReviews] = useState([]);
  const [reviewStatus, setReviewStatus] = useState('idle');
  const [reviewEligibility, setReviewEligibility] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewRefresh, setReviewRefresh] = useState(0);
  const [sellerProductEditing, setSellerProductEditing] = useState(null);
  const [accountMode, setAccountMode] = useState('login');
  const [accountType, setAccountType] = useState('client');
  const [authFormVersion, setAuthFormVersion] = useState(0);
  const authRequestEpoch = useRef(0);
  const [authProviderLoading, setAuthProviderLoading] = useState(false);
  const [notice, setNotice] = useState(getAuthCallbackNotice);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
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
  const [stories, setStories] = useState([]);
  const [storiesLoading, setStoriesLoading] = useState(Boolean(supabase));
  const [displayCurrency, setDisplayCurrency] = useState(() => readStorage(STORAGE.currency, 'FC'));
  const [messageSearch, setMessageSearch] = useState('');
  const [activeConversation, setActiveConversation] = useState(() => getRoute().page === 'messages' ? getRoute().id : '');
  const [conversationMessages, setConversationMessages] = useState({});
  const [messageLabels, setMessageLabels] = useState([]);
  const [conversationLabelMembers, setConversationLabelMembers] = useState({});
  const [hiddenConversationIds, setHiddenConversationIds] = useState([]);
  const [selectedConversations, setSelectedConversations] = useState([]);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [categoryComposer, setCategoryComposer] = useState(false);
  const [categoryNameDraft, setCategoryNameDraft] = useState('');
  const [categoryConversationDraft, setCategoryConversationDraft] = useState([]);
  const [pendingStoryContext, setPendingStoryContext] = useState(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [messageFilter, setMessageFilter] = useState('all');
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileSyncStatus, setProfileSyncStatus] = useState('idle');
  const profileSaveRequested = useRef(false);
  const [storyQueue, setStoryQueue] = useState([]);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [cashOnDelivery, setCashOnDelivery] = useState(true);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  useEffect(() => {
    const closeTimer = window.setTimeout(() => setSplashPhase('closing'), 650);
    const removeTimer = window.setTimeout(() => setSplashPhase('hidden'), 1050);
    return () => { window.clearTimeout(closeTimer); window.clearTimeout(removeTimer); };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const nextRoute = getRoute();
      setRoute(nextRoute);
      if (nextRoute.page === 'messages') setActiveConversation(nextRoute.id);
      setMenuOpen(false);
      setSearchOpen(false);
      setSelectedProduct(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setCatalogStatus('unconfigured');
      return undefined;
    }

    let active = true;
    setCatalogStatus('loading');
    Promise.all([fetchProducts(), fetchShops()])
      .then(([items, shops]) => {
        if (!active) return;
        setDatabaseProducts(items);
        setDatabaseShops(shops);
        setCatalogStatus('ready');
      })
      .catch(error => {
        console.error('Impossible de charger le catalogue Supabase.', error);
        if (active) setCatalogStatus('error');
      });

    return () => { active = false; };
  }, [catalogRetry]);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    supabase.from('coupons')
      .select('id, shop_id, code, discount_type, discount_value, minimum_subtotal_fc, maximum_discount_fc, max_uses, usage_count, starts_at, expires_at, shops!coupons_shop_id_fkey(name)')
      .then(({ data, error }) => {
        if (error) throw error;
        if (active) setActiveCoupons(data || []);
      })
      .catch(error => console.info('Les offres promotionnelles seront disponibles après la migration marketplace.', error));
    return () => { active = false; };
  }, [catalogRetry]);

  useEffect(() => {
    if (!supabase || !profile?.id) {
      setDatabaseAddresses([]);
      setFollowedShops([]);
      setSavedMobileWallets([]);
      setAccountReturns([]);
      setSellerPayoutRequests([]);
      return undefined;
    }
    let active = true;
    const loadAccountTools = async () => {
      const requests = [
        supabase.from('addresses').select('*').eq('user_id', profile.id).order('is_default', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('shop_follows').select('shop_id, shops!shop_follows_shop_id_fkey(id, name, logo_url, location, description)').eq('follower_id', profile.id).order('created_at', { ascending: false }),
        supabase.from('saved_mobile_wallets').select('*').eq('user_id', profile.id).order('is_default', { ascending: false }),
        profile.type === 'vendeur'
          ? supabase.from('order_returns').select('*, orders!order_returns_order_id_fkey(id, created_at)').eq('shop_id', profile.shopId).order('created_at', { ascending: false })
          : supabase.from('order_returns').select('*, orders!order_returns_order_id_fkey(id, created_at)').eq('buyer_id', profile.id).order('created_at', { ascending: false })
      ];
      if (profile.type === 'vendeur') requests.push(supabase.from('seller_payout_requests').select('*').eq('seller_id', profile.id).order('created_at', { ascending: false }));
      const results = await Promise.allSettled(requests);
      if (!active) return;
      const dataAt = index => results[index]?.status === 'fulfilled' && !results[index].value.error ? results[index].value.data || [] : [];
      setDatabaseAddresses(dataAt(0));
      setFollowedShops(dataAt(1));
      setSavedMobileWallets(dataAt(2));
      setAccountReturns(dataAt(3));
      if (profile.type === 'vendeur') setSellerPayoutRequests(dataAt(4));
    };
    void loadAccountTools();
    return () => { active = false; };
  }, [profile?.id, profile?.shopId, profile?.type]);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    let lastSessionUserId;
    let sessionEpoch = 0;

    const loadStories = async () => {
      try {
        const { data, error } = await supabase
          .from('stories')
          .select('*, shops!stories_shop_id_fkey(id, name, logo_url)')
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false });
        if (error) throw error;
        if (active) {
          setStories(current => [
            ...data.map(story => ({
              id: story.id,
              shopId: story.shop_id,
              shopName: story.shops?.name || 'Boutique',
              profilePhoto: story.shops?.logo_url || '',
              image: story.image_url,
              text: story.text,
              productId: story.product_id,
              views: Number(story.view_count || 0),
              createdAt: new Date(story.created_at).getTime()
            })),
            ...current.filter(story => !data.some(remote => remote.id === story.id))
          ]);
          setStoriesLoading(false);
        }
      } catch (error) {
        console.error('Impossible de charger les stories Supabase.', error);
        if (active) {
          setStoriesLoading(false);
          setNotice('Les stories ne sont pas disponibles pour le moment.');
        }
      }
    };

    const applySession = async session => {
      const userId = session?.user?.id || null;
      if (userId === lastSessionUserId) return;
      lastSessionUserId = userId;
      const currentEpoch = ++sessionEpoch;
      if (!session?.user) {
        if (active) {
          setProfile(null);
          setSessionLoading(false);
          setCart([]);
          setSaved([]);
          setDatabaseConversations([]);
          setMessageLabels([]);
          setConversationLabelMembers({});
          setHiddenConversationIds([]);
          setDatabaseOrders([]);
          setDatabaseNotifications([]);
        }
        return;
      }
      try {
        const nextProfile = await fetchUserProfile(session.user);
        if (active && currentEpoch === sessionEpoch) {
          setProfile(nextProfile);
          setSessionLoading(false);
          setCertification(nextProfile.sellerStatus);
          const { data, error } = await supabase
            .from('favorites')
            .select('product_id')
            .eq('user_id', session.user.id);
          if (error) throw error;
          if (!active || currentEpoch !== sessionEpoch) return;
          setSaved(data.map(item => item.product_id));
          const cartResult = await supabase
            .from('cart_items')
            .select('product_id, quantity')
            .eq('user_id', session.user.id);
          if (cartResult.error) throw cartResult.error;
          if (!active || currentEpoch !== sessionEpoch) return;
          setCart(cartResult.data.map(item => ({ id: item.product_id, qty: item.quantity })));
          const conversationsResult = await supabase
            .from('conversations')
            .select('*, shops!conversations_shop_id_fkey(id, name, location, phone, owner_id, ai_enabled), messages!messages_conversation_id_fkey(*)')
            .order('created_at', { ascending: false });
          if (conversationsResult.error) throw conversationsResult.error;
          if (!active || currentEpoch !== sessionEpoch) return;
          const conversations = conversationsResult.data.map(conversation => {
            const orderedMessages = (conversation.messages || [])
              .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
            return {
              ...conversation,
              unreadCount: orderedMessages.filter(message => message.sender_id !== session.user.id && !message.read_at).length,
              lastActivityAt: orderedMessages.at(-1)?.created_at || conversation.created_at,
              messages: orderedMessages.map(message => ({
                id: message.id,
                role: message.sender_id === session.user.id
                  ? (nextProfile.type === 'vendeur' ? 'seller' : 'client')
                  : (nextProfile.type === 'vendeur' ? 'client' : 'seller'),
                text: message.body,
                at: message.created_at,
                ai: message.is_automated,
                storyContext: message.story_snapshot?.id ? message.story_snapshot : null
              }))
            };
          }).sort((a, b) => new Date(b.lastActivityAt) - new Date(a.lastActivityAt));
          setDatabaseConversations(conversations);
          const [labelsResult, membershipsResult, statesResult] = await Promise.all([
            supabase.from('conversation_labels').select('id, name').eq('owner_id', session.user.id).order('created_at'),
            supabase.from('conversation_label_members').select('label_id, conversation_id').eq('owner_id', session.user.id),
            supabase.from('conversation_user_states').select('conversation_id').eq('user_id', session.user.id).not('hidden_at', 'is', null)
          ]);
          if (labelsResult.error) throw labelsResult.error;
          if (membershipsResult.error) throw membershipsResult.error;
          if (statesResult.error) throw statesResult.error;
          if (!active || currentEpoch !== sessionEpoch) return;
          setMessageLabels(labelsResult.data);
          setConversationLabelMembers(membershipsResult.data.reduce((labels, membership) => {
            labels[membership.conversation_id] ||= [];
            labels[membership.conversation_id].push(membership.label_id);
            return labels;
          }, {}));
          setHiddenConversationIds(statesResult.data.map(state => state.conversation_id));
          const [ordersResult, notificationsResult] = await Promise.all([
            supabase
              .from('orders')
              .select('*, order_items!order_items_order_id_fkey(*, products!order_items_product_id_fkey(shop_id))')
              .order('created_at', { ascending: false }),
            supabase
              .from('notifications')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(50)
          ]);
          if (ordersResult.error) throw ordersResult.error;
          if (notificationsResult.error) throw notificationsResult.error;
          if (!active || currentEpoch !== sessionEpoch) return;
          setDatabaseOrders(ordersResult.data);
          setDatabaseNotifications(notificationsResult.data);
        }
      } catch (error) {
        console.error('Impossible de charger le profil Supabase.', error);
        if (active && currentEpoch === sessionEpoch) {
          lastSessionUserId = undefined;
          setSessionLoading(false);
          setNotice('Impossible de charger votre profil pour le moment.');
        }
      }
    };

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        return applySession(data.session);
      })
      .catch(error => {
        console.error('Impossible de restaurer la session Supabase.', error);
        if (active) {
          setSessionLoading(false);
          setNotice('La connexion a échoué. Vérifiez votre accès à Internet et réessayez.');
        }
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        resetAuthForm({ mode: 'login', recoveryMode: 'update' });
        navigate('#/compte');
      }
      window.setTimeout(() => { void applySession(session); }, 0);
    });
    void loadStories();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!supabase || !profile?.id) return undefined;

    const channel = supabase
      .channel(`messages:${profile.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages'
      }, payload => {
        const message = payload.new;
        if (message.sender_id === profile.id) return;

        const conversation = databaseConversationsRef.current.find(item => item.id === message.conversation_id);
        if (!conversation) return;

        const isOpen = route.page === 'messages'
          && (profile.type === 'vendeur' ? route.id === conversation.id : route.id === conversation.shop_id);
        const storyContext = message.story_snapshot?.id ? message.story_snapshot : null;
        const incoming = {
          id: message.id,
          role: profile.type === 'vendeur' ? 'client' : 'seller',
          text: message.body,
          at: message.created_at,
          ai: message.is_automated,
          storyContext
        };

        setDatabaseConversations(current => current.map(item => {
          if (item.id !== message.conversation_id || item.messages.some(existing => existing.id === message.id)) return item;
          return {
            ...item,
            unreadCount: isOpen ? item.unreadCount : item.unreadCount + 1,
            lastActivityAt: message.created_at,
            messages: [...item.messages, incoming]
          };
        }).sort((a, b) => new Date(b.lastActivityAt || b.created_at) - new Date(a.lastActivityAt || a.created_at)));

        if (isOpen) {
          void supabase.from('messages').update({ read_at: new Date().toISOString() })
            .eq('id', message.id)
            .then(({ error }) => {
              if (error) console.error('Impossible de marquer le nouveau message comme lu.', error);
            });
        }
      })
      .subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('La réception en direct des messages est indisponible.', status);
        }
      });

    return () => { void supabase.removeChannel(channel); };
  }, [profile?.id, profile?.type, route.id, route.page]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!selectedProduct || !supabase || !isDatabaseId(selectedProduct.id)) {
      setProductReviews([]);
      setReviewEligibility('');
      setReviewStatus('ready');
      return undefined;
    }

    let active = true;
    setReviewStatus('loading');
    setProductReviews([]);
    setReviewEligibility('');

    const loadReviews = async () => {
      try {
        const { data: reviews, error: reviewsError } = await supabase
          .from('product_reviews')
          .select('id, order_id, rating, comment, created_at')
          .eq('product_id', selectedProduct.id)
          .order('created_at', { ascending: false })
          .limit(30);
        if (reviewsError) throw reviewsError;

        let eligibleOrder = '';
        if (profile?.id && profile.type === 'client') {
          const { data: deliveredOrders, error: ordersError } = await supabase
            .from('orders')
            .select('id')
            .eq('buyer_id', profile.id)
            .eq('status', 'delivered');
          if (ordersError) throw ordersError;

          if (deliveredOrders.length) {
            const orderIds = deliveredOrders.map(order => order.id);
            const { data: matchingItems, error: itemsError } = await supabase
              .from('order_items')
              .select('order_id')
              .in('order_id', orderIds)
              .eq('product_id', selectedProduct.id);
            if (itemsError) throw itemsError;

            const reviewedOrders = new Set(reviews.map(review => review.order_id));
            eligibleOrder = matchingItems.find(item => !reviewedOrders.has(item.order_id))?.order_id || '';
          }
        }

        if (active) {
          setProductReviews(reviews);
          setReviewEligibility(eligibleOrder);
          setReviewStatus('ready');
        }
      } catch (error) {
        console.error('Impossible de charger les avis vérifiés.', error);
        if (active) setReviewStatus('error');
      }
    };

    void loadReviews();
    return () => { active = false; };
  }, [profile?.id, profile?.type, reviewRefresh, selectedProduct?.id]);

  useEffect(() => { localStorage.setItem(STORAGE.cart, JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem(STORAGE.saved, JSON.stringify(saved)); }, [saved]);
  useEffect(() => { localStorage.setItem(STORAGE.checkout, JSON.stringify(checkout)); }, [checkout]);
  useEffect(() => { localStorage.setItem(STORAGE.certification, certification); }, [certification]);
  useEffect(() => {
    const pruneExpiredStories = () => setStories(current => current.filter(story => Date.now() - (story.createdAt || 0) < 24 * 60 * 60 * 1000));
    const timer = window.setInterval(pruneExpiredStories, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { localStorage.setItem(STORAGE.currency, JSON.stringify(displayCurrency)); }, [displayCurrency]);
  useEffect(() => {
    const timer = window.setInterval(() => setSlideIndex(index => (index + 1) % 3), 5200);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!storyViewer) return undefined;
    const timer = window.setTimeout(() => {
      if (activeStoryIndex < storyQueue.length - 1) setActiveStoryIndex(index => index + 1);
      else setStoryViewer(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [storyViewer, activeStoryIndex, storyQueue.length]);
  useEffect(() => {
    if (!selectedProduct && !storyViewer && !menuOpen) return undefined;
    const closeOverlays = event => {
      if (event.key === 'Escape') {
        setSelectedProduct(null);
        setSellerChat(false);
        setStoryViewer(null);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', closeOverlays);
    return () => window.removeEventListener('keydown', closeOverlays);
  }, [menuOpen, selectedProduct, storyViewer]);
  useEffect(() => {
    if (!supabase || !profile?.id) return undefined;
    let active = true;
    const saveProfile = async () => {
      setProfileSyncStatus('saving');
      let avatarUrl = profile.profilePhoto || '';
      if (avatarUrl.startsWith('data:')) {
        const blob = await fetch(avatarUrl).then(response => response.blob());
        const path = `${profile.id}/profile/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from('story-images')
          .upload(path, blob, { contentType: 'image/jpeg' });
        if (uploadError) throw uploadError;
        avatarUrl = supabase.storage.from('story-images').getPublicUrl(path).data.publicUrl;
        setProfile(current => current?.id === profile.id ? { ...current, profilePhoto: avatarUrl } : current);
      }
      const { data: savedProfile, error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: profile.name || '',
          phone: profile.phone || '',
          home_address: profile.homeAddress || '',
          avatar_url: avatarUrl
        })
        .eq('id', profile.id)
        .select('id')
        .maybeSingle();
      if (profileError) throw profileError;
      if (!savedProfile) throw new Error('Le profil n’a pas été retrouvé dans Supabase.');

      if (profile.type === 'vendeur') {
        let shopLogoUrl = profile.shopLogo || '';
        if (shopLogoUrl.startsWith('data:')) {
          const blob = await fetch(shopLogoUrl).then(response => response.blob());
          const path = `${profile.id}/shops/${crypto.randomUUID()}.jpg`;
          const { error: logoUploadError } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' });
          if (logoUploadError) throw logoUploadError;
          shopLogoUrl = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
          setProfile(current => current?.id === profile.id ? { ...current, shopLogo: shopLogoUrl } : current);
        }
        const { data: savedShop, error: shopError } = await supabase
          .from('shops')
          .update({
            name: profile.shopName || '',
            phone: profile.shopPhone || '',
            location: profile.shopLocation || '',
            address: profile.shopAddress || '',
            category_id: profile.shopCategory || null,
            description: profile.shopDescription || '',
            services: profile.shopServices || '',
            business_id: profile.shopBusinessId || '',
            ai_enabled: Boolean(profile.shopAI?.enabled),
            ai_instructions: profile.shopAI?.instructions || '',
            ai_privacy_policy: profile.shopAI?.policy || '',
            logo_url: shopLogoUrl,
            delivery_policy: profile.shopDeliveryPolicy || '',
            delivery_zones: profile.shopDeliveryZones || [],
            privacy_policy: profile.shopPrivacyPolicy || '',
            accepts_cash: Boolean(profile.shopAcceptsCash),
            accepts_mobile_money: Boolean(profile.shopAcceptsMobileMoney),
            accepts_credit: Boolean(profile.shopAcceptsCredit),
            latitude: profile.shopLatitude === '' ? null : profile.shopLatitude,
            longitude: profile.shopLongitude === '' ? null : profile.shopLongitude
          })
          .eq('owner_id', profile.id)
          .select('id')
          .maybeSingle();
        if (shopError) throw shopError;
        if (!savedShop) throw new Error('La boutique associée à ce compte est introuvable.');
      }
      if (active) {
        setProfileSyncStatus('saved');
        if (profileSaveRequested.current) {
          profileSaveRequested.current = false;
          setProfileEditing(false);
          setNotice('Profil et boutique enregistrés.');
        }
      }
    };

    void saveProfile().catch(error => {
      console.error('Impossible de synchroniser le profil Supabase.', error);
      if (active) {
        setProfileSyncStatus('error');
        if (profileSaveRequested.current) profileSaveRequested.current = false;
        setNotice('Les modifications ne sont pas enregistrées. Vérifiez les champs et réessayez.');
      }
    });
    return () => { active = false; };
  }, [profile]);

  const products = databaseProducts;
  const priceLabel = value => displayCurrency === 'USD'
    ? `$${(Number(value || 0) / USD_RATE).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : money(value);
  const productImages = product => [...new Set([product.image, ...(product.images || [])].filter(image => typeof image === 'string' && image.length > 0))];
  const visibleStories = stories
    .filter(story => Date.now() - (story.createdAt || 0) < 24 * 60 * 60 * 1000)
    .filter(story => !supabase || isDatabaseId(story.id));
  const storyList = visibleStories;

  const cartCount = cart.reduce((total, item) => total + (products.some(product => product.id === item.id) ? item.qty : 0), 0);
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
      const normalized = normalizeSearchText(query);
      result = normalized
        ? result.filter(product => normalizeSearchText(`${product.name} ${product.desc || ''} ${product.shopName || ''} ${product.cat || ''}`).includes(normalized))
        : [];
    }
    if (minimumPrice !== '') result = result.filter(product => Number(product.price) >= Number(minimumPrice));
    if (maximumPrice !== '') result = result.filter(product => Number(product.price) <= Number(maximumPrice));
    if (selectedShop) result = result.filter(product => product.shopId === selectedShop);
    if (inStockOnly) result = result.filter(product => product.stock != null && Number(product.stock) > 0);
    if (deliveryFilter === 'same-day') result = result.filter(product => product.delivery?.sameDay);
    if (deliveryFilter === 'scheduled') result = result.filter(product => !product.delivery?.sameDay);
    if (sort === 'cheap') result.sort((a, b) => a.price - b.price);
    if (sort === 'expensive') result.sort((a, b) => b.price - a.price);
    return result;
  }, [activeCategory, deliveryFilter, inStockOnly, maximumPrice, minimumPrice, products, query, route.id, route.page, selectedShop, sort, subcategory]);

  const featuredProducts = useMemo(() => products.slice(0, 4), [products]);
  const searchSuggestions = useMemo(() => {
    const term = normalizeSearchText(query);
    if (!term) return { products: [], shops: [], categories: [] };
    const matchingProducts = products.filter(product =>
      normalizeSearchText(`${product.name} ${product.desc || ''} ${product.shopName || ''} ${product.cat || ''}`).includes(term)
    );
    const shops = [...new Map(products
      .filter(product => product.shopId && product.shopName && normalizeSearchText(product.shopName).includes(term))
      .map(product => [product.shopId, { id: product.shopId, name: product.shopName }])).values()].slice(0, 2);
    return {
      products: matchingProducts.slice(0, 4),
      shops,
      categories: MENU_CATEGORIES.filter(category => normalizeSearchText(category.label).includes(term)).slice(0, 3)
    };
  }, [products, query]);

  function navigate(href) {
    if (location.hash === href) setRoute(getRoute());
    else location.hash = href;
  }

  function openCategory(category, child = 'Tout voir') {
    setSearchOpen(false);
    setSubcategory(child);
    setSort('popular');
    navigate(`#/categorie/${category.id}`);
  }

  function openStore(shopId) {
    setSearchOpen(false);
    navigate(`#/boutique/${encodeURIComponent(shopId)}`);
  }

  function openStoriesFor(story) {
    const queue = storyList.filter(item => item.shopId === story.shopId);
    setStoryQueue(queue.length ? queue : [story]);
    setActiveStoryIndex(Math.max(0, queue.findIndex(item => item.id === story.id)));
    setStoryViewer(story);
    if (supabase && profile?.id && isDatabaseId(story.id)) void supabase.rpc('record_story_view', { p_story_id: story.id }).then(({ error }) => { if (error) console.info('Les statistiques de stories nécessitent la migration marketplace.'); });
  }

  function moveStory(direction = 1) {
    const nextIndex = activeStoryIndex + direction;
    if (nextIndex < 0) return;
    if (nextIndex >= storyQueue.length) { setStoryViewer(null); return; }
    setActiveStoryIndex(nextIndex);
    setStoryViewer(storyQueue[nextIndex]);
    const nextStory = storyQueue[nextIndex];
    if (supabase && profile?.id && isDatabaseId(nextStory.id)) void supabase.rpc('record_story_view', { p_story_id: nextStory.id }).then(({ error }) => { if (error) console.info('Les statistiques de stories nécessitent la migration marketplace.'); });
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
    setSearchOpen(false);
    setSelectedImageIndex(0);
    setSelectedProduct(product);
    if (supabase && profile?.id && isDatabaseId(product.id)) void supabase.rpc('record_product_view', { p_product_id: product.id }).then(({ error }) => { if (error) console.info('Les statistiques produits nécessitent la migration marketplace.'); });
  }

  async function toggleShopFollow(shop) {
    if (!profile?.id || profile.type !== 'client') {
      setNotice('Connectez-vous avec un compte client pour suivre cette boutique.');
      return;
    }
    const exists = followedShops.some(item => item.shop_id === shop.id);
    try {
      const result = exists
        ? await supabase.from('shop_follows').delete().eq('follower_id', profile.id).eq('shop_id', shop.id)
        : await supabase.from('shop_follows').insert({ follower_id: profile.id, shop_id: shop.id });
      if (result.error) throw result.error;
      setFollowedShops(current => exists ? current.filter(item => item.shop_id !== shop.id) : [{ shop_id: shop.id, shops: shop }, ...current]);
      setNotice(exists ? `Vous ne suivez plus ${shop.name}.` : `Vous suivez maintenant ${shop.name}.`);
    } catch (error) {
      console.error('Impossible de modifier les boutiques suivies.', error);
      setNotice('Impossible de mettre à jour votre abonnement. Vérifiez que la migration marketplace est installée.');
    }
  }

  function openConversation(shopId, storyContext = null) {
    setActiveConversation(shopId);
    setPendingStoryContext(storyContext);
    if (storyContext) setMessageDraft(`Bonjour, je vous contacte au sujet de cette story.`);
    const conversation = databaseConversations.find(item => profile?.type === 'vendeur'
      ? item.id === shopId
      : item.shop_id === shopId);
    if (conversation && supabase && profile?.id) {
      void supabase.from('messages').update({ read_at: new Date().toISOString() })
        .eq('conversation_id', conversation.id)
        .neq('sender_id', profile.id)
        .is('read_at', null)
        .then(({ error }) => {
          if (error) console.error('Impossible de marquer les messages comme lus.', error);
          else setDatabaseConversations(current => current.map(item => item.id === conversation.id
            ? { ...item, unreadCount: 0, messages: item.messages.map(message => message.role === (profile.type === 'vendeur' ? 'client' : 'seller') ? { ...message, readAt: new Date().toISOString() } : message) }
            : item));
        });
    }
    navigate(`#/messages/${shopId}`);
  }

  function sendConversationMessage(event) {
    event.preventDefault();
    const text = messageDraft.trim();
    if (!text || !activeConversation) return;
    if (supabase && profile?.id) {
      const currentRemoteConversation = databaseConversations.find(conversation =>
        profile.type === 'vendeur'
          ? conversation.id === activeConversation
          : conversation.shop_id === activeConversation
      );
      const selectedRemoteShop = databaseShops.find(shop => shop.id === activeConversation);
      if (currentRemoteConversation || selectedRemoteShop) {
        void sendRemoteMessage(text, currentRemoteConversation, selectedRemoteShop, pendingStoryContext);
        return;
      }
    }
    setNotice('Connectez-vous pour envoyer et conserver vos messages.');
  }

  async function sendRemoteMessage(text, currentConversation, selectedShop, storyContext = null) {
    let conversation = currentConversation;
    try {
      if (!conversation && profile?.type !== 'vendeur' && selectedShop) {
        const { data: shop, error: shopError } = await supabase
          .from('shops')
          .select('id, owner_id')
          .eq('id', selectedShop.id)
          .single();
        if (shopError) throw shopError;
        const { data: existing, error: lookupError } = await supabase
          .from('conversations')
          .select('id, customer_id, seller_id, shop_id, shops!conversations_shop_id_fkey(id, name, location, phone, owner_id, ai_enabled)')
          .eq('customer_id', profile.id)
          .eq('shop_id', shop.id)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (existing) {
          conversation = { ...existing, messages: [] };
        } else {
          const { data, error } = await supabase
            .from('conversations')
            .insert({ customer_id: profile.id, seller_id: shop.owner_id, shop_id: shop.id })
            .select('id, customer_id, seller_id, shop_id, shops!conversations_shop_id_fkey(id, name, location, phone, owner_id, ai_enabled)')
            .single();
          if (error) throw error;
          conversation = { ...data, messages: [] };
        }
      }
      if (!conversation) {
        setNotice('Cette conversation est introuvable.');
        return;
      }

      const { data: message, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversation.id,
          sender_id: profile.id,
          body: text,
          story_id: storyContext?.id || null,
          story_snapshot: storyContext ? {
            id: storyContext.id,
            shopId: storyContext.shopId,
            shopName: storyContext.shopName,
            image: storyContext.image,
            text: storyContext.text,
            productId: storyContext.productId
          } : {}
        })
        .select('*')
        .single();
      if (error) throw error;
      const role = profile.type === 'vendeur' ? 'seller' : 'client';
      const savedStoryContext = storyContext ? { ...storyContext } : null;
      const newMessage = { id: message.id, role, text: message.body, at: message.created_at, ai: false, storyContext: savedStoryContext };
      await supabase.from('conversation_user_states').upsert({ conversation_id: conversation.id, user_id: profile.id, hidden_at: null });
      setDatabaseConversations(current => {
        const found = current.some(item => item.id === conversation.id);
        const next = found
          ? current.map(item => item.id === conversation.id ? { ...item, unreadCount: 0, lastActivityAt: message.created_at, messages: [...item.messages, newMessage] } : item)
          : [{ ...conversation, unreadCount: 0, lastActivityAt: message.created_at, messages: [newMessage] }, ...current];
        return next.sort((a, b) => new Date(b.lastActivityAt || b.created_at) - new Date(a.lastActivityAt || a.created_at));
      });
      setConversationMessages(current => ({
        ...current,
        [activeConversation]: {
          ...(current[activeConversation] || {}),
          unread: 0,
          items: [...(current[activeConversation]?.items || []), newMessage]
        }
      }));
      setMessageDraft('');
      setPendingStoryContext(null);
      const joinedShop = Array.isArray(conversation.shops) ? conversation.shops[0] : conversation.shops;
      if (profile.type === 'client' && joinedShop?.ai_enabled) {
        const assistantResult = await supabase.functions.invoke('soko-assistant', {
          body: { mode: 'seller', conversation_id: conversation.id }
        });
        if (assistantResult.error) {
          console.error('La réponse automatique de la boutique est indisponible.', assistantResult.error);
          setNotice('Votre message est envoyé. La réponse automatique de cette boutique est temporairement indisponible.');
        } else if (assistantResult.data?.message) {
          const answer = assistantResult.data.message;
          const aiMessage = { id: answer.id, role: 'seller', text: answer.body, at: answer.created_at, ai: true };
          setDatabaseConversations(current => current.map(item => {
            if (item.id !== conversation.id) return item;
            const alreadyReceived = item.messages.some(existing => existing.id === aiMessage.id);
            return {
              ...item,
              lastActivityAt: answer.created_at,
              messages: alreadyReceived ? item.messages : [...item.messages, aiMessage]
            };
          }).sort((a, b) => new Date(b.lastActivityAt || b.created_at) - new Date(a.lastActivityAt || a.created_at)));
          setNotice('La boutique a répondu automatiquement.');
        }
      }
    } catch (error) {
      console.error('Impossible d’envoyer le message dans Supabase.', error);
      setNotice(error.message || 'Le message n’a pas pu être envoyé.');
    }
  }

  async function addToCart(product) {
    const found = cart.find(item => item.id === product.id);
    const quantity = (found?.qty || 0) + 1;
    if (supabase && product.stock == null) {
      setNotice('La disponibilité doit être confirmée auprès de la boutique.');
      return;
    }
    if (product.stock != null && quantity > Number(product.stock)) {
      setNotice('La quantité demandée dépasse le stock disponible.');
      return;
    }
    setCart(current => found
      ? current.map(item => item.id === product.id ? { ...item, qty: quantity } : item)
      : [...current, { id: product.id, qty: quantity }]);
    if (supabase && profile?.id && isDatabaseId(product.id)) {
      try {
        const { error } = await supabase.from('cart_items').upsert({
          user_id: profile.id,
          product_id: product.id,
          quantity
        });
        if (error) throw error;
      } catch (error) {
        console.error('Impossible de synchroniser le panier Supabase.', error);
        setNotice('Le panier a été modifié ici, mais n’a pas pu être synchronisé.');
        return;
      }
    }
    setNotice('Produit ajouté au panier');
  }

  async function toggleSaved(product) {
    const exists = saved.includes(product.id);
    if (supabase && profile?.id && isDatabaseId(product.id)) {
      try {
        const result = exists
          ? await supabase.from('favorites').delete().eq('user_id', profile.id).eq('product_id', product.id)
          : await supabase.from('favorites').upsert({ user_id: profile.id, product_id: product.id });
        if (result.error) throw result.error;
      } catch (error) {
        console.error('Impossible de mettre à jour les favoris Supabase.', error);
        setNotice('La mise à jour des favoris a échoué.');
        return;
      }
    }
    setSaved(current => exists ? current.filter(id => id !== product.id) : [...current, product.id]);
    setNotice(exists ? 'Produit retiré des enregistrés' : 'Produit enregistré');
  }

  async function submitProductReview(event) {
    event.preventDefault();
    const comment = reviewComment.trim();
    if (!supabase || !profile?.id || profile.type !== 'client' || !reviewEligibility) {
      setNotice('Un avis est possible après la livraison d’une commande de ce produit.');
      return;
    }
    if (comment.length > 1000) {
      setNotice('Votre avis ne peut pas dépasser 1 000 caractères.');
      return;
    }

    setReviewSubmitting(true);
    try {
      const { error } = await supabase.from('product_reviews').insert({
        product_id: selectedProduct.id,
        order_id: reviewEligibility,
        buyer_id: profile.id,
        rating: reviewRating,
        comment
      });
      if (error) throw error;
      setReviewComment('');
      setReviewRating(5);
      setReviewRefresh(value => value + 1);
      setNotice('Merci, votre avis vérifié a été publié.');
    } catch (error) {
      console.error('Impossible de publier cet avis vérifié.', error);
      setNotice(error.code === '23505' ? 'Vous avez déjà laissé un avis pour cet achat.' : 'Votre avis n’a pas pu être publié. Réessayez plus tard.');
    } finally {
      setReviewSubmitting(false);
    }
  }

  async function changeQuantity(productId, delta) {
    const currentItem = cart.find(item => item.id === productId);
    const product = products.find(item => item.id === productId);
    if (delta > 0 && supabase && product?.stock == null) {
      setNotice('La disponibilité doit être confirmée auprès de la boutique.');
      return;
    }
    if (delta > 0 && product?.stock != null && (currentItem?.qty || 0) + delta > Number(product.stock)) {
      setNotice('La quantité demandée dépasse le stock disponible.');
      return;
    }
    const nextCart = cart
      .map(item => item.id === productId ? { ...item, qty: item.qty + delta } : item)
      .filter(item => item.qty > 0);
    setCart(nextCart);
    if (supabase && profile?.id && isDatabaseId(productId)) {
      try {
        const nextItem = nextCart.find(item => item.id === productId);
        const result = nextItem
          ? await supabase.from('cart_items').upsert({ user_id: profile.id, product_id: productId, quantity: nextItem.qty })
          : await supabase.from('cart_items').delete().eq('user_id', profile.id).eq('product_id', productId);
        if (result.error) throw result.error;
      } catch (error) {
        console.error('Impossible de synchroniser le panier Supabase.', error);
        setNotice('La modification du panier n’a pas été synchronisée.');
      }
    }
  }

  async function removeFromCart(productId) {
    setCart(current => current.filter(item => item.id !== productId));
    if (supabase && profile?.id && isDatabaseId(productId)) {
      try {
        const { error } = await supabase.from('cart_items').delete().eq('user_id', profile.id).eq('product_id', productId);
        if (error) throw error;
      } catch (error) {
        console.error('Impossible de retirer le produit du panier Supabase.', error);
        setNotice('Le panier n’a pas pu être synchronisé.');
      }
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    setSearchOpen(false);
    navigate('#/recherche');
  }

  function resetAuthForm({ mode = 'login', type = 'client', recoveryMode = '' } = {}) {
    authRequestEpoch.current += 1;
    setAccountMode(mode);
    setAccountType(type);
    setAuthFormVersion(version => version + 1);
    setConfirmationEmail('');
    setConfirmationCode('');
    setConfirmationError('');
    setConfirmationResending(false);
    setConfirmationSubmitting(false);
    setPasswordRecoveryMode(recoveryMode);
    setAuthProviderLoading(false);
    setAccountSubmitting(false);
    setNotice('');
  }

  async function submitAccount(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!supabase || !isSupabaseConfigured) {
      setNotice('La création de compte est momentanément indisponible. Réessayez plus tard.');
      return;
    }

    const registering = accountMode === 'register';
    const email = String(form.get('email') || '').trim().toLowerCase();
    const password = String(form.get('password'));
    const fullName = String(form.get('name') || '').trim();
    const phone = normalizeDrcPhone(form.get('phone'));
    const shopName = String(form.get('shopName') || '').trim();
    const shopPhone = normalizeDrcPhone(form.get('shopPhone'));
    const shopAddress = String(form.get('shopAddress') || '').trim();
    const shopCategory = String(form.get('shopCategory') || '').trim();
    const shopDescription = String(form.get('shopDescription') || '').trim();

    if (registering && (!fullName || !phone || password.length < 8)) {
      setNotice(!fullName
        ? 'Saisissez votre nom complet.'
        : !phone
          ? 'Entrez un numéro valide, par exemple +243 812 345 678 ou 0812 345 678.'
          : 'Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    if (registering && accountType === 'vendeur') {
      const validCategory = CATEGORIES.some(category => category.id === shopCategory);
      if (!shopName || !shopPhone || !shopAddress || !validCategory || !shopDescription) {
        setNotice(!shopName
          ? 'Saisissez le nom de votre boutique.'
          : !shopPhone
            ? 'Entrez un numéro valide pour la boutique, par exemple +243 812 345 678.'
            : !validCategory
              ? 'Choisissez une catégorie pour votre boutique.'
              : !shopAddress
                ? 'Saisissez l’adresse de votre boutique à Goma.'
                : 'Présentez votre boutique avant de continuer.');
        return;
      }
    }

    const metadata = {
      role: accountType,
      full_name: fullName,
      phone,
      home_address: String(form.get('homeAddress') || '').trim(),
      shop_name: shopName,
      shop_phone: shopPhone,
      shop_location: String(form.get('shopLocation') || '').trim(),
      shop_address: shopAddress,
      shop_category: shopCategory,
      shop_description: shopDescription,
      shop_services: String(form.get('shopServices') || '').trim(),
      shop_business_id: String(form.get('shopBusinessId') || '').trim()
    };

    const requestEpoch = ++authRequestEpoch.current;
    let result;
    setAccountSubmitting(true);
    try {
      result = registering
        ? await supabase.auth.signUp({ email, password, options: { data: metadata } })
        : await supabase.auth.signInWithPassword({ email, password });
    } catch (error) {
      if (requestEpoch !== authRequestEpoch.current) return;
      console.error('Erreur réseau pendant l’authentification Supabase.', error);
      setNotice('La connexion a échoué. Vérifiez votre accès à Internet et réessayez.');
      setAccountSubmitting(false);
      return;
    }
    if (requestEpoch !== authRequestEpoch.current) return;
    if (result.error) {
      setAccountSubmitting(false);
      console.error('Échec de l’authentification Supabase.', result.error);
      const authError = `${result.error.code || ''} ${result.error.message || ''}`.toLowerCase();
      const databaseSignupFailure = /database error (saving|creating) new user|trigger.*(profile|shop)|coordonnées et la présentation de la boutique/.test(authError);
      const emailDeliveryFailure = registering && !databaseSignupFailure && isEmailDeliveryError(result.error);
      const message = /already registered|already exists|user_already_exists/.test(authError)
        ? 'Cette adresse e-mail est déjà utilisée. Connectez-vous ou choisissez une autre adresse.'
        : /invalid login credentials|invalid_credentials/.test(authError)
          ? 'Adresse e-mail ou mot de passe incorrect.'
          : /password.*(weak|short)|weak_password/.test(authError)
            ? 'Choisissez un mot de passe plus sûr, avec au moins 8 caractères.'
            : /email.*(not confirmed|unconfirmed)|email_not_confirmed/.test(authError)
              ? 'Votre adresse n’est pas encore vérifiée. Saisissez le code à 6 chiffres ou demandez-en un nouveau.'
              : /email_address_not_authorized/.test(authError)
                ? 'L’envoi d’e-mails n’est pas encore autorisé pour cette adresse. Configurez un service d’envoi d’e-mails pour permettre les inscriptions.'
                : /over_email_send_rate_limit|email rate limit|too many requests/.test(authError) || result.error.status === 429
                  ? 'La limite d’envoi d’e-mails est atteinte. Attendez un peu avant de réessayer.'
                  : /signup.*disabled|signups not allowed/.test(authError)
                    ? 'La création de comptes est temporairement désactivée. Réessayez plus tard.'
                    : databaseSignupFailure
                      ? 'Supabase n’a pas pu enregistrer le profil ou la boutique. Vérifiez les informations obligatoires et la configuration du déclencheur de création de compte.'
                      : emailDeliveryFailure
                        ? 'L’envoi du code de vérification a été refusé. Avec Resend, vérifiez un domaine et utilisez une adresse expéditrice de ce domaine; vous pourrez ensuite renvoyer le code.'
                        : 'Impossible de créer le compte ou de se connecter. Vérifiez les informations et réessayez.';
      if (/email.*(not confirmed|unconfirmed)|email_not_confirmed/.test(authError) || emailDeliveryFailure) {
        setConfirmationEmail(email);
        setConfirmationCode('');
        setConfirmationError('');
      }
      setNotice(message);
      return;
    }

    if (registering && result.data.user && !result.data.session && result.data.user.identities?.length === 0) {
      setAccountSubmitting(false);
      setConfirmationEmail('');
      setConfirmationCode('');
      setConfirmationError('');
      setNotice('Aucun nouveau compte n’a été créé avec cette adresse. Si vous avez déjà commencé l’inscription, vérifiez vos e-mails; sinon, connectez-vous.');
      return;
    }

    if (registering && !result.data.session) {
      setAccountSubmitting(false);
      setConfirmationEmail(email);
      setConfirmationCode('');
      setConfirmationError('');
      setNotice('Compte créé. Saisissez le code à 6 chiffres envoyé par e-mail pour vérifier votre adresse.');
      return;
    }

    setConfirmationEmail('');
    setConfirmationCode('');
    setConfirmationError('');
    if (result.data.user) {
      try {
        const nextProfile = await fetchUserProfile(result.data.user);
        if (requestEpoch !== authRequestEpoch.current) return;
        setProfile(nextProfile);
        setAccountSubmitting(false);
      } catch (error) {
        if (requestEpoch !== authRequestEpoch.current) return;
        setAccountSubmitting(false);
        console.error('Impossible de lire le profil après connexion.', error);
        setNotice('Votre compte est reconnu, mais les informations du profil sont indisponibles. Réessayez plus tard.');
        return;
      }
    }

    if (!result.data.user) setAccountSubmitting(false);
    setNotice(accountMode === 'register' ? 'Votre compte est créé.' : 'Vous êtes connecté.');
  }

  async function resendConfirmationEmail() {
    if (!supabase || !confirmationEmail || confirmationResending) return;
    const requestEpoch = ++authRequestEpoch.current;
    setConfirmationResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: confirmationEmail
      });
      if (error) throw error;
      if (requestEpoch !== authRequestEpoch.current) return;
      setConfirmationCode('');
      setConfirmationError('');
      setNotice('Un nouveau code à 6 chiffres vient d’être envoyé. Vérifiez aussi vos courriers indésirables.');
    } catch (error) {
      if (requestEpoch !== authRequestEpoch.current) return;
      console.error('Impossible de renvoyer l’e-mail de confirmation.', error);
      const authError = `${error.code || ''} ${error.message || ''}`.toLowerCase();
      const message = /email_address_not_authorized/.test(authError)
        ? 'L’envoi d’e-mails n’est pas autorisé pour cette adresse. Configurez un service d’envoi d’e-mails.'
        : /over_email_send_rate_limit|email rate limit|too many requests/.test(authError) || error.status === 429
          ? 'La limite d’envoi d’e-mails est atteinte. Attendez un peu avant de réessayer.'
          : isEmailDeliveryError(error)
            ? 'Le fournisseur a refusé l’envoi. Avec Resend, vérifiez un domaine et utilisez une adresse expéditrice de ce domaine.'
          : 'Le nouveau code n’a pas pu être envoyé. Vérifiez votre connexion puis réessayez.';
      setConfirmationError(message);
      setNotice(message);
    } finally {
      if (requestEpoch === authRequestEpoch.current) setConfirmationResending(false);
    }
  }

  async function verifySignupCode(event) {
    event.preventDefault();
    if (!supabase || !confirmationEmail || confirmationSubmitting) return;

    if (!/^\d{6}$/.test(confirmationCode)) {
      setConfirmationError('Saisissez les 6 chiffres du code reçu par e-mail.');
      return;
    }

    const requestEpoch = ++authRequestEpoch.current;
    setConfirmationSubmitting(true);
    setConfirmationError('');
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: confirmationEmail,
        token: confirmationCode,
        type: 'signup'
      });
      if (error) throw error;
      if (!data.session || !data.user) {
        throw new Error('La vérification n’a pas ouvert de session.');
      }
      if (requestEpoch !== authRequestEpoch.current) return;

      setSessionLoading(true);
      setConfirmationEmail('');
      setConfirmationCode('');
      setConfirmationError('');
      setNotice('Adresse e-mail vérifiée. Chargement de votre compte…');
    } catch (error) {
      if (requestEpoch !== authRequestEpoch.current) return;
      console.error('Impossible de vérifier le code d’inscription.', error);
      const authError = `${error.code || ''} ${error.message || ''}`.toLowerCase();
      const message = /expired/.test(authError)
        ? 'Ce code a expiré. Demandez un nouveau code et réessayez.'
        : /invalid|otp|token/.test(authError)
          ? 'Ce code est invalide ou expiré. Vérifiez les 6 chiffres ou demandez un nouveau code.'
          : 'La vérification a échoué. Vérifiez votre connexion et réessayez.';
      setConfirmationError(message);
      setNotice(message);
    } finally {
      if (requestEpoch === authRequestEpoch.current) setConfirmationSubmitting(false);
    }
  }

  async function sendPasswordRecovery(event) {
    event.preventDefault();
    if (!supabase) {
      setNotice('La réinitialisation du mot de passe est momentanément indisponible.');
      return;
    }

    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') || '').trim().toLowerCase();
    const requestEpoch = ++authRequestEpoch.current;
    setAccountSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin
      });
      if (error) throw error;
      if (requestEpoch !== authRequestEpoch.current) return;
      setPasswordRecoveryMode('sent');
    } catch (error) {
      if (requestEpoch !== authRequestEpoch.current) return;
      console.error('Impossible d’envoyer le lien de réinitialisation.', error);
      setNotice('Le lien de réinitialisation n’a pas pu être envoyé. Vérifiez votre connexion puis réessayez.');
    } finally {
      if (requestEpoch === authRequestEpoch.current) setAccountSubmitting(false);
    }
  }

  async function updateRecoveredPassword(event) {
    event.preventDefault();
    if (!supabase) {
      setNotice('La réinitialisation du mot de passe est momentanément indisponible.');
      return;
    }

    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') || '');
    const passwordConfirmation = String(form.get('passwordConfirmation') || '');
    if (password !== passwordConfirmation) {
      setNotice('Les deux mots de passe ne correspondent pas.');
      return;
    }

    const requestEpoch = ++authRequestEpoch.current;
    setAccountSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      if (requestEpoch !== authRequestEpoch.current) return;
      resetAuthForm();
      navigate('#/compte');
      setNotice('Votre mot de passe a été modifié. Vous êtes connecté.');
    } catch (error) {
      if (requestEpoch !== authRequestEpoch.current) return;
      console.error('Impossible de mettre à jour le mot de passe.', error);
      setNotice('Le lien a peut-être expiré. Demandez un nouveau lien de réinitialisation.');
    } finally {
      if (requestEpoch === authRequestEpoch.current) setAccountSubmitting(false);
    }
  }

  async function signInWithGoogle() {
    if (!supabase) {
      setNotice('La connexion Google est momentanément indisponible. Réessayez plus tard.');
      return;
    }
    if (accountMode === 'register' && accountType === 'vendeur') {
      setNotice('Créez le compte vendeur avec le formulaire e-mail. Google permet de créer un compte client.');
      return;
    }
    try {
      setAuthProviderLoading(true);
      const redirectUrl = new URL(window.location.pathname, window.location.origin);
      redirectUrl.hash = '#/compte';
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl.toString(),
          queryParams: { prompt: 'select_account' }
        }
      });
      if (error) throw error;
    } catch (error) {
      console.error('Échec de la connexion Google.', error);
      setNotice('Impossible de continuer avec Google pour le moment. Réessayez ou utilisez votre adresse e-mail.');
      setAuthProviderLoading(false);
    }
  }

  async function submitProduct(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const name = String(form.get('name')).trim();
    const price = Number(form.get('price'));
    const originalPrice = Number(form.get('originalPrice')) || null;
    if (!name || !Number.isFinite(price) || price <= 0) return;
    if (originalPrice && originalPrice <= price) { setNotice('Le prix avant promotion doit être supérieur au prix actuel.'); return; }
    if (!supabase || !profile?.id) {
      setNotice('Connectez-vous avec un compte vendeur pour publier un produit.');
      return;
    }
    const files = Array.from(formElement.querySelector('input[name="images"]').files);
    if (files.length > 2) {
      setNotice('Vous pouvez ajouter deux photos maximum par produit.');
      return;
    }

    let images = [];
    try {
      images = await Promise.all(files.map(prepareProductImage));
    } catch (error) {
      console.error('Impossible de préparer les photos du produit.', error);
      setNotice('Une photo n’a pas pu être traitée. Vérifiez le fichier et réessayez.');
      return;
    }

    try {
      const { data: shop, error: shopError } = await supabase
        .from('shops')
        .select('id')
        .eq('owner_id', profile.id)
        .single();
      if (shopError) throw shopError;

      const imageUrls = await Promise.all(images.map(async image => {
        const blob = await fetch(image).then(response => response.blob());
        const path = `${profile.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
      }));
      const sameDay = form.get('delivery') === 'same';
      const minDays = Number(form.get('min')) || 1;
      const productPayload = {
          shop_id: shop.id,
          category_id: String(form.get('cat')),
          name,
          description: String(form.get('description') || ''),
          price_fc: price,
          original_price_fc: originalPrice,
          promotion_ends_at: form.get('promotionEndsAt') ? new Date(String(form.get('promotionEndsAt'))).toISOString() : null,
          stock: Math.max(0, Number(form.get('stock')) || 0),
          image_urls: imageUrls.length ? imageUrls : (sellerProductEditing?.images || []),
          delivery_same_day: sameDay,
          min_delivery_days: sameDay ? 1 : minDays,
          max_delivery_days: sameDay ? 1 : Math.max(minDays, Number(form.get('max')) || minDays)
        };
      const productQuery = sellerProductEditing
        ? supabase.from('products').update(productPayload).eq('id', sellerProductEditing.id).eq('shop_id', shop.id)
        : supabase.from('products').insert(productPayload);
      const { data, error } = await productQuery
        .select('*, shops!products_shop_id_fkey(id, name, certified, phone, location, address, description, services, ai_enabled, ai_instructions, ai_privacy_policy, privacy_policy)')
        .single();
      if (error) throw error;
      const product = mapProduct(data);
      setDatabaseProducts(current => sellerProductEditing
        ? current.map(item => item.id === product.id ? product : item)
        : [product, ...current]);
      const wasEditing = Boolean(sellerProductEditing);
      setSellerProductEditing(null);
      formElement.reset();
      setNotice(wasEditing ? 'Produit mis à jour dans la boutique.' : 'Votre produit est publié dans le catalogue.');
    } catch (error) {
      console.error('Impossible de publier le produit dans Supabase.', error);
      setNotice(error.message || 'La publication du produit a échoué.');
    }
  }

  async function saveSellerInventory(event, product) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const action = String(event.nativeEvent.submitter?.value || 'save');
    if (!supabase || !profile?.id || !profile.shopId || !isDatabaseId(product.id)) {
      setNotice('Connectez-vous avec le compte vendeur associé pour gérer ce produit.');
      return;
    }
    if (action === 'archive' && !window.confirm(`Archiver « ${product.name} » ? Il ne sera plus visible dans le catalogue.`)) return;
    if (action === 'delete' && !window.confirm(`Supprimer définitivement « ${product.name} » ?`)) return;

    const price = Number(form.get('price'));
    const stock = Number(form.get('stock'));
    if (action === 'save' && (!Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0)) {
      setNotice('Saisissez un prix positif et un stock entier égal ou supérieur à zéro.');
      return;
    }

    try {
      if (action === 'delete') {
        const { error } = await supabase.from('products').delete().eq('id', product.id).eq('shop_id', profile.shopId);
        if (error) throw error;
        setDatabaseProducts(current => current.filter(item => item.id !== product.id));
        setNotice('Produit supprimé de la boutique.');
        return;
      }
      const updates = action === 'archive' ? { status: 'archived' } : { price_fc: price, stock };
      const { data, error } = await supabase
        .from('products')
        .update(updates)
        .eq('id', product.id)
        .eq('shop_id', profile.shopId)
        .select('*, shops!products_shop_id_fkey(id, name, certified, phone, location, address, description, services, ai_enabled, ai_instructions, ai_privacy_policy, privacy_policy)')
        .single();
      if (error) throw error;

      if (action === 'archive') {
        setDatabaseProducts(current => current.filter(item => item.id !== product.id));
        setNotice('Produit archivé. Il n’apparaît plus dans le catalogue.');
      } else {
        const updatedProduct = mapProduct(data);
        setDatabaseProducts(current => current.map(item => item.id === product.id ? updatedProduct : item));
        setNotice('Prix et stock mis à jour.');
      }
    } catch (error) {
      console.error('Impossible de mettre à jour le stock du produit.', error);
      setNotice(error.message || 'La mise à jour du produit a échoué.');
    }
  }

  async function signOutAccount() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('Impossible de fermer la session Supabase.', error);
      setNotice('La déconnexion a échoué.');
      return;
    }
    resetAuthForm();
    setProfile(null);
    setNotice('Vous êtes déconnecté.');
  }

  async function refreshOrders() {
    if (!supabase || !profile?.id) return false;
    setOrdersRefreshing(true);
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items!order_items_order_id_fkey(*, products!order_items_product_id_fkey(shop_id))')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setDatabaseOrders(data);
      return true;
    } catch (error) {
      console.error('Impossible de rafraîchir le suivi des commandes.', error);
      setNotice('Le suivi des commandes n’a pas pu être actualisé.');
      return false;
    } finally {
      setOrdersRefreshing(false);
    }
  }

  async function updateSellerOrderStatus(orderId, status) {
    if (!supabase || profile?.type !== 'vendeur') return;
    setOrderUpdatingId(orderId);
    try {
      const { error } = await supabase.rpc('update_seller_order_status', {
        p_order_id: orderId,
        p_status: status
      });
      if (error) throw error;
      if (await refreshOrders()) setNotice('Statut de la commande mis à jour.');
    } catch (error) {
      console.error('Impossible de mettre à jour le statut de la commande.', error);
      setNotice(error.message || 'Le statut de cette commande n’a pas pu être modifié.');
    } finally {
      setOrderUpdatingId('');
    }
  }

  async function submitAssistant(event) {
    event.preventDefault();
    const text = assistantQuery.trim().toLocaleLowerCase('fr');
    if (supabase && assistantQuery.trim()) {
      setAssistantReply('Je consulte le catalogue et les informations de SokoTN…');
      try {
        const { data, error } = await supabase.functions.invoke('soko-assistant', {
          body: { mode: 'buyer', prompt: assistantQuery.trim() }
        });
        if (error) throw error;
        const suggestedProducts = products.filter(product => data.productIds?.includes(product.id));
        setAssistantResults(suggestedProducts);
        setAssistantReply(data.reply || 'Je n’ai pas trouvé de réponse dans les informations disponibles.');
        setAssistantQuery('');
        return;
      } catch (error) {
        console.error('L’assistant IA n’est pas disponible.', error);
      }
    }
    const normalizedText = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const budget = Number(text.match(/\d[\d\s]*/)?.[0]?.replace(/\s/g, ''));
    const foundCategory = CATEGORIES.find(category => category.keywords.some(word => normalizedText.includes(word.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))));
    const matches = products.filter(product => (!foundCategory || product.cat === foundCategory.id) && (!budget || product.price <= budget)).sort((a, b) => a.price - b.price).slice(0, 3);
    setAssistantResults(matches);
    setAssistantReply(matches.length ? `${supabase ? 'L’assistant IA est momentanément indisponible. ' : ''}Voici ${matches.length} suggestion${matches.length > 1 ? 's' : ''}${budget ? ` sous ${money(budget)}` : ''}, avec leur délai indiqué ci-dessous.` : 'Je n’ai pas trouvé de produit correspondant. Essayez une catégorie ou un budget différent.');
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

  function ProductCard({ product, compact = false }) {
    const shop = null;
    const sameDay = product.delivery?.sameDay;
    const verified = product.certified || shop?.certified || (product.shopId === 'mine' && certification === 'certified');
    const unavailable = product.stock != null ? Number(product.stock) <= 0 : Boolean(supabase);
    const stockLabel = product.stock == null ? (supabase ? 'Disponibilité à confirmer' : '') : unavailable ? 'Épuisé' : Number(product.stock) < 5 ? `${product.stock} en stock` : 'En stock';
    return (
      <article className={`product-card${compact ? ' product-card-compact' : ''}`}>
        <button className="product-photo" type="button" onClick={() => openProduct(product)} aria-label={`Voir ${product.name}`}>
          {product.image ? <img src={productImageSource(product.image, 700)} alt={product.name} loading="lazy" /> : <span className="product-image-missing" aria-label="Aucune photo fournie par le vendeur"><FontAwesomeIcon icon={faStore} /><small>Photo non fournie</small></span>}
          <span className={`product-tag ${sameDay ? '' : 'product-tag-delay'}`}><FontAwesomeIcon icon={sameDay ? faBolt : faClock} /> {sameDay ? 'Livré le jour même' : `Délai : ${product.delivery?.min || 1} à ${product.delivery?.max || product.delivery?.min || 1} jours`}</span>
          {stockLabel && <span className={`product-stock${unavailable ? ' is-unavailable' : ''}`}>{stockLabel}</span>}

        </button>
        <button className={`save-product${saved.includes(product.id) ? ' is-saved' : ''}`} type="button" aria-label={saved.includes(product.id) ? 'Retirer des produits enregistrés' : 'Enregistrer le produit'} aria-pressed={saved.includes(product.id)} onClick={() => toggleSaved(product)}>
          <FontAwesomeIcon icon={faBookmark} />
        </button>
        <div className="product-content">
          <p className="product-shop"><button type="button" onClick={() => openStore(product.shopId)}>{product.shopName || shop?.name || 'Boutique locale'}</button> {verified && <span className="verified-badge" title="Boutique certifiée"><FontAwesomeIcon icon={faCircleCheck} /> Certifiée</span>}</p>
          <button className="product-name" type="button" onClick={() => openProduct(product)}>{product.name}</button>
          <div className="product-card-bottom">
            <strong className="product-price">{priceLabel(product.price)}{Number(product.originalPrice) > Number(product.price) && (!product.promotionEndsAt || new Date(product.promotionEndsAt) > new Date()) && <><del className="product-original-price">{priceLabel(product.originalPrice)}</del><small className="product-promo-badge">Promo</small></>}</strong>
            <button className="add-button" type="button" aria-label={unavailable ? `${product.name} n’est pas disponible à la commande` : `Ajouter ${product.name} au panier`} disabled={unavailable} onClick={() => addToCart(product)}>
              <FontAwesomeIcon icon={unavailable ? faClock : faPlus} />
            </button>
          </div>
        </div>
      </article>
    );
  }

  function ProductGrid({
    items,
    compact = false,
    emptyTitle = 'Aucun produit trouvé',
    emptyMessage = 'Essayez un autre mot-clé ou explorez une autre catégorie.'
  }) {
    if (supabase && catalogStatus === 'loading' && !items.length) {
      return <div className="catalog-skeletons" role="status" aria-label="Chargement des produits"><span className="visually-hidden">Chargement des produits…</span>{Array.from({ length: 4 }, (_, index) => <div className="catalog-skeleton" aria-hidden="true" key={index}><span /><span /><span /><span /></div>)}</div>;
    }
    if (supabase && catalogStatus === 'error' && !items.length) {
      return <div className="empty-state catalog-error" role="alert"><FontAwesomeIcon icon={faBell} /><h3>Catalogue temporairement indisponible</h3><p>Vérifiez votre connexion, puis réessayez. Aucune offre de démonstration n’est affichée à la place.</p><button className="button button-primary" type="button" onClick={() => setCatalogRetry(value => value + 1)}>Réessayer</button></div>;
    }
    if (!items.length) {
      return <div className="empty-state"><FontAwesomeIcon icon={faMagnifyingGlass} /><h3>{emptyTitle}</h3><p>{emptyMessage}</p></div>;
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

  function SearchBox({ variant = 'header' }) {
    const suggestionsVisible = searchOpen && activeSearchBox === variant && Boolean(query.trim());
    const suggestionsCount = searchSuggestions.products.length + searchSuggestions.shops.length + searchSuggestions.categories.length;
    return (
      <form
        className={variant === 'home' ? 'home-search' : 'header-search'}
        role="search"
        onSubmit={submitSearch}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setSearchOpen(false);
            setActiveSearchBox('');
          }
        }}
      >
        <FontAwesomeIcon icon={faMagnifyingGlass} />
        <input
          aria-label="Rechercher un produit, une boutique ou une catégorie"
          aria-autocomplete="list"
          aria-expanded={suggestionsVisible}
          placeholder="Rechercher un produit ou une boutique…"
          value={query}
          onFocus={() => { setActiveSearchBox(variant); setSearchOpen(true); }}
          onChange={event => { setQuery(event.target.value); setActiveSearchBox(variant); setSearchOpen(true); }}
          onKeyDown={event => { if (event.key === 'Escape') setSearchOpen(false); }}
        />
        <button type="submit" aria-label={variant === 'home' ? undefined : 'Lancer la recherche'}>
          {variant === 'home' ? 'Rechercher' : <FontAwesomeIcon icon={faArrowRight} />}
        </button>
        {suggestionsVisible && <div className="search-suggestions" role="listbox" aria-label="Suggestions de recherche">
          {suggestionsCount === 0 && <p className="search-suggestion-empty">Aucune suggestion. Lancez la recherche pour voir les résultats.</p>}
          {searchSuggestions.products.length > 0 && <div className="search-suggestion-group"><span>Produits</span>{searchSuggestions.products.map(product => <button type="button" role="option" key={product.id} onClick={() => openProduct(product)}><img src={productImageSource(product.image || categoryImages.services, 100)} alt="" /><span><strong>{product.name}</strong><small>{product.shopName || 'Boutique locale'} · {priceLabel(product.price)}</small></span><FontAwesomeIcon icon={faArrowRight} /></button>)}</div>}
          {searchSuggestions.shops.length > 0 && <div className="search-suggestion-group"><span>Boutiques</span>{searchSuggestions.shops.map(shop => <button type="button" role="option" key={shop.id} onClick={() => openStore(shop.id)}><FontAwesomeIcon icon={faStore} /><strong>{shop.name}</strong><FontAwesomeIcon icon={faArrowRight} /></button>)}</div>}
          {searchSuggestions.categories.length > 0 && <div className="search-suggestion-group"><span>Catégories</span>{searchSuggestions.categories.map(category => <button type="button" role="option" key={category.id} onClick={() => openCategory(category)}><FontAwesomeIcon icon={faTag} /><strong>{category.label}</strong><FontAwesomeIcon icon={faArrowRight} /></button>)}</div>}
          <button className="search-see-all" type="submit">Voir tous les résultats<FontAwesomeIcon icon={faArrowRight} /></button>
        </div>}
      </form>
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
                  <span className="drawer-category-name"><span className="drawer-category-icon"><FontAwesomeIcon icon={category.id === 'automobile' ? faCarSide : category.id === 'clothes' ? faShirt : category.id === 'health' ? faCircleCheck : category.id === 'construction' ? faWandMagicSparkles : faShoppingBag} /></span>{category.label}</span><span className="category-count">{products.filter(product => category.products.includes(product.cat)).length}</span><FontAwesomeIcon icon={faChevronDown} />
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
    const slides = products.length ? [
      { kicker: 'Offres des boutiques locales', title: 'Découvrez les produits publiés à Goma', product: featuredProducts[0], image: featuredProducts[0]?.image || categoryImages.phones, action: 'Voir le produit' },
      { kicker: 'Délais affichés', title: 'Choisissez selon vos besoins et votre disponibilité', product: products.find(item => item.delivery?.sameDay) || featuredProducts[1], image: categoryImages.delivery, action: 'Découvrir' },
      { kicker: 'Vendeurs locaux', title: 'Trouvez votre prochaine boutique', product: null, image: categoryImages.services, action: 'Ouvrir un compte vendeur' }
    ] : [
      { kicker: 'Boutiques locales', title: 'Faites découvrir votre boutique à Goma', product: null, image: categoryImages.services, action: 'Ouvrir un compte vendeur' },
      { kicker: 'Le marché SokoTN', title: 'Les offres sont publiées par les vendeurs inscrits', product: null, image: categoryImages.phones, action: 'Devenir vendeur' },
      { kicker: 'Construisons le marché ensemble', title: 'Inscrivez votre boutique et présentez vos produits', product: null, image: categoryImages.food, action: 'Créer mon espace vendeur' }
    ];
    const slide = slides[slideIndex];
    return (
      <>
        <div className="page-container home-content home-feed">
          {catalogStatus === 'unconfigured' && <p className="catalog-demo-banner" role="status">Les offres du marché ne sont pas disponibles pour le moment.</p>}
          <section className="stories-section"><div className="section-heading"><div><p className="eyebrow">À voir maintenant</p><h2>Stories des boutiques</h2></div><span className="story-hint">Nouveautés à Goma</span></div>{storyList.length ? <div className="stories-row"><button className="story-card add-story" type="button" onClick={() => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); }}><span className="story-preview add-preview"><span className="story-add-icon"><FontAwesomeIcon icon={faPlus} /></span><strong>Votre boutique</strong><small>Publier une story</small></span></button>{storyList.map(item => <button className="story-card" type="button" key={item.id} onClick={() => openStoriesFor(item)}><span className="story-preview"><img className="story-preview-image" src={imageSource(item.image, 320)} alt="" />{item.profilePhoto ? <img className="story-preview-avatar" src={imageSource(item.profilePhoto, 100)} alt="" /> : <span className="story-preview-avatar story-avatar-placeholder"><FontAwesomeIcon icon={faStore} /></span>}<strong>{item.shopName}</strong><small>{item.text}</small></span></button>)}</div> : storiesLoading ? <div className="stories-row story-skeleton-row" role="status" aria-label="Chargement des stories"><span className="visually-hidden">Chargement des stories…</span>{Array.from({ length: 5 }, (_, index) => <div className="story-skeleton" aria-hidden="true" key={index}><i /><b /><span /></div>)}</div> : <div className="stories-empty"><p>Aucune story de boutique pour le moment.</p><button className="text-link" type="button" onClick={() => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); }}>Présenter ma boutique<FontAwesomeIcon icon={faArrowRight} /></button></div>}</section>

          <SearchBox variant="home" />

          <section className="compact-slider" aria-label="Offres et nouveautés"><img key={slideIndex} src={productImageSource(slide.image, 1200)} alt="" /><div className="compact-slider-shade" /><div className="compact-slide-copy"><span>{slide.kicker}</span><h1>{slide.title}</h1><button type="button" onClick={() => slide.product ? openProduct(slide.product) : (resetAuthForm({ mode: 'register', type: 'vendeur' }), navigate('#/compte'))}>{slide.action}<FontAwesomeIcon icon={faArrowRight} /></button></div><div className="slider-controls"><button aria-label="Slide précédent" type="button" onClick={() => setSlideIndex(index => (index + 2) % 3)}><FontAwesomeIcon icon={faChevronRight} /></button><div>{slides.map((item, index) => <button aria-label={`Aller au slide ${index + 1}`} className={index === slideIndex ? 'active' : ''} type="button" key={item.title} onClick={() => setSlideIndex(index)} />)}</div><button aria-label="Slide suivant" type="button" onClick={() => setSlideIndex(index => (index + 1) % 3)}><FontAwesomeIcon icon={faChevronRight} /></button></div></section>

          <section className="product-section">
            <SectionHeading eyebrow="Offres publiées" title="Produits à découvrir" action="Voir le catalogue" onAction={() => navigate('#/catalogue')} />
            {products.length > 0 && <p className="section-note">Produits et délais communiqués par les boutiques inscrites.</p>}
            <ProductGrid items={featuredProducts} />
          </section>

          <section className="category-section"><SectionHeading eyebrow="À vous de choisir" title="Parcourez les catégories" /><div className="category-pills">{MENU_CATEGORIES.map(category => <button type="button" key={category.id} onClick={() => openCategory(category)}>{category.label}<FontAwesomeIcon icon={faArrowRight} /></button>)}</div></section>

          {products.length > 0 && <section className="product-section affordable-section">
            <SectionHeading eyebrow="Bonnes affaires" title="Les produits les moins chers" action="Trier par prix" onAction={() => { setSort('cheap'); navigate('#/catalogue'); }} />
            <ProductGrid items={cheapProducts} />
          </section>}

          <section className="seller-banner seller-banner-compact"><div><p className="eyebrow">Vous avez une boutique ?</p><h2>Rejoignez le marché local.</h2><button className="button button-white" type="button" onClick={() => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); }}>Ouvrir mon espace vendeur<FontAwesomeIcon icon={faArrowRight} /></button></div></section>
        </div>
      </>
    );
  }

  function StorefrontPage() {
    const isOwnStore = route.id === profile?.shopId && profile?.type === 'vendeur';
    const remoteShop = databaseShops.find(item => item.id === route.id);
    const shop = isOwnStore ? {
      id: profile.shopId, name: profile.shopName, phone: profile.shopPhone, location: 'Goma', address: profile.shopAddress,
      description: profile.shopDescription, services: profile.shopServices, category: profile.shopCategory,
      certified: certification === 'certified', image: profile.shopCoverImage, logoUrl: profile.shopLogo,
      deliveryPolicy: profile.shopDeliveryPolicy, privacyPolicy: profile.shopPrivacyPolicy,
      acceptsCash: profile.shopAcceptsCash, acceptsMobileMoney: profile.shopAcceptsMobileMoney,
      acceptsCredit: profile.shopAcceptsCredit, latitude: profile.shopLatitude, longitude: profile.shopLongitude
    } : remoteShop;
    if (!shop) return <div className="page-container content-page"><div className="empty-state"><FontAwesomeIcon icon={faStore} /><h2>Boutique introuvable</h2><button className="button button-primary" type="button" onClick={() => navigate('#/')}>Retour à l’accueil</button></div></div>;
    const shopProducts = products.filter(product => product.shopId === shop.id);
    const heroImage = shop.image || categoryImages.services;
    const hasMapLocation = shop.latitude !== null && shop.latitude !== '' && shop.longitude !== null && shop.longitude !== '' && Number.isFinite(Number(shop.latitude)) && Number.isFinite(Number(shop.longitude));
    const services = (shop.services || '').split(/[,\n]/).map(service => service.trim()).filter(Boolean);
    const phone = (shop.phone || '').replace(/\D/g, '');
    return <div className="storefront-page">
      <section className="storefront-hero" style={{ backgroundImage: `linear-gradient(90deg, #171717e8 0%, #171717a8 62%, #17171732 100%), url("${imageSource(heroImage, 1500)}")` }}>
        <div className="page-container storefront-hero-content"><div className="storefront-avatar">{shop.logoUrl ? <img src={shop.logoUrl} alt={`Logo de ${shop.name}`} /> : <FontAwesomeIcon icon={faStore} />}</div><div><p className="eyebrow">Boutique à Goma</p><h1>{shop.name}</h1><p>{shop.description || `Découvrez les produits et services de ${shop.name}.`}</p><span className="store-address"><FontAwesomeIcon icon={faLocationDot} /> {shop.address || shop.location || 'Goma'}</span>{shop.certified && <span className="verified-badge"><FontAwesomeIcon icon={faCircleCheck} /> Boutique certifiée</span>}</div><div className="storefront-actions">{profile?.type === 'client' && <button className="button button-outline" type="button" onClick={() => toggleShopFollow(shop)}>{followedShops.some(item => item.shop_id === shop.id) ? 'Ne plus suivre' : 'Suivre la boutique'}</button>}<button className="button button-white" type="button" onClick={() => openConversation(shop.id)}><FontAwesomeIcon icon={faCommentDots} /> Discuter avec la boutique</button>{phone && <a className="button button-outline" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer"><FontAwesomeIcon icon={faPhone} /> Contacter</a>}</div></div>
      </section>
      <div className="page-container storefront-body"><div className="store-details-grid"><section className="store-details-card"><h2>À propos de la boutique</h2><p>{shop.description || 'Présentation non renseignée.'}</p><p><strong>Adresse :</strong> {shop.address || shop.location || 'Goma'}</p><p><strong>Contact :</strong> {shop.phone || 'Consulter la messagerie'}</p><p><strong>Paiement :</strong> {[shop.acceptsCash && 'Cash à la livraison', shop.acceptsMobileMoney && 'Mobile Money', shop.acceptsCredit && 'Crédit'].filter(Boolean).join(' · ') || 'Contacter la boutique'}</p></section><section className="store-details-card"><h2>Services et livraison</h2>{services.length ? <ul>{services.map((service, index) => <li key={`${service}-${index}`}>{service}</li>)}</ul> : <p>{shopProducts.length ? `Vente de ${[...new Set(shopProducts.map(product => product.cat))].map(cat => CATEGORIES.find(category => category.id === cat)?.short || cat).join(', ')}.` : 'Services non renseignés.'}</p>}<p>{shop.deliveryPolicy || 'Le délai et les frais sont précisés sur chaque produit.'}</p></section><section className="store-details-card"><h2>Confidentialité</h2><p>{shop.privacyPolicy || 'La boutique n’a pas encore publié sa politique de confidentialité.'}</p></section><section className="store-details-card store-map-card"><h2>Localisation</h2>{hasMapLocation ? <iframe title={`Carte de localisation de ${shop.name}`} src={openStreetMapEmbed(shop.latitude, shop.longitude)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /> : <p>Cette boutique n’a pas encore renseigné sa position exacte sur la carte.</p>}</section></div>
        <div className="section-heading"><div><p className="eyebrow">Catalogue de la boutique</p><h2>Produits disponibles <span className="title-count">{shopProducts.length}</span></h2></div></div><ProductGrid items={shopProducts} />
      </div>
    </div>;
  }

  function ListingPage() {
    const title = route.page === 'categorie' ? `${activeCategory?.label || 'Catégorie'}${subcategory && subcategory !== 'Tout voir' ? ` · ${subcategory}` : ''}` : route.page === 'recherche' ? `Résultats pour « ${query} »` : 'Tous les produits';
    const shopOptions = [...new Map(products.filter(product => product.shopId && product.shopName).map(product => [product.shopId, { id: product.shopId, name: product.shopName }])).values()];
    const clearFilters = () => {
      setMinimumPrice('');
      setMaximumPrice('');
      setSelectedShop('');
      setInStockOnly(false);
      setDeliveryFilter('');
      setSort('popular');
    };
    return <div className="page-container listing-page">
      <div className="breadcrumbs"><button type="button" onClick={() => navigate('#/')}>Accueil</button><FontAwesomeIcon icon={faChevronRight} /><span>{title}</span></div>
      {catalogStatus === 'unconfigured' && <p className="catalog-demo-banner" role="status">Les offres du marché ne sont pas disponibles pour le moment.</p>}
      <div className="listing-heading"><div><p className="eyebrow">Le marché SokoTN</p><h1>{title}</h1><p>{catalogStatus === 'loading' ? 'Chargement du catalogue…' : `${listedProducts.length} produit${listedProducts.length > 1 ? 's' : ''} à découvrir`}</p></div><label className="sort-control">Trier par<select value={sort} onChange={event => setSort(event.target.value)}><option value="popular">Pertinence</option><option value="cheap">Prix croissant</option><option value="expensive">Prix décroissant</option></select></label></div>
      {route.page === 'categorie' && activeCategory && <div className="subcategory-row">{activeCategory.subcategories.map(child => <button type="button" className={subcategory === child ? 'selected' : ''} key={child} onClick={() => setSubcategory(child)}>{child}</button>)}</div>}
      <div className="listing-filters" aria-label="Filtres du catalogue">
        <label>Prix minimum (FC)<input type="number" min="0" inputMode="numeric" placeholder="Sans minimum" value={minimumPrice} onChange={event => setMinimumPrice(event.target.value)} /></label>
        <label>Prix maximum (FC)<input type="number" min="0" inputMode="numeric" placeholder="Sans maximum" value={maximumPrice} onChange={event => setMaximumPrice(event.target.value)} /></label>
        <label>Boutique<select value={selectedShop} onChange={event => setSelectedShop(event.target.value)}><option value="">Toutes les boutiques</option>{shopOptions.map(shop => <option value={shop.id} key={shop.id}>{shop.name}</option>)}</select></label>
        <label>Livraison<select value={deliveryFilter} onChange={event => setDeliveryFilter(event.target.value)}><option value="">Tous les délais</option><option value="same-day">Le jour même</option><option value="scheduled">Délai planifié</option></select></label>
        <label className="stock-filter"><input type="checkbox" checked={inStockOnly} onChange={event => setInStockOnly(event.target.checked)} /> En stock</label>
        <button className="filter-reset" type="button" onClick={clearFilters}>Effacer les filtres</button>
      </div>
      <ProductGrid
        items={listedProducts}
        emptyTitle={route.page === 'recherche' && !query.trim() ? 'Que recherchez-vous ?' : 'Aucune offre pour ces critères'}
        emptyMessage={route.page === 'recherche' && !query.trim() ? 'Saisissez un produit, une boutique ou une catégorie dans la barre de recherche.' : 'Modifiez vos filtres ou essayez une autre recherche.'}
      />
    </div>;
  }

  function SavedPage() {
    const savedProducts = products.filter(product => saved.includes(product.id));
    return <div className="page-container content-page"><p className="eyebrow">Votre sélection</p><h1>Produits enregistrés</h1><p className="page-intro">Retrouvez ici les articles et boutiques que vous souhaitez garder de côté.</p><ProductGrid items={savedProducts} /><section className="followed-shops-section"><div className="section-heading"><div><p className="eyebrow">Vos abonnements</p><h2>Boutiques suivies</h2></div></div>{followedShops.length ? <div className="followed-shops-grid">{followedShops.map(({ shop_id, shops }) => shops && <button type="button" className="followed-shop-card" key={shop_id} onClick={() => openStore(shop_id)}>{shops.logo_url ? <img src={shops.logo_url} alt="" /> : <span><FontAwesomeIcon icon={faStore} /></span>}<strong>{shops.name}</strong><small>{shops.location || 'Goma'}</small><FontAwesomeIcon icon={faArrowRight} /></button>)}</div> : <p className="page-intro">Suivez une boutique pour retrouver rapidement ses nouveautés.</p>}</section></div>;
  }

  async function saveMessageCategory(event) {
    event.preventDefault();
    const name = categoryNameDraft.trim();
    const conversationIds = [...new Set([...categoryConversationDraft, ...selectedConversations])];
    if (!name || !conversationIds.length) {
      setNotice('Donnez un nom à la catégorie et cochez au moins une discussion.');
      return;
    }
    if (!supabase || !profile?.id) {
      setNotice('Connectez-vous pour enregistrer vos catégories.');
      return;
    }
    try {
      let label = messageLabels.find(item => item.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'));
      if (!label) {
        const result = await supabase.from('conversation_labels').insert({ owner_id: profile.id, name }).select('id, name').single();
        if (result.error) throw result.error;
        label = result.data;
        setMessageLabels(current => [...current, label]);
      }
      const rows = conversationIds.map(conversation_id => ({ label_id: label.id, conversation_id, owner_id: profile.id }));
      const { error } = await supabase.from('conversation_label_members').upsert(rows, { onConflict: 'label_id,conversation_id' });
      if (error) throw error;
      setConversationLabelMembers(current => {
        const next = { ...current };
        conversationIds.forEach(id => { next[id] = [...new Set([...(next[id] || []), label.id])]; });
        return next;
      });
      setCategoryComposer(false);
      setCategoryNameDraft('');
      setCategoryConversationDraft([]);
      setSelectedConversations([]);
      setNotice(`Catégorie « ${label.name} » enregistrée.`);
    } catch (error) {
      console.error('Impossible d’enregistrer la catégorie de messagerie.', error);
      setNotice(error.message || 'La catégorie n’a pas pu être enregistrée.');
    }
  }

  async function addSelectedToLabel(labelId) {
    if (!supabase || !profile?.id || !selectedConversations.length) return;
    const rows = selectedConversations.map(conversation_id => ({ label_id: labelId, conversation_id, owner_id: profile.id }));
    const { error } = await supabase.from('conversation_label_members').upsert(rows, { onConflict: 'label_id,conversation_id' });
    if (error) {
      setNotice(error.message || 'Impossible de classer ces discussions.');
      return;
    }
    setConversationLabelMembers(current => {
      const next = { ...current };
      selectedConversations.forEach(id => { next[id] = [...new Set([...(next[id] || []), labelId])]; });
      return next;
    });
    setSelectedConversations([]);
    setBulkMenuOpen(false);
    setNotice('Discussions ajoutées à la catégorie.');
  }

  async function hideSelectedConversations() {
    if (!supabase || !profile?.id || !selectedConversations.length) return;
    const rows = selectedConversations.map(conversation_id => ({ conversation_id, user_id: profile.id, hidden_at: new Date().toISOString() }));
    const { error } = await supabase.from('conversation_user_states').upsert(rows, { onConflict: 'conversation_id,user_id' });
    if (error) {
      setNotice(error.message || 'Impossible de supprimer ces discussions de votre liste.');
      return;
    }
    setHiddenConversationIds(current => [...new Set([...current, ...selectedConversations])]);
    if (databaseConversations.some(item => selectedConversations.includes(item.id) && (item.shop_id === route.id || item.id === route.id))) navigate('#/messages');
    setSelectedConversations([]);
    setBulkMenuOpen(false);
    setNotice('Discussions supprimées de votre liste.');
  }

  function showStoryContext(story) {
    if (!story?.image) return;
    setStoryQueue([story]);
    setActiveStoryIndex(0);
    setStoryViewer(story);
  }

  function MessagesPage() {
    const conversations = databaseConversations
      .filter(conversation => !hiddenConversationIds.includes(conversation.id))
      .map(conversation => {
        const sellerView = profile?.type === 'vendeur';
        const key = sellerView ? conversation.id : conversation.shop_id;
        const shop = conversation.shops || {};
        const last = conversation.messages?.at(-1);
        return {
          key,
          conversationId: conversation.id,
          shopId: conversation.shop_id,
          name: sellerView ? `Client · ${conversation.customer_id.slice(0, 6)}` : shop.name || 'Boutique',
          location: shop.location || 'Goma',
          last,
          unread: conversation.unreadCount || 0,
          labelIds: conversationLabelMembers[conversation.id] || [],
          orderRelated: databaseOrders.some(order =>
            order.buyer_id === (sellerView ? conversation.customer_id : profile?.id)
            && (order.order_items || []).some(item => {
              const joinedProduct = Array.isArray(item.products) ? item.products[0] : item.products;
              const shopId = joinedProduct?.shop_id
                || databaseProducts.find(product => product.id === item.product_id)?.shopId;
              return shopId === conversation.shop_id;
            })
          ),
          conversation
        };
      })
      .sort((a, b) => new Date(b.conversation.lastActivityAt || b.conversation.created_at) - new Date(a.conversation.lastActivityAt || a.conversation.created_at));
    if (profile?.type !== 'vendeur' && route.id && databaseShops.some(shop => shop.id === route.id) && !conversations.some(row => row.shopId === route.id)) {
      const shop = databaseShops.find(item => item.id === route.id);
      conversations.unshift({ key: shop.id, shopId: shop.id, conversationId: null, name: shop.name, location: shop.location || 'Goma', unread: 0, labelIds: [], last: null, conversation: { messages: [] } });
    }
    const visibleRows = conversations.filter(row => `${row.name} ${row.location}`.toLocaleLowerCase('fr').includes(messageSearch.toLocaleLowerCase('fr')));
    const activeRow = conversations.find(row => row.key === (route.id || activeConversation));
    const thread = activeRow?.conversation?.messages || [];
    const filteredRows = visibleRows.filter(row => {
      if (messageFilter === 'unread') return row.unread > 0;
      if (messageFilter === 'orders') return row.orderRelated;
      if (messageFilter.startsWith('label:')) return row.labelIds.includes(messageFilter.slice(6));
      return true;
    });
    const toggleSelected = id => setSelectedConversations(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
    return <div className={`page-container content-page messages-page${activeRow ? ' has-active' : ''}`}>
      <p className="eyebrow">Vos échanges</p><div className="messages-page-heading"><div><h1>Messagerie</h1><p className="page-intro">Vos discussions, des plus récentes aux plus anciennes.</p></div><button className="message-bulk-trigger" type="button" aria-label="Actions sur les discussions sélectionnées" title="Actions sur la sélection" onClick={() => setBulkMenuOpen(open => !open)}><FontAwesomeIcon icon={faEllipsisVertical} /></button></div>
      <div className="messenger-layout">
        <aside className="conversation-list">
          <label className="conversation-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input aria-label="Rechercher une discussion" value={messageSearch} onChange={event => setMessageSearch(event.target.value)} placeholder="Chercher une discussion" /></label>
          <div className="message-filter-tabs" role="tablist" aria-label="Filtres de messagerie">
            {[['all','TOUTES'],['unread','NON LUES'],['orders','COMMANDES']].map(([id,label]) => <button role="tab" aria-selected={messageFilter === id} type="button" className={messageFilter === id ? 'active' : ''} key={id} onClick={() => setMessageFilter(id)}>{label}</button>)}
            {messageLabels.map(label => <button role="tab" aria-selected={messageFilter === `label:${label.id}`} type="button" className={messageFilter === `label:${label.id}` ? 'active' : ''} key={label.id} onClick={() => setMessageFilter(`label:${label.id}`)}>{label.name}</button>)}
            <button className="message-category-add" type="button" aria-label="Créer une catégorie et choisir les discussions" title="Ajouter une catégorie" onClick={() => { setCategoryComposer(open => !open); setCategoryConversationDraft(selectedConversations); }}><FontAwesomeIcon icon={faPlus} /></button>
          </div>
          {bulkMenuOpen && <div className="message-bulk-menu"><strong>{selectedConversations.length ? `${selectedConversations.length} discussion(s) sélectionnée(s)` : 'Sélectionnez des discussions'}</strong>{messageLabels.map(label => <button type="button" key={label.id} disabled={!selectedConversations.length} onClick={() => addSelectedToLabel(label.id)}>Ajouter à « {label.name} »</button>)}<button type="button" onClick={() => { setCategoryComposer(true); setBulkMenuOpen(false); setCategoryConversationDraft(selectedConversations); }}>Créer une catégorie</button><button className="danger-action" type="button" disabled={!selectedConversations.length} onClick={hideSelectedConversations}><FontAwesomeIcon icon={faTrash} /> Supprimer de ma liste</button></div>}
          {categoryComposer && <form className="message-category-composer" onSubmit={saveMessageCategory}><label>Nom de la catégorie<input maxLength="40" required value={categoryNameDraft} onChange={event => setCategoryNameDraft(event.target.value)} placeholder="Ex. À contacter, Favoris" /></label><strong>Choisissez les discussions à classer</strong><div className="category-conversation-options">{conversations.map(row => <label key={row.conversationId}><input type="checkbox" checked={categoryConversationDraft.includes(row.conversationId)} onChange={() => setCategoryConversationDraft(current => current.includes(row.conversationId) ? current.filter(id => id !== row.conversationId) : [...current, row.conversationId])} /><span>{row.name}</span><small>{row.location}</small></label>)}</div><div><button className="button button-primary" type="submit">Enregistrer la catégorie</button><button className="button button-outline" type="button" onClick={() => setCategoryComposer(false)}>Annuler</button></div></form>}
          <div className="conversation-rows">{filteredRows.map(row => <article className={`conversation-preview${activeRow?.conversationId === row.conversationId ? ' active' : ''}`} key={row.conversationId}>
            {row.conversationId ? <label className="conversation-select" aria-label={`Sélectionner ${row.name}`}><input type="checkbox" checked={selectedConversations.includes(row.conversationId)} onChange={() => toggleSelected(row.conversationId)} /></label> : <span className="conversation-select-placeholder" />}
            <button className="conversation-open" type="button" onClick={() => openConversation(row.key)}><span className="conversation-avatar">{row.name.slice(0, 1)}</span><span className="conversation-info"><strong>{row.name}</strong><small>{row.last?.storyContext ? `Réponse à la story : ${row.last.storyContext.text || 'Story partagée'}` : row.last?.text || 'Conversation ouverte'}</small>{row.labelIds.map(id => messageLabels.find(label => label.id === id)).filter(Boolean).map(label => <em key={label.id}><FontAwesomeIcon icon={faTag} /> {label.name}</em>)}</span>{row.unread > 0 && <b className="unread-count">{row.unread}</b>}<time>{row.last?.at ? new Date(row.last.at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : ''}</time></button>
          </article>)}</div>
          {!filteredRows.length && <div className="conversation-empty"><FontAwesomeIcon icon={faCommentDots} /><p>{messageFilter === 'all' ? 'Aucune conversation pour le moment. Ouvrez une boutique pour lui écrire.' : 'Aucune discussion dans ce filtre.'}</p></div>}
        </aside>
        <section className="conversation-thread">{!activeRow ? <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><h2>Vos conversations</h2><p>Les conversations de votre compte apparaîtront ici.</p></div> : <><header className="thread-header"><button className="thread-back" type="button" onClick={() => navigate('#/messages')} aria-label="Retour aux conversations"><FontAwesomeIcon icon={faArrowRight} /></button><span className="conversation-avatar">{activeRow.name.slice(0, 1)}</span><div><strong>{activeRow.name}</strong><small>{activeRow.location} · Messagerie boutique</small></div>{activeRow.conversationId && <button type="button" className="thread-tag" onClick={() => { setSelectedConversations([activeRow.conversationId]); setBulkMenuOpen(true); }}><FontAwesomeIcon icon={faEllipsisVertical} /> Options</button>}</header><div className="thread-messages">{thread.length ? thread.map(message => <div className={`chat-message ${message.role}`} key={message.id}>{message.storyContext && <button className="story-message-card" type="button" onClick={() => showStoryContext(message.storyContext)}><img src={imageSource(message.storyContext.image, 220)} alt="" /><span><strong>{message.storyContext.shopName || 'Story de la boutique'}</strong><small>{message.storyContext.text || 'Voir la story partagée'}</small><em>Ouvrir la story</em></span><FontAwesomeIcon icon={faArrowRight} /></button>}<p className={`chat-bubble ${message.role}`}>{message.text}{message.ai && <small>Réponse automatique</small>}</p><time>{new Date(message.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time></div>) : <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><p>Écrivez à cette boutique. Vous pouvez joindre une story au premier message.</p></div>}</div><form className="thread-composer" onSubmit={sendConversationMessage}><input value={messageDraft} onChange={event => setMessageDraft(event.target.value)} placeholder="Écrire un message…" aria-label="Message" /><button type="submit" aria-label="Envoyer le message"><FontAwesomeIcon icon={faPaperPlane} /></button></form></>}</section>
      </div>
    </div>;
  }


  function CartPage() {
    const total = cartProducts.reduce((sum, item) => sum + item.product.price * item.qty, 0);
    const deliveryByShop = Object.values(cartProducts.reduce((shops, item) => {
      const key = item.product.shopId || 'local';
      shops[key] ||= { hasStandardDelivery: false, shop: databaseShops.find(shop => shop.id === key) };
      if (!item.product.delivery?.sameDay) shops[key].hasStandardDelivery = true;
      return shops;
    }, {}));
    const normalizedNeighborhood = String(checkout.quartier || '').trim().toLocaleLowerCase('fr');
    const hasUnavailableZone = deliveryByShop.some(shop => shop.shop?.deliveryZones?.length && normalizedNeighborhood && !shop.shop.deliveryZones.some(zone => zone.name.trim().toLocaleLowerCase('fr') === normalizedNeighborhood));
    const shippingFee = deliveryByShop.reduce((sum, item) => {
      const zone = item.shop?.deliveryZones?.find(candidate => candidate.name.trim().toLocaleLowerCase('fr') === normalizedNeighborhood);
      return sum + (zone ? Number(zone.fee_fc) : item.hasStandardDelivery ? CONFIG.deliveryFees.standard : CONFIG.deliveryFees.sameDay);
    }, 0);
    return <div className="page-container content-page"><p className="eyebrow">Votre commande</p><h1>Mon panier <span className="title-count">{cartCount}</span></h1>
      {!cartProducts.length ? <div className="empty-state"><FontAwesomeIcon icon={faShoppingCart} /><h3>Votre panier est vide</h3><p>Parcourez les produits disponibles et ajoutez vos coups de cœur.</p><button className="button button-primary" type="button" onClick={() => navigate('#/')}>Explorer le marché</button></div> :
        <div className="cart-layout">
          <div className="cart-lines">{cartProducts.map(({ product, qty }) => <article className="cart-line" key={product.id}>
            {product.image ? <img src={productImageSource(product.image, 300)} alt={product.name} /> : <span className="product-image-missing" aria-label="Aucune photo fournie par le vendeur"><FontAwesomeIcon icon={faStore} /></span>}
            <div className="cart-line-info"><strong>{product.name}</strong><span>{priceLabel(product.price)} · {money(product.price)}</span><small>{product.delivery?.sameDay ? 'Livraison le jour même' : `Délai : ${product.delivery?.min || 1} à ${product.delivery?.max || 1} jours`}</small><div className="quantity-control"><button type="button" aria-label="Retirer une unité" onClick={() => changeQuantity(product.id, -1)}><FontAwesomeIcon icon={faMinus} /></button><span>{qty}</span><button type="button" aria-label="Ajouter une unité" onClick={() => changeQuantity(product.id, 1)}><FontAwesomeIcon icon={faPlus} /></button></div></div>
            <button className="remove-line" type="button" onClick={() => removeFromCart(product.id)}>Supprimer</button>
          </article>)}</div>
          <aside className="order-summary">
            <h2>Récapitulatif</h2>
            <div><span>Sous-total</span><strong>{priceLabel(total)} · {money(total)}</strong></div>
            <div><span>Livraison estimée</span><span>{money(shippingFee)}</span></div>
            <small className="shipping-note">{hasUnavailableZone ? 'Le quartier indiqué n’est pas desservi par toutes les boutiques du panier.' : 'Calculée par boutique selon les zones et délais déclarés par les vendeurs.'}</small>
            {appliedCoupon && <div className="coupon-applied-summary"><span>Réduction · {appliedCoupon.code}</span><strong>− {money(appliedCoupon.discount)}</strong><button type="button" className="text-link" onClick={() => { setAppliedCoupon(null); setCouponCode(''); }}>Retirer</button></div>}
            <div className="summary-total"><span>Total estimé</span><strong>{priceLabel(Math.max(0, total + shippingFee - (appliedCoupon?.discount || 0)))} · {money(Math.max(0, total + shippingFee - (appliedCoupon?.discount || 0)))}</strong></div>
            <form className="checkout-form" onSubmit={event => submitCheckout(event, { orderSubmitting, setNotice, supabase, profile, cartProducts, setDatabaseOrders, setDatabaseNotifications, setOrderSubmitting, checkout, cashOnDelivery, appliedCoupon, setAppliedCoupon, setCouponCode, setCheckout, setCart })}>
              <h3>Livraison à domicile</h3>
              <AddressPicker addresses={databaseAddresses} selectedId={checkout.selectedAddressId} onSelect={address => setCheckout(current => ({ ...current, selectedAddressId: address?.id || '', name: address?.recipient_name || '', phone: address?.phone || '', quartier: address?.neighborhood || '', address: address?.street_address || '', landmark: address?.landmark || '' }))} />
              <label>Nom complet<input required autoComplete="name" placeholder="Nom du destinataire" value={checkout.name || ''} onChange={event => setCheckout(current => ({ ...current, name: event.target.value }))} /></label>
              <label>Téléphone de contact<input required type="tel" autoComplete="tel" placeholder="+243…" value={checkout.phone || ''} onChange={event => setCheckout(current => ({ ...current, phone: event.target.value }))} /></label>
              <label>Quartier à Goma<input required autoComplete="address-level3" placeholder="Saisissez votre quartier" value={checkout.quartier || ''} onChange={event => setCheckout(current => ({ ...current, quartier: event.target.value }))} /></label>
              <label>Adresse<input required autoComplete="street-address" placeholder="Avenue, numéro, commune" value={checkout.address} onChange={event => setCheckout(current => ({ ...current, address: event.target.value }))} /></label>
              <label>Repère à proximité<input required placeholder="École, pharmacie, arrêt…" value={checkout.landmark} onChange={event => setCheckout(current => ({ ...current, landmark: event.target.value }))} /></label>
              <button className="button button-outline" type="button" onClick={useDeviceLocation}><FontAwesomeIcon icon={faLocationDot} /> Utiliser ma position comme repère</button>
              <label>Code de réduction<input value={couponCode} onChange={event => setCouponCode(event.target.value.toUpperCase())} placeholder="Saisir un code" disabled={Boolean(appliedCoupon)} /></label>
              {!appliedCoupon && <button className="button button-outline" type="button" onClick={() => {
                const code = couponCode.trim();
                const coupon = activeCoupons.find(item => item.code === code && item.active !== false && (!item.starts_at || new Date(item.starts_at) <= new Date()) && (!item.expires_at || new Date(item.expires_at) > new Date()) && (item.max_uses == null || item.usage_count < item.max_uses));
                const eligible = coupon && cartProducts.filter(item => item.product.shopId === coupon.shop_id).reduce((sum, item) => sum + item.product.price * item.qty, 0);
                if (!coupon || !eligible || eligible < Number(coupon.minimum_subtotal_fc || 0)) return setNotice('Code invalide, non applicable aux articles du panier ou minimum d’achat non atteint.');
                const discount = coupon.discount_type === 'percent' ? eligible * Number(coupon.discount_value) / 100 : Math.min(eligible, Number(coupon.discount_value));
                setAppliedCoupon({ id: coupon.id, code: coupon.code, discount: Math.min(discount, Number(coupon.maximum_discount_fc) || discount) });
                setNotice('Code appliqué. La réduction sera recalculée et vérifiée lors de la commande.');
              }}>Appliquer le code</button>}
              <h3>Mode de paiement</h3>
              <div className="payment-options">
                <p className="payment-unavailable"><strong>Mobile Money</strong><span>Pas encore disponible : le paiement Getapay n’est pas connecté.</span></p>
                <label><input type="radio" name="payment" checked={cashOnDelivery} onChange={() => setCashOnDelivery(true)} /> Cash à la livraison</label>
              </div>
              <button className="button button-primary" type="submit" disabled={orderSubmitting || hasUnavailableZone}><FontAwesomeIcon icon={faTruckFast} /> {orderSubmitting ? 'Enregistrement…' : 'Commander · paiement cash à la livraison'}</button>
              {checkout.paymentStage === 'cash-confirmed' && <p className="checkout-confirmation" role="status">Commande enregistrée. Préparez le paiement cash à la livraison. Le statut est visible dans votre espace.</p>}
              <small className="rate-note">Taux de conversion SokoTN : 1 USD = {USD_RATE.toLocaleString('fr-FR')} FC. Le montant de la commande est calculé en FC.</small>
            </form>
          </aside>
        </div>}
    </div>;
  }

  function AccountPage() {
    const sellerProducts = profile?.type === 'vendeur'
      ? databaseProducts.filter(item => item.shopId === profile.shopId)
      : [];
    const sellerOrderItems = databaseOrders.flatMap(order => (order.order_items || [])
      .filter(item => item.products?.shop_id === profile?.shopId
        || databaseProducts.some(product => product.id === item.product_id && product.shopId === profile?.shopId))
      .map(item => ({ ...item, order })));
    const sellerOrders = [...new Map(sellerOrderItems.map(item => [item.order.id, item.order])).values()];
    const paidSellerSales = sellerOrderItems.filter(item => item.order.payment_status === 'paid')
      .reduce((sum, item) => sum + Number(item.unit_price_fc || 0) * Number(item.quantity || 0), 0);
    if (!profile && sessionLoading) return <div className="page-container content-page account-page profile-loading" role="status" aria-label="Chargement du profil"><span className="visually-hidden">Chargement de votre profil…</span><div className="profile-skeleton-card" aria-hidden="true"><i /><div><b /><span /><span /></div><em /><em /></div><div className="profile-skeleton-section" aria-hidden="true"><b /><span /><span /><span /></div></div>;
    if (profile) return <div className="page-container content-page account-page"><p className="eyebrow">Espace personnel</p><h1>Bonjour {profile.name}</h1>
      <div className="profile-card"><div className="profile-avatar">{profile.profilePhoto ? <img src={profile.profilePhoto} alt="Photo de profil" /> : <FontAwesomeIcon icon={profile.type === 'vendeur' ? faStore : faUser} />}</div><div><strong>{profile.name}</strong><span>{profile.email}</span><span className="role-pill">{profile.type === 'vendeur' ? 'Compte vendeur' : 'Compte client'}</span></div><button className="button button-outline" type="button" onClick={() => { setProfileSyncStatus('idle'); setProfileEditing(editing => !editing); }}>{profileEditing ? 'Fermer la modification' : 'Modifier mon profil'}</button><button className="button button-outline" type="button" onClick={signOutAccount}>Se déconnecter</button></div>
      {profile.type === 'client' && profile.authProvider === 'google' && !profile.phone && <div className="auth-confirmation google-phone-reminder" role="status"><p>Votre compte Google ne contient pas encore de numéro de téléphone. Ajoutez-en un pour faciliter vos commandes et livraisons.</p><button type="button" onClick={() => { setProfileSyncStatus('idle'); setProfileEditing(true); }}>Ajouter mon numéro</button></div>}
      {profileEditing && <form className="profile-edit-form" onSubmit={async event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const newPassword = String(form.get('newPassword') || '');
        const confirmPassword = String(form.get('confirmPassword') || '');
        const phoneInput = String(form.get('phone') || '').trim();
        const normalizedPhone = normalizeDrcPhone(phoneInput);
        const shopPhoneInput = String(form.get('shopPhone') || '').trim();
        const normalizedShopPhone = normalizeDrcPhone(shopPhoneInput);
        if (phoneInput && !normalizedPhone) {
          setNotice('Entrez un numéro valide, par exemple +243 812 345 678 ou 0812 345 678.');
          return;
        }
        if (profile.type === 'vendeur' && !normalizedPhone) {
          setNotice('Un numéro de téléphone valide est obligatoire pour un compte vendeur.');
          return;
        }
        if (shopPhoneInput && !normalizedShopPhone) {
          setNotice('Entrez un numéro valide pour la boutique, par exemple +243 812 345 678.');
          return;
        }
        if (profile.type === 'vendeur' && !normalizedShopPhone) {
          setNotice('Un numéro de téléphone valide est obligatoire pour la boutique.');
          return;
        }
        if (newPassword && (newPassword.length < 8 || newPassword !== confirmPassword)) {
          setNotice(newPassword.length < 8 ? 'Le nouveau mot de passe doit contenir au moins 8 caractères.' : 'Les deux mots de passe ne correspondent pas.');
          return;
        }
        if (!supabase) {
          setNotice('Connectez-vous pour enregistrer les modifications du profil.');
          return;
        }
        try {
          if (newPassword) {
            const { error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) throw error;
          }
          const photoFile = form.get('profilePhoto');
          const profilePhoto = await readStoryPhoto(photoFile);
          const shopLogoFile = form.get('shopLogo');
          const shopLogo = await readStoryPhoto(shopLogoFile);
          const nextProfile = {
            ...profile,
            name: String(form.get('name') || '').trim(),
            phone: normalizedPhone,
            homeAddress: String(form.get('homeAddress') || '').trim(),
            ...(profile.type === 'vendeur' ? {
              shopName: String(form.get('shopName') || '').trim(),
              shopPhone: normalizedShopPhone,
              shopAddress: String(form.get('shopAddress') || '').trim(),
              shopLocation: 'Goma',
              shopCategory: String(form.get('shopCategory') || '').trim(),
              shopDescription: String(form.get('shopDescription') || '').trim(),
              shopServices: String(form.get('shopServices') || '').trim(),
              shopLogo: shopLogo || profile.shopLogo || '',
              shopDeliveryPolicy: String(form.get('shopDeliveryPolicy') || '').trim(),
              shopDeliveryZones: parseDeliveryZones(form.get('shopDeliveryZones')),
              shopPrivacyPolicy: String(form.get('shopPrivacyPolicy') || '').trim(),
              shopAcceptsCash: form.get('shopAcceptsCash') === 'on',
              shopAcceptsMobileMoney: form.get('shopAcceptsMobileMoney') === 'on',
              shopAcceptsCredit: form.get('shopAcceptsCredit') === 'on',
              shopLatitude: String(form.get('shopLatitude') || ''),
              shopLongitude: String(form.get('shopLongitude') || ''),
              shopAI: {
                ...profile.shopAI,
                enabled: form.get('shopAIEnabled') === 'on',
                instructions: String(form.get('shopAIInstructions') || '').trim(),
                policy: String(form.get('shopAIPrivacy') || '').trim()
              }
            } : {}),
            ...(profilePhoto ? { profilePhoto } : {})
          };
          profileSaveRequested.current = true;
          setProfileSyncStatus('saving');
          setProfile(nextProfile);
          setNotice(newPassword ? 'Mot de passe modifié. Enregistrement du profil en cours…' : 'Enregistrement du profil en cours…');
        } catch (error) {
          console.error('Impossible de modifier le profil ou le mot de passe.', error);
          setNotice(error.message || 'Les modifications du profil ont échoué.');
        }
      }}>
        <div className="form-section-heading"><span className="account-icon"><FontAwesomeIcon icon={faUser} /></span><div><h2>Modifier mon profil</h2><p>Mettez à jour vos coordonnées et votre photo.</p></div></div>
        <div className="profile-form-grid">
          <label>Nom complet<input name="name" required defaultValue={profile.name} autoComplete="name" /></label>
          <label>Téléphone<input name="phone" type="tel" defaultValue={profile.phone || ''} autoComplete="tel" required={profile.type === 'vendeur'} placeholder="+243…" /><small>Ex. +243 812 345 678 ou 0812 345 678</small></label>
          <label className="profile-photo-field">Photo de profil<input name="profilePhoto" type="file" accept="image/*" /></label>
          <label className="profile-address-field">Adresse de domicile<input name="homeAddress" defaultValue={profile.homeAddress || ''} placeholder="Avenue, numéro, repère · Goma" /></label>
          {profile.type === 'vendeur' && <>
            <label>Nom de la boutique<input name="shopName" required defaultValue={profile.shopName || ''} /></label>
            <label>Téléphone de la boutique<input name="shopPhone" type="tel" defaultValue={profile.shopPhone || ''} required /></label>
            <label>Adresse de la boutique<input name="shopAddress" defaultValue={profile.shopAddress || ''} placeholder="Adresse et repère à Goma" /></label>
            <label>Catégorie<select name="shopCategory" defaultValue={profile.shopCategory || ''}><option value="">Choisir une catégorie</option>{CATEGORIES.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
            <label className="profile-address-field">Présentation de la boutique<textarea name="shopDescription" rows="3" defaultValue={profile.shopDescription || ''} /></label>
            <label className="profile-address-field">Services proposés<textarea name="shopServices" rows="2" defaultValue={profile.shopServices || ''} /></label>
            <label>Logo de la boutique<input name="shopLogo" type="file" accept="image/*" />{profile.shopLogo && <img className="shop-logo-preview" src={profile.shopLogo} alt="Logo actuel de la boutique" />}</label>
            <details className="seller-settings-details"><summary>Livraison, paiements et confidentialité</summary><div className="seller-settings-grid">
            <label className="profile-address-field">Politique de livraison<textarea name="shopDeliveryPolicy" rows="3" defaultValue={profile.shopDeliveryPolicy || ''} placeholder="Délais, frais, zones desservies et conditions…" /></label>
            <label className="profile-address-field">Zones de livraison<textarea name="shopDeliveryZones" rows="4" defaultValue={formatDeliveryZones(profile.shopDeliveryZones)} placeholder="Un quartier par ligne, au format : Katindo : 2500" /><small>Indiquez les quartiers desservis et les frais en FC.</small></label><label className="profile-address-field">Politique de confidentialité<textarea name="shopPrivacyPolicy" rows="3" defaultValue={profile.shopPrivacyPolicy || ''} placeholder="Expliquez l’usage des coordonnées du client…" /></label>
            <div className="seller-payment-preferences"><strong>Modes de paiement acceptés</strong><label><input name="shopAcceptsCash" type="checkbox" defaultChecked={profile.shopAcceptsCash !== false} /> Cash à la livraison</label><label><input name="shopAcceptsMobileMoney" type="checkbox" defaultChecked={profile.shopAcceptsMobileMoney} /> Mobile Money</label><label><input name="shopAcceptsCredit" type="checkbox" defaultChecked={profile.shopAcceptsCredit} /> Paiement à crédit</label></div>
            <div className="seller-map-editor profile-address-field"><strong>Localisation de la boutique sur la carte</strong><div className="seller-map-coordinates"><label>Latitude<input name="shopLatitude" type="number" step="any" defaultValue={profile.shopLatitude ?? ''} placeholder="-1.67…" /></label><label>Longitude<input name="shopLongitude" type="number" step="any" defaultValue={profile.shopLongitude ?? ''} placeholder="29.22…" /></label><button className="button button-outline" type="button" onClick={event => { const form = event.currentTarget.closest('form'); if (!navigator.geolocation) return setNotice('La géolocalisation n’est pas disponible sur cet appareil.'); navigator.geolocation.getCurrentPosition(position => { form.elements.shopLatitude.value = position.coords.latitude.toFixed(6); form.elements.shopLongitude.value = position.coords.longitude.toFixed(6); }, () => setNotice('Position indisponible. Saisissez les coordonnées de votre boutique.'), { enableHighAccuracy: true, timeout: 10000 }); }}><FontAwesomeIcon icon={faLocationDot} /> Utiliser ma position</button></div></div>
            <div className="seller-ai-editor profile-address-field"><label><input name="shopAIEnabled" type="checkbox" defaultChecked={profile.shopAI?.enabled} /> Activer l’assistant automatique de la boutique</label><label>Informations pour les réponses de l’assistant<textarea name="shopAIInstructions" rows="3" defaultValue={profile.shopAI?.instructions || ''} placeholder="Produits, horaires, prix, services et conditions de vente…" /></label><label>Confidentialité pour l’assistant<textarea name="shopAIPrivacy" rows="2" defaultValue={profile.shopAI?.policy || profile.shopPrivacyPolicy || ''} placeholder="Règles de traitement des données client…" /></label></div>
            </div></details>
          </>}
        </div>
        <details className="password-edit"><summary>Changer mon mot de passe</summary><div className="profile-form-grid"><PasswordField id="profile-new-password" className="profile-password-field" label="Nouveau mot de passe" name="newPassword" minLength="8" autoComplete="new-password" placeholder="8 caractères minimum" /><PasswordField id="profile-confirm-password" className="profile-password-field" label="Confirmer le mot de passe" name="confirmPassword" minLength="8" autoComplete="new-password" placeholder="Répéter le mot de passe" /></div><small>Choisissez un mot de passe unique d’au moins 8 caractères.</small></details>
        <p className={`profile-save-status ${profileSyncStatus}`} role="status" aria-live="polite">{profileSyncStatus === 'saving' ? 'Enregistrement de vos informations…' : profileSyncStatus === 'error' ? 'Échec de l’enregistrement. Corrigez les champs ou réessayez.' : profileSyncStatus === 'saved' ? 'Modifications enregistrées.' : ''}</p>
        <div className="profile-form-actions"><button className="button button-primary" type="submit" disabled={profileSyncStatus === 'saving'}>Enregistrer les modifications</button><button className="button button-outline" type="button" onClick={() => setProfileEditing(false)}>Annuler</button></div>
      </form>}
      {profile.type === 'vendeur' ? <section className="seller-dashboard">
        <div className="section-heading"><div><p className="eyebrow">Espace vendeur</p><h2>{profile.shopName || 'Ma boutique'}</h2></div></div><p className="page-intro">{profile.shopLocation} · {profile.shopPhone}</p><p className="page-intro">Gérez vos produits, vos stories et les informations de votre boutique.</p>
        <nav className="seller-portal-nav" aria-label="Sections vendeur">{[['seller-overview','Tableau de bord'],['seller-finance','Portefeuille & retraits'],['seller-statistics','Statistiques'],['seller-products','Produits'],['seller-inventory','Stock'],['seller-stories','Stories'],['seller-orders','Commandes'],['seller-returns','Retours & litiges'],['seller-coupons','Promotions'],['seller-inbox','Messagerie'],['seller-reviews','Avis'],['seller-security','KYC & sécurité']].map(([id,label]) => <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{label}</button>)}<button type="button" onClick={() => { setProfileEditing(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Boutique & livraison</button></nav>
        <section className="seller-portal-overview" id="seller-overview"><div><small>Produits</small><strong>{sellerProducts.length}</strong></div><div><small>Commandes boutique</small><strong>{sellerOrders.length}</strong></div><div><small>Stock faible</small><strong>{sellerProducts.filter(item => Number(item.stock) < 5).length}</strong></div><div><small>Ventes payées</small><strong>{money(paidSellerSales)}</strong></div><div><small>Vues produits</small><strong>{sellerProducts.reduce((sum,item) => sum + Number(item.views || 0),0)}</strong></div><div><small>Vues stories</small><strong>{stories.filter(story => story.shopId === profile.shopId).reduce((sum,story) => sum + Number(story.views || 0),0)}</strong></div></section>
        <section className="seller-operation-notice" id="seller-statistics"><div><p className="eyebrow">Statistiques & rapports</p><h3>Activité de la boutique</h3><p>{sellerOrders.filter(order => order.status === 'delivered').length} commande(s) livrée(s) · {sellerProducts.reduce((sum,item) => sum + Number(item.stock || 0),0)} unité(s) en stock · {sellerProducts.reduce((sum,item) => sum + Number(item.views || 0),0)} vues produit(s).</p></div></section>
        <section className="certification-card" id="seller-security"><div><span className="eyebrow">Certification SokoTN</span><strong>{certification === 'certified' ? 'Boutique certifiée' : certification === 'review' ? 'Demande en cours d’examen' : 'Boutique non certifiée'}</strong><small>Les justificatifs sont envoyés dans un espace privé pour examen.</small></div><span className="certification-indicator"><FontAwesomeIcon icon={faCircleCheck} /></span><form onSubmit={event => submitCertification(event, { supabase, profile, setNotice, setCertification, setProfile })}><label>Numéro d’enregistrement<input name="businessId" required defaultValue={profile.shopBusinessId || ''} placeholder="Numéro ou référence officielle" /></label><KycUploads /><button className="button button-outline" type="submit" disabled={certification === 'review' || certification === 'certified'}>{certification === 'none' ? 'Envoyer les justificatifs' : certification === 'review' ? 'Examen en cours' : 'Certification validée'}</button></form></section>

      <section className="seller-ai-settings" id="seller-inbox"><div><p className="eyebrow">Messagerie et assistant</p><h3>{profile.shopAI?.enabled ? 'Assistant automatique activé' : 'Activez les réponses automatiques'}</h3><p>Renseignez vos produits, délais, règles de paiement et politiques dans la modification du profil. Ces informations alimentent les réponses de la boutique.</p></div><button className="button button-outline" type="button" onClick={() => { setProfileEditing(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Configurer l’assistant</button><button className="button button-outline" type="button" onClick={() => navigate('#/messages')}>Ouvrir la messagerie<FontAwesomeIcon icon={faArrowRight} /></button></section>

        <form className="story-publish" id="seller-stories" onSubmit={event => publishStory(event, { supabase, profile, databaseProducts, setNotice, readStoryPhoto, imageSource, categoryImages, setStories })}><div className="story-form-heading"><span className="story-form-icon"><FontAwesomeIcon icon={faWandMagicSparkles} /></span><div><h3>Publier une story</h3><small>Partagez une nouveauté de votre boutique.</small></div></div><label>Photo de la story<input name="photo" type="file" accept="image/*" /><small>Image compressée automatiquement. Maximum 8 Mo.</small></label><label>Message court<input name="text" maxLength="100" placeholder="Ex. Nouveau stock disponible" /></label><label>Produit associé<select name="product"><option value="">Choisir un produit (facultatif si photo)</option>{databaseProducts.filter(item => item.shopId === profile.shopId).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><button className="button button-primary" type="submit"><FontAwesomeIcon icon={faPlus} /> Publier la story</button></form>

        <form className="seller-product-form" id="seller-products" key={sellerProductEditing?.id || 'seller-product-new'} onSubmit={submitProduct}><h3>{sellerProductEditing ? 'Modifier le produit' : 'Publier un produit'}</h3><label>Nom du produit<input name="name" required defaultValue={sellerProductEditing?.name || ''} placeholder="Ex. Huile de palme (5 L)" /></label><div className="form-row"><label>Catégorie<select name="cat" defaultValue={sellerProductEditing?.cat || CATEGORIES[0].id}>{CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label><label>Prix actuel (FC)<input name="price" type="number" min="1" required defaultValue={sellerProductEditing?.price || ''} placeholder="Ex. 25000" /></label><label>Prix avant promotion<input name="originalPrice" type="number" min="1" defaultValue={sellerProductEditing?.originalPrice || ''} /></label><label>Fin de promotion<input name="promotionEndsAt" type="datetime-local" defaultValue={sellerProductEditing?.promotionEndsAt ? new Date(sellerProductEditing.promotionEndsAt).toISOString().slice(0,16) : ''} /></label><label>Stock<input name="stock" type="number" min="0" defaultValue={sellerProductEditing?.stock ?? 1} /></label></div><label>Description<textarea name="description" rows="3" defaultValue={sellerProductEditing?.desc || ''} placeholder="Présentez votre produit…" /></label><label>Photos supplémentaires<input name="images" type="file" accept="image/*" multiple /><small>{sellerProductEditing?.images?.length ? `${sellerProductEditing.images.length} photo(s) déjà enregistrée(s). Choisissez de nouveaux fichiers pour les remplacer.` : 'Ajoutez jusqu’à deux photos du produit. Maximum 8 Mo par photo.'}</small></label><fieldset className="delivery-choice"><legend>Délai de livraison affiché</legend><label><input type="radio" name="delivery" value="same" defaultChecked={sellerProductEditing?.delivery?.sameDay !== false} /> Le jour même</label><label><input type="radio" name="delivery" value="custom" defaultChecked={sellerProductEditing?.delivery?.sameDay === false} /> Délai estimé</label><input aria-label="Délai estimé en jours" name="min" type="number" min="1" defaultValue={sellerProductEditing?.delivery?.min || 2} /><span>à</span><input aria-label="Délai maximum en jours" name="max" type="number" min="1" defaultValue={sellerProductEditing?.delivery?.max || 3} /><span>jours</span></fieldset><button className="button button-primary" type="submit">{sellerProductEditing ? 'Enregistrer les modifications' : 'Publier dans le catalogue'}</button>{sellerProductEditing && <button className="button button-outline" type="button" onClick={() => setSellerProductEditing(null)}>Annuler</button>}</form>
        <div className="seller-product-list" id="seller-inventory"><h3>Mon inventaire ({sellerProducts.length})</h3>{catalogStatus === 'loading' ? <p role="status">Chargement de l’inventaire…</p> : catalogStatus === 'error' ? <p role="alert">Impossible de charger l’inventaire. Vérifiez votre connexion et réessayez.</p> : sellerProducts.length ? sellerProducts.map(item => <form className="seller-inventory-item" key={item.id} onSubmit={event => saveSellerInventory(event, item)}><strong>{item.name}</strong><label>Prix (FC)<input name="price" type="number" min="1" step="1" required defaultValue={item.price} /></label><label>Stock<input name="stock" type="number" min="0" step="1" required defaultValue={item.stock ?? 0} /></label><div><button className="button button-outline" type="button" onClick={() => { setSellerProductEditing(item); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Modifier</button><button className="button button-outline" name="action" value="save" type="submit">Enregistrer</button><button className="inventory-archive" name="action" value="archive" type="submit">Archiver</button><button className="inventory-delete" name="action" value="delete" type="submit" aria-label={`Supprimer ${item.name}`}><FontAwesomeIcon icon={faTrash} /></button></div></form>) : <p>Aucun produit publié pour cette boutique. Ajoutez une offre avec le formulaire ci-dessus.</p>}</div>
        <div className="seller-operation-notice" id="seller-reviews"><h3>Avis & réputation</h3><p>Les avis peuvent être consultés sur les fiches produit. Le résumé vendeur par boutique dépend de l’agrégation des avis, qui n’est pas encore disponible.</p><button className="button button-outline" type="button" onClick={() => navigate('#/catalogue')}>Voir le catalogue</button></div>
      </section> : <div className="seller-invite"><FontAwesomeIcon icon={faStore} /><div><strong>Vous vendez aussi ?</strong><p>Créez un espace vendeur pour présenter vos produits sur SokoTN.</p></div><button className="button button-outline" type="button" onClick={() => { setProfile(null); resetAuthForm({ mode: 'register', type: 'vendeur' }); }}>Créer un compte vendeur</button></div>}
      {profile.type === 'vendeur' ? <div id="seller-orders"><OrderHistory /></div> : <div id="customer-orders"><OrderHistory /></div>}
      {profile.type === 'client' && <><AddressBook supabase={supabase} userId={profile.id} addresses={databaseAddresses} onChange={setDatabaseAddresses} onNotice={setNotice} /><SavedMobileWallets supabase={supabase} userId={profile.id} wallets={savedMobileWallets} onChange={setSavedMobileWallets} onNotice={setNotice} /><CouponWallet coupons={activeCoupons} /><ReturnCenter supabase={supabase} profile={profile} orders={databaseOrders} requests={accountReturns} onChange={setAccountReturns} onNotice={setNotice} /></>}
      {profile.type === 'vendeur' && <><div id="seller-finance"><SellerPayoutCenter supabase={supabase} requests={sellerPayoutRequests} onChange={setSellerPayoutRequests} onNotice={setNotice} /></div><div id="seller-coupons"><SellerCouponManager supabase={supabase} shopId={profile.shopId} onNotice={setNotice} /></div><div id="seller-returns"><ReturnCenter supabase={supabase} profile={profile} orders={sellerOrders} requests={accountReturns} onChange={setAccountReturns} onNotice={setNotice} /></div></>}
      <p className="demo-disclaimer">Le paiement Mobile Money et les réponses automatiques ne sont pas encore disponibles.</p></div>;

    return <div className="auth-page">
      <div className="auth-layout">
        <aside className="auth-hero" style={{ backgroundImage: `url("${unsplash('photo-1556742049-0cfed4f6a45d', 1400)}")` }}>
          <a className="auth-brand" href="#/" aria-label="SokoTN, accueil"><img src={logo} alt="SokoTN" /></a>
          <div className="auth-hero-copy">
            <span className="auth-location"><FontAwesomeIcon icon={faLocationDot} /> Goma, RDC <i /> Le marché local</span>
            <p className="auth-kicker">ACHETEZ LOCAL. AVANCEZ ENSEMBLE.</p>
            <h1>Le commerce local,<br /><em>autrement.</em></h1>
            <p className="auth-hero-description">Découvrez les boutiques près de chez vous, échangez avec les vendeurs et trouvez ce qu’il vous faut, simplement.</p>
          </div>
          <div className="auth-hero-footer">
            <span className="auth-trust-mark"><FontAwesomeIcon icon={faCircleCheck} /></span>
            <span><strong>Le marché de Goma à portée de main</strong><small>Une expérience pensée pour les achats du quotidien.</small></span>
          </div>
        </aside>

        <section className="auth-panel" aria-labelledby="auth-title">
          <div className="auth-panel-top">
            <a className="auth-mobile-brand" href="#/" aria-label="Retour à l’accueil SokoTN" onClick={event => { event.preventDefault(); resetAuthForm(); navigate('#/'); }}><img src={logo} alt="SokoTN" /></a>
            <a className="auth-back-link" href="#/" onClick={event => { event.preventDefault(); resetAuthForm(); navigate('#/'); }}><FontAwesomeIcon icon={faArrowRight} /> Retour au marché</a>
          </div>
          <div className="auth-panel-body">
            <div className="auth-heading">
              <p className="auth-eyebrow">{confirmationEmail && !passwordRecoveryMode ? 'VÉRIFICATION E-MAIL' : passwordRecoveryMode ? 'SÉCURITÉ DU COMPTE' : accountMode === 'register' ? (accountType === 'vendeur' ? 'ESPACE PROFESSIONNEL' : 'VOTRE ESPACE SOKOTN') : 'VOTRE ESPACE SOKOTN'}</p>
              <h2 id="auth-title">{confirmationEmail && !passwordRecoveryMode ? 'Vérifiez votre adresse e-mail' : passwordRecoveryMode === 'request' ? 'Mot de passe oublié ?' : passwordRecoveryMode === 'update' ? 'Choisissez un nouveau mot de passe' : passwordRecoveryMode === 'sent' ? 'Consultez votre boîte mail' : accountMode === 'register' ? (accountType === 'vendeur' ? 'Ouvrez votre boutique' : 'Créez votre compte') : 'Heureux de vous revoir'}</h2>
              <p>{confirmationEmail && !passwordRecoveryMode ? 'Saisissez le code à 6 chiffres envoyé à votre adresse pour activer votre compte.' : passwordRecoveryMode ? 'Nous vous accompagnons pour retrouver l’accès à votre compte SokoTN.' : accountMode === 'register' ? (accountType === 'vendeur' ? 'Présentez votre activité aux clients de votre région.' : 'Quelques informations et vous êtes prêt à découvrir le marché.') : 'Connectez-vous pour retrouver vos achats, favoris et messages.'}</p>
            </div>

            {!passwordRecoveryMode && !confirmationEmail && <>
            <div className="auth-tabs" aria-label="Choisir une action">
              <button type="button" aria-pressed={accountMode === 'login'} className={accountMode === 'login' ? 'active' : ''} onClick={() => resetAuthForm({ mode: 'login' })}>Se connecter</button>
              <button type="button" aria-pressed={accountMode === 'register'} className={accountMode === 'register' ? 'active' : ''} onClick={() => resetAuthForm({ mode: 'register' })}>Créer un compte</button>
            </div>

            <form key={`${accountMode}-${accountType}-${authFormVersion}`} className="account-form auth-form" onSubmit={submitAccount}>
              {accountMode === 'register' && <>
                <label>Nom complet<input name="name" autoComplete="name" required placeholder="Votre nom" /></label>
                <label>Téléphone<input name="phone" type="tel" autoComplete="tel" inputMode="tel" required placeholder="+243…" aria-describedby="signup-phone-hint" /><small id="signup-phone-hint">Ex. +243 812 345 678 ou 0812 345 678.</small></label>
              </>}

              {accountMode === 'register' && accountType === 'vendeur' && <div className="auth-seller-fields account-field-full">
                <div className="auth-section-title"><span><FontAwesomeIcon icon={faStore} /></span><div><strong>Votre boutique</strong><small>Ces informations seront visibles sur votre vitrine.</small></div></div>
                <div className="auth-form-grid">
                  <label>Nom de la boutique<input name="shopName" required placeholder="Ex. Boutique du Centre" /></label>
                  <label>Téléphone de la boutique<input name="shopPhone" type="tel" autoComplete="tel" inputMode="tel" required placeholder="+243…" /></label>
                  <label>Catégorie<select name="shopCategory" required defaultValue=""><option value="" disabled>Choisir une catégorie</option>{CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label>
                  <label>Adresse à Goma<input name="shopAddress" required placeholder="Adresse et repère" /></label>
                  <input type="hidden" name="shopLocation" value="Goma" />
                  <label className="auth-form-full">Présentation de la boutique<textarea name="shopDescription" rows="3" required placeholder="Présentez vos produits, votre expérience et vos horaires…" /></label>
                  <label className="auth-form-full"><span>Services proposés <small className="auth-optional">Facultatif</small></span><textarea name="shopServices" rows="2" placeholder="Livraison, commandes personnalisées, réparation…" /></label>
                  <label className="auth-form-full"><span>Numéro d’enregistrement <small className="auth-optional">Facultatif</small></span><input name="shopBusinessId" placeholder="Référence commerciale" /></label>
                </div>
              </div>}

              <label className="account-field-full">Adresse e-mail<input name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" /></label>
              <PasswordField id="account-password" className="account-field-full" label="Mot de passe" name="password" autoComplete={accountMode === 'register' ? 'new-password' : 'current-password'} minLength={accountMode === 'register' ? 8 : undefined} required placeholder={accountMode === 'register' ? '8 caractères minimum' : 'Votre mot de passe'} />
              <button className="button button-primary auth-submit account-field-full" type="submit" disabled={accountSubmitting}>{accountSubmitting ? (accountMode === 'register' ? 'Création du compte…' : 'Connexion…') : accountMode === 'register' ? 'Créer mon compte' : 'Se connecter'}{!accountSubmitting && <FontAwesomeIcon icon={faArrowRight} />}</button>
            </form>

            {accountMode === 'login' && <button className="auth-vendor-link" type="button" onClick={() => resetAuthForm({ mode: 'login', recoveryMode: 'request' })}>Mot de passe oublié ?</button>}
            {!(accountMode === 'register' && accountType === 'vendeur') ? <>
              <div className="oauth-divider"><span>ou continuer avec</span></div>
              <button className="google-signin account-field-full" type="button" onClick={signInWithGoogle} disabled={authProviderLoading} aria-busy={authProviderLoading}>
                <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#4285F4" d="M43.6 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11c-.5 2.7-2 5-4.3 6.5v5.3h7c4.1-3.8 6.4-9.4 6.4-15.8z" />
                  <path fill="#34A853" d="M24 44c5.9 0 10.8-2 14.4-5.3l-7-5.3c-1.9 1.3-4.3 2.1-7.4 2.1-5.7 0-10.5-3.8-12.2-9H4.6v5.5C8.2 39.2 15.5 44 24 44z" />
                  <path fill="#FBBC05" d="M11.8 26.5c-.4-1.3-.7-2.7-.7-4.5s.3-3.2.7-4.5v-5.5H4.6C3.3 14.7 2.5 18.2 2.5 22s.8 7.3 2.1 10.5l7.2-5.5z" />
                  <path fill="#EA4335" d="M24 8c3.2 0 6 1.1 8.3 3.3l6.2-6.2C34.8 1.9 29.9 0 24 0 15.5 0 8.2 4.8 4.6 11.7l7.2 5.5C13.5 11.8 18.3 8 24 8z" />
                </svg>
                <span>{authProviderLoading ? 'Connexion à Google…' : accountMode === 'login' ? 'Se connecter avec Google' : 'Continuer avec Google'}</span>
                {!authProviderLoading && <FontAwesomeIcon className="google-button-arrow" icon={faArrowRight} />}
              </button>
            </> : <p className="auth-vendor-note">La création de boutique demande quelques coordonnées supplémentaires.</p>}

            {accountMode === 'register' && <button className="auth-vendor-link" type="button" onClick={() => resetAuthForm({ mode: 'register', type: accountType === 'client' ? 'vendeur' : 'client' })}>
              {accountType === 'client' ? 'Vous êtes vendeur ? Accéder à l’inscription professionnelle' : 'Revenir à la création de compte client'}
            </button>}
            </>}

            {confirmationEmail && !passwordRecoveryMode && <section className="auth-otp-step" aria-labelledby="otp-title">
              <span className="auth-otp-icon" aria-hidden="true"><FontAwesomeIcon icon={faEnvelope} /></span>
              <h3 id="otp-title">Vérifiez votre adresse e-mail</h3>
              <p>Nous avons envoyé un code de vérification à 6 chiffres à <strong>{confirmationEmail}</strong>.</p>
              <form className="account-form auth-form auth-otp-form" onSubmit={verifySignupCode}>
                <label htmlFor="signup-otp">Code de vérification</label>
                <input
                  id="signup-otp"
                  name="token"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={confirmationCode}
                  onChange={event => {
                    setConfirmationCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                    setConfirmationError('');
                  }}
                  placeholder="000000"
                  aria-describedby={confirmationError ? 'signup-otp-error' : 'signup-otp-hint'}
                  aria-invalid={Boolean(confirmationError)}
                />
                {confirmationError
                  ? <p className="auth-otp-error" id="signup-otp-error" role="alert">{confirmationError}</p>
                  : <p className="auth-otp-hint" id="signup-otp-hint">Le code peut expirer. Consultez aussi vos courriers indésirables.</p>}
                <button className="button button-primary auth-submit" type="submit" disabled={confirmationSubmitting || confirmationCode.length !== 6}>
                  {confirmationSubmitting ? 'Vérification…' : 'Vérifier mon adresse'}
                </button>
              </form>
              <button className="auth-otp-resend" type="button" onClick={resendConfirmationEmail} disabled={confirmationResending || confirmationSubmitting}>
                {confirmationResending ? 'Envoi du nouveau code…' : 'Renvoyer le code'}
              </button>
              <button className="auth-vendor-link" type="button" onClick={() => resetAuthForm({ mode: 'login' })}>Retour à la connexion</button>
            </section>}

            {passwordRecoveryMode === 'request' && <form className="account-form auth-form" onSubmit={sendPasswordRecovery}>
              <label className="account-field-full">Adresse e-mail<input name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" /></label>
              <button className="button button-primary auth-submit account-field-full" type="submit" disabled={accountSubmitting}>{accountSubmitting ? 'Envoi en cours…' : 'Envoyer le lien de réinitialisation'}</button>
              <button className="auth-vendor-link" type="button" onClick={() => resetAuthForm({ mode: 'login' })}>Retour à la connexion</button>
            </form>}

            {passwordRecoveryMode === 'sent' && <div className="auth-confirmation account-field-full" role="status">
              <p>Si un compte correspond à cette adresse, un lien de réinitialisation vient d’être envoyé. Vérifiez aussi vos courriers indésirables.</p>
              <button type="button" onClick={() => resetAuthForm({ mode: 'login' })}>Retour à la connexion</button>
            </div>}

            {passwordRecoveryMode === 'update' && <form className="account-form auth-form" onSubmit={updateRecoveredPassword}>
              <PasswordField id="recovery-new-password" className="account-field-full" label="Nouveau mot de passe" name="password" autoComplete="new-password" minLength={8} required placeholder="8 caractères minimum" />
              <PasswordField id="recovery-confirm-password" className="account-field-full" label="Confirmer le mot de passe" name="passwordConfirmation" autoComplete="new-password" minLength={8} required placeholder="Répéter le nouveau mot de passe" />
              <button className="button button-primary auth-submit account-field-full" type="submit" disabled={accountSubmitting}>{accountSubmitting ? 'Mise à jour…' : 'Enregistrer le nouveau mot de passe'}</button>
            </form>}
          </div>
          <p className="auth-panel-footer">En continuant, vous acceptez les conditions d’utilisation de SokoTN.</p>
        </section>
      </div>
    </div>;
  }

  function NotificationsPage() {
    return <div className="page-container content-page"><p className="eyebrow">Restez informé</p><h1>Notifications</h1>{databaseNotifications.length ? databaseNotifications.map(notification => <article className="notification-card" key={notification.id}><span><FontAwesomeIcon icon={faBell} /></span><div><strong>{notification.title}</strong><p>{notification.body}</p></div><time>{new Date(notification.created_at).toLocaleDateString('fr-FR')}</time></article>) : <div className="notification-card"><span><FontAwesomeIcon icon={faBell} /></span><div><strong>Bienvenue sur SokoTN</strong><p>Les nouveautés du marché et vos mises à jour apparaîtront ici.</p></div><time>Maintenant</time></div>}</div>;
  }

  function OrderHistory() {
    const orderSteps = [
      ['pending', 'Reçue'],
      ['confirmed', 'Confirmée'],
      ['preparing', 'Préparation'],
      ['shipped', 'Expédiée'],
      ['delivered', 'Livrée']
    ];
    const statusLabels = {
      pending: 'Commande reçue',
      confirmed: 'Commande confirmée',
      preparing: 'En préparation',
      shipped: 'Expédiée',
      delivered: 'Livrée',
      cancelled: 'Annulée'
    };
    const nextStatusLabels = {
      pending: ['confirmed', 'Confirmer la commande'],
      confirmed: ['preparing', 'Démarrer la préparation'],
      preparing: ['shipped', 'Marquer expédiée'],
      shipped: ['delivered', 'Confirmer la livraison']
    };
    const paymentLabel = order => order.payment_method === 'cash'
      ? order.payment_status === 'paid' ? 'Cash payé' : 'Cash à régler à la livraison'
      : order.payment_status === 'paid' ? 'Mobile Money payé' : 'Mobile Money en attente — paiement non confirmé';

    return <section className="order-history">
      <div className="section-heading"><div><p className="eyebrow">Achats et ventes</p><h2>Mes commandes</h2></div><button className="text-link" type="button" disabled={ordersRefreshing} onClick={refreshOrders}>{ordersRefreshing ? 'Mise à jour…' : 'Actualiser'}<FontAwesomeIcon icon={faArrowRight} /></button></div>
      {databaseOrders.length ? databaseOrders.map(order => {
        const statusIndex = orderSteps.findIndex(([status]) => status === order.status);
        const nextStatus = nextStatusLabels[order.status];
        const sellerOwnsEveryItem = profile?.type === 'vendeur'
          && order.order_items?.length > 0
          && order.order_items.every(item => databaseProducts.some(product => product.id === item.product_id && product.shopId === profile.shopId));
        const shops = [...new Map((order.order_items || [])
          .map(item => databaseProducts.find(product => product.id === item.product_id))
          .filter(Boolean)
          .filter(product => profile?.type !== 'vendeur' || product.shopId !== profile.shopId)
          .map(product => [product.shopId, { id: product.shopId, name: product.shopName }])).values()];
        return <article className="order-tracking-card" key={order.id}>
          <div className="order-tracking-heading"><div><strong>Commande · {money(order.total_fc)}</strong><small>Passée le {new Date(order.created_at).toLocaleDateString('fr-FR')}</small></div><span className={`order-status-pill status-${order.status}`}>{statusLabels[order.status] || order.status}</span></div>
          <p className="order-item-summary">{(order.order_items || []).map(item => `${item.product_name} × ${item.quantity}`).join(', ')}</p>
          {order.status === 'cancelled' ? <p className="order-cancelled-message">Cette commande a été annulée. Contactez la boutique si vous avez besoin d’aide.</p> : <ol className="order-timeline" aria-label="Progression de la commande">{orderSteps.map(([status, label], index) => <li className={index <= statusIndex ? 'completed' : ''} key={status} aria-current={order.status === status ? 'step' : undefined}><span>{index < statusIndex ? '✓' : index + 1}</span><small>{label}</small></li>)}</ol>}
          <div className="order-tracking-footer"><span>{paymentLabel(order)}</span><span>Livraison · {money(order.shipping_fee_fc)}</span></div>
          {shops.length > 0 && <div className="order-contact-links">{shops.map(shop => <button className="text-link" type="button" key={shop.id} onClick={() => openConversation(shop.id)}>Contacter {shop.name}<FontAwesomeIcon icon={faCommentDots} /></button>)}</div>}
          {profile?.type === 'vendeur' && sellerOwnsEveryItem && nextStatus && <button className="button button-primary order-status-action" type="button" disabled={ordersRefreshing || orderUpdatingId === order.id} onClick={() => updateSellerOrderStatus(order.id, nextStatus[0])}>{orderUpdatingId === order.id ? 'Mise à jour…' : nextStatus[1]}</button>}
          {profile?.type === 'vendeur' && !sellerOwnsEveryItem && nextStatus && <p className="order-seller-warning">Le statut est modifiable uniquement si tous les articles de la commande sont gérés par votre boutique.</p>}
        </article>;
      }) : <p className="page-intro">Vos commandes apparaîtront ici après votre premier achat.</p>}
    </section>;
  }

  function SelectedProductDialog() {
    if (!selectedProduct) return null;
    const shop = databaseShops.find(item => item.id === selectedProduct.shopId);
    const sameDay = selectedProduct.delivery?.sameDay;
    const verified = selectedProduct.certified || shop?.certified || (selectedProduct.shopId === 'mine' && certification === 'certified');
    const unavailable = selectedProduct.stock != null ? Number(selectedProduct.stock) <= 0 : Boolean(supabase);
    const averageRating = productReviews.length
      ? productReviews.reduce((total, review) => total + review.rating, 0) / productReviews.length
      : 0;
    const gallery = productImages(selectedProduct);
    return <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedProduct(null); }}>
      <section className="product-dialog" role="dialog" aria-modal="true" aria-label={selectedProduct.name}>
        <button className="icon-button dialog-close" type="button" aria-label="Fermer" onClick={() => { setSelectedProduct(null); setSellerChat(false); }}><FontAwesomeIcon icon={faXmark} /></button>
        <div className="product-gallery">{gallery.length ? <><img className="gallery-main" src={imageSource(gallery[selectedImageIndex] || gallery[0], 1100)} alt={`${selectedProduct.name}, vue ${selectedImageIndex + 1}`} /><div className="gallery-thumbnails" aria-label="Photos du produit">{gallery.map((image, index) => <button type="button" className={selectedImageIndex === index ? 'active' : ''} aria-label={`Afficher la photo ${index + 1}`} key={image} onClick={() => setSelectedImageIndex(index)}><img src={imageSource(image, 180)} alt="" /></button>)}</div></> : <div className="product-image-missing product-image-missing-large"><FontAwesomeIcon icon={faStore} /><small>Aucune photo fournie par le vendeur</small></div>}</div>
        <div className="dialog-content">
          <p className="eyebrow">{selectedProduct.shopName || shop?.name || 'Boutique locale'} {verified && <span className="verified-badge"><FontAwesomeIcon icon={faCircleCheck} /> Certifiée</span>}</p>
          <h2>{selectedProduct.name}</h2><strong className="dialog-price">{priceLabel(selectedProduct.price)} <small>({money(selectedProduct.price)})</small></strong>
          <span className={`delivery-detail ${sameDay ? 'same' : ''}`}><FontAwesomeIcon icon={sameDay ? faBolt : faClock} /> {sameDay ? `Livraison le jour même avant ${CONFIG.sameDayCutoff}` : `Délai estimé : ${selectedProduct.delivery?.min || 1} à ${selectedProduct.delivery?.max || 1} jours`}</span>
          <p className={`detail-stock${unavailable ? ' is-unavailable' : ''}`}>{selectedProduct.stock == null ? 'Disponibilité à confirmer auprès de la boutique.' : unavailable ? 'Ce produit est actuellement épuisé.' : Number(selectedProduct.stock) < 5 ? `Stock limité : ${selectedProduct.stock} disponible(s).` : 'En stock'}</p>
          <p>{selectedProduct.desc || 'Un produit proposé par les boutiques du marché local.'}</p>
          <div className="dialog-actions"><button className="button button-primary" type="button" disabled={unavailable} onClick={() => { addToCart(selectedProduct); setSelectedProduct(null); }}>Ajouter au panier</button><button className={`button button-outline favorite-button${saved.includes(selectedProduct.id) ? ' is-saved' : ''}`} type="button" aria-label="Ajouter aux favoris" title="Ajouter aux favoris" onClick={() => toggleSaved(selectedProduct)}><FontAwesomeIcon icon={faHeart} /></button><button className="button button-outline" type="button" onClick={() => { const shopId = selectedProduct.shopId; setSelectedProduct(null); openConversation(shopId); }}><FontAwesomeIcon icon={faCommentDots} /> Discuter avec la boutique</button>{(shop?.aiEnabled || selectedProduct.shopAIEnabled) ? <button className="button button-outline" type="button" onClick={() => { const shopId = selectedProduct.shopId; setSelectedProduct(null); openConversation(shopId); }}><FontAwesomeIcon icon={faRobot} /> Discuter avec l’IA</button> : <button className="button button-outline" type="button" onClick={() => setSellerChat(open => !open)}><FontAwesomeIcon icon={faRobot} /> Aide produit</button>}</div>
          {sellerChat && <form className="seller-chat" onSubmit={event => { event.preventDefault(); const question = normalizeSearchText(sellerQuestion); const answer = /confidentialite|donnees/.test(question) ? shop?.privacyPolicy || selectedProduct.shopPrivacyPolicy || 'La boutique n’a pas encore publié sa politique de confidentialité.' : /delai|livraison|livrer/.test(question) ? (shop?.deliveryPolicy || (sameDay ? `Cet article peut être livré le jour même avant ${CONFIG.sameDayCutoff}.` : `Le délai estimé est de ${selectedProduct.delivery?.min || 1} à ${selectedProduct.delivery?.max || 1} jours.`)) : /prix|combien/.test(question) ? `Le prix affiché est ${money(selectedProduct.price)}.` : /stock|disponible/.test(question) ? (selectedProduct.stock == null ? 'Contactez la boutique pour confirmer la disponibilité.' : `Stock affiché : ${selectedProduct.stock} unité(s).`) : shop?.aiEnabled && shop.aiInstructions ? shop.aiInstructions : `La boutique ${shop?.name || selectedProduct.shopName || 'vendeuse'} pourra vous aider. Consultez sa politique de livraison et ses informations de boutique.`; setSellerReply(answer); setSellerQuestion(''); }}><p>{sellerReply}</p><div><input aria-label="Question sur le produit" value={sellerQuestion} onChange={event => setSellerQuestion(event.target.value)} placeholder="Question sur le prix, le stock…" /><button type="submit" aria-label="Envoyer"><FontAwesomeIcon icon={faPaperPlane} /></button></div><small>Aide fondée sur les données publiées par cette boutique.</small></form>}
          <section className="product-reviews" aria-labelledby="product-reviews-title">
            <div className="product-reviews-heading"><div><p className="eyebrow">Achats confirmés</p><h3 id="product-reviews-title">Avis vérifiés</h3></div>{productReviews.length > 0 && <span className="review-summary"><strong>{averageRating.toFixed(1)}</strong><span aria-label={`${averageRating.toFixed(1)} sur 5`}>★★★★★</span><small>{productReviews.length} avis</small></span>}</div>
            {!supabase && <p className="review-feedback">Les avis vérifiés sont disponibles pour les produits du catalogue connecté.</p>}
            {supabase && reviewStatus === 'loading' && <p className="review-feedback" role="status">Chargement des avis…</p>}
            {supabase && reviewStatus === 'error' && <p className="review-feedback" role="alert">Les avis ne sont pas accessibles pour le moment. Réessayez plus tard.</p>}
            {supabase && reviewStatus === 'ready' && !productReviews.length && <p className="review-feedback">Aucun avis vérifié pour ce produit. Les avis ne sont possibles qu’après une commande livrée.</p>}
            {productReviews.length > 0 && <div className="review-list">{productReviews.map(review => <article className="product-review" key={review.id}><div><span className="review-stars" aria-label={`${review.rating} sur 5`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span><strong>Achat vérifié</strong></div>{review.comment && <p>{review.comment}</p>}<time dateTime={review.created_at}>{new Date(review.created_at).toLocaleDateString('fr-FR')}</time></article>)}</div>}
            {supabase && profile?.type === 'client' && reviewEligibility && reviewStatus === 'ready' && <form className="review-form" onSubmit={submitProductReview}>
              <label>Votre note<select value={reviewRating} onChange={event => setReviewRating(Number(event.target.value))}><option value="5">5 — Excellent</option><option value="4">4 — Très bien</option><option value="3">3 — Correct</option><option value="2">2 — Décevant</option><option value="1">1 — Mauvais</option></select></label>
              <label>Votre commentaire<textarea maxLength="1000" value={reviewComment} onChange={event => setReviewComment(event.target.value)} placeholder="Partagez votre expérience après réception…" /></label>
              <button className="button button-primary" type="submit" disabled={reviewSubmitting}>{reviewSubmitting ? 'Publication…' : 'Publier mon avis vérifié'}</button>
            </form>}
            {supabase && !profile && reviewStatus === 'ready' && <button className="review-login-link" type="button" onClick={() => { resetAuthForm({ mode: 'login' }); setSelectedProduct(null); navigate('#/compte'); }}>Connectez-vous pour laisser un avis après votre achat</button>}
          </section>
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

  const isAuthenticationPage = route.page === 'compte' && !profile;

  return <>
    <a className="skip-link" href="#main-content">Aller au contenu</a>
    {!isAuthenticationPage && <header className="app-header">
      <div className="header-main page-container">
        <div className="header-brand-group"><button className="menu-trigger" type="button" aria-label="Ouvrir le menu des catégories" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><FontAwesomeIcon icon={faBars} /></button><a className="brand logo-brand" href="#/" aria-label="SokoTN, accueil"><img className="brand-logo" src={logo} alt="SokoTN, boutique en ligne" /></a></div>
        <SearchBox />
        <a className="header-location" href="#/compte"><FontAwesomeIcon icon={faLocationDot} /><span>Livrer à<small>Goma</small></span></a>
        <label className="currency-switch" title={`Taux SokoTN : 1 USD = ${USD_RATE.toLocaleString('fr-FR')} FC`}><FontAwesomeIcon icon={faCreditCard} /><select aria-label="Devise affichée" value={displayCurrency} onChange={event => setDisplayCurrency(event.target.value)}><option value="FC">FC</option><option value="USD">USD</option></select></label>
        <button className="header-notifications" type="button" aria-label="Notifications" onClick={() => navigate('#/notifications')}><FontAwesomeIcon icon={faBell} /></button>
        <button className="header-account" type="button" onClick={() => navigate('#/compte')}>{profile?.profilePhoto ? <img className="nav-profile-avatar" src={profile.profilePhoto} alt="" /> : <FontAwesomeIcon icon={faUser} />}<span>{profile ? profile.name.split(' ')[0] : 'Mon compte'}</span></button>
      </div>
      <nav className="desktop-nav page-container" aria-label="Navigation principale">{navItems.map(item => <a key={item.id} className={route.page === (item.id === 'accueil' ? 'accueil' : item.id) ? 'active' : ''} href={item.href}>{item.id === 'compte' && profile?.profilePhoto ? <img className="nav-profile-avatar" src={profile.profilePhoto} alt="" /> : <FontAwesomeIcon icon={item.icon} />}<span>{item.label}</span>{item.id === 'panier' && cartCount > 0 && <b className="nav-count">{cartCount}</b>}{item.id === 'compte' && profile && <small>{profile.type === 'vendeur' ? 'Vendeur' : 'Client'}</small>}</a>)}</nav>
    </header>}

    {!isAuthenticationPage && CategoryDrawer()}
    <main id="main-content" className={isAuthenticationPage ? 'auth-main' : ''}>{MainContent()}</main>
    {!isAuthenticationPage && <footer className="site-footer"><div className="page-container footer-inner">
      <div className="footer-brand-block"><a className="brand footer-brand logo-brand" href="#/" aria-label="SokoTN, accueil"><img className="brand-logo" src={logo} alt="SokoTN, boutique en ligne" /></a><p>Achetez local. Découvrez les boutiques près de chez vous.</p></div>
      <nav className="footer-links" aria-label="Liens utiles"><a href="#/">Accueil</a><a href="#/catalogue">Catalogue</a><a href="#/messages">Messagerie</a><a href="#/compte">Espace vendeur</a></nav>
      <address className="footer-address"><strong>Notre adresse</strong><span>Mabanga Nord, Osso 2, 226</span><span>Rue Maman Gouverneur</span><span>Goma, RDC</span></address>
      <div className="footer-meta"><span>© 2026 SokoTN. Tous droits réservés.</span><span>Projet pour TSK Company · Conception et réalisation : Aurcops</span></div>
    </div></footer>}
    {!isAuthenticationPage && <nav className="mobile-nav" aria-label="Navigation mobile">{navItems.map(item => <a key={item.id} className={route.page === (item.id === 'accueil' ? 'accueil' : item.id) ? 'active' : ''} href={item.href}><span className="mobile-nav-icon">{item.id === 'compte' && profile?.profilePhoto ? <img className="nav-profile-avatar" src={profile.profilePhoto} alt="" /> : <FontAwesomeIcon icon={item.icon} />}{item.id === 'panier' && cartCount > 0 && <b className="nav-count">{cartCount}</b>}</span><small>{item.label}</small></a>)}</nav>}
    {SelectedProductDialog()}
    {!isAuthenticationPage && BuyerAssistant()}
    {storyViewer && <div className="story-viewer" role="dialog" aria-modal="true" aria-label={`Story de ${storyViewer.shopName}`}><div className="story-viewer-card"><div className="story-progress">{storyQueue.map((item, index) => <span className={index < activeStoryIndex ? 'done' : index === activeStoryIndex ? 'current' : ''} key={item.id}><i /></span>)}</div><header className="story-profile"><img src={imageSource(storyViewer.profilePhoto || storyViewer.image || categoryImages.services, 100)} alt="" /><strong>{storyViewer.shopName}</strong><button className="icon-button story-viewer-close" type="button" aria-label="Fermer la story" onClick={() => setStoryViewer(null)}><FontAwesomeIcon icon={faXmark} /></button></header><img className="story-photo" src={imageSource(storyViewer.image || categoryImages.services, 900)} alt={storyViewer.text || `Story de ${storyViewer.shopName}`} /><button className="story-next-zone" type="button" aria-label="Story suivante" onClick={() => moveStory(1)} /><div className="story-actions"><p>{storyViewer.text}</p><button className="button button-primary" type="button" onClick={() => { const item = products.find(product => product.id === storyViewer.productId) || products.find(product => product.shopId === storyViewer.shopId); if (item) addToCart(item); }}>Ajouter au panier</button><button className="button button-outline favorite-button" type="button" aria-label="Ajouter aux favoris" onClick={() => { const item = products.find(product => product.id === storyViewer.productId) || products.find(product => product.shopId === storyViewer.shopId); if (item) toggleSaved(item); }}><FontAwesomeIcon icon={faHeart} /></button><button className="button button-outline" type="button" onClick={() => { const shopId = storyViewer.shopId; const story = storyViewer; setStoryViewer(null); openConversation(shopId, story); }}><FontAwesomeIcon icon={faCommentDots} /> Envoyer un message à la boutique</button></div></div></div>}
    {splashPhase !== 'hidden' && <div className={`startup-splash ${splashPhase === 'closing' ? 'is-closing' : ''}`} role="status" aria-label="Ouverture de SokoTN"><div className="splash-orbit splash-orbit-one" /><div className="splash-orbit splash-orbit-two" /><img className="splash-logo" src={splashLogo} alt="SokoTN Online Shop" /><span className="splash-caption">LE MARCHÉ LOCAL</span><span className="splash-progress" /></div>}
    {notice && <div className="toast-message" role="status">{notice}</div>}
  </>;
}

class AppErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Erreur inattendue pendant l’affichage de SokoTN.', error, info);
  }

  render() {
    if (this.state.hasError) {
      return <main role="alert" style={{ display: 'grid', minHeight: '100dvh', placeContent: 'center', gap: 14, padding: 24, color: '#202124', background: '#f7f8fa', textAlign: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Cette page n’a pas pu s’afficher</h1>
        <p style={{ maxWidth: 420, margin: 0, color: '#737780', lineHeight: 1.6 }}>Un problème inattendu est survenu. Rechargez la page pour réessayer.</p>
        <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 46, padding: '0 18px', border: 0, borderRadius: 10, color: '#fff', background: '#c70f19', font: '600 14px inherit', cursor: 'pointer' }}>Recharger la page</button>
      </main>;
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Élément racine React introuvable.');
const root = createRoot(rootElement);
root.render(<AppErrorBoundary><App /></AppErrorBoundary>);
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount());
