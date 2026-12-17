// Constantes et fonctions partagées (extraites de main.jsx).
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faMobileScreenButton,
  faBasketShopping,
  faCouch,
  faSprayCanSparkles,
  faHeartPulse,
  faScrewdriverWrench,
  faCarSide,
  faCircleUser,
  faCommentDots,
  faEye,
  faEyeSlash,
  faLock,
  faHouse,
  faMagnifyingGlass,
  faShirt,
  faShoppingCart
} from '@fortawesome/free-solid-svg-icons';
import { CONFIG } from '../../data.js';
import { supabase } from '../lib/supabase.js';

export const STORAGE = {
  cart: 'sokotn_cart',
  saved: 'sokotn_saved',
  profile: 'sokotn_profile',
  checkout: 'sokotn_checkout',
  certification: 'sokotn_certification',
  stories: 'sokotn_stories',
  conversations: 'sokotn_conversations',
  messageLabels: 'sokotn_message_labels',
  currency: 'sokotn_currency_mode',
  messageFilters: 'sokotn_custom_message_filters'
};

export const categoryImages = {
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

export const unsplash = (id, width = 900) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=82`;

export const imageSource = (source, width = 900) => /^(https?:\/\/|data:image\/)/i.test(source || '') ? source : unsplash(source, width);

export const isDatabaseId = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || '');

export function parseDeliveryZones(value) {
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

export function formatDeliveryZones(zones = []) {
  return zones.map(zone => `${zone.name} : ${zone.fee_fc}`).join('\n');
}

export const productImageSource = (image, width = 900) =>
  /^(data:|blob:|https?:\/\/)/i.test(image || '') ? image : unsplash(image || categoryImages.services, width);

export function getProductImages(product) {
  const images = Array.isArray(product.images)
    ? product.images.filter(image => typeof image === 'string' && image.length > 0).slice(0, 2)
    : [];
  return images.length ? images : [product.image || categoryImages[product.cat] || categoryImages.services];
}

export async function submitCertification(event, { supabase, profile, setNotice, setCertification, setProfile }) {
  event.preventDefault();
  if (!supabase || !profile?.id || !profile.shopId) {
    setNotice('Connectez-vous avec un compte vendeur pour demander la certification.');
    return;
  }
  const form = new FormData(event.currentTarget);
  const text = name => String(form.get(name) || '').trim();
  const businessId = text('businessId');
  try {
    const required = ['kycFront', 'kycSelfie', 'kycActivity'];
    const optional = ['kycBack', 'kycPermit', 'kycResidence'];
    const documents = [...required, ...optional].map(name => [name, form.get(name)]).filter(([, file]) => file instanceof File && file.size);
    const missing = required.filter(name => !documents.some(([id]) => id === name));
    if (missing.length) throw new Error('Ajoutez la photo de la pièce (recto), le selfie avec la pièce et une photo de votre activité.');
    if (documents.some(([, file]) => file.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'application/pdf'].includes(file.type))) throw new Error('Chaque document doit être une image JPEG/PNG ou un PDF de 10 Mo maximum.');
    if (!text('idNumber')) throw new Error('Indiquez le numéro de votre pièce d’identité.');
    const momoNumber = normalizeDrcPhone(text('momoNumber'));
    if (!momoNumber) throw new Error('Le numéro Mobile Money n’est pas un numéro congolais valide.');
    const referencePhone = text('referencePhone');
    if (referencePhone && !normalizeDrcPhone(referencePhone)) throw new Error('Le téléphone de la personne de référence n’est pas valide.');
    const documentPaths = [];
    for (const [label, file] of documents) {
      const path = `${profile.id}/${crypto.randomUUID()}/${label}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: uploadError } = await supabase.storage.from('seller-kyc-documents').upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      documentPaths.push(path);
    }
    const details = {
      commune: text('commune'), quartier: text('quartier'), avenue: text('avenue'), landmark: text('landmark'),
      momoOperator: text('momoOperator'), momoNumber, momoName: text('momoName'),
      referenceName: text('referenceName'), referencePhone: referencePhone ? normalizeDrcPhone(referencePhone) : '', referenceRelation: text('referenceRelation')
    };
    const { error } = await supabase.from('certification_requests').insert({
      shop_id: profile.shopId,
      business_id: businessId,
      id_type: text('idType'),
      id_number: text('idNumber'),
      details,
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

export async function publishStory(draft, { supabase, profile, databaseProducts, setNotice, setStories }) {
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
      .select('*, shops!stories_shop_id_fkey(id, name, logo_url)')
      .single();
    if (error) throw error;
    setStories(current => [{
      id: data.id,
      shopId: data.shop_id,
      shopName: data.shops?.name || profile.shopName || profile.name,
      ownerId: profile.id,
      profilePhoto: data.shops?.logo_url || profile.shopLogo || '',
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

export async function submitCheckout(event, {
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
    setNotice(COMING_SOON_MESSAGE);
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

export function readImageFile(file) {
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

export async function prepareProductImage(file) {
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

export const MENU_CATEGORIES = [
  { id: 'electronics', shopCategoryId: 'phones', label: 'Électronique & High-Tech', products: ['phones', 'computers', 'accessories'], subcategories: ['Tout voir', 'Téléphones', 'Ordinateurs', 'Écouteurs', 'Accessoires'] },
  { id: 'clothes', shopCategoryId: 'clothes', label: 'Mode & Vêtements', products: ['clothes'], subcategories: ['Tout voir', 'Mode femme', 'Mode homme', 'Chaussures', 'Bijoux', 'Ceintures', 'Montres'] },
  { id: 'food', shopCategoryId: 'food', label: 'Alimentation & Boissons', products: ['food'], subcategories: ['Tout voir', 'Huile de palme', 'Boulangerie', 'Fruits et légumes', 'Riz et céréales'] },
  { id: 'home', shopCategoryId: 'home', label: 'Maison & Électroménager', products: ['home'], subcategories: ['Tout voir', 'Ventilateurs', 'Cuisine', 'Réfrigérateurs', 'Maison'] },
  { id: 'beauty', shopCategoryId: 'beauty', label: 'Beauté & Soins', products: ['beauty'], subcategories: ['Tout voir', 'Soins du visage', 'Maquillage', 'Parfums', 'Coiffure'] },
  { id: 'health', shopCategoryId: 'health', label: 'Santé & Bien-être', products: ['health'], subcategories: ['Tout voir', 'Pharmacie', 'Hygiène', 'Bien-être', 'Équipements'] },
  { id: 'automobile', shopCategoryId: 'automobile', label: 'Auto & Moto', products: ['automobile'], subcategories: ['Tout voir', 'Voitures', 'Vélos', 'Motos', 'Camions', 'Pièces et accessoires', 'Pneus'] },
  { id: 'construction', shopCategoryId: 'construction', label: 'Matériaux & Bricolage', products: ['hardware', 'construction'], subcategories: ['Tout voir', 'Outils', 'Matériaux', 'Peinture', 'Quincaillerie'] }
];

export const CATEGORY_ICONS = {
  electronics: faMobileScreenButton,
  clothes: faShirt,
  food: faBasketShopping,
  home: faCouch,
  beauty: faSprayCanSparkles,
  health: faHeartPulse,
  automobile: faCarSide,
  construction: faScrewdriverWrench
};

export const ORDER_STATUS_LABELS = {
  pending: 'Reçue',
  confirmed: 'Confirmée',
  preparing: 'En préparation',
  shipped: 'Expédiée',
  delivered: 'Livrée',
  cancelled: 'Annulée'
};

export const SERVICE_CARDS = [
  { id: 'services', title: 'Services', subtitle: 'Trouvez un professionnel', image: categoryImages.services },
  { id: 'automobile', title: 'Automobile', subtitle: 'Véhicules et accessoires', image: categoryImages.automobile },
  { id: 'delivery', title: 'Livraison', subtitle: 'Faites-vous livrer', image: categoryImages.delivery },
  { id: 'taxi', title: 'Taxi', subtitle: 'Déplacez-vous facilement', image: categoryImages.taxi }
];

export const navItems = [
  { id: 'accueil', label: 'Accueil', href: '#/', icon: faHouse },
  { id: 'catalogue', label: 'Catalogue', href: '#/catalogue', icon: faMagnifyingGlass },
  { id: 'panier', label: 'Panier', href: '#/panier', icon: faShoppingCart },
  { id: 'messages', label: 'Messages', href: '#/messages', icon: faCommentDots },
  { id: 'compte', label: 'Compte', href: '#/compte', icon: faCircleUser }
];

export function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

// Message affiché pour toute fonction pas encore prête (toast de 5 secondes).
export const COMING_SOON_MESSAGE = 'Désolé, cette fonctionnalité n’est pas encore disponible. Notre équipe y travaille encore.';

export function money(value) {
  return `${new Intl.NumberFormat(CONFIG.locale).format(value)} ${CONFIG.currency}`;
}

export function normalizeSearchText(value) {
  return String(value || '').toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

export function normalizeDrcPhone(value) {
  const compact = String(value || '').trim().replace(/[\s().-]/g, '');
  if (!/^\+?\d+$/.test(compact)) return '';

  const digits = compact.replace(/^\+/, '');
  if (/^243\d{9}$/.test(digits)) return `+${digits}`;
  if (/^0\d{9}$/.test(digits)) return `+243${digits.slice(1)}`;
  if (/^\d{9}$/.test(digits)) return `+243${digits}`;
  return '';
}

export function PasswordField({ label, id, className = '', ...inputProps }) {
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

export async function fetchUserProfile(user) {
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
    discoverable: profile.discoverable !== false,
    blockedAt: profile.blocked_at || null,
    blockedReason: profile.blocked_reason || '',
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
    // null : la colonne n'existe pas encore (migration non appliquée).
    shopExchangeRate: shop && shop.exchange_rate != null ? Number(shop.exchange_rate) : null,
    shopStorefront: shop?.storefront && typeof shop.storefront === 'object' ? shop.storefront : {},
    hasStorefrontColumn: Boolean(shop && 'storefront' in shop),
    shopBusinessId: shop?.business_id || '',
    sellerStatus: shop?.certification_status || 'none',
    shopAI: {
      enabled: Boolean(shop?.ai_enabled),
      instructions: shop?.ai_instructions || '',
      policy: shop?.ai_privacy_policy || ''
    }
  };
}

export function openStreetMapEmbed(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  const span = 0.018;
  const bbox = `${lon - span},${lat - span},${lon + span},${lat + span}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat},${lon}`;
}

export function getRoute() {
  const hash = location.hash.replace(/^#/, '');
  const hashQuery = hash.startsWith('/')
    ? hash.slice(hash.indexOf('?') + 1)
    : hash;
  const callbackParams = new URLSearchParams(`${location.search.replace(/^\?/, '')}&${hashQuery}`);
  if (['access_token', 'refresh_token', 'error', 'error_description', 'code'].some(key => callbackParams.has(key))
    || callbackParams.get('type') === 'recovery') {
    return { page: 'compte', id: '', sub: '' };
  }
  const [page = '', id = '', sub = ''] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  const aliases = { favoris: 'enregistres', favorites: 'enregistres', saved: 'enregistres', cart: 'panier', account: 'compte' };
  return { page: aliases[page] || page || 'accueil', id: decodeURIComponent(id), sub: decodeURIComponent(sub) };
}

export function getAuthCallbackNotice() {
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
