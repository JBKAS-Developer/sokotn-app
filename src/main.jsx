import { Component, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRight,
  faArrowLeft,
  faBars,
  faBoxOpen,
  faChartLine,
  faChevronLeft,
  faClipboardList,
  faIdCard,
  faPercent,
  faShieldHalved,
  faWallet,
  faMobileScreenButton,
  faBasketShopping,
  faCouch,
  faSprayCanSparkles,
  faHeartPulse,
  faScrewdriverWrench,
  faTriangleExclamation,
  faMoneyBillWave,
  faHeadset,
  faBell,
  faBolt,
  faBookmark,
  faCarSide,
  faCheck,
  faChevronDown,
  faChevronRight,
  faCircleUser,
  faCamera,
  faClock,
  faCircleCheck,
  faCreditCard,
  faCommentDots,
  faHeart,
  faEllipsisVertical,
  faEye,
  faEyeSlash,
  faEnvelope,
  faGear,
  faLock,
  faHouse,
  faLocationDot,
  faMagnifyingGlass,
  faMinus,
  faPlus,
  faPhone,
  faPen,
  faRobot,
  faRightFromBracket,
  faRotateLeft,
  faCircleQuestion,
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
  faUsers,
  faWandMagicSparkles,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES, CONFIG, QUARTIERS } from '../data.js';
import { fetchProducts, fetchShops, isSupabaseConfigured, mapProduct, supabase } from './lib/supabase.js';
import { AddressBook, AddressPicker, CouponWallet, ReturnCenter, SavedMobileWallets, SellerCouponManager, SellerPayoutCenter } from './components/marketplace/MarketplaceTools.jsx';
import KycUploads from './components/auth/KycUploads.jsx';
import StoryComposer from './components/stories/StoryComposer.jsx';
import StoryViewer from './components/stories/StoryViewer.jsx';
import logo from './assets/sokotn-logo.png';
import splashLogo from './assets/sokotn-logo-light.png';
import './styles/app.css';
import './styles/app-features.css';

const STORAGE = {
  cart: 'sokotn_cart',
  saved: 'sokotn_saved',
  profile: 'sokotn_profile',
  checkout: 'sokotn_checkout',
  certification: 'sokotn_certification',
  stories: 'sokotn_stories',
  conversations: 'sokotn_conversations',
  messageLabels: 'sokotn_message_labels',
  currency: 'sokotn_currency',
  notificationPreferences: 'sokotn_notification_preferences',
  messageFilters: 'sokotn_custom_message_filters'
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
const imageSource = (source, width = 900) => /^(https?:\/\/|data:image\/)/i.test(source || '') ? source : unsplash(source, width);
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

async function publishStory(draft, { supabase, profile, databaseProducts, setNotice, setStories }) {
  if (!supabase || !profile?.id || !profile.shopId) {
    setNotice('Connectez-vous avec un compte vendeur pour publier une story.');
    return false;
  }
  const file = draft.file;
  const supportedImage = ['image/jpeg', 'image/png', 'image/webp'].includes(file?.type);
  const supportedVideo = ['video/mp4', 'video/webm', 'video/quicktime'].includes(file?.type);
  if ((!supportedImage && !supportedVideo)
    || (supportedImage && file.size > 8 * 1024 * 1024)
    || (supportedVideo && file.size > 30 * 1024 * 1024)) {
    setNotice('Choisissez une image JPEG, PNG ou WebP de moins de 8 Mo, ou une vidéo MP4, WebM ou MOV de moins de 30 Mo.');
    return false;
  }
  if ((draft.priceAmount != null && (!Number.isFinite(draft.priceAmount) || draft.priceAmount < 0))
    || !['USD', 'FC'].includes(draft.priceCurrency)
    || !['none', 'bright', 'warm', 'mono'].includes(draft.filter)
    || !Number.isFinite(draft.scale) || draft.scale < 1 || draft.scale > 1.8
    || !Number.isInteger(draft.positionX) || draft.positionX < 0 || draft.positionX > 100
    || !Number.isInteger(draft.positionY) || draft.positionY < 0 || draft.positionY > 100) {
    setNotice('Vérifiez le prix, le filtre et le cadrage de la story.');
    return false;
  }
  const item = databaseProducts.find(product => product.id === draft.productId);
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1].replace('quicktime', 'mov');
  const storagePath = `${profile.id}/${crypto.randomUUID()}.${extension}`;
  let uploaded = false;
  try {
    const { error: uploadError } = await supabase.storage.from('story-images').upload(storagePath, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    uploaded = true;
    const imageUrl = supabase.storage.from('story-images').getPublicUrl(storagePath).data.publicUrl;
    const { data, error } = await supabase
      .from('stories')
      .insert({
        shop_id: profile.shopId,
        product_id: item?.id || null,
        image_url: imageUrl,
        storage_path: storagePath,
        media_type: supportedVideo ? 'video' : 'image',
        media_filter: draft.filter,
        media_scale: draft.scale,
        media_position_x: draft.positionX,
        media_position_y: draft.positionY,
        price_amount: draft.priceAmount,
        price_currency: draft.priceCurrency,
        text: draft.text || item?.name || 'Nouveauté du jour'
      })
      .select('*, shops!stories_shop_id_fkey(id, name)')
      .single();
    if (error) throw error;
    setStories(current => [{
      id: data.id,
      shopId: data.shop_id,
      shopName: data.shops?.name || profile.shopName || profile.name,
      ownerId: profile.id,
      profilePhoto: profile.profilePhoto || '',
      image: data.image_url,
      text: data.text,
      productId: data.product_id,
      mediaType: data.media_type,
      mediaFilter: data.media_filter,
      mediaScale: Number(data.media_scale || 1),
      mediaPositionX: Number(data.media_position_x ?? 50),
      mediaPositionY: Number(data.media_position_y ?? 50),
      priceAmount: data.price_amount == null ? null : Number(data.price_amount),
      priceCurrency: data.price_currency || 'FC',
      storagePath: data.storage_path,
      views: Number(data.view_count || 0),
      createdAt: new Date(data.created_at).getTime()
    }, ...current]);
    setNotice('Story publiée.');
    return true;
  } catch (error) {
    console.error('Impossible de publier la story dans Supabase.', error);
    if (uploaded) {
      const { error: cleanupError } = await supabase.storage.from('story-images').remove([storagePath]);
      if (cleanupError) console.error('Impossible de supprimer le média après l’échec de publication.', cleanupError);
    }
    setNotice(error.message || 'La publication de la story a échoué.');
    return false;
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

const MENU_CATEGORIES = [
  { id: 'electronics', shopCategoryId: 'phones', label: 'Électronique & High-Tech', products: ['phones', 'computers', 'accessories'], subcategories: ['Tout voir', 'Téléphones', 'Ordinateurs', 'Écouteurs', 'Accessoires'] },
  { id: 'clothes', shopCategoryId: 'clothes', label: 'Mode & Vêtements', products: ['clothes'], subcategories: ['Tout voir', 'Mode femme', 'Mode homme', 'Chaussures', 'Bijoux', 'Ceintures', 'Montres'] },
  { id: 'food', shopCategoryId: 'food', label: 'Alimentation & Boissons', products: ['food'], subcategories: ['Tout voir', 'Huile de palme', 'Boulangerie', 'Fruits et légumes', 'Riz et céréales'] },
  { id: 'home', shopCategoryId: 'home', label: 'Maison & Électroménager', products: ['home'], subcategories: ['Tout voir', 'Ventilateurs', 'Cuisine', 'Réfrigérateurs', 'Maison'] },
  { id: 'beauty', shopCategoryId: 'beauty', label: 'Beauté & Soins', products: ['beauty'], subcategories: ['Tout voir', 'Soins du visage', 'Maquillage', 'Parfums', 'Coiffure'] },
  { id: 'health', shopCategoryId: 'health', label: 'Santé & Bien-être', products: ['health'], subcategories: ['Tout voir', 'Pharmacie', 'Hygiène', 'Bien-être', 'Équipements'] },
  { id: 'automobile', shopCategoryId: 'automobile', label: 'Auto & Moto', products: ['automobile'], subcategories: ['Tout voir', 'Voitures', 'Vélos', 'Motos', 'Camions', 'Pièces et accessoires', 'Pneus'] },
  { id: 'construction', shopCategoryId: 'construction', label: 'Matériaux & Bricolage', products: ['hardware', 'construction'], subcategories: ['Tout voir', 'Outils', 'Matériaux', 'Peinture', 'Quincaillerie'] }
];

const CATEGORY_ICONS = {
  electronics: faMobileScreenButton,
  clothes: faShirt,
  food: faBasketShopping,
  home: faCouch,
  beauty: faSprayCanSparkles,
  health: faHeartPulse,
  automobile: faCarSide,
  construction: faScrewdriverWrench
};

const ORDER_STATUS_LABELS = {
  pending: 'Reçue',
  confirmed: 'Confirmée',
  preparing: 'En préparation',
  shipped: 'Expédiée',
  delivered: 'Livrée',
  cancelled: 'Annulée'
};

const SERVICE_CARDS = [
  { id: 'services', title: 'Services', subtitle: 'Trouvez un professionnel', image: categoryImages.services },
  { id: 'automobile', title: 'Automobile', subtitle: 'Véhicules et accessoires', image: categoryImages.automobile },
  { id: 'delivery', title: 'Livraison', subtitle: 'Faites-vous livrer', image: categoryImages.delivery },
  { id: 'taxi', title: 'Taxi', subtitle: 'Déplacez-vous facilement', image: categoryImages.taxi }
];

const navItems = [
  { id: 'accueil', label: 'Accueil', href: '#/', icon: faHouse },
  { id: 'catalogue', label: 'Catalogue', href: '#/catalogue', icon: faMagnifyingGlass },
  { id: 'panier', label: 'Panier', href: '#/panier', icon: faShoppingCart },
  { id: 'messages', label: 'Messages', href: '#/messages', icon: faCommentDots },
  { id: 'compte', label: 'Compte', href: '#/compte', icon: faCircleUser }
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

function PasswordField({ label, id, className = '', ...inputProps }) {
  const [visible, setVisible] = useState(false);
  return <div className={`auth-password-field ${className}`.trim()}>
    <label className="auth-field-label" htmlFor={id}><FontAwesomeIcon icon={faLock} aria-hidden="true" />{label}</label>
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
const moneyUSD = value => `$${(Number(value || 0) / USD_RATE).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
  const [cart, setCart] = useState(() => {
    const stored = readStorage(STORAGE.cart, []);
    return Array.isArray(stored) ? stored.filter(item => item && typeof item.id === 'string' && Number(item.qty) > 0) : [];
  });
  const [saved, setSaved] = useState([]);
  const [profile, setProfile] = useState(null);
  const [accountView, setAccountView] = useState('home');
  const [profileReturnView, setProfileReturnView] = useState('home');
  const [sellerView, setSellerView] = useState('overview');
  const [sellerMenuOpen, setSellerMenuOpen] = useState(false);
  const [pushPermissionBusy, setPushPermissionBusy] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState('');
  const [sessionLoading, setSessionLoading] = useState(Boolean(supabase));
  const [accountSubmitting, setAccountSubmitting] = useState(false);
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
  const [catalogFiltersOpen, setCatalogFiltersOpen] = useState(false);
  const [databaseConversations, setDatabaseConversations] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(Boolean(supabase));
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
  const [productSubmitting, setProductSubmitting] = useState(false);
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
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyPublishing, setStoryPublishing] = useState(false);
  const [stories, setStories] = useState([]);
  const [storiesLoading, setStoriesLoading] = useState(Boolean(supabase));
  const [seenStoryIds, setSeenStoryIds] = useState(() => {
    const stored = readStorage('sokotn_seen_stories', []);
    return Array.isArray(stored) ? stored : [];
  });
  const [displayCurrency, setDisplayCurrency] = useState(() => readStorage(STORAGE.currency, 'FC'));
  const [notificationPreferenceMap, setNotificationPreferenceMap] = useState(() => readStorage(STORAGE.notificationPreferences, {}));
  const [messageSearch, setMessageSearch] = useState('');
  const [activeConversation, setActiveConversation] = useState(() => getRoute().page === 'messages' ? getRoute().id : '');
  const [conversationMessages, setConversationMessages] = useState({});
  const [messageLabels, setMessageLabels] = useState([]);
  const [conversationLabelMembers, setConversationLabelMembers] = useState({});
  const [customMessageFiltersByUser, setCustomMessageFiltersByUser] = useState(() => {
    const stored = readStorage(STORAGE.messageFilters, {});
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  });
  const [filterComposerOpen, setFilterComposerOpen] = useState(false);
  const [filterNameDraft, setFilterNameDraft] = useState('');
  const [filterDiscussionDraft, setFilterDiscussionDraft] = useState([]);
  const [filterEditingId, setFilterEditingId] = useState('');
  const [hiddenConversationIds, setHiddenConversationIds] = useState([]);
  const [selectedConversations, setSelectedConversations] = useState([]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [bulkSubmenu, setBulkSubmenu] = useState('');
  const [selectionDeleteConfirm, setSelectionDeleteConfirm] = useState(false);
  const [filterManagerOpen, setFilterManagerOpen] = useState(false);
  const messageBulkAnchorRef = useRef(null);
  const [pendingStoryContext, setPendingStoryContext] = useState(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [messageFilter, setMessageFilter] = useState('all');
  const [profileSyncStatus, setProfileSyncStatus] = useState('idle');
  const [profileAvatarFailed, setProfileAvatarFailed] = useState(false);
  const longPressTimer = useRef(null);
  const longPressTriggered = useRef(false);
  const [storyQueue, setStoryQueue] = useState([]);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [storyPaused, setStoryPaused] = useState(false);
  const storyTouchStartX = useRef(null);
  const threadScrollRef = useRef(null);
  const [messageSending, setMessageSending] = useState(false);
  const [cashOnDelivery, setCashOnDelivery] = useState(true);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  useEffect(() => () => {
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
  }, []);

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
          .select('*, shops!stories_shop_id_fkey(id, name, logo_url, owner_id)')
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false });
        if (error) throw error;
        if (active) {
          setStories(current => [
            ...data.map(story => ({
              id: story.id,
              shopId: story.shop_id,
              shopName: story.shops?.name || 'Boutique',
              ownerId: story.shops?.owner_id || '',
              profilePhoto: story.shops?.logo_url || '',
              image: story.image_url,
              text: story.text,
              productId: story.product_id,
              mediaType: story.media_type || 'image',
              mediaFilter: story.media_filter || 'none',
              mediaScale: Number(story.media_scale || 1),
              mediaPositionX: Number(story.media_position_x ?? 50),
              mediaPositionY: Number(story.media_position_y ?? 50),
              priceAmount: story.price_amount == null ? null : Number(story.price_amount),
              priceCurrency: story.price_currency || 'FC',
              storagePath: story.storage_path || '',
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
          setMessagesLoading(false);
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
        if (active) setMessagesLoading(true);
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
          // Fusionne le panier constitué avant la connexion avec celui du compte.
          const serverCart = cartResult.data.map(item => ({ id: item.product_id, qty: item.quantity }));
          const storedCart = readStorage(STORAGE.cart, []);
          const guestCart = Array.isArray(storedCart) ? storedCart.filter(item => isDatabaseId(item?.id) && Number(item.qty) > 0) : [];
          const mergedCart = [...serverCart];
          const pendingUpserts = [];
          guestCart.forEach(item => {
            const existing = mergedCart.find(entry => entry.id === item.id);
            const quantity = Math.max(existing?.qty || 0, Number(item.qty));
            if (existing && existing.qty === quantity) return;
            if (existing) existing.qty = quantity;
            else mergedCart.push({ id: item.id, qty: quantity });
            pendingUpserts.push({ user_id: session.user.id, product_id: item.id, quantity });
          });
          setCart(mergedCart);
          if (pendingUpserts.length) {
            const { error: mergeError } = await supabase.from('cart_items').upsert(pendingUpserts);
            if (mergeError) console.error('Impossible de fusionner le panier invité.', mergeError);
          }
          const conversationsResult = await supabase
            .from('conversations')
            .select('*, shops!conversations_shop_id_fkey(id, name, location, phone, logo_url, owner_id, ai_enabled), messages!messages_conversation_id_fkey(*)')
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
          setMessagesLoading(false);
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
          setMessagesLoading(false);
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
    const timer = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (route.page !== 'notifications' || !supabase || !profile?.id) return;
    const unreadIds = databaseNotifications.filter(item => !item.read_at).map(item => item.id);
    if (!unreadIds.length) return;
    const readAt = new Date().toISOString();
    void supabase.from('notifications').update({ read_at: readAt }).in('id', unreadIds).then(({ error }) => {
      if (error) console.error('Impossible de marquer les notifications comme lues.', error);
      else setDatabaseNotifications(current => current.map(item => unreadIds.includes(item.id) ? { ...item, read_at: readAt } : item));
    });
  }, [route.page, profile?.id, databaseNotifications]);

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
  useEffect(() => { localStorage.setItem(STORAGE.notificationPreferences, JSON.stringify(notificationPreferenceMap)); }, [notificationPreferenceMap]);
  useEffect(() => { localStorage.setItem(STORAGE.messageFilters, JSON.stringify(customMessageFiltersByUser)); }, [customMessageFiltersByUser]);
  useEffect(() => {
    if (!bulkMenuOpen) return undefined;
    const handleMenuDismiss = event => {
      if (event.type === 'keydown') {
        if (event.key === 'Escape') setBulkMenuOpen(false);
        return;
      }
      if (!messageBulkAnchorRef.current?.contains(event.target)) setBulkMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleMenuDismiss);
    document.addEventListener('keydown', handleMenuDismiss);
    return () => {
      document.removeEventListener('pointerdown', handleMenuDismiss);
      document.removeEventListener('keydown', handleMenuDismiss);
    };
  }, [bulkMenuOpen]);
  useEffect(() => {
    setAccountView('home');
    setSellerView('overview');
    setSellerMenuOpen(false);
    setProfilePhotoPreview('');
  }, [profile?.id]);
  useEffect(() => {
    if (!sellerMenuOpen) return undefined;
    const closeSellerMenu = event => {
      if (event.type === 'keydown' && event.key === 'Escape') setSellerMenuOpen(false);
    };
    document.addEventListener('keydown', closeSellerMenu);
    return () => document.removeEventListener('keydown', closeSellerMenu);
  }, [sellerMenuOpen]);
  useEffect(() => {
    const timer = window.setInterval(() => setSlideIndex(index => (index + 1) % 3), 5200);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!storyViewer || storyPaused) return undefined;
    const timer = window.setTimeout(() => {
      moveStory(1);
    }, storyViewer.mediaType === 'video' ? 45_000 : 5_000);
    return () => window.clearTimeout(timer);
  }, [storyViewer, storyPaused, activeStoryIndex, storyQueue.length]);
  useEffect(() => {
    const element = threadScrollRef.current;
    if (route.page === 'messages' && element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [route.page, route.id, databaseConversations]);
  useEffect(() => {
    if (!selectedProduct && !storyViewer && !menuOpen && !storyComposerOpen) return undefined;
    const closeOverlays = event => {
      if (event.key === 'Escape') {
        setSelectedProduct(null);
        setSellerChat(false);
        setStoryViewer(null);
        setMenuOpen(false);
      }
      if (storyViewer && event.key === 'ArrowRight') { event.preventDefault(); moveStory(1); }
      if (storyViewer && event.key === 'ArrowLeft') { event.preventDefault(); moveStory(-1); }
    };
    window.addEventListener('keydown', closeOverlays);
    return () => window.removeEventListener('keydown', closeOverlays);
  }, [activeStoryIndex, menuOpen, selectedProduct, storyComposerOpen, storyQueue, storyViewer]);
  useEffect(() => {
    if (!storyComposerOpen && !storyViewer) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [storyComposerOpen, storyViewer]);
  async function persistProfile(nextProfile) {
    if (!supabase || !nextProfile?.id) return false;
    setProfileSyncStatus('saving');
    try {
      let avatarUrl = nextProfile.profilePhoto || '';
      if (avatarUrl.startsWith('data:')) {
        const blob = await fetch(avatarUrl).then(response => response.blob());
        const path = `${nextProfile.id}/profile/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('story-images').upload(path, blob, { contentType: 'image/jpeg' });
        if (uploadError) throw uploadError;
        avatarUrl = supabase.storage.from('story-images').getPublicUrl(path).data.publicUrl;
      }
      const { data: savedProfile, error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: nextProfile.name || '',
          phone: nextProfile.phone || '',
          home_address: nextProfile.homeAddress || '',
          avatar_url: avatarUrl
        })
        .eq('id', nextProfile.id)
        .select('id')
        .maybeSingle();
      if (profileError) throw profileError;
      if (!savedProfile) throw new Error('Le profil n’a pas été retrouvé.');

      let shopLogoUrl = nextProfile.shopLogo || '';
      if (nextProfile.type === 'vendeur') {
        if (shopLogoUrl.startsWith('data:')) {
          const blob = await fetch(shopLogoUrl).then(response => response.blob());
          const path = `${nextProfile.id}/shops/${crypto.randomUUID()}.jpg`;
          const { error: logoUploadError } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' });
          if (logoUploadError) throw logoUploadError;
          shopLogoUrl = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
        }
        const { data: savedShop, error: shopError } = await supabase
          .from('shops')
          .update({
            name: nextProfile.shopName || '',
            phone: nextProfile.shopPhone || '',
            location: nextProfile.shopLocation || '',
            address: nextProfile.shopAddress || '',
            category_id: nextProfile.shopCategory || null,
            description: nextProfile.shopDescription || '',
            services: nextProfile.shopServices || '',
            business_id: nextProfile.shopBusinessId || '',
            ai_enabled: Boolean(nextProfile.shopAI?.enabled),
            ai_instructions: nextProfile.shopAI?.instructions || '',
            ai_privacy_policy: nextProfile.shopAI?.policy || '',
            logo_url: shopLogoUrl,
            delivery_policy: nextProfile.shopDeliveryPolicy || '',
            delivery_zones: nextProfile.shopDeliveryZones || [],
            privacy_policy: nextProfile.shopPrivacyPolicy || '',
            accepts_cash: Boolean(nextProfile.shopAcceptsCash),
            accepts_mobile_money: Boolean(nextProfile.shopAcceptsMobileMoney),
            accepts_credit: Boolean(nextProfile.shopAcceptsCredit),
            latitude: nextProfile.shopLatitude === '' ? null : nextProfile.shopLatitude,
            longitude: nextProfile.shopLongitude === '' ? null : nextProfile.shopLongitude
          })
          .eq('owner_id', nextProfile.id)
          .select('id')
          .maybeSingle();
        if (shopError) throw shopError;
        if (!savedShop) throw new Error('La boutique associée à ce compte est introuvable.');
      }
      const storedProfile = { ...nextProfile, profilePhoto: avatarUrl, shopLogo: shopLogoUrl };
      setProfile(current => current?.id === nextProfile.id ? storedProfile : current);
      if (nextProfile.type === 'vendeur') {
        setDatabaseShops(current => current.map(shop => shop.id === nextProfile.shopId ? {
          ...shop,
          name: storedProfile.shopName,
          phone: storedProfile.shopPhone,
          address: storedProfile.shopAddress,
          category: storedProfile.shopCategory,
          description: storedProfile.shopDescription,
          services: storedProfile.shopServices,
          logoUrl: shopLogoUrl,
          deliveryPolicy: storedProfile.shopDeliveryPolicy,
          deliveryZones: storedProfile.shopDeliveryZones,
          privacyPolicy: storedProfile.shopPrivacyPolicy,
          acceptsCash: storedProfile.shopAcceptsCash,
          acceptsMobileMoney: storedProfile.shopAcceptsMobileMoney,
          acceptsCredit: storedProfile.shopAcceptsCredit,
          latitude: storedProfile.shopLatitude,
          longitude: storedProfile.shopLongitude,
          aiEnabled: Boolean(storedProfile.shopAI?.enabled),
          aiInstructions: storedProfile.shopAI?.instructions || ''
        } : shop));
      }
      setProfileSyncStatus('saved');
      setProfilePhotoPreview('');
      setNotice(nextProfile.type === 'vendeur' ? 'Profil et boutique enregistrés.' : 'Profil enregistré.');
      return true;
    } catch (error) {
      console.error('Impossible d’enregistrer le profil.', error);
      setProfileSyncStatus('error');
      setNotice(error.message || 'Les modifications ne sont pas enregistrées. Vérifiez les champs et réessayez.');
      return false;
    }
  }

  const products = databaseProducts;
  const priceLabel = value => displayCurrency === 'USD'
    ? moneyUSD(value)
    : money(value);
  const productImages = product => [...new Set([product.image, ...(product.images || [])].filter(image => typeof image === 'string' && image.length > 0))];
  const visibleStories = stories
    .filter(story => Date.now() - (story.createdAt || 0) < 24 * 60 * 60 * 1000)
    .filter(story => !supabase || isDatabaseId(story.id))
    .sort((left, right) => left.createdAt - right.createdAt);
  const storyList = visibleStories;
  const storyGroups = [...new Set(storyList.map(story => story.shopId))]
    .map(shopId => storyList.filter(story => story.shopId === shopId))
    .sort((left, right) => (right.at(-1)?.createdAt || 0) - (left.at(-1)?.createdAt || 0));

  const cartCount = cart.reduce((total, item) => total + (products.some(product => product.id === item.id) ? item.qty : 0), 0);
  const unreadMessageCount = databaseConversations.reduce((total, conversation) => total + Number(conversation.unreadCount || 0), 0);
  const unreadNotificationCount = databaseNotifications.filter(notification => notification.read_at == null && notification.is_read !== true).length;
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
    if (sort === 'newest') result.sort((a, b) => new Date(b.createdAt || b.created_at || 0) - new Date(a.createdAt || a.created_at || 0));
    return result;
  }, [activeCategory, deliveryFilter, inStockOnly, maximumPrice, minimumPrice, products, query, route.id, route.page, selectedShop, sort, subcategory]);

  const featuredProducts = useMemo(() => products.slice(0, 8), [products]);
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
    setMenuOpen(false);
    if (location.hash === href) setRoute(getRoute());
    else location.hash = href;
  }

  function openCategory(category, child = 'Tout voir') {
    setSearchOpen(false);
    setSubcategory(child);
    setSort('popular');
    setMenuOpen(false);
    navigate(`#/categorie/${category.id}`);
  }

  function openStore(shopId) {
    setSearchOpen(false);
    navigate(`#/boutique/${encodeURIComponent(shopId)}`);
  }

  function openStoriesFor(story) {
    const queue = storyGroups.find(group => group.some(item => item.id === story.id)) || [story];
    setStoryQueue(queue.length ? queue : [story]);
    setActiveStoryIndex(0);
    setStoryPaused(false);
    setStoryViewer(queue[0] || story);
    const seenIds = [...new Set([...seenStoryIds, ...queue.map(item => item.id)])];
    setSeenStoryIds(seenIds);
    try {
      localStorage.setItem('sokotn_seen_stories', JSON.stringify(seenIds));
    } catch (error) {
      console.warn('Impossible de mémoriser les stories déjà consultées.', error);
    }
    const firstStory = queue[0] || story;
    if (supabase && profile?.id && isDatabaseId(firstStory.id)) void supabase.rpc('record_story_view', { p_story_id: firstStory.id }).then(({ error }) => { if (error) console.info('Les statistiques de stories nécessitent la migration marketplace.', error); });
  }

  function moveStory(direction = 1) {
    const nextIndex = activeStoryIndex + direction;
    let nextQueue = storyQueue;
    let resolvedIndex = nextIndex;
    if (nextIndex < 0 || nextIndex >= storyQueue.length) {
      const groupIndex = storyGroups.findIndex(group => group.some(item => item.shopId === storyViewer?.shopId));
      const nextGroup = storyGroups[groupIndex + direction];
      if (!nextGroup) { setStoryViewer(null); setStoryPaused(false); return; }
      nextQueue = nextGroup;
      resolvedIndex = direction > 0 ? 0 : nextGroup.length - 1;
      setStoryQueue(nextQueue);
    }
    setStoryPaused(false);
    setActiveStoryIndex(resolvedIndex);
    const nextStory = nextQueue[resolvedIndex];
    setStoryViewer(nextStory);
    if (supabase && profile?.id && isDatabaseId(nextStory.id)) void supabase.rpc('record_story_view', { p_story_id: nextStory.id }).then(({ error }) => { if (error) console.info('Les statistiques de stories nécessitent la migration marketplace.', error); });
  }

  async function deleteStory(story) {
    if (!supabase || !profile?.shopId || !window.confirm('Supprimer définitivement cette story ?')) return;
    try {
      const { error } = await supabase.from('stories').delete().eq('id', story.id).eq('shop_id', profile.shopId);
      if (error) throw error;
      setStories(current => current.filter(item => item.id !== story.id));
      setStoryViewer(null);
      if (story.storagePath) {
        const { error: storageError } = await supabase.storage.from('story-images').remove([story.storagePath]);
        if (storageError) {
          console.error('La story a été supprimée, mais son média est resté dans le stockage.', storageError);
          setNotice('Story supprimée. Le nettoyage de son média a échoué et doit être réessayé.');
          return;
        }
      }
      setNotice('Story supprimée.');
    } catch (error) {
      console.error('Impossible de supprimer cette story.', error);
      setNotice(error.message || 'Impossible de supprimer cette story.');
    }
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
          const context = canvas.getContext('2d');
          if (!context) {
            reject(new Error('La compression de cette photo est indisponible.'));
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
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
    if (!text || !activeConversation || messageSending) return;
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
    setMessageSending(true);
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
    } finally {
      setMessageSending(false);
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
    setCheckout(current => current.paymentStage === 'form' ? current : { ...current, paymentStage: 'form', orderId: '' });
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

  async function toggleSaved(product, desiredState) {
    const exists = saved.includes(product.id);
    const nextSaved = desiredState ?? !exists;
    if (supabase && profile?.id && isDatabaseId(product.id)) {
      try {
        const result = nextSaved
          ? await supabase.from('favorites').upsert({ user_id: profile.id, product_id: product.id })
          : await supabase.from('favorites').delete().eq('user_id', profile.id).eq('product_id', product.id);
        if (result.error) throw result.error;
      } catch (error) {
        console.error('Impossible de mettre à jour les favoris Supabase.', error);
        setNotice('La mise à jour des favoris a échoué.');
        return false;
      }
    }
    setSaved(current => nextSaved ? [...new Set([...current, product.id])] : current.filter(id => id !== product.id));
    setNotice(nextSaved ? 'Produit enregistré' : 'Produit retiré des enregistrés');
    return true;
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
    const shopCategory = String(form.get('shopCategory') || '').trim();
    const homeAddress = String(form.get('homeAddress') || '').trim();

    if (registering && (!fullName || !phone || password.length < 8)) {
      setNotice(!fullName
        ? 'Saisissez votre nom complet.'
        : !phone
          ? 'Entrez un numéro valide, par exemple +243 812 345 678 ou 0812 345 678.'
          : 'Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    if (registering && accountType === 'vendeur') {
      const validCategory = MENU_CATEGORIES.some(category => category.shopCategoryId === shopCategory);
      if (!shopName || !validCategory) {
        setNotice(!shopName
          ? 'Saisissez le nom de votre boutique.'
          : 'Choisissez la catégorie principale de votre boutique.');
        return;
      }
    }

    const metadata = {
      role: accountType,
      full_name: fullName,
      phone,
      home_address: homeAddress,
      shop_name: shopName,
      shop_phone: phone,
      shop_location: String(form.get('shopLocation') || '').trim(),
      shop_address: homeAddress || 'Goma',
      shop_category: shopCategory,
      shop_description: 'Boutique locale sur SokoTN.',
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
      const message = /already registered|already exists|user_already_exists/.test(authError)
        ? 'Cette adresse e-mail est déjà utilisée. Connectez-vous ou choisissez une autre adresse.'
        : /invalid login credentials|invalid_credentials/.test(authError)
          ? 'Adresse e-mail ou mot de passe incorrect.'
          : /password.*(weak|short)|weak_password/.test(authError)
            ? 'Choisissez un mot de passe plus sûr, avec au moins 8 caractères.'
            : /email.*(not confirmed|unconfirmed)|email_not_confirmed/.test(authError)
              ? 'Ce compte attend encore une confirmation. Contactez le support pour le faire activer.'
              : /signup.*disabled|signups not allowed/.test(authError)
                ? 'La création de comptes est temporairement désactivée. Réessayez plus tard.'
                : /too many requests|rate limit/.test(authError) || result.error.status === 429
                  ? 'Trop de tentatives. Attendez un peu avant de réessayer.'
                  : databaseSignupFailure
                    ? 'Supabase n’a pas pu enregistrer le profil ou la boutique. Vérifiez les informations obligatoires et la configuration du déclencheur de création de compte.'
                    : 'Impossible de créer le compte ou de se connecter. Vérifiez les informations et réessayez.';
      setNotice(message);
      return;
    }

    if (registering && result.data.user && !result.data.session && result.data.user.identities?.length === 0) {
      setAccountSubmitting(false);
      setNotice('Cette adresse e-mail est déjà associée à un compte. Connectez-vous ou utilisez une autre adresse.');
      return;
    }

    if (registering && !result.data.session) {
      setAccountSubmitting(false);
      setNotice('Le compte a été créé, mais Supabase n’a pas ouvert de session. Vérifiez que la confirmation d’adresse e-mail est désactivée dans Supabase Auth.');
      return;
    }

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
    if (productSubmitting) return;
    const name = String(form.get('name')).trim();
    const price = Number(form.get('price'));
    const originalPrice = Number(form.get('originalPrice')) || null;
    if (!name || !Number.isFinite(price) || price <= 0) { setNotice('Indiquez un nom et un prix supérieur à zéro.'); return; }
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
    if (files.some(file => !file.type.startsWith('image/') || file.size > 8 * 1024 * 1024)) {
      setNotice('Chaque photo doit être une image de 8 Mo maximum.');
      return;
    }
    if (!sellerProductEditing && !files.length) {
      setNotice('Ajoutez au moins une photo pour présenter votre produit.');
      return;
    }
    setProductSubmitting(true);

    let images = [];
    try {
      images = await Promise.all(files.map(prepareProductImage));
    } catch (error) {
      console.error('Impossible de préparer les photos du produit.', error);
      setNotice('Une photo n’a pas pu être traitée. Vérifiez le fichier et réessayez.');
      setProductSubmitting(false);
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
      setSellerView('inventory');
      setNotice(wasEditing ? 'Produit mis à jour dans la boutique.' : 'Votre produit est publié dans le catalogue.');
    } catch (error) {
      console.error('Impossible de publier le produit dans Supabase.', error);
      setNotice(error.message || 'La publication du produit a échoué.');
    } finally {
      setProductSubmitting(false);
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

  function deliveryLabel(product, long = false) {
    if (product.delivery?.sameDay) return long ? `Livraison le jour même (commande avant ${CONFIG.sameDayCutoff})` : 'Livré aujourd’hui';
    const min = Number(product.delivery?.min) || 1;
    const max = Math.max(min, Number(product.delivery?.max) || min);
    const range = min === max ? `${min} jour${min > 1 ? 's' : ''}` : `${min} à ${max} jours`;
    return long ? `Livraison estimée sous ${range}` : `Livré sous ${range.replace(' jours', ' j').replace(' jour', ' j')}`;
  }

  function secondaryPrice(value) {
    return displayCurrency === 'USD' ? money(value) : `≈ ${moneyUSD(value)}`;
  }

  function ProductCard({ product, compact = false }) {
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
            <span>{product.shopName || 'Boutique locale'}</span>
            {product.certified && <FontAwesomeIcon className="product-shop-verified" icon={faCircleCheck} title="Boutique certifiée" />}
          </button>
          <button className="product-name" type="button" onClick={() => openProduct(product)}>{product.name}</button>
          <p className={`product-delivery${sameDay ? ' is-fast' : ''}`}><FontAwesomeIcon icon={sameDay ? faBolt : faTruckFast} />{deliveryLabel(product)}</p>
          <div className="product-footer">
            <div className="product-price">
              <strong>{priceLabel(product.price)}</strong>
              {promotionIsActive ? <del>{priceLabel(product.originalPrice)}</del> : <small>{secondaryPrice(product.price)}</small>}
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

  function ProductGrid({
    items,
    compact = false,
    emptyTitle = 'Aucun produit trouvé',
    emptyMessage = 'Essayez un autre mot-clé ou explorez une autre catégorie.',
    emptyAction = null
  }) {
    if (supabase && catalogStatus === 'loading' && !items.length) {
      return <div className="product-grid" role="status" aria-label="Chargement des produits"><span className="visually-hidden">Chargement des produits…</span>{Array.from({ length: 8 }, (_, index) => <div className="product-skeleton" aria-hidden="true" key={index}><span /><b /><i /><i /></div>)}</div>;
    }
    if (supabase && catalogStatus === 'error' && !items.length) {
      return <div className="empty-state" role="alert"><span className="empty-state-icon"><FontAwesomeIcon icon={faTriangleExclamation} /></span><h3>Catalogue temporairement indisponible</h3><p>Vérifiez votre connexion internet, puis réessayez.</p><button className="button button-primary" type="button" onClick={() => setCatalogRetry(value => value + 1)}>Réessayer</button></div>;
    }
    if (!items.length) {
      return <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faMagnifyingGlass} /></span><h3>{emptyTitle}</h3><p>{emptyMessage}</p>{emptyAction}</div>;
    }
    return <div className={`product-grid${compact ? ' is-compact' : ''}`}>{items.map(product => ProductCard({ product, compact }))}</div>;
  }

  function SectionHeading({ eyebrow, title, action = 'Tout voir', onAction, count }) {
    return (
      <div className="section-heading">
        <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}{count != null && <span className="title-count">{count}</span>}</h2></div>
        {onAction && <button className="text-link" type="button" onClick={onAction}>{action}<FontAwesomeIcon icon={faArrowRight} /></button>}
      </div>
    );
  }

  function SearchBox({ variant = 'header' } = {}) {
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
          {searchSuggestions.products.length > 0 && <div className="search-suggestion-group"><span>Produits</span>{searchSuggestions.products.map(product => <button type="button" role="option" aria-selected="false" key={product.id} onClick={() => openProduct(product)}>{product.image ? <img src={productImageSource(product.image, 100)} alt="" /> : <i><FontAwesomeIcon icon={faStore} /></i>}<span><strong>{product.name}</strong><small>{product.shopName || 'Boutique locale'} · {priceLabel(product.price)}</small></span></button>)}</div>}
          {searchSuggestions.shops.length > 0 && <div className="search-suggestion-group"><span>Boutiques</span>{searchSuggestions.shops.map(shop => <button type="button" role="option" aria-selected="false" key={shop.id} onClick={() => openStore(shop.id)}><i><FontAwesomeIcon icon={faStore} /></i><span><strong>{shop.name}</strong></span></button>)}</div>}
          {searchSuggestions.categories.length > 0 && <div className="search-suggestion-group"><span>Catégories</span>{searchSuggestions.categories.map(category => <button type="button" role="option" aria-selected="false" key={category.id} onClick={() => openCategory(category)}><i><FontAwesomeIcon icon={CATEGORY_ICONS[category.id] || faTag} /></i><span><strong>{category.label}</strong></span></button>)}</div>}
          <button className="search-see-all" type="submit">Voir tous les résultats pour « {query.trim()} »<FontAwesomeIcon icon={faArrowRight} /></button>
        </div>}
      </form>
    );
  }

  function ShopCard(shop) {
    const productCount = products.filter(product => product.shopId === shop.id).length;
    const categoryLabel = CATEGORIES.find(category => category.id === shop.category)?.short
      || MENU_CATEGORIES.find(category => category.shopCategoryId === shop.category)?.label;
    return <button className="shop-card" type="button" key={shop.id} onClick={() => openStore(shop.id)}>
      <span className="shop-card-logo">{shop.logoUrl ? <img src={shop.logoUrl} alt="" loading="lazy" /> : <b>{shop.name?.trim().charAt(0).toUpperCase() || 'B'}</b>}</span>
      <span className="shop-card-copy">
        <strong><span className="shop-card-name">{shop.name}</span>{shop.certified && <FontAwesomeIcon icon={faCircleCheck} title="Boutique certifiée" />}</strong>
        <small>{[categoryLabel, shop.location || 'Goma'].filter(Boolean).join(' · ')}</small>
      </span>
      <span className="shop-card-meta">{productCount} produit{productCount > 1 ? 's' : ''}<FontAwesomeIcon icon={faChevronRight} /></span>
    </button>;
  }

  function CategoryDrawer() {
    const drawerProfileName = profile?.name || 'Se connecter';
    const drawerProfileImage = profile?.profilePhoto || profile?.shopLogo;
    const drawerProfileInitials = (profile?.name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('fr');
    return (
      <>
        <button className={`drawer-backdrop${menuOpen ? ' is-open' : ''}`} type="button" tabIndex={menuOpen ? 0 : -1} aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />
        <aside className={`category-drawer${menuOpen ? ' is-open' : ''}`} aria-label="Catégories principales" aria-hidden={!menuOpen} inert={!menuOpen}>
          <div className="drawer-heading">
            <img className="drawer-logo" src={logo} alt="SokoTN" />
            <button className="icon-button" type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)}><FontAwesomeIcon icon={faXmark} /></button>
          </div>
          <button className="drawer-profile" type="button" onClick={() => {
            if (profile?.type === 'vendeur') {
              setSellerView('overview');
              setAccountView('seller');
            }
            navigate('#/compte');
          }}>
            <span className="avatar">{drawerProfileImage ? <img src={drawerProfileImage} alt="" /> : profile ? drawerProfileInitials : <FontAwesomeIcon icon={faUser} />}</span>
            <span><strong>{profile?.type === 'vendeur' ? profile.shopName || 'Ma boutique' : drawerProfileName}</strong><small>{profile?.type === 'vendeur' ? 'Gérer ma boutique' : profile ? 'Mon compte' : 'Connexion ou inscription'}</small></span>
            <FontAwesomeIcon icon={faChevronRight} />
          </button>
          <nav className="drawer-links" aria-label="Raccourcis" onClick={() => setMenuOpen(false)}>
            <a href="#/"><FontAwesomeIcon icon={faHouse} />Accueil</a>
            <a href="#/catalogue"><FontAwesomeIcon icon={faMagnifyingGlass} />Tout le catalogue</a>
            <a href="#/boutiques"><FontAwesomeIcon icon={faStore} />Boutiques</a>
            <a href="#/enregistres"><FontAwesomeIcon icon={faHeart} />Favoris</a>
          </nav>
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

  function HomePage() {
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
          {SectionHeading({ eyebrow: 'Explorer', title: 'Catégories' })}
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
          {SectionHeading({ eyebrow: 'Nouveautés', title: 'Produits récents', action: 'Voir tout le catalogue', onAction: () => navigate('#/catalogue') })}
          {ProductGrid({ items: featuredProducts, emptyTitle: 'Aucun produit publié pour le moment', emptyMessage: 'Les offres des boutiques inscrites apparaîtront ici.' })}
        </section>

        {featuredShops.length > 0 && <section className="home-section">
          {SectionHeading({ eyebrow: 'Vendeurs', title: 'Boutiques à découvrir', action: 'Toutes les boutiques', onAction: () => navigate('#/boutiques') })}
          <div className="shop-grid">{featuredShops.map(shop => ShopCard(shop))}</div>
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

  function StorefrontPage() {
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
          {SectionHeading({ eyebrow: 'Catalogue', title: 'Produits de la boutique', count: shopProducts.length })}
          {ProductGrid({ items: shopProducts, emptyTitle: 'Aucun produit pour le moment', emptyMessage: isOwnStore ? 'Publiez votre premier produit depuis votre espace vendeur.' : 'Cette boutique n’a pas encore publié de produit.' })}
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

  function ListingPage() {
    const title = route.page === 'categorie' ? `${activeCategory?.label || 'Catégorie'}${subcategory && subcategory !== 'Tout voir' ? ` · ${subcategory}` : ''}` : route.page === 'recherche' ? `Résultats pour « ${query} »` : 'Tout le catalogue';
    const shopOptions = [...new Map(products.filter(product => product.shopId && product.shopName).map(product => [product.shopId, { id: product.shopId, name: product.shopName }])).values()];
    const activeDetailFilterCount = [minimumPrice, maximumPrice, selectedShop, deliveryFilter, inStockOnly].filter(Boolean).length;
    const clearFilters = () => {
      setMinimumPrice('');
      setMaximumPrice('');
      setSelectedShop('');
      setInStockOnly(false);
      setDeliveryFilter('');
      setSort('popular');
    };
    return <div className="page-container listing-page">
      <nav className="breadcrumbs" aria-label="Fil d’Ariane"><button type="button" onClick={() => navigate('#/')}>Accueil</button><FontAwesomeIcon icon={faChevronRight} /><span>{title}</span></nav>
      <div className="listing-heading">
        <div><h1>{title}</h1><p>{catalogStatus === 'loading' ? 'Chargement du catalogue…' : `${listedProducts.length} produit${listedProducts.length > 1 ? 's' : ''}`}</p></div>
      </div>
      {route.page === 'categorie' && activeCategory && <div className="chip-row">{activeCategory.subcategories.map(child => <button type="button" className={`chip${subcategory === child ? ' is-active' : ''}`} key={child} onClick={() => setSubcategory(child)}>{child}</button>)}</div>}
      <div className="filter-bar" aria-label="Filtres du catalogue">
        <label className="select-control"><span>Catégorie</span><select value={activeCategory?.id || ''} onChange={event => { const category = MENU_CATEGORIES.find(item => item.id === event.target.value); if (category) openCategory(category); else { setSubcategory(''); navigate('#/catalogue'); } }}><option value="">Toutes</option>{MENU_CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label>
        <label className="select-control"><span>Trier par</span><select value={sort} onChange={event => setSort(event.target.value)}><option value="popular">Pertinence</option><option value="newest">Plus récents</option><option value="cheap">Prix croissant</option><option value="expensive">Prix décroissant</option></select></label>
        <label className="toggle-chip"><input type="checkbox" checked={inStockOnly} onChange={event => setInStockOnly(event.target.checked)} /><span>En stock</span></label>
        <button className={`filter-toggle${catalogFiltersOpen ? ' is-open' : ''}`} type="button" aria-expanded={catalogFiltersOpen} aria-controls="listing-advanced-filters" onClick={() => setCatalogFiltersOpen(open => !open)}><FontAwesomeIcon icon={catalogFiltersOpen ? faXmark : faChevronDown} /><span>Plus de filtres</span>{activeDetailFilterCount > 0 && <b className="count-pill">{activeDetailFilterCount}</b>}</button>
      </div>
      {catalogFiltersOpen && <div className="filter-panel" id="listing-advanced-filters">
        <label>Prix minimum (FC)<input type="number" min="0" inputMode="numeric" placeholder="Sans minimum" value={minimumPrice} onChange={event => setMinimumPrice(event.target.value)} /></label>
        <label>Prix maximum (FC)<input type="number" min="0" inputMode="numeric" placeholder="Sans maximum" value={maximumPrice} onChange={event => setMaximumPrice(event.target.value)} /></label>
        <label>Boutique<select value={selectedShop} onChange={event => setSelectedShop(event.target.value)}><option value="">Toutes les boutiques</option>{shopOptions.map(shop => <option value={shop.id} key={shop.id}>{shop.name}</option>)}</select></label>
        <label>Livraison<select value={deliveryFilter} onChange={event => setDeliveryFilter(event.target.value)}><option value="">Tous les délais</option><option value="same-day">Le jour même</option><option value="scheduled">Délai planifié</option></select></label>
        <button className="button button-ghost" type="button" onClick={clearFilters}>Effacer les filtres</button>
      </div>}
      {ProductGrid({
        items: listedProducts,
        emptyTitle: route.page === 'recherche' && !query.trim() ? 'Que recherchez-vous ?' : 'Aucune offre pour ces critères',
        emptyMessage: route.page === 'recherche' && !query.trim() ? 'Saisissez un produit, une boutique ou une catégorie dans la barre de recherche.' : 'Modifiez vos filtres ou essayez une autre recherche.',
        emptyAction: activeDetailFilterCount > 0 ? <button className="button button-outline" type="button" onClick={clearFilters}>Effacer les filtres</button> : null
      })}
    </div>;
  }

  function LocalShopsPage() {
    return <div className="page-container content-page">
      <div className="page-heading"><p className="eyebrow">Près de chez vous</p><h1>Boutiques locales</h1><p>Découvrez les vendeurs actifs à Goma et leurs offres.</p></div>
      {databaseShops.length
        ? <div className="shop-grid">{databaseShops.map(shop => ShopCard(shop))}</div>
        : supabase && catalogStatus === 'loading'
          ? <div className="empty-state" role="status"><p>Chargement des boutiques…</p></div>
          : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faStore} /></span><h3>Aucune boutique à afficher</h3><p>Les boutiques actives apparaîtront ici dès qu’elles seront disponibles.</p></div>}
    </div>;
  }

  function SavedPage({ embedded = false } = {}) {
    const savedProducts = products.filter(product => saved.includes(product.id));
    return <div className={embedded ? 'saved-page' : 'page-container content-page saved-page'}>
      {!embedded && <div className="page-heading"><p className="eyebrow">Votre sélection</p><h1>Mes favoris</h1><p>Les produits et boutiques que vous gardez de côté.</p></div>}
      {SectionHeading({ title: 'Produits enregistrés', count: savedProducts.length })}
      {ProductGrid({ items: savedProducts, emptyTitle: 'Aucun favori pour l’instant', emptyMessage: 'Touchez le cœur d’un produit pour le retrouver ici.', emptyAction: <button className="button button-primary" type="button" onClick={() => navigate('#/catalogue')}>Explorer le catalogue</button> })}
      {profile?.type === 'client' && <section className="home-section">
        {SectionHeading({ title: 'Boutiques suivies', count: followedShops.length })}
        {followedShops.length
          ? <div className="shop-grid">{followedShops.filter(item => item.shops).map(({ shop_id, shops }) => ShopCard(databaseShops.find(shop => shop.id === shop_id) || { id: shop_id, name: shops.name, logoUrl: shops.logo_url, location: shops.location }))}</div>
          : <p className="muted-text">Suivez une boutique pour retrouver rapidement ses nouveautés.</p>}
      </section>}
    </div>;
  }

  async function hideSelectedConversations() {
    if (!selectedConversations.length) {
      setNotice('Sélectionnez au moins une discussion.');
      return;
    }
    if (!supabase || !profile?.id) {
      setNotice('Connectez-vous pour retirer des discussions de votre liste.');
      return;
    }
    try {
      const rows = selectedConversations.map(conversation_id => ({ conversation_id, user_id: profile.id, hidden_at: new Date().toISOString() }));
      const { error } = await supabase.from('conversation_user_states').upsert(rows, { onConflict: 'conversation_id,user_id' });
      if (error) throw error;
      setHiddenConversationIds(current => [...new Set([...current, ...selectedConversations])]);
      if (databaseConversations.some(item => selectedConversations.includes(item.id) && (item.shop_id === route.id || item.id === route.id))) navigate('#/messages');
      setSelectedConversations([]);
      setSelectionMode(false);
      setBulkMenuOpen(false);
      setBulkSubmenu('');
      setSelectionDeleteConfirm(false);
      setNotice('Discussions supprimées de votre liste.');
    } catch (error) {
      console.error('Impossible de retirer la sélection des discussions.', error);
      setNotice(error.message || 'Impossible de supprimer ces discussions de votre liste.');
    }
  }

  function showStoryContext(story) {
    if (!story?.image) return;
    setStoryQueue([story]);
    setActiveStoryIndex(0);
    setStoryViewer(story);
  }

  function MessagesPage() {
    const filterOwnerId = profile?.id || 'guest';
    const customMessageFilters = Array.isArray(customMessageFiltersByUser[filterOwnerId])
      ? customMessageFiltersByUser[filterOwnerId]
      : [];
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
          avatarUrl: shop.logo_url || '',
          name: sellerView ? (databaseOrders.find(order => order.buyer_id === conversation.customer_id)?.recipient_name || `Client #${conversation.customer_id.slice(0, 6).toUpperCase()}`) : shop.name || 'Boutique',
          location: shop.location || 'Goma',
          last,
          unread: conversation.unreadCount || 0,
          labelIds: conversationLabelMembers[conversation.id] || [],
          conversation
        };
      })
      .sort((a, b) => new Date(b.conversation.lastActivityAt || b.conversation.created_at) - new Date(a.conversation.lastActivityAt || a.conversation.created_at));
    if (profile?.type !== 'vendeur' && route.id && databaseShops.some(shop => shop.id === route.id) && !conversations.some(row => row.shopId === route.id)) {
      const shop = databaseShops.find(item => item.id === route.id);
      conversations.unshift({ key: shop.id, shopId: shop.id, avatarUrl: shop.logoUrl || '', conversationId: null, name: shop.name, location: shop.location || 'Goma', unread: 0, labelIds: [], last: null, conversation: { messages: [] } });
    }
    const filterDiscussionOptions = [
      ...(profile?.type === 'vendeur' ? [] : databaseShops.map(shop => ({
        id: `shop:${shop.id}`,
        title: `Toutes les discussions · ${shop.name}`,
        subtitle: shop.location || 'Goma'
      }))),
      ...conversations.filter(row => row.conversationId).map(row => ({
        id: `conversation:${row.conversationId}`,
        title: row.name,
        subtitle: row.last?.text || `${row.location} · Discussion`
      }))
    ];
    const visibleRows = conversations.filter(row => {
      const searchableText = [
        row.name,
        row.location,
        row.last?.text,
        ...(row.conversation?.messages || []).map(message => message.text)
      ].join(' ').toLocaleLowerCase('fr');
      return searchableText.includes(messageSearch.toLocaleLowerCase('fr'));
    });
    const activeRow = conversations.find(row => row.key === (route.id || activeConversation));
    const thread = activeRow?.conversation?.messages || [];
    const isCurrentUserMessage = message => message.role === (profile?.type === 'vendeur' ? 'seller' : 'client');
    const filteredRows = visibleRows.filter(row => {
      if (messageFilter === 'unread') return row.unread > 0;
      if (messageFilter.startsWith('custom:')) {
        const selectedFilter = customMessageFilters.find(item => item.id === messageFilter.slice(7));
        return selectedFilter?.members?.some(member => member === `shop:${row.shopId}` || member === `conversation:${row.conversationId}`) || false;
      }
      return true;
    });
    const selectableConversationIds = [...new Set(filteredRows.map(row => row.conversationId).filter(Boolean))];
    const allVisibleConversationsSelected = selectableConversationIds.length > 0
      && selectableConversationIds.every(id => selectedConversations.includes(id));
    const saveCustomMessageFilter = event => {
      event.preventDefault();
      const name = filterNameDraft.trim();
      if (!name) {
        setNotice('Saisissez un nom pour le filtre.');
        return;
      }
      if (customMessageFilters.some(item => item.id !== filterEditingId && item.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'))) {
        setNotice('Un filtre porte déjà ce nom.');
        return;
      }
      const filterId = filterEditingId || crypto.randomUUID();
      const savedFilter = { id: filterId, name, members: [...new Set(filterDiscussionDraft)] };
      setCustomMessageFiltersByUser(current => ({
        ...current,
        [filterOwnerId]: filterEditingId
          ? (Array.isArray(current[filterOwnerId]) ? current[filterOwnerId] : []).map(item => item.id === filterId ? savedFilter : item)
          : [...(Array.isArray(current[filterOwnerId]) ? current[filterOwnerId] : []), savedFilter]
      }));
      if (!filterEditingId) setMessageFilter(`custom:${filterId}`);
      setFilterComposerOpen(false);
      setFilterEditingId('');
      setFilterNameDraft('');
      setFilterDiscussionDraft([]);
      setNotice(`Filtre « ${name} » ${filterEditingId ? 'mis à jour' : 'enregistré'}.`);
    };
    const openCustomFilterEditor = (filter = null, members = []) => {
      setFilterEditingId(filter?.id || '');
      setFilterNameDraft(filter?.name || '');
      setFilterDiscussionDraft(filter?.members || members);
      setFilterComposerOpen(true);
      setBulkMenuOpen(false);
      setBulkSubmenu('');
    };
    const deleteCustomMessageFilter = filterId => {
      setCustomMessageFiltersByUser(current => ({
        ...current,
        [filterOwnerId]: (Array.isArray(current[filterOwnerId]) ? current[filterOwnerId] : []).filter(item => item.id !== filterId)
      }));
      if (messageFilter === `custom:${filterId}`) setMessageFilter('all');
      if (filterEditingId === filterId) {
        setFilterComposerOpen(false);
        setFilterEditingId('');
      }
    };
    const toggleFilterDiscussion = id => setFilterDiscussionDraft(current => current.includes(id)
      ? current.filter(item => item !== id)
      : [...current, id]);
    const addSelectionToCustomFilter = filterId => {
      const discussionMembers = selectedConversations.map(id => `conversation:${id}`);
      setCustomMessageFiltersByUser(current => ({
        ...current,
        [filterOwnerId]: (Array.isArray(current[filterOwnerId]) ? current[filterOwnerId] : []).map(filter => filter.id === filterId
          ? { ...filter, members: [...new Set([...(filter.members || []), ...discussionMembers])] }
          : filter)
      }));
      setNotice('Discussions ajoutées au filtre.');
      setSelectedConversations([]);
      setSelectionMode(false);
      setBulkMenuOpen(false);
      setBulkSubmenu('');
    };
    const clearSelection = () => {
      setSelectedConversations([]);
      setSelectionMode(false);
      setBulkMenuOpen(false);
      setBulkSubmenu('');
    };
    const closeFilterComposer = () => {
      setFilterComposerOpen(false);
      setFilterEditingId('');
      setFilterNameDraft('');
      setFilterDiscussionDraft([]);
    };
    const toggleSelected = id => {
      setSelectionMode(true);
      setSelectedConversations(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
    };
    const cancelLongPress = () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    };
    const startLongPress = (event, row) => {
      if (!row.conversationId || event.button !== 0) return;
      cancelLongPress();
      longPressTriggered.current = false;
      longPressTimer.current = window.setTimeout(() => {
        longPressTriggered.current = true;
        setSelectionMode(true);
        setSelectedConversations(current => current.includes(row.conversationId) ? current : [...current, row.conversationId]);
      }, 480);
    };
    const selectFromContextMenu = (event, row) => {
      if (!row.conversationId) return;
      event.preventDefault();
      cancelLongPress();
      longPressTriggered.current = true;
      setSelectionMode(true);
      setSelectedConversations(current => current.includes(row.conversationId) ? current : [...current, row.conversationId]);
    };
    const handleConversationClick = (event, row) => {
      if (longPressTriggered.current) {
        event.preventDefault();
        longPressTriggered.current = false;
        return;
      }
      if (selectionMode && row.conversationId) {
        toggleSelected(row.conversationId);
        return;
      }
      openConversation(row.key);
    };
    const toggleSelectAll = () => {
      if (allVisibleConversationsSelected) {
        setSelectedConversations([]);
        return;
      }
      setSelectedConversations(selectableConversationIds);
    };
    const markConversationsAsRead = async (conversationIds, exitSelection = false) => {
      const ids = [...new Set(conversationIds)];
      if (!ids.length) {
        setNotice('Aucune discussion non lue.');
        return;
      }
      if (!supabase || !profile?.id) {
        setNotice('Connectez-vous pour marquer les discussions comme lues.');
        return;
      }
      const readAt = new Date().toISOString();
      const incomingRole = profile.type === 'vendeur' ? 'client' : 'seller';
      try {
        const results = await Promise.all(ids.map(conversationId =>
          supabase.from('messages').update({ read_at: readAt })
            .eq('conversation_id', conversationId)
            .neq('sender_id', profile.id)
            .is('read_at', null)
        ));
        const failedResult = results.find(result => result.error);
        if (failedResult?.error) throw failedResult.error;
        setDatabaseConversations(current => current.map(conversation => ids.includes(conversation.id)
          ? { ...conversation, unreadCount: 0, messages: (conversation.messages || []).map(message => message.role === incomingRole ? { ...message, readAt } : message) }
          : conversation));
        setNotice(ids.length === 1 ? 'Discussion marquée comme lue.' : 'Discussions marquées comme lues.');
        if (exitSelection) clearSelection();
      } catch (error) {
        console.error('Impossible de marquer les discussions comme lues.', error);
        setNotice(error.message || 'Impossible de marquer ces discussions comme lues.');
      }
    };
    const markSelectedAsRead = () => markConversationsAsRead(selectedConversations, true);
    const markAllAsRead = () => markConversationsAsRead(
      conversations.filter(conversation => conversation.unread > 0).map(conversation => conversation.conversationId)
    );
    return <div className={`page-container content-page messages-page${activeRow ? ' has-active' : ''}${selectionMode ? ' selection-mode' : ''}`}>
      <p className="eyebrow">Vos échanges</p><div className="messages-page-heading">
        <div className="messages-heading-copy"><h1>Messagerie</h1>{selectionMode ? <div className="messages-selection-summary"><span><strong>{selectedConversations.length}</strong> discussion(s) sélectionnée(s)</span><button type="button" onClick={clearSelection}>Quitter la sélection</button></div> : <p className="page-intro">Vos discussions, des plus récentes aux plus anciennes.</p>}</div>
        <div className="message-actions-anchor" ref={messageBulkAnchorRef}>
          <button className="message-bulk-trigger" type="button" aria-label="Ouvrir les actions de la messagerie" aria-haspopup="menu" aria-expanded={bulkMenuOpen} title="Actions de la messagerie" onClick={() => { setBulkSubmenu(''); setBulkMenuOpen(open => !open); }}><FontAwesomeIcon icon={faEllipsisVertical} /></button>
          {bulkMenuOpen && <div className={`message-bulk-menu${selectionMode ? ' is-selection-menu' : ''}`} role="menu" aria-label={selectionMode ? 'Actions sur les discussions sélectionnées' : 'Actions de la messagerie'}>
            {selectionMode ? <>
              <p>{selectedConversations.length} discussion(s) sélectionnée(s)</p>
              <button type="button" disabled={!selectableConversationIds.length} onClick={toggleSelectAll}>{allVisibleConversationsSelected ? 'Tout désélectionner' : 'Tout sélectionner'}</button>
              <button type="button" disabled={!selectedConversations.length} onClick={() => void markSelectedAsRead()}>Marquer comme lu</button>
              <button type="button" disabled={!selectedConversations.length || !customMessageFilters.length} aria-expanded={bulkSubmenu === 'filters'} onClick={() => setBulkSubmenu(current => current === 'filters' ? '' : 'filters')}>Ajouter à un filtre existant<FontAwesomeIcon icon={faChevronRight} /></button>
              {bulkSubmenu === 'filters' && <div className="message-filter-submenu">{customMessageFilters.map(filter => <button type="button" key={filter.id} onClick={() => addSelectionToCustomFilter(filter.id)}>{filter.name}</button>)}</div>}
              <button type="button" disabled={!selectedConversations.length} onClick={() => openCustomFilterEditor(null, selectedConversations.map(id => `conversation:${id}`))}>Créer un nouveau filtre avec la sélection</button>
              <button className="danger-action" type="button" disabled={!selectedConversations.length} onClick={() => { setBulkMenuOpen(false); setSelectionDeleteConfirm(true); }}><FontAwesomeIcon icon={faTrash} /> Supprimer les discussions</button>
            </> : <>
              <button type="button" onClick={() => openCustomFilterEditor()}><FontAwesomeIcon icon={faPlus} /> Nouveau filtre</button>
              <button type="button" onClick={() => { setFilterManagerOpen(true); setBulkMenuOpen(false); }}>Gérer les filtres</button>
              <button type="button" onClick={() => { setBulkMenuOpen(false); void markAllAsRead(); }}>Tout marquer comme lu</button>
            </>}
          </div>}
        </div>
      </div>
      {selectionDeleteConfirm && <div className="message-filter-modal-backdrop" onClick={() => setSelectionDeleteConfirm(false)}><section className="message-filter-modal message-delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="message-delete-title" onClick={event => event.stopPropagation()}>
        <div className="message-filter-modal-heading"><div><p className="eyebrow">Confirmer l’action</p><h2 id="message-delete-title">Retirer les discussions ?</h2></div><button type="button" aria-label="Fermer" onClick={() => setSelectionDeleteConfirm(false)}><FontAwesomeIcon icon={faXmark} /></button></div>
        <p>{selectedConversations.length} discussion(s) seront masquées de votre liste. Les messages ne seront pas supprimés.</p>
        <div className="message-filter-modal-actions"><button className="button button-outline" type="button" onClick={() => setSelectionDeleteConfirm(false)}>Annuler</button><button className="button button-primary" type="button" onClick={() => void hideSelectedConversations()}>Retirer</button></div>
      </section></div>}
      {filterManagerOpen && <div className="message-filter-modal-backdrop" onClick={() => setFilterManagerOpen(false)}><section className="message-filter-modal message-filter-manager" role="dialog" aria-modal="true" aria-labelledby="message-filter-manager-title" onKeyDown={event => { if (event.key === 'Escape') setFilterManagerOpen(false); }} onClick={event => event.stopPropagation()}>
        <div className="message-filter-modal-heading"><div><p className="eyebrow">Messagerie</p><h2 id="message-filter-manager-title">Gérer les filtres</h2></div><button type="button" aria-label="Fermer" onClick={() => setFilterManagerOpen(false)}><FontAwesomeIcon icon={faXmark} /></button></div>
        {customMessageFilters.length ? <div className="message-managed-filters">{customMessageFilters.map(filter => <article className="message-managed-filter" key={filter.id}><div><strong>{filter.name}</strong><small>{filter.members?.length || 0} élément(s) associé(s)</small></div><div className="message-managed-filter-actions"><button type="button" onClick={() => { setFilterManagerOpen(false); openCustomFilterEditor(filter); }}>Renommer</button><button className="danger-action" type="button" onClick={() => deleteCustomMessageFilter(filter.id)}><FontAwesomeIcon icon={faTrash} /> Supprimer</button></div></article>)}</div> : <p className="message-filter-empty">Aucun filtre personnalisé. Créez-en un pour organiser vos discussions.</p>}
        <div className="message-filter-modal-actions"><button className="button button-outline" type="button" onClick={() => setFilterManagerOpen(false)}>Fermer</button><button className="button button-primary" type="button" onClick={() => { setFilterManagerOpen(false); openCustomFilterEditor(); }}>Nouveau filtre</button></div>
      </section></div>}
      <div className="messenger-layout">
        <aside className="conversation-list">
          <label className="conversation-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input aria-label="Rechercher une discussion" value={messageSearch} onChange={event => setMessageSearch(event.target.value)} placeholder="Chercher une discussion" /></label>
          <div className="message-filter-tabs" role="tablist" aria-label="Filtres de messagerie">
            {[['all','Toutes'],['unread','Non lues']].map(([id,label]) => <button role="tab" aria-selected={messageFilter === id} type="button" className={messageFilter === id ? 'active' : ''} key={id} onClick={() => setMessageFilter(id)}>{label}</button>)}
            {customMessageFilters.map(filter => <span className="message-filter-pill" key={filter.id} role="presentation"><button role="tab" aria-selected={messageFilter === `custom:${filter.id}`} type="button" className={messageFilter === `custom:${filter.id}` ? 'active' : ''} onClick={() => setMessageFilter(`custom:${filter.id}`)}>{filter.name}</button><button className="message-filter-edit" type="button" aria-label={`Modifier le filtre ${filter.name}`} title="Modifier le filtre" onClick={() => openCustomFilterEditor(filter)}><FontAwesomeIcon icon={faPen} /></button><button className="message-filter-delete" type="button" aria-label={`Supprimer le filtre ${filter.name}`} onClick={() => deleteCustomMessageFilter(filter.id)}><FontAwesomeIcon icon={faXmark} /></button></span>)}
            <button className="message-filter-add" type="button" onClick={() => openCustomFilterEditor()}><FontAwesomeIcon icon={faPlus} /> Nouveau filtre</button>
          </div>
          {filterComposerOpen && <div className="message-filter-modal-backdrop" onClick={closeFilterComposer}><section className="message-filter-modal" role="dialog" aria-modal="true" aria-labelledby="message-filter-title" tabIndex={-1} onKeyDown={event => { if (event.key === 'Escape') closeFilterComposer(); }} onClick={event => event.stopPropagation()}>
            <div className="message-filter-modal-heading"><div><p className="eyebrow">Messagerie</p><h2 id="message-filter-title">{filterEditingId ? 'Modifier le filtre' : 'Créer un filtre'}</h2></div><button type="button" aria-label="Fermer" onClick={closeFilterComposer}><FontAwesomeIcon icon={faXmark} /></button></div>
            <form onSubmit={saveCustomMessageFilter}>
              <label className="message-filter-name">Nom du filtre<input autoFocus maxLength="40" required value={filterNameDraft} onChange={event => setFilterNameDraft(event.target.value)} placeholder="Ex. Fournisseurs, À relancer" /></label>
              <strong className="message-filter-options-title">Boutiques et discussions à inclure (facultatif)</strong>
              <div className="message-filter-options">{filterDiscussionOptions.map(option => <label key={option.id}><input type="checkbox" checked={filterDiscussionDraft.includes(option.id)} onChange={() => toggleFilterDiscussion(option.id)} /><span><b>{option.title}</b><small>{option.subtitle}</small></span></label>)}</div>
              {!filterDiscussionOptions.length && <p className="message-filter-empty">Aucune boutique ou discussion disponible pour le moment.</p>}
              <div className="message-filter-modal-actions"><button className="button button-outline" type="button" onClick={closeFilterComposer}>Annuler</button><button className="button button-primary" type="submit" disabled={!filterNameDraft.trim()}>{filterEditingId ? 'Enregistrer' : 'Créer le filtre'}</button></div>
            </form>
          </section></div>}
          <div className="conversation-rows">{messagesLoading ? Array.from({ length: 5 }, (_, index) => <div className="conversation-skeleton" key={index}><i /><span><b /><small /></span></div>) : filteredRows.map(row => <article className={`conversation-preview${activeRow?.conversationId === row.conversationId ? ' active' : ''}`} key={row.conversationId || row.shopId}>
            {selectionMode && row.conversationId && <label className="conversation-select" aria-label={`Sélectionner ${row.name}`}><input type="checkbox" checked={selectedConversations.includes(row.conversationId)} onChange={() => toggleSelected(row.conversationId)} /></label>}
            <button className="conversation-open" type="button" onPointerDown={event => startLongPress(event, row)} onPointerUp={cancelLongPress} onPointerLeave={cancelLongPress} onPointerCancel={cancelLongPress} onContextMenu={event => selectFromContextMenu(event, row)} onClick={event => handleConversationClick(event, row)}><span className="conversation-avatar">{row.avatarUrl ? <img src={row.avatarUrl} alt="" /> : row.name.slice(0, 1)}</span><span className="conversation-info"><strong>{row.name}</strong><small>{row.last?.storyContext ? `Réponse à la story : ${row.last.storyContext.text || 'Story partagée'}` : row.last?.text || 'Conversation ouverte'}</small>{row.labelIds.map(id => messageLabels.find(label => label.id === id)).filter(Boolean).map(label => <em key={label.id}><FontAwesomeIcon icon={faTag} /> {label.name}</em>)}</span>{row.unread > 0 && <b className="unread-count">{row.unread}</b>}<time>{row.last?.at ? new Date(row.last.at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : ''}</time></button>
          </article>)}</div>
          {!messagesLoading && !filteredRows.length && <div className="conversation-empty"><FontAwesomeIcon icon={faCommentDots} /><p>{messageFilter === 'all' ? 'Aucune conversation pour le moment. Ouvrez une boutique pour lui écrire.' : 'Aucune discussion dans ce filtre.'}</p></div>}
        </aside>
        <section className="conversation-thread">{!activeRow ? <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><h2>Vos conversations</h2><p>Les conversations de votre compte apparaîtront ici.</p></div> : <><header className="thread-header"><button className="thread-back" type="button" onClick={() => navigate('#/messages')} aria-label="Retour aux conversations"><FontAwesomeIcon icon={faArrowLeft} /></button>{activeRow.shopId && profile?.type !== 'vendeur' ? <button type="button" className="thread-recipient-profile" aria-label={`Voir la boutique ${activeRow.name}`} onClick={() => openStore(activeRow.shopId)}><span className="conversation-avatar">{activeRow.avatarUrl ? <img src={activeRow.avatarUrl} alt="" /> : activeRow.name.slice(0, 1)}</span><span><strong>{activeRow.name}</strong><small>{activeRow.location} · Voir la boutique</small></span><FontAwesomeIcon className="thread-recipient-arrow" icon={faArrowRight} /></button> : <div className="thread-recipient-profile is-private"><span className="conversation-avatar">{activeRow.name.slice(0, 1)}</span><span><strong>{activeRow.name}</strong><small>{activeRow.location} · Messagerie boutique</small></span></div>}</header><div className="thread-messages" ref={threadScrollRef}>{thread.length ? thread.map(message => <div className={`chat-message ${message.role} ${isCurrentUserMessage(message) ? 'mine' : 'incoming'}`} key={message.id}>{message.storyContext && <button className="story-message-card" type="button" onClick={() => showStoryContext(message.storyContext)}><img src={imageSource(message.storyContext.image, 220)} alt="" /><span><strong>{message.storyContext.shopName || 'Story de la boutique'}</strong><small>{message.storyContext.text || 'Voir la story partagée'}</small><em>Ouvrir la story</em></span><FontAwesomeIcon icon={faArrowRight} /></button>}<p className={`chat-bubble ${message.role} ${isCurrentUserMessage(message) ? 'mine' : 'incoming'}`}>{message.text}{message.ai && <small>Réponse automatique</small>}</p><time>{new Date(message.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time></div>) : <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><p>Écrivez à cette boutique. Vous pouvez joindre une story au premier message.</p></div>}</div><form className="thread-composer" onSubmit={sendConversationMessage}><input value={messageDraft} onChange={event => setMessageDraft(event.target.value)} placeholder="Écrire un message…" aria-label="Message" disabled={messageSending} /><button type="submit" aria-label="Envoyer le message" disabled={messageSending || !messageDraft.trim()}><FontAwesomeIcon icon={faPaperPlane} /></button></form></>}</section>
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
    const hasUnavailableZone = deliveryByShop.some(shop => shop.shop?.deliveryZones?.length && normalizedNeighborhood && !shop.shop.deliveryZones.some(zone => String(zone.name || '').trim().toLocaleLowerCase('fr') === normalizedNeighborhood));
    const shippingFee = deliveryByShop.reduce((sum, item) => {
      const zone = item.shop?.deliveryZones?.find(candidate => String(candidate.name || '').trim().toLocaleLowerCase('fr') === normalizedNeighborhood);
      return sum + (zone ? Number(zone.fee_fc) : item.hasStandardDelivery ? CONFIG.deliveryFees.standard : CONFIG.deliveryFees.sameDay);
    }, 0);
    const discount = appliedCoupon?.discount || 0;
    const grandTotal = Math.max(0, total + shippingFee - discount);
    const applyCoupon = () => {
      const code = couponCode.trim();
      const coupon = activeCoupons.find(item => item.code === code && item.active !== false && (!item.starts_at || new Date(item.starts_at) <= new Date()) && (!item.expires_at || new Date(item.expires_at) > new Date()) && (item.max_uses == null || item.usage_count < item.max_uses));
      const eligible = coupon && cartProducts.filter(item => item.product.shopId === coupon.shop_id).reduce((sum, item) => sum + item.product.price * item.qty, 0);
      if (!coupon || !eligible || eligible < Number(coupon.minimum_subtotal_fc || 0)) {
        setNotice('Code invalide, non applicable à ce panier ou minimum d’achat non atteint.');
        return;
      }
      const value = coupon.discount_type === 'percent' ? eligible * Number(coupon.discount_value) / 100 : Math.min(eligible, Number(coupon.discount_value));
      setAppliedCoupon({ id: coupon.id, code: coupon.code, discount: Math.round(Math.min(value, Number(coupon.maximum_discount_fc) || value)) });
      setNotice('Code appliqué. La réduction sera vérifiée lors de la commande.');
    };

    if (!cartProducts.length) {
      if (checkout.paymentStage === 'cash-confirmed') {
        return <div className="page-container content-page narrow-page">
          <div className="success-panel" role="status">
            <span className="success-panel-icon"><FontAwesomeIcon icon={faCircleCheck} /></span>
            <h1>Merci, votre commande est enregistrée !</h1>
            <p>La boutique va la confirmer et préparer votre livraison. Préparez le montant à payer en espèces à la réception.</p>
            {checkout.orderId && <p className="muted-text">Référence : <strong>#{String(checkout.orderId).slice(-8).toUpperCase()}</strong></p>}
            <div className="button-row">
              <button className="button button-primary" type="button" onClick={() => { setAccountView('orders'); navigate('#/compte'); }}>Suivre ma commande</button>
              <button className="button button-outline" type="button" onClick={() => { setCheckout(current => ({ ...current, paymentStage: 'form', orderId: '' })); navigate('#/catalogue'); }}>Continuer mes achats</button>
            </div>
          </div>
        </div>;
      }
      return <div className="page-container content-page narrow-page">
        <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faShoppingCart} /></span><h1>Votre panier est vide</h1><p>Parcourez les produits des boutiques de Goma et ajoutez vos coups de cœur.</p><button className="button button-primary" type="button" onClick={() => navigate('#/catalogue')}>Explorer le catalogue</button></div>
      </div>;
    }

    return <div className="page-container content-page">
      <div className="page-heading"><h1>Mon panier <span className="title-count">{cartCount}</span></h1></div>
      <div className="cart-layout">
        <div className="cart-main">
          <section className="card cart-lines">
            {cartProducts.map(({ product, qty }) => <article className="cart-line" key={product.id}>
              <button className="cart-line-photo" type="button" onClick={() => openProduct(product)} aria-label={`Voir ${product.name}`}>
                {product.image ? <img src={productImageSource(product.image, 240)} alt="" /> : <FontAwesomeIcon icon={faStore} />}
              </button>
              <div className="cart-line-info">
                <button className="cart-line-name" type="button" onClick={() => openProduct(product)}>{product.name}</button>
                <small>{product.shopName} · {deliveryLabel(product)}</small>
                <div className="cart-line-controls">
                  <div className="quantity-control">
                    <button type="button" aria-label="Retirer une unité" onClick={() => changeQuantity(product.id, -1)}><FontAwesomeIcon icon={faMinus} /></button>
                    <span aria-live="polite">{qty}</span>
                    <button type="button" aria-label="Ajouter une unité" onClick={() => changeQuantity(product.id, 1)}><FontAwesomeIcon icon={faPlus} /></button>
                  </div>
                  <button className="link-button danger-text" type="button" onClick={() => removeFromCart(product.id)}><FontAwesomeIcon icon={faTrash} /> Retirer</button>
                </div>
              </div>
              <div className="cart-line-price"><strong>{priceLabel(product.price * qty)}</strong>{qty > 1 && <small>{priceLabel(product.price)} / unité</small>}</div>
            </article>)}
          </section>

          {profile ? <form id="checkout-form" className="card checkout-form" onSubmit={event => submitCheckout(event, { orderSubmitting, setNotice, supabase, profile, cartProducts, setDatabaseOrders, setDatabaseNotifications, setOrderSubmitting, checkout, cashOnDelivery, appliedCoupon, setAppliedCoupon, setCouponCode, setCheckout, setCart })}>
            <h2><span className="step-number">1</span> Adresse de livraison</h2>
            {AddressPicker({ addresses: databaseAddresses, selectedId: checkout.selectedAddressId, onSelect: address => setCheckout(current => ({ ...current, selectedAddressId: address?.id || '', name: address?.recipient_name || '', phone: address?.phone || '', quartier: address?.neighborhood || '', address: address?.street_address || '', landmark: address?.landmark || '' })) })}
            <div className="form-grid">
              <label>Nom du destinataire<input required autoComplete="name" placeholder="Nom complet" value={checkout.name || ''} onChange={event => setCheckout(current => ({ ...current, name: event.target.value }))} /></label>
              <label>Téléphone<input required type="tel" autoComplete="tel" placeholder="+243 8…" value={checkout.phone || ''} onChange={event => setCheckout(current => ({ ...current, phone: event.target.value }))} /></label>
              <label>Quartier<input required autoComplete="address-level3" placeholder="Ex. Katindo" value={checkout.quartier || ''} onChange={event => setCheckout(current => ({ ...current, quartier: event.target.value }))} /></label>
              <label>Adresse<input required autoComplete="street-address" placeholder="Avenue, numéro" value={checkout.address || ''} onChange={event => setCheckout(current => ({ ...current, address: event.target.value }))} /></label>
              <label className="form-span">Point de repère<input required placeholder="École, pharmacie, arrêt…" value={checkout.landmark || ''} onChange={event => setCheckout(current => ({ ...current, landmark: event.target.value }))} /></label>
            </div>
            <button className="link-button" type="button" onClick={useDeviceLocation}><FontAwesomeIcon icon={faLocationDot} /> Utiliser ma position comme repère</button>
            {hasUnavailableZone && <p className="inline-alert" role="alert"><FontAwesomeIcon icon={faTriangleExclamation} /> Ce quartier n’est pas desservi par toutes les boutiques de votre panier.</p>}
            <h2><span className="step-number">2</span> Paiement</h2>
            <div className="payment-options">
              <label className={`payment-option${cashOnDelivery ? ' is-selected' : ''}`}><input type="radio" name="payment" checked={cashOnDelivery} onChange={() => setCashOnDelivery(true)} /><FontAwesomeIcon icon={faMoneyBillWave} /><span><strong>Cash à la livraison</strong><small>Payez en espèces à la réception</small></span></label>
              <div className="payment-option is-disabled" aria-disabled="true"><FontAwesomeIcon icon={faWallet} /><span><strong>Mobile Money</strong><small>Bientôt disponible</small></span></div>
            </div>
          </form> : <section className="card checkout-login">
            <span className="empty-state-icon"><FontAwesomeIcon icon={faUser} /></span>
            <div><h2>Connectez-vous pour commander</h2><p>Votre panier est conservé. Connectez-vous ou créez un compte pour saisir votre adresse et valider la commande.</p></div>
            <button className="button button-primary" type="button" onClick={() => { resetAuthForm({ mode: 'login' }); navigate('#/compte'); }}>Se connecter</button>
          </section>}
        </div>

        <aside className="card order-summary">
          <h2>Récapitulatif</h2>
          <dl className="summary-lines">
            <div><dt>Sous-total ({cartCount} article{cartCount > 1 ? 's' : ''})</dt><dd>{priceLabel(total)}</dd></div>
            <div><dt>Livraison estimée</dt><dd>{priceLabel(shippingFee)}</dd></div>
            {appliedCoupon && <div className="summary-discount"><dt>Code {appliedCoupon.code} <button className="link-button" type="button" onClick={() => { setAppliedCoupon(null); setCouponCode(''); }}>Retirer</button></dt><dd>− {priceLabel(discount)}</dd></div>}
          </dl>
          {!appliedCoupon && <div className="coupon-field"><input aria-label="Code de réduction" value={couponCode} onChange={event => setCouponCode(event.target.value.toUpperCase())} placeholder="Code de réduction" /><button className="button button-outline" type="button" disabled={!couponCode.trim()} onClick={applyCoupon}>Appliquer</button></div>}
          <div className="summary-total"><span>Total</span><strong>{priceLabel(grandTotal)}</strong></div>
          {displayCurrency === 'USD' && <small className="muted-text">Soit {money(grandTotal)} — la commande est calculée en FC.</small>}
          {profile
            ? <button className="button button-primary button-lg button-block" form="checkout-form" type="submit" disabled={orderSubmitting || hasUnavailableZone}><FontAwesomeIcon icon={faTruckFast} /> {orderSubmitting ? 'Enregistrement…' : 'Valider la commande'}</button>
            : <button className="button button-primary button-lg button-block" type="button" onClick={() => { resetAuthForm({ mode: 'login' }); navigate('#/compte'); }}>Se connecter pour commander</button>}
          <p className="summary-note"><FontAwesomeIcon icon={faShieldHalved} /> Frais calculés par boutique selon vos quartiers et les délais déclarés. Taux indicatif : 1 USD = {USD_RATE.toLocaleString('fr-FR')} FC.</p>
        </aside>
      </div>
    </div>;
  }

  function itemBelongsToShop(item, shopId) {
    if (!shopId) return false;
    return item.products?.shop_id === shopId
      || databaseProducts.some(product => product.id === item.product_id && product.shopId === shopId);
  }

  function AccountPage() {
    const isSeller = profile?.type === 'vendeur';
    const sellerProducts = isSeller ? databaseProducts.filter(item => item.shopId === profile.shopId) : [];
    const ownStoryGroup = isSeller
      ? storyGroups.find(group => group.some(story => story.shopId === profile.shopId)) || []
      : [];
    const sellerOrderItems = isSeller ? databaseOrders.flatMap(order => (order.order_items || [])
      .filter(item => itemBelongsToShop(item, profile.shopId))
      .map(item => ({ ...item, order }))) : [];
    const sellerOrders = [...new Map(sellerOrderItems.map(item => [item.order.id, item.order])).values()];
    const sellerRevenue = sellerOrderItems.filter(item => item.order.status === 'delivered')
      .reduce((sum, item) => sum + Number(item.unit_price_fc || 0) * Number(item.quantity || 0), 0);
    const pendingSellerOrders = sellerOrders.filter(order => ['pending', 'confirmed', 'preparing'].includes(order.status));
    const lowStockProducts = sellerProducts.filter(item => item.stock != null && Number(item.stock) < 5);
    const pendingReturns = accountReturns.filter(item => item.status === 'requested');
    const viewTitles = {
      orders: 'Mes commandes',
      favorites: 'Mes favoris',
      returns: 'Retours & réclamations',
      coupons: 'Codes de réduction',
      profile: 'Informations personnelles',
      shop: 'Boutique & livraison',
      addresses: 'Mes adresses',
      wallets: 'Coordonnées Mobile Money',
      settings: 'Paramètres',
      support: 'Aide & service client'
    };
    const sellerNavigation = [
      { id: 'overview', label: 'Tableau de bord', icon: faChartLine },
      { id: 'inventory', label: 'Mes produits', icon: faBoxOpen, count: sellerProducts.length },
      { id: 'products', label: sellerProductEditing ? 'Modifier un produit' : 'Ajouter un produit', icon: faPlus },
      { id: 'orders', label: 'Commandes', icon: faClipboardList, count: pendingSellerOrders.length || null },
      { id: 'stories', label: 'Stories', icon: faCamera },
      { id: 'coupons', label: 'Promotions', icon: faPercent },
      { id: 'returns', label: 'Retours', icon: faRotateLeft, count: pendingReturns.length || null },
      { id: 'finance', label: 'Retraits', icon: faWallet },
      { id: 'kyc', label: 'Certification', icon: faIdCard },
      { id: 'shop', label: 'Paramètres boutique', icon: faGear }
    ];
    const defaultNotificationPreferences = { email: true, push: false, sms: false, whatsapp: false };
    const notificationPreferences = profile
      ? { ...defaultNotificationPreferences, ...(notificationPreferenceMap[profile.id] || {}) }
      : defaultNotificationPreferences;
    notificationPreferences.push = Boolean(notificationPreferences.push)
      && 'Notification' in window
      && Notification.permission === 'granted';
    const setNotificationPreference = (channel, enabled) => {
      if (!profile) return;
      setNotificationPreferenceMap(current => ({
        ...current,
        [profile.id]: { ...defaultNotificationPreferences, ...(current[profile.id] || {}), [channel]: enabled }
      }));
    };
    const setPushNotifications = async enabled => {
      if (!enabled) {
        setNotificationPreference('push', false);
        return;
      }
      if (!('Notification' in window)) {
        setNotice('Les notifications du navigateur ne sont pas disponibles sur cet appareil.');
        return;
      }
      if (Notification.permission === 'denied') {
        setNotice('Les notifications sont bloquées dans les réglages de votre navigateur.');
        return;
      }
      setPushPermissionBusy(true);
      try {
        const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
        if (permission !== 'granted') {
          setNotificationPreference('push', false);
          setNotice('Autorisez les notifications dans votre navigateur pour activer cette préférence.');
          return;
        }
        setNotificationPreference('push', true);
        setNotice('Notifications du navigateur activées.');
      } catch (error) {
        console.error('Impossible de demander l’autorisation des notifications.', error);
        setNotice('Impossible d’activer les notifications du navigateur.');
      } finally {
        setPushPermissionBusy(false);
      }
    };
    const submitPasswordChange = async event => {
      event.preventDefault();
      const formElement = event.currentTarget;
      const form = new FormData(formElement);
      const password = String(form.get('newPassword') || '');
      const confirmation = String(form.get('confirmPassword') || '');
      if (password.length < 8 || password !== confirmation) {
        setNotice(password.length < 8 ? 'Le nouveau mot de passe doit contenir au moins 8 caractères.' : 'Les deux mots de passe ne correspondent pas.');
        return;
      }
      if (!supabase) {
        setNotice('Connectez-vous pour modifier votre mot de passe.');
        return;
      }
      setSettingsSaving(true);
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        formElement.reset();
        setNotice('Mot de passe modifié avec succès.');
      } catch (error) {
        console.error('Impossible de modifier le mot de passe.', error);
        setNotice(error.message || 'La modification du mot de passe a échoué.');
      } finally {
        setSettingsSaving(false);
      }
    };
    const submitProfileForm = async event => {
      event.preventDefault();
      const editingShop = accountView === 'shop';
      const form = new FormData(event.currentTarget);
      const phoneInput = editingShop ? profile.phone || '' : String(form.get('phone') || '').trim();
      const normalizedPhone = normalizeDrcPhone(phoneInput);
      const shopPhoneInput = editingShop ? String(form.get('shopPhone') || '').trim() : profile.shopPhone || '';
      const normalizedShopPhone = normalizeDrcPhone(shopPhoneInput);
      if (!editingShop && phoneInput && !normalizedPhone) {
        setNotice('Entrez un numéro valide, par exemple +243 812 345 678 ou 0812 345 678.');
        return;
      }
      if (!editingShop && isSeller && !normalizedPhone) {
        setNotice('Un numéro de téléphone valide est obligatoire pour un compte vendeur.');
        return;
      }
      if (editingShop && !normalizedShopPhone) {
        setNotice('Un numéro de téléphone valide est obligatoire pour la boutique, par exemple +243 812 345 678.');
        return;
      }
      if (!supabase) {
        setNotice('Connectez-vous pour enregistrer les modifications du profil.');
        return;
      }
      try {
        const profilePhoto = await readStoryPhoto(editingShop ? null : form.get('profilePhoto'));
        const shopLogo = await readStoryPhoto(editingShop ? form.get('shopLogo') : null);
        const nextProfile = {
          ...profile,
          ...(!editingShop ? {
            name: String(form.get('name') || '').trim(),
            phone: normalizedPhone,
            homeAddress: String(form.get('homeAddress') || '').trim(),
            ...(profilePhoto ? { profilePhoto } : {})
          } : {}),
          ...(editingShop && isSeller ? {
            shopName: String(form.get('shopName') || '').trim(),
            shopPhone: normalizedShopPhone,
            shopAddress: String(form.get('shopAddress') || '').trim(),
            shopLocation: profile.shopLocation || 'Goma',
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
          } : {})
        };
        if (!editingShop && !nextProfile.name) {
          setNotice('Saisissez votre nom complet.');
          return;
        }
        if (editingShop && !nextProfile.shopName) {
          setNotice('Saisissez le nom de votre boutique.');
          return;
        }
        const ok = await persistProfile(nextProfile);
        if (ok) setAccountView(editingShop ? 'seller' : profileReturnView);
      } catch (error) {
        console.error('Impossible de modifier le profil ou la boutique.', error);
        setNotice(error.message || 'Les modifications du profil ont échoué.');
      }
    };
    const openProfileEditor = returnView => { setProfileSyncStatus('idle'); setProfileReturnView(returnView); setAccountView('profile'); };
    const openSellerView = view => {
      if (view === 'shop') { setAccountView('shop'); return; }
      if (view === 'products' && sellerView !== 'products') setSellerProductEditing(null);
      setSellerView(view);
      setAccountView('seller');
    };
    const initials = profile?.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('fr');
    const certificationLabel = certification === 'certified' ? 'Boutique certifiée' : certification === 'review' ? 'Certification en cours d’examen' : certification === 'rejected' ? 'Certification à corriger' : 'Boutique non certifiée';

    if (!profile && sessionLoading) return <div className="page-container content-page" role="status" aria-label="Chargement du profil"><span className="visually-hidden">Chargement de votre profil…</span><div className="card skeleton-card" aria-hidden="true"><i /><b /><span /><span /></div></div>;

    if (profile) {
      const clientShortcuts = [
        { id: 'orders', label: 'Mes commandes', hint: databaseOrders.length ? `${databaseOrders.length} commande${databaseOrders.length > 1 ? 's' : ''}` : 'Suivre mes achats', icon: faClipboardList },
        { id: 'favorites', label: 'Favoris', hint: `${saved.length} produit${saved.length > 1 ? 's' : ''}`, icon: faHeart },
        { id: 'addresses', label: 'Adresses', hint: databaseAddresses.length ? `${databaseAddresses.length} enregistrée${databaseAddresses.length > 1 ? 's' : ''}` : 'Ajouter une adresse', icon: faLocationDot },
        { id: 'returns', label: 'Retours', hint: 'Signaler un problème', icon: faRotateLeft },
        { id: 'coupons', label: 'Codes promo', hint: activeCoupons.length ? `${activeCoupons.length} disponible${activeCoupons.length > 1 ? 's' : ''}` : 'Offres des boutiques', icon: faPercent },
        { id: 'notifications', label: 'Notifications', hint: unreadNotificationCount ? `${unreadNotificationCount} non lue${unreadNotificationCount > 1 ? 's' : ''}` : 'Tout est lu', icon: faBell },
        { id: 'settings', label: 'Paramètres', hint: 'Sécurité et préférences', icon: faGear },
        { id: 'support', label: 'Aide', hint: 'Service client', icon: faHeadset }
      ];
      const backTarget = accountView === 'shop' ? 'seller' : accountView === 'profile' ? profileReturnView : 'home';
      return <div className={`page-container content-page account-page${accountView === 'seller' ? ' is-seller-view' : ''}`}>
        {accountView === 'home' && <>
          <section className="card account-hero">
            <span className="avatar avatar-lg">{(profile.profilePhoto || profile.shopLogo) && !profileAvatarFailed ? <img src={profile.profilePhoto || profile.shopLogo} alt="" onError={() => setProfileAvatarFailed(true)} /> : initials || <FontAwesomeIcon icon={faUser} />}</span>
            <div className="account-hero-copy">
              <h1>Bonjour, {profile.name?.split(/\s+/)[0] || 'à vous'}</h1>
              <p>{[profile.email, profile.phone].filter(Boolean).join(' · ')}</p>
              <span className={`badge ${isSeller ? 'badge-brand' : 'badge-neutral'}`}>{isSeller ? 'Compte vendeur' : 'Compte client'}</span>
            </div>
            <button className="button button-outline" type="button" onClick={() => openProfileEditor('home')}><FontAwesomeIcon icon={faPen} /> Modifier le profil</button>
          </section>
          {profile.type === 'client' && profile.authProvider === 'google' && !profile.phone && <div className="inline-alert is-info" role="status"><FontAwesomeIcon icon={faPhone} /><p>Ajoutez votre numéro de téléphone pour faciliter vos livraisons.</p><button className="link-button" type="button" onClick={() => openProfileEditor('home')}>Ajouter</button></div>}
          {isSeller && <section className="card seller-teaser">
            <span className="seller-teaser-logo">{profile.shopLogo ? <img src={profile.shopLogo} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span>
            <div><p className="eyebrow">Espace vendeur</p><h2>{profile.shopName || 'Ma boutique'}</h2><p>{sellerProducts.length} produit{sellerProducts.length > 1 ? 's' : ''} · {pendingSellerOrders.length} commande{pendingSellerOrders.length > 1 ? 's' : ''} à traiter · {certificationLabel}</p></div>
            <div className="button-row"><button className="button button-primary" type="button" onClick={() => openSellerView('overview')}>Gérer ma boutique<FontAwesomeIcon icon={faArrowRight} /></button><button className="button button-outline" type="button" onClick={() => openStore(profile.shopId)}>Voir ma vitrine</button></div>
          </section>}
          <nav className="shortcut-grid" aria-label="Mon compte">
            {clientShortcuts.map(item => <button className="shortcut-card" type="button" key={item.id} onClick={() => item.id === 'notifications' ? navigate('#/notifications') : setAccountView(item.id)}>
              <span className="shortcut-icon"><FontAwesomeIcon icon={item.icon} /></span>
              <span><strong>{item.label}</strong><small>{item.hint}</small></span>
              <FontAwesomeIcon className="shortcut-chevron" icon={faChevronRight} />
            </button>)}
          </nav>
          <div className="account-footer"><button className="button button-ghost danger-text" type="button" onClick={signOutAccount}><FontAwesomeIcon icon={faRightFromBracket} /> Se déconnecter</button><small>SokoTN · Version 1.1</small></div>
        </>}

        {accountView !== 'home' && accountView !== 'seller' && <header className="subview-header">
          <button className="icon-button" type="button" aria-label="Retour" onClick={() => setAccountView(backTarget)}><FontAwesomeIcon icon={faArrowLeft} /></button>
          <div><p className="eyebrow">{accountView === 'shop' ? 'Espace vendeur' : 'Mon compte'}</p><h1>{viewTitles[accountView] || 'Mon compte'}</h1></div>
        </header>}

        {accountView === 'settings' && <div className="settings-grid">
          <section className="card">
            <h2>Profil & coordonnées</h2>
            <div className="list-group">
              <button className="list-row" type="button" onClick={() => openProfileEditor('settings')}><span><strong>Informations personnelles</strong><small>Nom, téléphone, adresse et photo</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
              <button className="list-row" type="button" onClick={() => setAccountView('addresses')}><span><strong>Adresses de livraison</strong><small>Gérer vos lieux de livraison</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
              {isSeller && <button className="list-row" type="button" onClick={() => setAccountView('shop')}><span><strong>Boutique & livraison</strong><small>Coordonnées et préférences de la boutique</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
            </div>
          </section>
          <section className="card">
            <h2>Notifications</h2>
            <div className="list-group">
              {[['email', 'E-mail', faEnvelope], ['push', 'Notifications du navigateur', faBell], ['sms', 'SMS', faPhone], ['whatsapp', 'WhatsApp', faCommentDots]].map(([channel, label, icon]) => <label className="list-row switch-row" key={channel}><FontAwesomeIcon className="list-row-icon" icon={icon} /><span><strong>{label}</strong></span><input type="checkbox" role="switch" aria-label={label} checked={Boolean(notificationPreferences[channel])} disabled={channel === 'push' && (pushPermissionBusy || !('Notification' in window))} onChange={event => channel === 'push' ? void setPushNotifications(event.target.checked) : setNotificationPreference(channel, event.target.checked)} /><span className="switch" aria-hidden="true" /></label>)}
            </div>
            <small className="muted-text">Préférences enregistrées sur cet appareil.</small>
          </section>
          <section className="card">
            <h2>Devise d’affichage</h2>
            <label>Afficher les prix en<select value={displayCurrency} onChange={event => setDisplayCurrency(event.target.value)}><option value="FC">Franc congolais (FC)</option><option value="USD">Dollar américain ($)</option></select></label>
            <small className="muted-text">Taux indicatif : 1 USD = {USD_RATE.toLocaleString('fr-FR')} FC. Les commandes restent calculées en FC.</small>
          </section>
          <section className="card">
            <h2>Sécurité</h2>
            <form className="stack" onSubmit={submitPasswordChange}>
              <PasswordField id="settings-new-password" label="Nouveau mot de passe" name="newPassword" minLength="8" autoComplete="new-password" placeholder="8 caractères minimum" />
              <PasswordField id="settings-confirm-password" label="Confirmer le mot de passe" name="confirmPassword" minLength="8" autoComplete="new-password" placeholder="Répéter le mot de passe" />
              <button className="button button-primary" type="submit" disabled={settingsSaving}>{settingsSaving ? 'Enregistrement…' : 'Mettre à jour le mot de passe'}</button>
            </form>
          </section>
          <div className="settings-footer"><button className="button button-outline danger-text" type="button" onClick={signOutAccount}><FontAwesomeIcon icon={faRightFromBracket} /> Se déconnecter</button></div>
        </div>}

        {(accountView === 'profile' || accountView === 'shop') && <form className="card profile-form" onSubmit={submitProfileForm}>
          {accountView === 'profile' && <div className="profile-photo-row">
            <label className="avatar-picker" aria-label="Changer la photo de profil">
              <span className="avatar avatar-lg">{profilePhotoPreview || (profile.profilePhoto && !profileAvatarFailed) ? <img src={profilePhotoPreview || profile.profilePhoto} alt="" /> : initials || <FontAwesomeIcon icon={faUser} />}</span>
              <span className="avatar-picker-icon"><FontAwesomeIcon icon={faCamera} /></span>
              <input name="profilePhoto" type="file" accept="image/*" onChange={event => {
                const file = event.currentTarget.files?.[0];
                if (!file) { setProfilePhotoPreview(''); return; }
                readStoryPhoto(file).then(setProfilePhotoPreview).catch(error => setNotice(error.message));
              }} />
            </label>
            <div><strong>Photo de profil</strong><small className="muted-text">JPEG ou PNG, 8 Mo maximum.</small></div>
          </div>}
          <div className="form-grid">
            {accountView === 'profile' && <>
              <label>Nom complet<input name="name" required defaultValue={profile.name} autoComplete="name" /></label>
              <label>Téléphone<input name="phone" type="tel" defaultValue={profile.phone || ''} autoComplete="tel" required={isSeller} placeholder="+243 812 345 678" /></label>
              <label>Adresse e-mail<input value={profile.email || ''} readOnly /></label>
              <label>Ville<input value={profile.shopLocation || 'Goma'} readOnly /></label>
              <label className="form-span">Adresse de domicile<input name="homeAddress" defaultValue={profile.homeAddress || ''} placeholder="Avenue, numéro, repère · Goma" /></label>
            </>}
            {accountView === 'shop' && isSeller && <>
              <label>Nom de la boutique<input name="shopName" required defaultValue={profile.shopName || ''} /></label>
              <label>Téléphone de la boutique<input name="shopPhone" type="tel" defaultValue={profile.shopPhone || ''} required /></label>
              <label>Adresse de la boutique<input name="shopAddress" defaultValue={profile.shopAddress || ''} placeholder="Adresse et repère à Goma" /></label>
              <label>Catégorie<select name="shopCategory" defaultValue={profile.shopCategory || ''}><option value="">Choisir une catégorie</option>{MENU_CATEGORIES.map(category => <option key={category.id} value={category.shopCategoryId}>{category.label}</option>)}</select></label>
              <label className="form-span">Présentation de la boutique<textarea name="shopDescription" rows="3" defaultValue={profile.shopDescription || ''} placeholder="Ce que vous vendez, depuis quand, ce qui vous distingue…" /></label>
              <label className="form-span">Services proposés<textarea name="shopServices" rows="2" defaultValue={profile.shopServices || ''} placeholder="Séparés par des virgules : livraison, réparation, conseil…" /></label>
              <label className="form-span file-field">Logo de la boutique<span className="file-field-row">{profile.shopLogo && <img className="logo-preview" src={profile.shopLogo} alt="Logo actuel" />}<input name="shopLogo" type="file" accept="image/*" /></span></label>
              <fieldset className="form-span fieldset">
                <legend>Livraison</legend>
                <label>Politique de livraison<textarea name="shopDeliveryPolicy" rows="3" defaultValue={profile.shopDeliveryPolicy || ''} placeholder="Délais, frais, conditions…" /></label>
                <label>Zones et frais de livraison<textarea name="shopDeliveryZones" rows="4" defaultValue={formatDeliveryZones(profile.shopDeliveryZones)} placeholder={'Un quartier par ligne :\nKatindo : 2500\nHimbi : 3000'} /><small>Format : « Quartier : frais en FC ».</small></label>
              </fieldset>
              <fieldset className="form-span fieldset">
                <legend>Paiements acceptés</legend>
                <div className="checkbox-row">
                  <label className="checkbox"><input name="shopAcceptsCash" type="checkbox" defaultChecked={profile.shopAcceptsCash !== false} /> Cash à la livraison</label>
                  <label className="checkbox"><input name="shopAcceptsMobileMoney" type="checkbox" defaultChecked={profile.shopAcceptsMobileMoney} /> Mobile Money</label>
                  <label className="checkbox"><input name="shopAcceptsCredit" type="checkbox" defaultChecked={profile.shopAcceptsCredit} /> Paiement à crédit</label>
                </div>
              </fieldset>
              <fieldset className="form-span fieldset">
                <legend>Localisation sur la carte</legend>
                <div className="form-grid">
                  <label>Latitude<input name="shopLatitude" type="number" step="any" defaultValue={profile.shopLatitude ?? ''} placeholder="-1.67…" /></label>
                  <label>Longitude<input name="shopLongitude" type="number" step="any" defaultValue={profile.shopLongitude ?? ''} placeholder="29.22…" /></label>
                </div>
                <button className="link-button" type="button" onClick={event => { const form = event.currentTarget.closest('form'); if (!navigator.geolocation) { setNotice('La géolocalisation n’est pas disponible sur cet appareil.'); return; } navigator.geolocation.getCurrentPosition(position => { form.elements.shopLatitude.value = position.coords.latitude.toFixed(6); form.elements.shopLongitude.value = position.coords.longitude.toFixed(6); setNotice('Position de la boutique renseignée.'); }, () => setNotice('Position indisponible. Saisissez les coordonnées de votre boutique.'), { enableHighAccuracy: true, timeout: 10000 }); }}><FontAwesomeIcon icon={faLocationDot} /> Utiliser ma position actuelle</button>
              </fieldset>
              <fieldset className="form-span fieldset">
                <legend>Assistant automatique & confidentialité</legend>
                <label className="checkbox"><input name="shopAIEnabled" type="checkbox" defaultChecked={profile.shopAI?.enabled} /> Répondre automatiquement aux clients</label>
                <label>Informations pour l’assistant<textarea name="shopAIInstructions" rows="3" defaultValue={profile.shopAI?.instructions || ''} placeholder="Horaires, prix, services et conditions de vente…" /></label>
                <label>Politique de confidentialité<textarea name="shopPrivacyPolicy" rows="2" defaultValue={profile.shopPrivacyPolicy || ''} placeholder="Comment vous utilisez les coordonnées des clients…" /></label>
                <input type="hidden" name="shopAIPrivacy" value={profile.shopAI?.policy || ''} />
              </fieldset>
            </>}
          </div>
          {profileSyncStatus === 'error' && <p className="inline-alert" role="alert"><FontAwesomeIcon icon={faTriangleExclamation} /> L’enregistrement a échoué. Corrigez les champs puis réessayez.</p>}
          <div className="form-actions">
            <button className="button button-outline" type="button" onClick={() => setAccountView(backTarget)}>Annuler</button>
            <button className="button button-primary" type="submit" disabled={profileSyncStatus === 'saving'}>{profileSyncStatus === 'saving' ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </form>}

        {isSeller && accountView === 'seller' && <div className="seller-layout">
          <aside className="seller-sidebar">
            <div className="seller-sidebar-head">
              <span className="seller-teaser-logo">{profile.shopLogo ? <img src={profile.shopLogo} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span>
              <div><strong>{profile.shopName || 'Ma boutique'}</strong><small>{certificationLabel}</small></div>
            </div>
            <nav className="seller-nav" aria-label="Gestion de la boutique">
              {sellerNavigation.map(item => <button key={item.id} type="button" className={sellerView === item.id ? 'is-active' : ''} aria-current={sellerView === item.id ? 'page' : undefined} onClick={() => openSellerView(item.id)}>
                <FontAwesomeIcon icon={item.icon} /><span>{item.label}</span>{item.count ? <b className="count-pill">{item.count}</b> : null}
              </button>)}
            </nav>
            <button className="button button-outline button-block seller-sidebar-store" type="button" onClick={() => openStore(profile.shopId)}><FontAwesomeIcon icon={faStore} /> Voir ma vitrine</button>
          </aside>

          <section className="seller-content">
            {sellerView === 'overview' && <>
              <div className="seller-content-head"><div><p className="eyebrow">Tableau de bord</p><h1>Bonjour, {profile.name?.split(/\s+/)[0]}</h1></div><div className="button-row"><button className="button button-primary" type="button" onClick={() => openSellerView('products')}><FontAwesomeIcon icon={faPlus} /> Ajouter un produit</button><button className="button button-outline" type="button" onClick={() => setStoryComposerOpen(true)}><FontAwesomeIcon icon={faCamera} /> Story</button></div></div>
              <div className="kpi-grid">
                <div className="kpi-card"><span>Produits en ligne</span><strong>{sellerProducts.length}</strong><small>{sellerProducts.reduce((sum, item) => sum + Number(item.stock || 0), 0)} unités en stock</small></div>
                <div className="kpi-card"><span>Commandes à traiter</span><strong>{pendingSellerOrders.length}</strong><small>{sellerOrders.length} au total</small></div>
                <div className="kpi-card"><span>Chiffre d’affaires livré</span><strong>{money(sellerRevenue)}</strong><small>{sellerOrders.filter(order => order.status === 'delivered').length} commande(s) livrée(s)</small></div>
                <div className="kpi-card"><span>Vues</span><strong>{sellerProducts.reduce((sum, item) => sum + Number(item.views || 0), 0)}</strong><small>{stories.filter(story => story.shopId === profile.shopId).reduce((sum, story) => sum + Number(story.views || 0), 0)} vues de stories</small></div>
              </div>
              <div className="seller-overview-grid">
                <section className="card">
                  <h2>À faire</h2>
                  <div className="list-group">
                    <button className="list-row" type="button" onClick={() => openSellerView('orders')}><FontAwesomeIcon className="list-row-icon" icon={faClipboardList} /><span><strong>{pendingSellerOrders.length ? `${pendingSellerOrders.length} commande(s) à traiter` : 'Aucune commande en attente'}</strong><small>Confirmer, préparer et expédier</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
                    <button className="list-row" type="button" onClick={() => openSellerView('inventory')}><FontAwesomeIcon className="list-row-icon" icon={faBoxOpen} /><span><strong>{lowStockProducts.length ? `${lowStockProducts.length} produit(s) en stock faible` : 'Stock suffisant'}</strong><small>Moins de 5 unités disponibles</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
                    {pendingReturns.length > 0 && <button className="list-row" type="button" onClick={() => openSellerView('returns')}><FontAwesomeIcon className="list-row-icon" icon={faRotateLeft} /><span><strong>{pendingReturns.length} demande(s) de retour</strong><small>Répondre aux clients</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
                    {certification !== 'certified' && <button className="list-row" type="button" onClick={() => openSellerView('kyc')}><FontAwesomeIcon className="list-row-icon" icon={faIdCard} /><span><strong>{certification === 'review' ? 'Certification en cours d’examen' : 'Faire certifier ma boutique'}</strong><small>Le badge « Certifiée » rassure les clients</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
                    {!profile.shopLogo && <button className="list-row" type="button" onClick={() => openSellerView('shop')}><FontAwesomeIcon className="list-row-icon" icon={faStore} /><span><strong>Ajouter le logo de la boutique</strong><small>Une vitrine complète inspire confiance</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
                  </div>
                </section>
                <section className="card">
                  <div className="card-head"><h2>Commandes récentes</h2><button className="text-link" type="button" onClick={() => openSellerView('orders')}>Tout voir<FontAwesomeIcon icon={faArrowRight} /></button></div>
                  {sellerOrders.length ? <div className="list-group">{sellerOrders.slice(0, 5).map(order => <button className="list-row" type="button" key={order.id} onClick={() => openSellerView('orders')}><span><strong>#{order.id.slice(-8).toUpperCase()} · {order.recipient_name || 'Client'}</strong><small>{new Date(order.created_at).toLocaleDateString('fr-FR')} · {money(order.total_fc)}</small></span><span className={`status-pill status-${order.status}`}>{ORDER_STATUS_LABELS[order.status] || order.status}</span></button>)}</div> : <p className="muted-text">Les commandes de votre boutique apparaîtront ici.</p>}
                </section>
              </div>
            </>}

            {sellerView === 'inventory' && <>
              <div className="seller-content-head"><div><p className="eyebrow">Catalogue</p><h1>Mes produits <span className="title-count">{sellerProducts.length}</span></h1></div><button className="button button-primary" type="button" onClick={() => openSellerView('products')}><FontAwesomeIcon icon={faPlus} /> Ajouter un produit</button></div>
              {catalogStatus === 'loading' ? <p className="muted-text" role="status">Chargement de l’inventaire…</p>
                : catalogStatus === 'error' ? <p className="inline-alert" role="alert">Impossible de charger l’inventaire. Vérifiez votre connexion et réessayez.</p>
                  : sellerProducts.length ? <div className="card inventory-list">{sellerProducts.map(item => <form className="inventory-row" key={item.id} onSubmit={event => saveSellerInventory(event, item)}>
                    <span className="inventory-thumb">{item.image ? <img src={productImageSource(item.image, 160)} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span>
                    <div className="inventory-info"><strong>{item.name}</strong><small>{Number(item.views || 0)} vue(s) · {item.stock != null && Number(item.stock) <= 0 ? <b className="danger-text">Épuisé</b> : item.stock != null && Number(item.stock) < 5 ? <b className="warning-text">Stock faible</b> : 'En stock'}</small></div>
                    <label className="inventory-field">Prix (FC)<input name="price" type="number" min="1" step="1" required defaultValue={item.price} /></label>
                    <label className="inventory-field">Stock<input name="stock" type="number" min="0" step="1" required defaultValue={item.stock ?? 0} /></label>
                    <div className="inventory-actions">
                      <button className="button button-primary button-sm" name="action" value="save" type="submit">Enregistrer</button>
                      <button className="button button-outline button-sm" type="button" onClick={() => { setSellerProductEditing(item); setSellerView('products'); }}><FontAwesomeIcon icon={faPen} /> Modifier</button>
                      <button className="button button-ghost button-sm" name="action" value="archive" type="submit">Archiver</button>
                      <button className="icon-button is-danger" name="action" value="delete" type="submit" aria-label={`Supprimer ${item.name}`} title="Supprimer"><FontAwesomeIcon icon={faTrash} /></button>
                    </div>
                  </form>)}</div>
                    : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBoxOpen} /></span><h3>Aucun produit publié</h3><p>Ajoutez votre premier produit pour l’afficher dans le catalogue.</p><button className="button button-primary" type="button" onClick={() => openSellerView('products')}>Ajouter un produit</button></div>}
            </>}

            {sellerView === 'products' && <>
              <div className="seller-content-head"><div><p className="eyebrow">Catalogue</p><h1>{sellerProductEditing ? 'Modifier le produit' : 'Ajouter un produit'}</h1></div></div>
              <form className="card seller-product-form" key={sellerProductEditing?.id || 'seller-product-new'} onSubmit={submitProduct}>
                <div className="form-grid">
                  <label className="form-span">Nom du produit<input name="name" required maxLength="120" defaultValue={sellerProductEditing?.name || ''} placeholder="Ex. Huile de palme 5 L" /></label>
                  <label>Catégorie<select name="cat" defaultValue={sellerProductEditing?.cat || CATEGORIES[0].id}>{CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label>
                  <label>Stock disponible<input name="stock" type="number" min="0" required defaultValue={sellerProductEditing?.stock ?? 1} /></label>
                  <label>Prix de vente (FC)<input name="price" type="number" min="1" required defaultValue={sellerProductEditing?.price || ''} placeholder="Ex. 25000" /></label>
                  <label>Prix avant promotion (FC)<input name="originalPrice" type="number" min="1" defaultValue={sellerProductEditing?.originalPrice || ''} placeholder="Facultatif" /></label>
                  <label>Fin de la promotion<input name="promotionEndsAt" type="datetime-local" defaultValue={sellerProductEditing?.promotionEndsAt ? new Date(sellerProductEditing.promotionEndsAt).toISOString().slice(0, 16) : ''} /></label>
                  <label className="form-span">Description<textarea name="description" rows="4" defaultValue={sellerProductEditing?.desc || ''} placeholder="Caractéristiques, état, taille, garantie…" /></label>
                  <label className="form-span file-field">Photos (2 maximum)<input name="images" type="file" accept="image/*" multiple /><small>{sellerProductEditing?.images?.length ? `${sellerProductEditing.images.length} photo(s) actuelle(s). Choisissez de nouveaux fichiers pour les remplacer.` : 'JPEG ou PNG, 8 Mo maximum par photo. La première sera la photo principale.'}</small></label>
                  <fieldset className="form-span fieldset">
                    <legend>Délai de livraison</legend>
                    <div className="checkbox-row">
                      <label className="checkbox"><input type="radio" name="delivery" value="same" defaultChecked={sellerProductEditing?.delivery?.sameDay !== false} /> Le jour même</label>
                      <label className="checkbox"><input type="radio" name="delivery" value="custom" defaultChecked={sellerProductEditing?.delivery?.sameDay === false} /> Délai estimé :</label>
                      <span className="inline-range"><input aria-label="Délai minimum en jours" name="min" type="number" min="1" defaultValue={sellerProductEditing?.delivery?.min || 2} /> à <input aria-label="Délai maximum en jours" name="max" type="number" min="1" defaultValue={sellerProductEditing?.delivery?.max || 3} /> jours</span>
                    </div>
                  </fieldset>
                </div>
                <div className="form-actions">
                  <button className="button button-outline" type="button" onClick={() => { setSellerProductEditing(null); setSellerView('inventory'); }}>Annuler</button>
                  <button className="button button-primary" type="submit" disabled={productSubmitting}>{productSubmitting ? 'Publication…' : sellerProductEditing ? 'Enregistrer les modifications' : 'Publier le produit'}</button>
                </div>
              </form>
            </>}

            {sellerView === 'orders' && OrderHistory({ sellerOnly: true })}

            {sellerView === 'stories' && <>
              <div className="seller-content-head"><div><p className="eyebrow">Marketing</p><h1>Stories</h1><p className="muted-text">Partagez vos nouveautés en photo ou vidéo. Elles restent visibles 24 heures.</p></div><button className="button button-primary" type="button" onClick={() => setStoryComposerOpen(true)}><FontAwesomeIcon icon={faPlus} /> Créer une story</button></div>
              {ownStoryGroup.length
                ? <button className="card list-row story-summary" type="button" onClick={() => openStoriesFor(ownStoryGroup[0])}><span className="inventory-thumb">{ownStoryGroup.at(-1).mediaType === 'video' ? <video src={ownStoryGroup.at(-1).image} muted playsInline /> : <img src={imageSource(ownStoryGroup.at(-1).image, 160)} alt="" />}</span><span><strong>{ownStoryGroup.length} story{ownStoryGroup.length > 1 ? 's' : ''} en ligne</strong><small>Voir les vues, j’aime et favoris</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
                : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faCamera} /></span><h3>Aucune story active</h3><p>Votre prochaine story apparaîtra en haut de la page d’accueil.</p></div>}
            </>}

            {sellerView === 'kyc' && <>
              <div className="seller-content-head"><div><p className="eyebrow">Confiance</p><h1>Certification de la boutique</h1></div></div>
              <section className="card certification-card">
                <div className={`certification-status is-${certification}`}><FontAwesomeIcon icon={certification === 'certified' ? faCircleCheck : faIdCard} /><div><strong>{certificationLabel}</strong><small>Les justificatifs sont transmis dans un espace privé et examinés par l’équipe SokoTN.</small></div></div>
                {certification !== 'certified' && <form className="stack" onSubmit={event => submitCertification(event, { supabase, profile, setNotice, setCertification, setProfile })}>
                  <label>Numéro d’enregistrement (RCCM, ID nat.)<input name="businessId" required defaultValue={profile.shopBusinessId || ''} placeholder="Numéro ou référence officielle" /></label>
                  <KycUploads />
                  <button className="button button-primary" type="submit" disabled={certification === 'review'}>{certification === 'review' ? 'Examen en cours' : certification === 'rejected' ? 'Renvoyer les justificatifs' : 'Envoyer le dossier'}</button>
                </form>}
              </section>
            </>}

            {sellerView === 'finance' && <SellerPayoutCenter supabase={supabase} requests={sellerPayoutRequests} onChange={setSellerPayoutRequests} onNotice={setNotice} />}
            {sellerView === 'coupons' && <SellerCouponManager supabase={supabase} shopId={profile.shopId} onNotice={setNotice} />}
            {sellerView === 'returns' && <ReturnCenter supabase={supabase} profile={profile} orders={sellerOrders} requests={accountReturns} onChange={setAccountReturns} onNotice={setNotice} />}
          </section>
        </div>}

        {accountView === 'orders' && OrderHistory()}
        {accountView === 'favorites' && SavedPage({ embedded: true })}
        {accountView === 'returns' && <ReturnCenter supabase={supabase} profile={profile} orders={isSeller ? sellerOrders : databaseOrders} requests={accountReturns} onChange={setAccountReturns} onNotice={setNotice} />}
        {accountView === 'addresses' && <AddressBook supabase={supabase} userId={profile.id} addresses={databaseAddresses} onChange={setDatabaseAddresses} onNotice={setNotice} />}
        {accountView === 'wallets' && <SavedMobileWallets supabase={supabase} userId={profile.id} wallets={savedMobileWallets} onChange={setSavedMobileWallets} onNotice={setNotice} />}
        {accountView === 'coupons' && <CouponWallet coupons={activeCoupons} />}
        {accountView === 'support' && <section className="card support-card">
          <span className="empty-state-icon"><FontAwesomeIcon icon={faHeadset} /></span>
          <h2>Besoin d’aide ?</h2>
          <p>Pour une question sur une commande, contactez d’abord la boutique concernée depuis la messagerie. Pour tout autre problème, l’équipe SokoTN vous accueille :</p>
          <address>Mabanga Nord, Osso 2, n° 226 — Rue Maman Gouverneur, Goma (RDC)</address>
          <div className="button-row"><button className="button button-primary" type="button" onClick={() => navigate('#/messages')}><FontAwesomeIcon icon={faCommentDots} /> Ouvrir la messagerie</button><button className="button button-outline" type="button" onClick={() => setAccountView('orders')}>Mes commandes</button></div>
        </section>}
      </div>;
    }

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
              <p className="auth-eyebrow">{passwordRecoveryMode ? 'SÉCURITÉ DU COMPTE' : accountMode === 'register' ? (accountType === 'vendeur' ? 'ESPACE PROFESSIONNEL' : 'VOTRE ESPACE SOKOTN') : 'VOTRE ESPACE SOKOTN'}</p>
              <h2 id="auth-title">{passwordRecoveryMode === 'request' ? 'Mot de passe oublié ?' : passwordRecoveryMode === 'update' ? 'Choisissez un nouveau mot de passe' : passwordRecoveryMode === 'sent' ? 'Consultez votre boîte mail' : accountMode === 'register' ? (accountType === 'vendeur' ? 'Ouvrez votre boutique' : 'Créez votre compte') : 'Heureux de vous revoir'}</h2>
              <p>{passwordRecoveryMode ? 'Nous vous accompagnons pour retrouver l’accès à votre compte SokoTN.' : accountMode === 'register' ? (accountType === 'vendeur' ? 'Présentez votre activité aux clients de votre région.' : 'Quelques informations et vous êtes prêt à découvrir le marché.') : 'Connectez-vous pour retrouver vos achats, favoris et messages.'}</p>
            </div>

            {!passwordRecoveryMode && <>
            <div className="auth-tabs" aria-label="Choisir une action">
              <button type="button" aria-pressed={accountMode === 'login'} className={accountMode === 'login' ? 'active' : ''} onClick={() => resetAuthForm({ mode: 'login' })}>Se connecter</button>
              <button type="button" aria-pressed={accountMode === 'register'} className={accountMode === 'register' ? 'active' : ''} onClick={() => resetAuthForm({ mode: 'register' })}>Créer un compte</button>
            </div>

            <form key={`${accountMode}-${accountType}-${authFormVersion}`} className="account-form auth-form" onSubmit={submitAccount}>
              {accountMode === 'register' && <label className="account-field-full">Nom complet<input name="name" autoComplete="name" required placeholder="Votre nom" /></label>}

              {accountMode === 'register' && accountType === 'vendeur' && <div className="auth-seller-fields account-field-full">
                <div className="auth-section-title"><span><FontAwesomeIcon icon={faStore} /></span><div><strong>Votre boutique</strong><small>Les autres informations se complètent plus tard.</small></div></div>
                <label>Nom de la boutique<input name="shopName" autoComplete="organization" required placeholder="Ex. Boutique du Centre" /></label>
                <label>Catégorie principale<select name="shopCategory" required defaultValue=""><option value="" disabled>Choisir une catégorie</option>{MENU_CATEGORIES.map(category => <option value={category.shopCategoryId} key={category.id}>{category.label}</option>)}</select></label>
              </div>}

              <label className="account-field-full"><span className="auth-field-label"><FontAwesomeIcon icon={faEnvelope} aria-hidden="true" />Adresse e-mail</span><input name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" /></label>
              {accountMode === 'register' && <label className="account-field-full">Numéro de téléphone<input name="phone" type="tel" autoComplete="tel" inputMode="tel" required placeholder="+243 812 345 678" aria-describedby="signup-phone-hint" /><small id="signup-phone-hint">Ex. +243 812 345 678 ou 0812 345 678.</small></label>}
              <PasswordField id="account-password" className="account-field-full" label="Mot de passe" name="password" autoComplete={accountMode === 'register' ? 'new-password' : 'current-password'} minLength={accountMode === 'register' ? 8 : undefined} required placeholder={accountMode === 'register' ? '8 caractères minimum' : 'Votre mot de passe'} />
              <button className="button button-primary auth-submit account-field-full" type="submit" disabled={accountSubmitting}>{accountSubmitting ? (accountMode === 'register' ? 'Création du compte…' : 'Connexion…') : accountMode === 'register' ? 'Créer mon compte' : 'Se connecter'}{!accountSubmitting && <FontAwesomeIcon icon={faArrowRight} />}</button>
            </form>

            {accountMode === 'login' && <button className="auth-vendor-link" type="button" onClick={() => resetAuthForm({ mode: 'login', recoveryMode: 'request' })}>Mot de passe oublié ?</button>}
            {!(accountMode === 'register' && accountType === 'vendeur') && <>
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
            </>}
            {accountMode === 'register' && accountType === 'client' && <aside className="auth-vendor-promo">
              <span className="auth-vendor-promo-icon" aria-hidden="true"><FontAwesomeIcon icon={faStore} /></span>
              <div className="auth-vendor-promo-copy">
                <p className="auth-vendor-promo-eyebrow">Vous êtes commerçant ?</p>
                <h3>Présentez votre boutique</h3>
                <p>Rejoignez SokoTN et faites découvrir vos produits aux clients de votre région.</p>
              </div>
              <button type="button" className="auth-vendor-promo-action" onClick={() => {
                resetAuthForm({ mode: 'register', type: 'vendeur' });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}>Créer un compte vendeur<FontAwesomeIcon icon={faArrowRight} /></button>
            </aside>}
            </>}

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
    return <div className="page-container content-page narrow-page">
      <div className="page-heading"><p className="eyebrow">Restez informé</p><h1>Notifications</h1></div>
      {!profile ? <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Connectez-vous pour voir vos notifications</h3><p>Suivez vos commandes et les nouveautés de vos boutiques.</p><button className="button button-primary" type="button" onClick={() => { resetAuthForm({ mode: 'login' }); navigate('#/compte'); }}>Se connecter</button></div>
        : databaseNotifications.length ? <div className="card list-group notification-list">{databaseNotifications.map(notification => <article className={`notification-row${notification.read_at ? '' : ' is-unread'}`} key={notification.id}>
          <span className="list-row-icon"><FontAwesomeIcon icon={faBell} /></span>
          <div><strong>{notification.title}</strong>{notification.body && <p>{notification.body}</p>}</div>
          <time dateTime={notification.created_at}>{new Date(notification.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</time>
        </article>)}</div>
          : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBell} /></span><h3>Aucune notification</h3><p>Les mises à jour de vos commandes apparaîtront ici.</p></div>}
    </div>;
  }

  function OrderHistory({ sellerOnly = false } = {}) {
    const visibleOrders = sellerOnly
      ? databaseOrders.filter(order => order.order_items?.some(item => itemBelongsToShop(item, profile?.shopId)))
      : databaseOrders;
    const orderSteps = [
      ['pending', 'Reçue'],
      ['confirmed', 'Confirmée'],
      ['preparing', 'Préparation'],
      ['shipped', 'Expédiée'],
      ['delivered', 'Livrée']
    ];
    const nextStatusLabels = {
      pending: ['confirmed', 'Confirmer la commande'],
      confirmed: ['preparing', 'Démarrer la préparation'],
      preparing: ['shipped', 'Marquer comme expédiée'],
      shipped: ['delivered', 'Confirmer la livraison']
    };
    const paymentLabel = order => order.payment_method === 'cash'
      ? order.payment_status === 'paid' ? 'Payé en espèces' : 'Paiement cash à la livraison'
      : order.payment_status === 'paid' ? 'Payé par Mobile Money' : 'Mobile Money en attente';

    return <section className="order-history">
      <div className="seller-content-head">
        <div>{sellerOnly && <p className="eyebrow">Ventes</p>}<h2>{sellerOnly ? 'Commandes de la boutique' : 'Historique des commandes'} <span className="title-count">{visibleOrders.length}</span></h2></div>
        <button className="button button-outline button-sm" type="button" disabled={ordersRefreshing} onClick={refreshOrders}><FontAwesomeIcon icon={faRotateLeft} /> {ordersRefreshing ? 'Mise à jour…' : 'Actualiser'}</button>
      </div>
      {visibleOrders.length ? visibleOrders.map(order => {
        const statusIndex = orderSteps.findIndex(([status]) => status === order.status);
        const nextStatus = nextStatusLabels[order.status];
        const items = order.order_items || [];
        const sellerOwnsEveryItem = profile?.type === 'vendeur' && items.length > 0 && items.every(item => itemBelongsToShop(item, profile.shopId));
        const shopIds = [...new Set(items.map(item => item.products?.shop_id || databaseProducts.find(product => product.id === item.product_id)?.shopId).filter(Boolean))]
          .filter(shopId => profile?.type !== 'vendeur' || shopId !== profile.shopId);
        return <article className="card order-card" key={order.id}>
          <header className="order-card-head">
            <div><strong>Commande #{order.id.slice(-8).toUpperCase()}</strong><small>{new Date(order.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</small></div>
            <span className={`status-pill status-${order.status}`}>{ORDER_STATUS_LABELS[order.status] || order.status}</span>
          </header>
          <ul className="order-items">{items.map(item => <li key={item.id || `${item.product_id}-${item.product_name}`}><span>{item.product_name} <small>× {item.quantity}</small></span><span>{money(Number(item.unit_price_fc || 0) * Number(item.quantity || 0))}</span></li>)}</ul>
          {order.status === 'cancelled'
            ? <p className="inline-alert">Cette commande a été annulée.</p>
            : <ol className="order-timeline" aria-label="Progression de la commande">{orderSteps.map(([status, label], index) => <li className={index < statusIndex ? 'is-done' : index === statusIndex ? 'is-current' : ''} key={status} aria-current={order.status === status ? 'step' : undefined}><span>{index < statusIndex ? <FontAwesomeIcon icon={faCheck} /> : index + 1}</span><small>{label}</small></li>)}</ol>}
          <dl className="order-meta">
            <div><dt>Livraison</dt><dd>{[order.recipient_name, order.neighborhood, order.street_address].filter(Boolean).join(' · ') || '—'}</dd></div>
            <div><dt>Paiement</dt><dd>{paymentLabel(order)}</dd></div>
            <div><dt>Total</dt><dd><strong>{money(order.total_fc)}</strong> <small>(dont livraison {money(order.shipping_fee_fc || 0)})</small></dd></div>
          </dl>
          {(shopIds.length > 0 || (profile?.type === 'vendeur' && nextStatus)) && <footer className="order-card-actions">
            {shopIds.map(shopId => <button className="button button-outline button-sm" type="button" key={shopId} onClick={() => openConversation(shopId)}><FontAwesomeIcon icon={faCommentDots} /> Contacter {databaseShops.find(shop => shop.id === shopId)?.name || 'la boutique'}</button>)}
            {profile?.type === 'vendeur' && sellerOwnsEveryItem && nextStatus && <button className="button button-primary button-sm" type="button" disabled={ordersRefreshing || orderUpdatingId === order.id} onClick={() => updateSellerOrderStatus(order.id, nextStatus[0])}>{orderUpdatingId === order.id ? 'Mise à jour…' : nextStatus[1]}</button>}
            {profile?.type === 'vendeur' && !sellerOwnsEveryItem && nextStatus && <small className="muted-text">Cette commande contient des articles d’autres boutiques : son statut ne peut pas être modifié ici.</small>}
          </footer>}
        </article>;
      }) : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faClipboardList} /></span><h3>Aucune commande</h3><p>{sellerOnly ? 'Les commandes de votre boutique apparaîtront ici.' : 'Vos commandes apparaîtront ici après votre premier achat.'}</p>{!sellerOnly && <button className="button button-primary" type="button" onClick={() => navigate('#/catalogue')}>Découvrir le catalogue</button>}</div>}
    </section>;
  }

  function SelectedProductDialog() {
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
          <div className="dialog-price"><strong>{priceLabel(selectedProduct.price)}</strong>{promotionIsActive && <del>{priceLabel(selectedProduct.originalPrice)}</del>}<small>{secondaryPrice(selectedProduct.price)}</small></div>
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
            {productReviews.length > 0 && <div className="review-list">{productReviews.map(review => <article className="review" key={review.id}><div><span className="stars" aria-label={`${review.rating} sur 5`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span><small>Achat vérifié · {new Date(review.created_at).toLocaleDateString('fr-FR')}</small></div>{review.comment && <p>{review.comment}</p>}</article>)}</div>}
            {supabase && profile?.type === 'client' && reviewEligibility && reviewStatus === 'ready' && <form className="review-form stack" onSubmit={submitProductReview}>
              <label>Votre note<select value={reviewRating} onChange={event => setReviewRating(Number(event.target.value))}><option value="5">★★★★★ Excellent</option><option value="4">★★★★ Très bien</option><option value="3">★★★ Correct</option><option value="2">★★ Décevant</option><option value="1">★ Mauvais</option></select></label>
              <label>Votre commentaire<textarea maxLength="1000" rows="3" value={reviewComment} onChange={event => setReviewComment(event.target.value)} placeholder="Partagez votre expérience…" /></label>
              <button className="button button-primary" type="submit" disabled={reviewSubmitting}>{reviewSubmitting ? 'Publication…' : 'Publier mon avis'}</button>
            </form>}
          </section>
        </div>
      </section>
    </div>;
  }

  function BuyerAssistant() {
    return <div className={`buyer-assistant${assistantOpen ? ' is-open' : ''}`}>
      {assistantOpen && <section className="assistant-panel" aria-label="Assistant d’achat">
        <header><span className="assistant-icon"><FontAwesomeIcon icon={faWandMagicSparkles} /></span><div><strong>Assistant SokoTN</strong><small>Trouvez le bon produit</small></div><button className="icon-button" type="button" aria-label="Fermer l’assistant" onClick={() => setAssistantOpen(false)}><FontAwesomeIcon icon={faXmark} /></button></header>
        <div className="assistant-body">
          <p className="assistant-bubble">{assistantReply}</p>
          {assistantResults.length > 0 && <div className="assistant-results">{assistantResults.map(product => <button key={product.id} type="button" onClick={() => openProduct(product)}><strong>{product.name}</strong><span>{priceLabel(product.price)} · {deliveryLabel(product)}</span></button>)}</div>}
        </div>
        <form className="inline-field" onSubmit={submitAssistant}><input aria-label="Votre recherche" value={assistantQuery} onChange={event => setAssistantQuery(event.target.value)} placeholder="Ex. téléphone sous 400 000 FC" /><button className="icon-button is-primary" type="submit" aria-label="Envoyer"><FontAwesomeIcon icon={faPaperPlane} /></button></form>
      </section>}
      <button className="assistant-launcher" type="button" aria-expanded={assistantOpen} aria-label={assistantOpen ? 'Fermer l’assistant' : 'Ouvrir l’assistant d’achat'} onClick={() => setAssistantOpen(open => !open)}><FontAwesomeIcon icon={assistantOpen ? faXmark : faRobot} /><span>Assistant</span></button>
    </div>;
  }

  function MainContent() {
    if (route.page === 'accueil' || !route.page) return HomePage();
    if (route.page === 'panier') return CartPage();
    if (route.page === 'compte') return AccountPage();
    if (route.page === 'boutiques') return LocalShopsPage();
    if (route.page === 'enregistres') return SavedPage();
    if (route.page === 'notifications') return NotificationsPage();
    if (route.page === 'messages') return MessagesPage();
    if (route.page === 'boutique') return StorefrontPage();
    if (['categorie', 'catalogue', 'recherche'].includes(route.page)) return ListingPage();
    return HomePage();
  }

  const isAuthenticationPage = route.page === 'compte' && !profile && !sessionLoading;
  const isNavItemActive = item => item.id === 'catalogue'
    ? ['catalogue', 'categorie', 'recherche', 'boutique', 'boutiques'].includes(route.page)
    : item.id === 'accueil'
      ? route.page === 'accueil'
      : route.page === item.id;
  const avatarImage = profile?.profilePhoto || profile?.shopLogo;
  const profileInitials = profile?.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('fr') || '';
  useEffect(() => { setProfileAvatarFailed(false); }, [avatarImage]);
  const desktopLinks = [
    { href: '#/', label: 'Accueil', active: route.page === 'accueil' },
    { href: '#/catalogue', label: 'Catalogue', active: ['catalogue', 'categorie', 'recherche'].includes(route.page) },
    { href: '#/boutiques', label: 'Boutiques', active: ['boutiques', 'boutique'].includes(route.page) },
    { href: '#/enregistres', label: 'Favoris', active: route.page === 'enregistres' },
    { href: '#/messages', label: 'Messages', active: route.page === 'messages', count: unreadMessageCount }
  ];
  const showSearch = !['compte', 'messages'].includes(route.page);

  return <>
    <a className="skip-link" href="#main-content">Aller au contenu</a>
    {!isAuthenticationPage && <header className="app-header">
      <div className={`header-main page-container${showSearch ? '' : ' no-search'}`}>
        <div className="header-brand">
          <button className="icon-button header-menu" type="button" aria-label="Ouvrir le menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><FontAwesomeIcon icon={faBars} /></button>
          <a className="brand" href="#/" aria-label="SokoTN, accueil"><img src={logo} alt="SokoTN" /></a>
        </div>
        {showSearch && <div className="header-search">{SearchBox()}</div>}
        <div className="header-actions">
          <label className="currency-switch" title={`Taux indicatif : 1 USD = ${USD_RATE.toLocaleString('fr-FR')} FC`}><span className="visually-hidden">Devise affichée</span><select value={displayCurrency} onChange={event => setDisplayCurrency(event.target.value)}><option value="FC">FC</option><option value="USD">USD</option></select></label>
          <button className="header-icon" type="button" aria-label={unreadNotificationCount ? `Notifications, ${unreadNotificationCount} non lue${unreadNotificationCount > 1 ? 's' : ''}` : 'Notifications'} onClick={() => navigate('#/notifications')}><FontAwesomeIcon icon={faBell} />{unreadNotificationCount > 0 && <b className="header-badge">{unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}</b>}</button>
          <a className="header-icon header-cart" href="#/panier" aria-label={`Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`}><FontAwesomeIcon icon={faShoppingCart} />{cartCount > 0 && <b className="header-badge">{cartCount > 99 ? '99+' : cartCount}</b>}</a>
          <button className="header-account" type="button" aria-label={profile ? `Mon compte, ${profile.name}` : 'Se connecter'} onClick={() => navigate('#/compte')}>
            <span className="avatar avatar-sm">{avatarImage && !profileAvatarFailed ? <img src={avatarImage} alt="" onError={() => setProfileAvatarFailed(true)} /> : profile ? profileInitials || <FontAwesomeIcon icon={faUser} /> : <FontAwesomeIcon icon={faUser} />}</span>
            <span className="header-account-label">{sessionLoading ? '…' : profile ? (profile.type === 'vendeur' ? 'Ma boutique' : profile.name?.split(/\s+/)[0] || 'Mon compte') : 'Connexion'}</span>
          </button>
        </div>
      </div>
      <nav className="header-nav" aria-label="Navigation principale">
        <div className="page-container header-nav-inner">
          <button className="header-nav-categories" type="button" onClick={() => setMenuOpen(true)}><FontAwesomeIcon icon={faBars} /> Toutes les catégories</button>
          {desktopLinks.map(link => <a key={link.href} className={link.active ? 'is-active' : ''} href={link.href}>{link.label}{link.count > 0 && <b className="count-pill">{link.count}</b>}</a>)}
          {profile?.type === 'vendeur'
            ? <button className="header-nav-cta" type="button" onClick={() => { setSellerView('overview'); setAccountView('seller'); navigate('#/compte'); }}><FontAwesomeIcon icon={faStore} /> Espace vendeur</button>
            : !profile && <button className="header-nav-cta" type="button" onClick={() => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); }}><FontAwesomeIcon icon={faStore} /> Vendre sur SokoTN</button>}
        </div>
      </nav>
    </header>}

    {!isAuthenticationPage && CategoryDrawer()}
    <main id="main-content" className={isAuthenticationPage ? 'auth-main' : 'app-main'}>{MainContent()}</main>
    {!isAuthenticationPage && <footer className="site-footer">
      <div className="page-container footer-grid">
        <div className="footer-brand"><img src={logo} alt="SokoTN" /><p>Le marché en ligne des boutiques de Goma. Achetez local, faites-vous livrer, payez à la réception.</p></div>
        <nav aria-label="Acheter"><strong>Acheter</strong><a href="#/catalogue">Catalogue</a><a href="#/boutiques">Boutiques</a><a href="#/enregistres">Favoris</a><a href="#/panier">Panier</a></nav>
        <nav aria-label="Vendre"><strong>Vendre</strong><a href="#/compte" onClick={() => { if (!profile) resetAuthForm({ mode: 'register', type: 'vendeur' }); }}>Ouvrir une boutique</a><a href="#/compte">Espace vendeur</a><a href="#/messages">Messagerie</a></nav>
        <address><strong>Nous trouver</strong><span>Mabanga Nord, Osso 2, n° 226</span><span>Rue Maman Gouverneur</span><span>Goma, RDC</span></address>
      </div>
      <div className="page-container footer-bottom"><span>© {new Date().getFullYear()} SokoTN. Tous droits réservés.</span><span>Projet pour TSK Company · Conception et réalisation : Aurcops</span></div>
    </footer>}
    {!isAuthenticationPage && <nav className="mobile-nav" aria-label="Navigation mobile">{navItems.map(item => <a key={item.id} className={isNavItemActive(item) ? 'is-active' : ''} href={item.href}><span className="mobile-nav-icon"><FontAwesomeIcon icon={item.icon} />{item.id === 'panier' && cartCount > 0 && <b className="header-badge">{cartCount}</b>}{item.id === 'messages' && unreadMessageCount > 0 && <b className="header-badge">{unreadMessageCount}</b>}</span><small>{item.label}</small></a>)}</nav>}
    {SelectedProductDialog()}
    {!isAuthenticationPage && !['compte', 'messages', 'boutique', 'panier'].includes(route.page) && BuyerAssistant()}
    {storyComposerOpen && profile?.type === 'vendeur' && <StoryComposer
      products={databaseProducts.filter(item => item.shopId === profile.shopId)}
      busy={storyPublishing}
      onClose={() => setStoryComposerOpen(false)}
      onPublish={async draft => {
        setStoryPublishing(true);
        try {
          const published = await publishStory(draft, { supabase, profile, databaseProducts, setNotice, setStories });
          if (published) setStoryComposerOpen(false);
          return published;
        } finally {
          setStoryPublishing(false);
        }
      }}
    />}
    {storyViewer && <StoryViewer
      key={storyViewer.id}
      story={storyViewer}
      queue={storyQueue}
      activeIndex={activeStoryIndex}
      paused={storyPaused}
      onMediaEnded={() => moveStory(1)}
      profile={profile}
      supabase={supabase}
      products={products}
      displayCurrency={displayCurrency}
      exchangeRate={USD_RATE}
      imageSource={imageSource}
      onClose={() => { setStoryViewer(null); setStoryPaused(false); }}
      onMove={moveStory}
      onPauseChange={setStoryPaused}
      onOpenProduct={item => { setStoryViewer(null); openProduct(item); }}
      onOpenStore={shopId => { setStoryViewer(null); openStore(shopId); }}
      onToggleProductSaved={toggleSaved}
      onReply={text => {
        const story = storyViewer;
        setStoryViewer(null);
        setStoryPaused(false);
        openConversation(story.shopId, story);
        setMessageDraft(text);
      }}
      onDelete={deleteStory}
      onNotice={setNotice}
      onTouchStart={event => { storyTouchStartX.current = event.changedTouches[0].clientX; }}
      onTouchEnd={event => {
        const startX = storyTouchStartX.current;
        storyTouchStartX.current = null;
        if (startX !== null && Math.abs(event.changedTouches[0].clientX - startX) > 55) moveStory(event.changedTouches[0].clientX < startX ? 1 : -1);
      }}
    />}
    {splashPhase !== 'hidden' && <div className={`startup-splash${splashPhase === 'closing' ? ' is-closing' : ''}`} role="status" aria-label="Ouverture de SokoTN"><img className="splash-logo" src={splashLogo} alt="SokoTN" /><span className="splash-progress" /></div>}
    {notice && <div className="toast" role="status" aria-live="polite">{notice}</div>}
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
