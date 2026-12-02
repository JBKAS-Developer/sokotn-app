import { CATEGORIES, CONFIG, OPERATORS, PRODUCTS, QUARTIERS, SHOPS } from './data.js';
import { icon as faIcon } from '@fortawesome/fontawesome-svg-core';
import {
  faBolt,
  faBookmark,
  faCartShopping,
  faCheck,
  faChevronLeft,
  faClock,
  faComments,
  faLocationDot,
  faMagnifyingGlass,
  faMinus,
  faPaperPlane,
  faPlus,
  faTrash,
  faTruckFast,
  faWandMagicSparkles,
  faXmark
} from '@fortawesome/free-solid-svg-icons';

/* =====================================================================
   SokoTN — app.js  (logique de l'application, sans dépendance)
   ---------------------------------------------------------------------
   Sommaire :
    1. Utilitaires & icônes
    2. État & sauvegarde (localStorage)
    3. Routage (#/ , #/produit/ID , #/panier , #/vendeur)
    4. Vues : Accueil / Fiche produit / Panier-Livraison-Paiement / Vendeur
    5. Paiement Getapay (simulation) & GPS (simulation)
    6. Assistant IA
    7. Chatbot de la boutique
    8. Actions (clics), formulaires, démarrage
   Les données (produits, boutiques…) sont dans data.js.
   ===================================================================== */
(() => {
'use strict';

/* ---------------------------------------------------------------------
   1. UTILITAIRES & ICÔNES
   --------------------------------------------------------------------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const money = n => new Intl.NumberFormat(CONFIG.locale).format(Math.round(n)) + ' ' + CONFIG.currency;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ICONS = {
  search: faMagnifyingGlass,
  bolt: faBolt,
  clock: faClock,
  gps: faLocationDot,
  chat: faComments,
  sparkle: faWandMagicSparkles,
  x: faXmark,
  trash: faTrash,
  plus: faPlus,
  minus: faMinus,
  send: faPaperPlane,
  back: faChevronLeft,
  check: faCheck,
  truck: faTruckFast,
  cart: faCartShopping,
  bookmark: faBookmark
};
const ico = (name, size = 18) => faIcon(ICONS[name], {
  attributes: { class: 'ico', 'aria-hidden': 'true' },
  styles: { width: `${size}px`, height: `${size}px` }
}).html.join('');

const VERIFIED_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M12 1.8l2.6 1.9 3.2-.2 1.1 3 2.7 1.8-1 3.1 1 3.1-2.7 1.8-1.1 3-3.2-.2L12 22.2l-2.6-1.9-3.2.2-1.1-3-2.7-1.8 1-3.1-1-3.1 2.7-1.8 1.1-3 3.2.2z"/><path d="m8.2 12.2 2.6 2.6 5-5.2" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const verifiedBadge = (label = 'Boutique certifiée') =>
  `<span class="verified" tabindex="0" role="button" aria-label="${label}" data-action="toggle-badge">${VERIFIED_SVG}<span class="verified-tip" role="tooltip">${label}</span></span>`;

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/* ---------------------------------------------------------------------
   2. ÉTAT & SAUVEGARDE
   --------------------------------------------------------------------- */
const STORE_KEY = 'sokotn_v1';

const state = {
  products: [],
  cart: [],                 // [{ id, qty }]
  saved: [],
  user: null,
  myShop: null,             // boutique créée dans l'Espace Vendeur
  filters: { cat: 'all', q: '', sameDay: false, sort: 'default' },
  step: 'cart',             // 'cart' | 'delivery' | 'payment'
  delivery: { name: '', phone: '', quartier: '', address: '', landmark: '', gps: null, gpsStatus: 'idle' },
  pay: { stage: 'form', op: '', phone: '', progress: 0, error: '' },   // stage: form | waiting | success
  lastOrder: null,
  sellerTab: 'products',    // products | publish | cert
  ai: { open: false, messages: [] },
  chat: { open: false, shopId: null, productId: null, threads: {}, typing: false }
};
let payTimers = [];
let certTimer = null;
let lastRouteKey = '';

const getProduct = id => state.products.find(p => p.id === id);
const getShop = id => id === 'mine' ? state.myShop : SHOPS.find(s => s.id === id);
const shopOf = p => getShop(p.shopId) || { id: p.shopId, name: 'Boutique SokoTN', location: '' };
const isCertified = shop => !!shop && (shop.id === 'mine' ? shop.certStatus === 'certified' : shop.certified === true);
const catOf = id => CATEGORIES.find(c => c.id === id) || CATEGORIES[0];

function loadState() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { saved = {}; }
  const mine = Array.isArray(saved.userProducts) ? saved.userProducts : [];
  state.products = [...mine, ...PRODUCTS.map(p => ({ ...p }))];
  state.cart = Array.isArray(saved.cart) ? saved.cart.filter(i => getProduct(i.id)) : [];
  state.saved = Array.isArray(saved.saved) ? saved.saved.filter(id => getProduct(id)) : [];
  state.myShop = saved.myShop || null;
  try { state.user = JSON.parse(localStorage.getItem('sokotn_session') || 'null'); } catch { state.user = null; }
  if (saved.delivery) Object.assign(state.delivery, saved.delivery, { gpsStatus: saved.delivery.gps ? 'done' : 'idle' });
  if (!state.myShop) state.products = state.products.filter(p => p.shopId !== 'mine');
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      cart: state.cart,
      saved: state.saved,
      myShop: state.myShop,
      userProducts: state.products.filter(p => p.shopId === 'mine'),
      delivery: { ...state.delivery, gpsStatus: undefined }
    }));
    return true;
  } catch (e) {
    toast('Stockage du navigateur plein : essayez une photo plus légère.');
    return false;
  }
}

const UNSPLASH_PHOTOS = {
  food: ['photo-1542838132-92c53300491e', 'photo-1498837167922-ddd27525d352', 'photo-1547592180-85f173990554'],
  clothes: ['photo-1483985988355-763728e1935b', 'photo-1485230895905-ec40ba36b9bc', 'photo-1515886657613-9f3515b0c78f'],
  phones: ['photo-1511707171634-5f897ff02aa9', 'photo-1598327105666-5b89351aff97', 'photo-1592899677977-9c10ca588bbd'],
  computers: ['photo-1496181133206-80ce9b88a853', 'photo-1498050108023-c5249f4df085', 'photo-1517336714731-489689fd1ca8'],
  accessories: ['photo-1505740420928-5e560c06d30e', 'photo-1503602642458-232111445657', 'photo-1523275335684-37898b6baf30'],
  hardware: ['photo-1504148455328-c376907d081c', 'photo-1581147036324-c1c89c2c8b5c', 'photo-1530124566582-a618bc2615dc']
};
const unsplashImage = (category, index = 0, width = 960) => {
  const photos = UNSPLASH_PHOTOS[category] || UNSPLASH_PHOTOS.accessories;
  return `https://images.unsplash.com/${photos[index % photos.length]}?auto=format&fit=crop&w=${width}&q=82`;
};
const galleryOf = p => p.image
  ? [p.image]
  : (Array.isArray(p.images) && p.images.length ? p.images : [unsplashImage(p.cat, Number.parseInt(String(p.id).replace(/\D/g, ''), 10) || 0)]);

/* ---------- Livraison ---------- */
const delayText = p => {
  const { min, max } = p.delivery;
  if (!max || min === max) return `${min || max} jour${(min || max) > 1 ? 's' : ''}`;
  return `${min} à ${max} jours`;
};
const deliveryBadge = (p, big = false) => p.delivery.sameDay
  ? `<span class="badge badge-same ${big ? 'badge-lg' : ''}">${ico('bolt', 13)} Livré le jour même</span>`
  : `<span class="badge badge-delay ${big ? 'badge-lg' : ''}">${ico('clock', 13)} Délai : ${delayText(p)}</span>`;

/* ---------------------------------------------------------------------
   3. ROUTAGE
   --------------------------------------------------------------------- */
function parseRoute() {
  const [name = '', arg = ''] = (location.hash || '#/').replace(/^#\/?/, '').split('/');
  if (name === 'produit') return { name: 'product', arg };
  if (name === 'panier') return { name: 'cart', arg };
  if (name === 'vendeur') return { name: 'seller', arg };
  if (name === 'enregistres') return { name: 'saved', arg };
  if (name === 'notifications') return { name: 'notifications', arg };
  if (name === 'compte') return { name: 'account', arg };
  return { name: 'home', arg };
}
function go(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}

function render() {
  const r = parseRoute();
  const app = $('#app');
  let html = '';
  if (r.name === 'product') html = viewProduct(r.arg);
  else if (r.name === 'cart') html = viewCart();
  else if (r.name === 'seller') html = state.user?.role === 'seller' ? viewSeller() : viewSellerAccess();
  else if (r.name === 'saved') html = viewSaved();
  else if (r.name === 'notifications') html = viewNotifications();
  else if (r.name === 'account') html = viewAccount();
  else html = viewHome();
  app.innerHTML = html;
  if (r.name === 'home') renderGrid();
  const key = r.name + ':' + r.arg;
  if (key !== lastRouteKey) { window.scrollTo(0, 0); lastRouteKey = key; }
  updateCartCount();
}

function updateCartCount(bump = false) {
  const n = state.cart.reduce((s, i) => s + i.qty, 0);
  const el = $('#cart-count');
  el.textContent = n;
  el.style.display = n ? 'grid' : 'none';
  if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}

function viewSaved() {
  const products = state.saved.map(getProduct).filter(Boolean);
  return `<div class="container">
    <h1 class="page-title">Produits enregistrés</h1>
    <p class="muted">Retrouvez ici les articles que vous souhaitez garder de côté.</p>
    ${products.length ? `<div class="grid">${products.map(productCard).join('')}</div>` : `<div class="empty"><div class="empty-icon">${ico('check', 26)}</div><h3>Aucun produit enregistré</h3><p>Utilisez le bouton marque-page sur un produit pour le retrouver ici.</p><a class="btn btn-primary" href="#/">Explorer les produits</a></div>`}
  </div>`;
}

function viewNotifications() {
  return `<div class="container">
    <h1 class="page-title">Notifications</h1>
    <section class="panel notification-card">
      <div class="notification-icon">${ico('truck', 20)}</div>
      <div><h2>Suivez vos commandes ici</h2><p class="muted">Les mises à jour de livraison et les messages des boutiques apparaîtront dans cette section.</p></div>
    </section>
  </div>`;
}

function viewAccount() {
  if (state.user) {
    const roleLabel = state.user.role === 'seller' ? 'Vendeur' : 'Client';
    return `<div class="container account-page">
      <h1 class="page-title">Mon compte</h1>
      <section class="panel account-profile">
        <div class="account-avatar">${ico('check', 22)}</div>
        <div class="account-details"><span class="eyebrow">COMPTE ${roleLabel.toUpperCase()}</span><h2>${esc(state.user.name)}</h2><p class="muted">${esc(state.user.email)}</p><p class="muted">${esc(state.user.phone || '')}</p></div>
        <form data-form="logout"><button class="btn btn-outline" type="submit">Se déconnecter</button></form>
      </section>
      <p class="local-account-note">Votre compte de démonstration et ses données sont enregistrés sur cet appareil.</p>
      ${state.user.role === 'seller' ? '<a class="btn btn-primary" href="#/vendeur">Ouvrir mon espace vendeur</a>' : ''}
      ${state.user.role === 'client' ? '<button class="btn btn-outline" data-action="upgrade-seller">Activer mon espace vendeur</button>' : ''}
    </div>`;
  }

  const registeredEmail = (() => {
    try { return JSON.parse(localStorage.getItem('sokotn_accounts') || '[]')[0]?.email || ''; } catch { return ''; }
  })();
  return `<div class="container account-page">
    <div class="account-intro"><span class="eyebrow">BIENVENUE SUR SOKOTN</span><h1>Votre marché, à votre rythme.</h1><p class="muted">Créez un compte client pour acheter ou vendeur pour présenter votre boutique.</p></div>
    ${registeredEmail ? `<section class="panel account-login-panel"><h2>Vous avez déjà un compte sur cet appareil ?</h2><form data-form="account-login" class="form-stack">
      <div class="field"><label for="login-email">Adresse e-mail</label><input id="login-email" type="email" name="email" value="${esc(registeredEmail)}" autocomplete="email" required></div>
      <div class="field"><label for="login-password">Mot de passe</label><input id="login-password" type="password" name="password" autocomplete="current-password" required></div>
      <button class="btn btn-primary btn-block" type="submit">Se connecter</button>
    </form></section>` : ''}
    <section class="panel account-register-panel">
      <h2>Créer votre compte</h2>
      <form data-form="account-register" class="form-stack">
        <div class="field"><label for="account-name">Nom complet</label><input id="account-name" name="name" autocomplete="name" required minlength="2" placeholder="Ex. Amina Kalala"></div>
        <div class="row-2">
          <div class="field"><label for="account-email">Adresse e-mail</label><input id="account-email" type="email" name="email" autocomplete="email" required placeholder="vous@exemple.com"></div>
          <div class="field"><label for="account-phone">Téléphone</label><input id="account-phone" type="tel" name="phone" autocomplete="tel" required placeholder="+243 …"></div>
        </div>
        <div class="field"><label for="account-role">Je souhaite créer un compte</label><select class="select" id="account-role" name="role" required><option value="client">Client — acheter sur SokoTN</option><option value="seller">Vendeur — proposer mes produits</option></select></div>
        <div class="field"><label for="account-password">Mot de passe</label><input id="account-password" type="password" name="password" autocomplete="new-password" required minlength="8" placeholder="8 caractères minimum"></div>
        <p class="local-account-note">Version de démonstration : le compte est stocké sur cet appareil. Aucun mot de passe n’est enregistré en clair.</p>
        <button class="btn btn-primary btn-block" type="submit">Créer mon compte</button>
      </form>
    </section>
  </div>`;
}

function viewSellerAccess() {
  return `<div class="container">
    <div class="empty seller-access">
      <div class="empty-icon">${ico('cart', 26)}</div>
      <span class="eyebrow">ESPACE VENDEUR</span>
      <h1>Vendez sur SokoTN</h1>
      <p>Connectez-vous ou créez un compte vendeur pour publier des produits et gérer votre boutique.</p>
      <a class="btn btn-primary" href="#/compte">Se connecter ou créer un compte</a>
    </div>
  </div>`;
}

/* ---------------------------------------------------------------------
   4a. VUE : ACCUEIL & CATALOGUE
   --------------------------------------------------------------------- */
function viewHome() {
  const f = state.filters;
  const services = [
    { title: 'Services', category: 'health', image: 'photo-1521737711867-e3b97375f902', icon: 'check' },
    { title: 'Automobile', category: 'automotive', image: 'photo-1492144534655-ae79c964c9d7', icon: 'truck' },
    { title: 'Livraison', category: 'delivery', image: 'photo-1566576912321-d58ddd7a6088', icon: 'truck' },
    { title: 'Taxi', category: 'taxi', image: 'photo-1511919884226-fd3cad34687c', icon: 'gps' }
  ];
  const popular = state.products.slice(0, 4);
  const affordable = [...state.products].sort((a, b) => a.price - b.price).slice(0, 4);
  return `
  <section class="hero"><div class="container hero-layout">
    <div class="hero-copy">
      <span class="hero-kicker">${ico('check', 14)} LE MARCHÉ LOCAL, EN UN CLIC</span>
      <h1>Tout près de vous.<br><span>Tout ce qu’il vous faut.</span></h1>
      <p>Découvrez les produits et les boutiques de votre quartier, commandez en toute simplicité.</p>
      <div class="hero-points">
        <span>${ico('bolt', 15)} Livraison rapide</span>
        <span>${VERIFIED_SVG.replace('currentColor', '#fff').replace('stroke="#fff"', 'stroke="#1D4ED8"')} Boutiques vérifiées</span>
        <span>${ico('truck', 15)} Paiement mobile</span>
      </div>
    </div>
    <img class="hero-image" src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1100&q=85" alt="Produits frais sur un étal de marché" fetchpriority="high">
  </div></section>

  <div class="container">
    <div class="chips" role="tablist" aria-label="Catégories">
      <button class="chip ${f.cat === 'all' ? 'active' : ''}" data-action="set-cat" data-cat="all">Tout</button>
      ${CATEGORIES.map(c => `<button class="chip ${f.cat === c.id ? 'active' : ''}" data-action="set-cat" data-cat="${c.id}">${esc(c.short)}</button>`).join('')}
    </div>
    <section class="service-section" aria-labelledby="service-heading">
      <div class="section-heading"><div><span class="eyebrow">BIEN PLUS QU’UN MARCHÉ</span><h2 id="service-heading">Explorez nos services</h2></div></div>
      <div class="service-grid">${services.map(service => `<button class="service-card" type="button" data-action="service-filter" data-service="${service.category}">
        <img src="https://images.unsplash.com/${service.image}?auto=format&fit=crop&w=700&q=80" alt="" loading="lazy">
        <span class="service-shade"></span><span class="service-icon">${ico(service.icon, 18)}</span><span class="service-title">${service.title}</span>${ico('back', 16)}
      </button>`).join('')}</div>
    </section>
    <section class="product-section">
      <div class="section-heading"><div><span class="eyebrow">SÉLECTION SOKOTN</span><h2>Produits populaires</h2></div><button class="text-link" data-action="set-cat" data-cat="all">Tout explorer ${ico('back', 14)}</button></div>
      <div class="grid">${popular.map(productCard).join('')}</div>
    </section>
    <section class="product-section">
      <div class="section-heading"><div><span class="eyebrow">PETITS PRIX, BONS TROUVAILLES</span><h2>Les prix les plus doux</h2></div><button class="text-link" data-action="sort-cheapest">Voir tout ${ico('back', 14)}</button></div>
      <div class="grid">${affordable.map(productCard).join('')}</div>
    </section>
    <section class="product-section catalogue-section" id="catalogue">
      <div class="section-heading"><div><span class="eyebrow">LE CATALOGUE</span><h2>Explorez les produits</h2></div></div>
    <div class="toolbar">
      <button class="toggle" data-action="toggle-sameday" aria-pressed="${f.sameDay}">${ico('bolt', 15)} Livrable aujourd'hui</button>
      <select class="select" data-change="sort" aria-label="Trier">
        <option value="default" ${f.sort === 'default' ? 'selected' : ''}>Trier : pertinence</option>
        <option value="asc" ${f.sort === 'asc' ? 'selected' : ''}>Prix croissant</option>
        <option value="desc" ${f.sort === 'desc' ? 'selected' : ''}>Prix décroissant</option>
        <option value="fast" ${f.sort === 'fast' ? 'selected' : ''}>Livraison la plus rapide</option>
      </select>
      <span class="count" id="count"></span>
    </div>
    <div class="grid" id="grid"></div>
    </section>
  </div>`;
}

function filteredProducts() {
  const f = state.filters;
  const q = norm(f.q.trim());
  let list = state.products.filter(p => {
    if (f.cat !== 'all' && p.cat !== f.cat) return false;
    if (f.sameDay && !p.delivery.sameDay) return false;
    if (q) {
      const hay = norm([p.name, p.desc, catOf(p.cat).label, shopOf(p).name].join(' '));
      if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
    }
    return true;
  });
  if (f.sort === 'asc') list.sort((a, b) => a.price - b.price);
  else if (f.sort === 'desc') list.sort((a, b) => b.price - a.price);
  else if (f.sort === 'fast') list.sort((a, b) => (b.delivery.sameDay - a.delivery.sameDay) || ((a.delivery.min || 0) - (b.delivery.min || 0)));
  return list;
}

function renderGrid() {
  const grid = $('#grid'); if (!grid) return;
  const list = filteredProducts();
  $('#count').textContent = `${list.length} produit${list.length > 1 ? 's' : ''}`;
  grid.innerHTML = list.length ? list.map(productCard).join('') : `
    <div class="empty" style="grid-column:1/-1">
      <div class="empty-icon">${ico('search', 24)}</div><h3>Aucun produit trouvé</h3>
      <p>Essayez un autre mot-clé, retirez le filtre « Livrable aujourd'hui » ou changez de catégorie.</p>
      <button class="btn btn-outline" data-action="reset-filters">Réinitialiser les filtres</button>
    </div>`;
}

function productCard(p) {
  const shop = shopOf(p);
  const isSaved = state.saved.includes(p.id);
  return `
  <article class="card" data-action="open-product" data-id="${p.id}" tabindex="0" role="link" aria-label="${esc(p.name)}">
    <div class="card-img"><img src="${galleryOf(p)[0]}" alt="${esc(p.name)}" loading="lazy">${deliveryBadge(p)}<button class="save-product${isSaved ? ' is-saved' : ''}" data-action="toggle-saved" data-id="${p.id}" aria-label="${isSaved ? 'Retirer des produits enregistrés' : 'Enregistrer ce produit'}" aria-pressed="${isSaved}">${ico('bookmark', 15)}</button></div>
    <div class="card-body">
      <p class="card-shop">${esc(shop.name)} ${isCertified(shop) ? verifiedBadge() : ''}</p>
      <h3 class="card-title">${esc(p.name)}</h3>
      <div class="card-foot">
        <strong class="price">${money(p.price)}</strong>
        <button class="btn btn-sm btn-primary" data-action="add-cart" data-id="${p.id}" ${p.stock < 1 ? 'disabled' : ''} aria-label="Ajouter ${esc(p.name)} au panier">${ico('plus', 15)}<span>${p.stock < 1 ? 'Rupture' : 'Ajouter'}</span></button>
      </div>
    </div>
  </article>`;
}

/* ---------------------------------------------------------------------
   4b. VUE : FICHE PRODUIT
   --------------------------------------------------------------------- */
function viewProduct(id) {
  const p = getProduct(id);
  if (!p) return `<div class="container"><div class="empty" style="margin-top:24px"><h3>Produit introuvable</h3><a class="btn btn-primary" href="#/">Retour au catalogue</a></div></div>`;
  const shop = shopOf(p), imgs = galleryOf(p), cat = catOf(p.cat);
  const stockCls = p.stock < 1 ? 'stock-out' : p.stock <= 5 ? 'stock-low' : 'stock-ok';
  const stockTxt = p.stock < 1 ? 'Rupture de stock' : p.stock <= 5 ? `Plus que ${p.stock} en stock` : `${p.stock} en stock`;
  const similar = state.products.filter(x => x.cat === p.cat && x.id !== p.id).slice(0, 4);

  return `
  <div class="container">
    <a class="back" href="#/">${ico('back', 18)} Retour au catalogue</a>
    <div class="product-layout">
      <div class="gallery">
        <div class="gallery-main"><img id="gal-main" src="${imgs[0]}" alt="${esc(p.name)}"></div>
        ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((s, i) => `<button class="thumb ${i === 0 ? 'active' : ''}" data-action="thumb" data-i="${i}" aria-label="Photo ${i + 1}"><img src="${s}" alt=""></button>`).join('')}</div>` : ''}
      </div>

      <div class="product-info">
        <div>
          <span class="badge badge-soft">${esc(cat.label)}</span>
          <h1>${esc(p.name)}</h1>
          <div class="price big">${money(p.price)}</div>
        </div>

        <div class="panel shop-box">
          <div class="shop-avatar">${esc(shop.name.charAt(0).toUpperCase())}</div>
          <div style="flex:1;min-width:0">
            <div class="shop-name">${esc(shop.name)} ${isCertified(shop) ? verifiedBadge() : ''}</div>
            <div class="muted small">${esc(shop.location || '')}${isCertified(shop) ? ' · Boutique certifiée' : ' · Boutique non certifiée'}</div>
          </div>
          <button class="btn btn-sm btn-outline" data-action="open-chat" data-id="${p.id}">${ico('chat', 15)} Discuter</button>
        </div>

        <div class="panel">
          <h3>Livraison</h3>
          <div style="margin-bottom:8px">${deliveryBadge(p, true)}</div>
          <p class="muted small" style="margin:0">${p.delivery.sameDay
            ? `Pour toute commande passée avant ${CONFIG.sameDayCutoff}, vous êtes livré aujourd'hui à votre adresse.`
            : `Livraison estimée sous ${delayText(p)} après la commande.`}</p>
          <p style="margin:10px 0 0">Stock disponible : <span class="${stockCls}">${stockTxt}</span></p>
        </div>

        <div class="panel">
          <h3>Description</h3>
          <p style="margin:0 0 ${p.specs ? '10px' : '0'}">${esc(p.desc)}</p>
          ${p.specs ? `<ul class="specs">${p.specs.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
        </div>

        <div class="action-row">
          <div class="qty" aria-label="Quantité">
            <button data-action="pqty" data-d="-1" aria-label="Moins">${ico('minus', 16)}</button>
            <input id="pqty" type="number" min="1" max="${Math.max(p.stock, 1)}" value="1" aria-label="Quantité">
            <button data-action="pqty" data-d="1" aria-label="Plus">${ico('plus', 16)}</button>
          </div>
          <button class="btn btn-primary" data-action="add-cart" data-id="${p.id}" data-from="product" ${p.stock < 1 ? 'disabled' : ''}>${ico('cart', 18)} Ajouter au panier</button>
          <button class="btn btn-outline" data-action="open-chat" data-id="${p.id}">${ico('chat', 18)} Discuter avec la boutique</button>
        </div>
      </div>
    </div>

    ${similar.length ? `<h2 class="section-title">Dans la même catégorie</h2><div class="grid">${similar.map(productCard).join('')}</div>` : ''}
  </div>`;
}

/* ---------------------------------------------------------------------
   4c. VUE : PANIER → LIVRAISON → PAIEMENT
   --------------------------------------------------------------------- */
function addToCart(id, qty = 1) {
  const p = getProduct(id); if (!p || p.stock < 1) return;
  if (state.pay.stage === 'success') { state.pay.stage = 'form'; state.step = 'cart'; }
  const line = state.cart.find(i => i.id === id);
  const current = line ? line.qty : 0;
  const next = Math.min(current + qty, p.stock);
  if (next === current) { toast('Stock maximum atteint pour ce produit.'); return; }
  if (line) line.qty = next; else state.cart.push({ id, qty: next });
  save(); updateCartCount(true);
  toast(`« ${p.name} » ajouté au panier`);
}

function cartLines() { return state.cart.map(i => ({ p: getProduct(i.id), qty: i.qty })).filter(l => l.p); }

function cartTotals() {
  const lines = cartLines();
  const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const perShop = {};
  lines.forEach(l => { perShop[l.p.shopId] = perShop[l.p.shopId] || { standard: false }; if (!l.p.delivery.sameDay) perShop[l.p.shopId].standard = true; });
  const fee = Object.values(perShop).reduce((s, x) => s + (x.standard ? CONFIG.deliveryFees.standard : CONFIG.deliveryFees.sameDay), 0);
  return { lines, subtotal, fee, total: subtotal + fee, allSameDay: lines.every(l => l.p.delivery.sameDay) };
}

function viewCart() {
  if (state.pay.stage === 'success') return viewSuccess();
  const t = cartTotals();
  if (!t.lines.length) {
    return `<div class="container"><div class="empty" style="margin-top:24px"><div class="empty-icon">${ico('cart', 26)}</div><h3>Votre panier est vide</h3><p>Ajoutez des produits pour passer commande.</p><a class="btn btn-primary" href="#/">Voir le catalogue</a></div></div>`;
  }
  const steps = ['cart', 'delivery', 'payment'], idx = steps.indexOf(state.step);
  const stepper = `<div class="stepper">${['1. Panier', '2. Livraison', '3. Paiement'].map((l, i) => `<div class="step ${i === idx ? 'active' : i < idx ? 'done' : ''}">${l}</div>`).join('')}</div>`;

  let main = '';
  if (state.pay.stage === 'waiting') main = payWaiting();
  else if (state.step === 'cart') main = stepCart(t);
  else if (state.step === 'delivery') main = stepDelivery();
  else main = stepPayment(t);

  return `
  <div class="container">
    <h1 class="page-title">Mon panier</h1>
    ${stepper}
    <div class="checkout">
      <div>${main}</div>
      <aside class="panel summary">
        <h3>Récapitulatif</h3>
        <div class="summary-row"><span>Sous-total</span><span>${money(t.subtotal)}</span></div>
        <div class="summary-row"><span>Livraison</span><span>${money(t.fee)}</span></div>
        <div class="summary-row total"><span>Total</span><span>${money(t.total)}</span></div>
        <p class="muted small" style="margin:8px 0 0">${t.allSameDay ? `${ico('bolt', 13)} Tout votre panier est livrable aujourd'hui.` : 'Certains articles ont un délai de livraison plus long.'}</p>
      </aside>
    </div>
  </div>`;
}

function stepCart(t) {
  return `
  <div class="panel">
    ${t.lines.map(({ p, qty }) => {
      const shop = shopOf(p);
      return `
      <div class="cart-line">
        <img src="${galleryOf(p)[0]}" alt="">
        <div class="meta">
          <a class="name" href="#/produit/${p.id}">${esc(p.name)}</a>
          <span class="muted small">${esc(shop.name)} ${isCertified(shop) ? verifiedBadge() : ''}</span>
          ${deliveryBadge(p)}
        </div>
        <strong class="price">${money(p.price * qty)}</strong>
        <div class="line-actions">
          <div class="qty">
            <button data-action="cart-qty" data-id="${p.id}" data-d="-1" aria-label="Diminuer">${ico('minus', 15)}</button>
            <span>${qty}</span>
            <button data-action="cart-qty" data-id="${p.id}" data-d="1" aria-label="Augmenter">${ico('plus', 15)}</button>
          </div>
          <button class="btn btn-sm btn-danger" data-action="cart-remove" data-id="${p.id}">${ico('trash', 15)} Supprimer</button>
        </div>
      </div>`;
    }).join('')}
  </div>
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
    <a class="btn btn-outline" href="#/">Continuer mes achats</a>
    <button class="btn btn-primary" style="flex:1" data-action="goto-step" data-step="delivery">Continuer vers la livraison</button>
  </div>`;
}

function stepDelivery() {
  const d = state.delivery;
  const gpsHtml = d.gpsStatus === 'loading'
    ? `<div class="gps-result">Recherche de votre position…</div>`
    : d.gps ? `<div class="gps-result">${ico('check', 14)} Position récupérée : ${esc(d.gps.label)} (${d.gps.lat}, ${d.gps.lng})${d.gps.simulated ? ' — simulation' : ''}</div>` : '';
  return `
  <form class="panel form" data-form="delivery">
    <h3>Livraison à domicile</h3>
    <div class="row-2">
      <div class="field"><label for="d-name">Nom complet</label><input id="d-name" type="text" required data-bind="delivery.name" value="${esc(d.name)}" placeholder="Ex. Jean Mutombo"></div>
      <div class="field"><label for="d-phone">Téléphone de contact</label><input id="d-phone" type="tel" required data-bind="delivery.phone" value="${esc(d.phone)}" placeholder="Ex. 97 123 45 67"></div>
    </div>

    <div class="gps-box">
      <button type="button" class="btn btn-outline" data-action="use-gps" ${d.gpsStatus === 'loading' ? 'disabled' : ''}>${ico('gps', 18)} Utiliser ma position actuelle (GPS)</button>
      ${gpsHtml}
    </div>

    <div class="field">
      <label for="d-quartier">Quartier</label>
      <input id="d-quartier" type="text" required list="quartiers" data-bind="delivery.quartier" value="${esc(d.quartier)}" placeholder="Ex. Golf Météo">
      <datalist id="quartiers">${QUARTIERS.map(q => `<option value="${esc(q.name)}">`).join('')}</datalist>
    </div>
    <div class="field">
      <label for="d-address">Adresse (avenue, numéro)</label>
      <input id="d-address" type="text" data-bind="delivery.address" value="${esc(d.address)}" placeholder="Ex. Avenue Lumumba n° 24">
    </div>
    <div class="field">
      <label for="d-landmark">Point de repère</label>
      <input id="d-landmark" type="text" required data-bind="delivery.landmark" value="${esc(d.landmark)}" placeholder="Ex. En face de la pharmacie, portail vert">
      <span class="hint">Aide le livreur à vous trouver plus vite.</span>
    </div>

    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn btn-ghost" data-action="goto-step" data-step="cart">${ico('back', 16)} Retour</button>
      <button type="submit" class="btn btn-primary" style="flex:1">Continuer vers le paiement</button>
    </div>
  </form>`;
}

function stepPayment(t) {
  const d = state.delivery, p = state.pay;
  if (!p.phone && d.phone) p.phone = d.phone;
  return `
  <div class="panel form">
    <div>
      <h3>Paiement Mobile Money via Getapay</h3>
      <p class="muted small" style="margin:0">Choisissez votre opérateur, saisissez votre numéro puis validez sur votre téléphone.</p>
    </div>

    <div class="field">
      <span class="label">Opérateur</span>
      <div class="operators" role="radiogroup" aria-label="Opérateur Mobile Money">
        ${OPERATORS.map(o => `<div class="operator"><input type="radio" name="op" id="op-${o.id}" value="${o.id}" data-bind="pay.op" ${p.op === o.id ? 'checked' : ''}><label for="op-${o.id}">${esc(o.name)}<small>${esc(o.hint)}</small></label></div>`).join('')}
      </div>
    </div>

    <div class="field">
      <label for="pay-phone">Numéro Mobile Money</label>
      <div class="phone-input"><span class="prefix">${CONFIG.countryCode}</span><input id="pay-phone" type="tel" inputmode="tel" data-bind="pay.phone" value="${esc(p.phone)}" placeholder="97 123 45 67"></div>
      ${p.error ? `<p class="error" role="alert">${esc(p.error)}</p>` : ''}
    </div>

    <div class="panel" style="background:var(--green-50)">
      <div class="summary-row"><span>Livraison à</span><span style="text-align:right">${esc(d.quartier)}${d.address ? ', ' + esc(d.address) : ''}</span></div>
      <div class="summary-row total"><span>Montant à payer</span><span>${money(t.total)}</span></div>
    </div>

    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn btn-ghost" data-action="goto-step" data-step="delivery">${ico('back', 16)} Retour</button>
      <button class="btn btn-primary" style="flex:1" data-action="pay">Payer ${money(t.total)} avec Getapay</button>
    </div>
  </div>`;
}

function payWaiting() {
  const p = state.pay, op = OPERATORS.find(o => o.id === p.op);
  const steps = ['Connexion sécurisée à Getapay', `Demande envoyée à ${op ? op.name : 'votre opérateur'}`, 'En attente de validation sur téléphone'];
  return `
  <div class="panel pay-status" role="status">
    <div class="spinner"></div>
    <h3>En attente de validation sur téléphone</h3>
    <p class="muted">Composez votre code PIN sur le téléphone ${CONFIG.countryCode} ${esc(normPhone(p.phone) || '')} pour confirmer le paiement.</p>
    <ul class="pay-steps">
      ${steps.map((s, i) => `<li class="${i < p.progress ? 'done' : i === p.progress ? 'current' : ''}"><span class="dot">${i < p.progress ? '✓' : ''}</span>${esc(s)}</li>`).join('')}
    </ul>
    <button class="btn btn-ghost" style="margin-top:20px" data-action="cancel-pay">Annuler le paiement</button>
  </div>`;
}

function viewSuccess() {
  const o = state.lastOrder;
  if (!o) { state.pay.stage = 'form'; return viewCart(); }
  const op = OPERATORS.find(x => x.id === o.op);
  return `
  <div class="container">
    <div class="panel pay-status" style="margin-top:24px">
      <div class="success-mark">${ico('check', 36)}</div>
      <h1>Paiement réussi !</h1>
      <p class="muted">Merci ${esc(o.delivery.name || '')}. Votre commande <strong>${esc(o.ref)}</strong> est confirmée.</p>
      <div style="max-width:420px;margin:16px auto 0;text-align:left">
        <div class="summary-row"><span>Montant payé</span><strong>${money(o.total)}</strong></div>
        <div class="summary-row"><span>Via</span><span>${esc(op ? op.name : '')} · Getapay</span></div>
        <div class="summary-row"><span>Livraison</span><span>${esc(o.delivery.quartier)}${o.delivery.landmark ? ' (' + esc(o.delivery.landmark) + ')' : ''}</span></div>
        <div class="summary-row"><span>Délai estimé</span><strong>${esc(o.eta)}</strong></div>
      </div>
      <a class="btn btn-primary" style="margin-top:20px" href="#/" data-action="finish-order">Retour à l'accueil</a>
    </div>
  </div>`;
}

/* ---------------------------------------------------------------------
   5. PAIEMENT GETAPAY (SIMULATION) & GPS (SIMULATION)
   --------------------------------------------------------------------- */
function normPhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('243')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d.length === 9 ? d : null;
}
function clearPayTimers() { payTimers.forEach(clearTimeout); payTimers = []; }
function refreshIfCart() { if (parseRoute().name === 'cart') render(); }

function startPayment() {
  const p = state.pay;
  p.error = !p.op ? 'Choisissez un opérateur Mobile Money.' : !normPhone(p.phone) ? 'Numéro invalide : saisissez 9 chiffres (ex. 97 123 45 67).' : '';
  if (p.error) { render(); return; }
  clearPayTimers();
  p.stage = 'waiting'; p.progress = 0; render();
  // ===== Simulation Getapay : ici, brancher l'API réelle plus tard =====
  payTimers.push(setTimeout(() => { p.progress = 1; refreshIfCart(); }, 1500));
  payTimers.push(setTimeout(() => { p.progress = 2; refreshIfCart(); }, 3300));
  payTimers.push(setTimeout(completePayment, 6800));
}

function completePayment() {
  const t = cartTotals(), p = state.pay;
  const maxDays = Math.max(0, ...t.lines.map(l => l.p.delivery.sameDay ? 0 : (l.p.delivery.max || l.p.delivery.min || 0)));
  state.lastOrder = {
    ref: 'STN-' + Date.now().toString(36).toUpperCase().slice(-6),
    total: t.total, op: p.op, phone: p.phone,
    delivery: { ...state.delivery },
    eta: t.allSameDay ? `Aujourd'hui (commande avant ${CONFIG.sameDayCutoff})` : `Jusqu'à ${maxDays} jour${maxDays > 1 ? 's' : ''}`
  };
  // Le stock des produits est décrémenté
  t.lines.forEach(l => { l.p.stock = Math.max(0, l.p.stock - l.qty); });
  state.cart = [];
  p.stage = 'success'; p.progress = 0;
  clearPayTimers(); save();
  refreshIfCart(); updateCartCount();
}

function useGPS() {
  const d = state.delivery;
  d.gpsStatus = 'loading'; render();
  const nearest = (lat, lng) => QUARTIERS.reduce((b, q) => (Math.hypot(q.lat - lat, q.lng - lng) < Math.hypot(b.lat - lat, b.lng - lng) ? q : b), QUARTIERS[0]);
  const done = (lat, lng, simulated) => {
    const q = nearest(lat, lng);
    d.gps = { lat: +lat.toFixed(5), lng: +lng.toFixed(5), label: 'Près de ' + q.name, simulated };
    d.quartier = q.name;
    if (!d.address) d.address = 'Position détectée (à préciser)';
    d.gpsStatus = 'done'; save(); refreshIfCart();
    toast('Position récupérée : ' + q.name);
  };
  const simulate = async () => {
    await sleep(1600);
    const q = QUARTIERS[Math.floor(Math.random() * QUARTIERS.length)];
    done(q.lat + (Math.random() - .5) * .004, q.lng + (Math.random() - .5) * .004, true);
  };
  if (CONFIG.useRealGPS && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      pos => done(pos.coords.latitude, pos.coords.longitude, false),
      () => simulate(), { timeout: 8000 });
  } else simulate();
}

/* ---------------------------------------------------------------------
   4d. VUE : ESPACE VENDEUR (compte, publication, certification)
   --------------------------------------------------------------------- */
function viewSeller() {
  const s = state.myShop;
  if (!s) return `
  <div class="container" style="max-width:640px">
    <h1 class="page-title">Espace Vendeur</h1>
    <p class="muted">Créez votre boutique gratuitement et vendez à des milliers d'acheteurs près de chez vous.</p>
    <form class="panel form" data-form="shop-register">
      <h3>Créer mon compte boutique</h3>
      <div class="field"><label for="s-name">Nom de la boutique</label><input id="s-name" name="name" type="text" required maxlength="60" placeholder="Ex. Boutique Chez Mado"></div>
      <div class="field"><label for="s-phone">Téléphone</label><input id="s-phone" name="phone" type="tel" required placeholder="Ex. +243 99 123 4567"></div>
      <div class="field"><label for="s-cat">Catégorie principale</label><select id="s-cat" name="category" required>${CATEGORIES.map(c => `<option value="${c.id}">${esc(c.label)}</option>`).join('')}</select></div>
      <div class="field"><label for="s-loc">Localisation</label><input id="s-loc" name="location" type="text" required list="quartiers-s" placeholder="Ex. Golf Météo, Lubumbashi"><datalist id="quartiers-s">${QUARTIERS.map(q => `<option value="${esc(q.name)}, Lubumbashi">`).join('')}</datalist></div>
      <button class="btn btn-primary" type="submit">Créer ma boutique</button>
    </form>
  </div>`;

  const tabs = [['products', 'Mes produits'], ['publish', 'Publier un produit'], ['cert', 'Certification']];
  let body = '';
  if (state.sellerTab === 'publish') body = sellerPublish();
  else if (state.sellerTab === 'cert') body = sellerCert();
  else body = sellerProducts();

  return `
  <div class="container" style="max-width:820px">
    <h1 class="page-title">Espace Vendeur</h1>
    <div class="panel seller-head">
      <div class="shop-avatar">${esc(s.name.charAt(0).toUpperCase())}</div>
      <div style="flex:1;min-width:0">
        <div class="shop-name">${esc(s.name)} ${isCertified(s) ? verifiedBadge() : ''}</div>
        <div class="muted small">${esc(s.location)} · ${esc(s.phone)}</div>
      </div>
      ${certBadgeStatus(s)}
    </div>
    <div class="tabs" role="tablist">${tabs.map(([id, l]) => `<button class="tab ${state.sellerTab === id ? 'active' : ''}" data-action="seller-tab" data-tab="${id}">${l}</button>`).join('')}</div>
    ${body}
    <p style="margin-top:24px"><button class="btn btn-sm btn-ghost" data-action="reset-shop">Réinitialiser ma boutique (démo)</button></p>
  </div>`;
}

function certBadgeStatus(s) {
  const st = s.certStatus || 'none';
  if (st === 'certified') return `<span class="badge badge-soft badge-lg">Certifiée</span>`;
  if (st === 'review') return `<span class="badge badge-delay badge-lg">En cours d'examen</span>`;
  return `<span class="badge badge-gray badge-lg">Non certifiée</span>`;
}

function sellerProducts() {
  const mine = state.products.filter(p => p.shopId === 'mine');
  if (!mine.length) return `<div class="empty"><div class="empty-icon">${ico('check', 26)}</div><h3>Aucun produit publié</h3><p>Publiez votre premier produit : il apparaîtra tout de suite dans le catalogue.</p><button class="btn btn-primary" data-action="seller-tab" data-tab="publish">Publier un produit</button></div>`;
  return `<div class="panel">${mine.map(p => `
    <div class="my-product">
      <img src="${galleryOf(p)[0]}" alt="">
      <div style="min-width:0"><strong>${esc(p.name)}</strong><div class="muted small">${money(p.price)} · stock ${p.stock} · ${p.delivery.sameDay ? 'Livré le jour même' : 'Délai : ' + delayText(p)}</div></div>
      <div style="display:flex;gap:6px"><a class="btn btn-sm btn-outline" href="#/produit/${p.id}">Voir</a><button class="icon-btn" data-action="delete-product" data-id="${p.id}" aria-label="Supprimer">${ico('trash', 16)}</button></div>
    </div>`).join('')}</div>`;
}

function sellerPublish() {
  return `
  <form class="panel form" data-form="publish">
    <h3>Publier un nouveau produit</h3>
    <div class="field"><label for="n-name">Nom du produit</label><input id="n-name" name="name" type="text" required maxlength="80" placeholder="Ex. Haricots blancs (2 kg)"></div>
    <div class="row-2">
      <div class="field"><label for="n-cat">Catégorie</label><select id="n-cat" name="cat" required>${CATEGORIES.map(c => `<option value="${c.id}" ${state.myShop.category === c.id ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></div>
      <div class="field"><label for="n-price">Prix (${CONFIG.currency})</label><input id="n-price" name="price" type="number" min="1" step="1" required placeholder="Ex. 15000"></div>
    </div>
    <div class="field"><label for="n-stock">Quantité en stock</label><input id="n-stock" name="stock" type="number" min="1" step="1" required value="10"></div>
    <div class="field"><label for="n-desc">Description détaillée</label><textarea id="n-desc" name="desc" required minlength="10" placeholder="Décrivez le produit : qualité, taille, marque, état…"></textarea></div>
    <div class="field">
      <label for="n-photo">Photo du produit</label>
      <div class="dropzone"><input id="n-photo" name="photo" type="file" accept="image/*" data-change="photo-preview"><img id="photo-preview" class="preview" alt="" hidden style="margin-top:10px"></div>
      <span class="hint">Facultatif. Sans photo, une image par défaut est utilisée.</span>
    </div>
    <div class="field">
      <span class="label">Délai de livraison</span>
      <div class="radio-cards">
        <div class="radio-card"><input type="radio" name="delivery" id="dl-same" value="same" checked data-change="delivery-mode"><label for="dl-same">${ico('bolt', 15)} Livraison le jour même<small>Badge vert « Livré le jour même »</small></label></div>
        <div class="radio-card"><input type="radio" name="delivery" id="dl-custom" value="custom" data-change="delivery-mode"><label for="dl-custom">${ico('clock', 15)} Délai personnalisé en jours<small>Ex. « Délai : 2 à 3 jours »</small></label></div>
      </div>
    </div>
    <div class="row-2" id="custom-days" hidden>
      <div class="field"><label for="n-min">De (jours)</label><input id="n-min" name="min" type="number" min="1" max="60" value="2"></div>
      <div class="field"><label for="n-max">À (jours)</label><input id="n-max" name="max" type="number" min="1" max="60" value="3"></div>
    </div>
    <button class="btn btn-primary" type="submit">Publier dans le catalogue</button>
  </form>`;
}

function sellerCert() {
  const s = state.myShop, st = s.certStatus || 'none';
  let head = '', form = '';
  if (st === 'certified') {
    head = `<div class="cert-card certified"><span style="color:var(--badge-blue)">${VERIFIED_SVG.replace('width="17" height="17"', 'width="44" height="44"')}</span><div><h3 style="margin:0">Boutique certifiée</h3><p class="muted" style="margin:0">Le badge bleu s'affiche à côté du nom de votre boutique sur toutes vos fiches produits.</p></div></div>`;
  } else if (st === 'review') {
    head = `<div class="cert-card review"><div style="flex:1"><h3 style="margin:0">En cours d'examen</h3><p style="margin:4px 0 0">Nous vérifions vos justificatifs (type : ${esc(s.certDocs?.type || '')}). Délai habituel : 24 à 48 h. <em>(Démo : validation automatique dans quelques secondes.)</em></p><div class="progress"><i></i></div></div></div>`;
  } else {
    head = `<div class="cert-card"><span class="badge badge-gray badge-lg">Non certifiée</span><div><h3 style="margin:0">Obtenez le badge bleu</h3><p class="muted" style="margin:0">Les boutiques certifiées inspirent confiance et vendent davantage.</p></div></div>`;
    form = `
    <form class="panel form" data-form="cert" style="margin-top:14px">
      <h3>Soumettre mes justificatifs</h3>
      <div class="field"><label for="c-type">Type de justificatif</label><select id="c-type" name="type" required><option>Carte d'électeur</option><option>Passeport</option><option>Numéro d'identification (ID NAT / RCCM)</option><option>Carte professionnelle</option></select></div>
      <div class="field"><label for="c-num">Numéro du document</label><input id="c-num" name="number" type="text" required placeholder="Ex. 1234-5678-90"></div>
      <div class="field"><label for="c-file">Photo ou scan du document</label><div class="dropzone"><input id="c-file" name="file" type="file" accept="image/*,application/pdf" required></div></div>
      <label class="check"><input type="checkbox" name="ok" required> Je confirme que les informations fournies sont exactes.</label>
      <button class="btn btn-primary" type="submit">Demander la certification</button>
    </form>`;
  }
  return head + form + `
  <div class="panel" style="margin-top:14px"><h3>Comment ça marche ?</h3><ol class="steps-list"><li>Vous envoyez un justificatif d'identité ou d'activité.</li><li>L'équipe SokoTN vérifie vos informations.</li><li>Vous recevez le badge bleu <span style="color:var(--badge-blue);vertical-align:middle">${VERIFIED_SVG}</span> sur toute votre boutique.</li></ol></div>`;
}

function scheduleCertification() {
  clearTimeout(certTimer);
  if (!state.myShop || state.myShop.certStatus !== 'review') return;
  certTimer = setTimeout(() => {
    if (state.myShop && state.myShop.certStatus === 'review') {
      state.myShop.certStatus = 'certified'; save();
      toast('Félicitations ! Votre boutique est certifiée.');
      render();
    }
  }, CONFIG.certificationDemoDelayMs);
}

function compressImage(file, max = 800) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', .72));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ---------------------------------------------------------------------
   6. ASSISTANT IA (règles simples, 100 % dans le navigateur)
   --------------------------------------------------------------------- */
const AI_CHIPS = ['Budget maximum 50 000 FC', 'Livrable aujourd\'hui', 'Comparer deux téléphones', 'Un ordinateur pas cher', 'Outils pour bricoler'];

function aiWelcome() {
  return { role: 'bot', text: 'Bonjour ! Je suis l\'assistant SokoTN. Dites-moi ce que vous cherchez et votre budget, je compare des articles ou je ne garde que ce qui est livrable aujourd\'hui.', chips: true };
}

function parseBudget(t) {
  const s = t.replace(/(\d)[\s.,](?=\d{3}(\D|$))/g, '$1');
  let best = null;
  for (const m of s.matchAll(/(\d+)\s*(k\b|mille)?/gi)) {
    let v = parseInt(m[1], 10); if (m[2]) v *= 1000;
    if (v >= 500 && (best === null || v > best)) best = v;
  }
  return best;
}

const STOP = new Set(['avec', 'pour', 'dans', 'quel', 'quelle', 'quels', 'veux', 'cherche', 'voudrais', 'comparer', 'compare', 'entre', 'mon', 'une', 'des', 'les', 'pas', 'cher', 'budget', 'maximum', 'max', 'moins', 'aujourd', 'livrable', 'hui', 'bonjour', 'salut', 'quelque', 'chose']);
function textScore(p, tokens) {
  const hay = norm(p.name + ' ' + catOf(p.cat).keywords.join(' '));
  return tokens.reduce((s, w) => s + (hay.includes(w) ? 1 : 0), 0);
}

function aiAnswer(raw) {
  const t = norm(raw);
  const tokens = t.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
  if (/^(bonjour|salut|hello|mambo|habari|bonsoir)\b/.test(t) && t.length < 20) return { text: 'Bonjour ! Que cherchez-vous aujourd\'hui ? Donnez-moi un produit, un budget, ou demandez-moi de comparer deux articles.' };
  if (/\bmerci\b/.test(t)) return { text: 'Avec plaisir ! N\'hésitez pas si vous voulez comparer d\'autres articles.' };

  const budget = parseBudget(t);
  const sameDay = /aujourd|jour meme|maintenant|tout de suite|urgent|rapide|vite|livrable/.test(t);
  const kw = (k) => k.length <= 3 ? new RegExp('\\b' + k + '\\b').test(t) : t.includes(k);
  const cat = CATEGORIES.find(c => c.keywords.some(kw));
  const wantsCompare = /compar|\bvs\b|difference|lequel|entre .* et /.test(t);
  const cheap = /pas cher|economique|petit prix|moins cher/.test(t);

  /* ----- Comparaison de deux articles ----- */
  if (wantsCompare) {
    let pool = state.products.filter(p => !cat || p.cat === cat.id);
    let named = pool.map(p => ({ p, s: textScore(p, tokens) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    let pair = [];
    const brandHits = state.products.map(p => ({ p, s: tokens.filter(w => norm(p.name).includes(w)).length })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    if (brandHits.length >= 2 && tokens.length) pair = [brandHits[0].p, brandHits[1].p];
    else if (cat) {
      const list = pool.filter(p => (!budget || p.price <= budget) && (!sameDay || p.delivery.sameDay)).sort((a, b) => a.price - b.price);
      pair = list.length >= 2 ? [list[0], list[Math.min(list.length - 1, 1)]] : [];
      if (list.length >= 3 && !cheap) pair = [list[0], list[Math.floor(list.length / 2)]];
    }
    if (pair.length === 2) return { text: `Voici la comparaison entre ${pair[0].name} et ${pair[1].name} :`, compare: pair };
    return { text: 'Quels deux articles voulez-vous comparer ? Par exemple « Comparer Samsung A15 et Tecno Spark 20 ».', chips: ['Comparer Samsung A15 et Tecno Spark 20', 'Comparer Marteau et Perceuse'] };
  }

  /* ----- Recherche selon budget / catégorie / livraison ----- */
  const wordHits = tokens.length ? state.products.some(p => textScore(p, tokens) > 0 || norm(p.name).split(/\W+/).some(w => tokens.includes(w))) : false;
  if (!budget && !sameDay && !cat && !wordHits) {
    return { text: 'Je peux vous aider à : \n• trouver un produit selon votre budget,\n• comparer deux articles,\n• afficher seulement ce qui est livrable aujourd\'hui.\nEssayez par exemple « Un téléphone à moins de 400 000 FC ».', chips: true };
  }
  let list = state.products.filter(p => {
    if (cat && p.cat !== cat.id) return false;
    if (budget && p.price > budget) return false;
    if (sameDay && !p.delivery.sameDay) return false;
    if (!cat && tokens.length && wordHits && textScore(p, tokens) === 0 && !tokens.some(w => norm(p.name).includes(w))) return false;
    return true;
  });
  list.sort((a, b) => (b.delivery.sameDay - a.delivery.sameDay) || (cheap || !budget ? a.price - b.price : b.price - a.price));

  const crit = [cat ? `catégorie « ${cat.short} »` : null, budget ? `budget ≤ ${money(budget)}` : null, sameDay ? 'livrable aujourd\'hui' : null].filter(Boolean).join(', ');
  const actions = sameDay ? [{ label: 'Appliquer « Livrable aujourd\'hui » au catalogue', action: 'ai-apply-sameday' }] : [];
  if (!list.length) {
    const alt = state.products.filter(p => !cat || p.cat === cat.id).sort((a, b) => a.price - b.price)[0];
    return { text: `Je ne trouve rien pour ${crit || 'cette recherche'}.${alt ? ` Le moins cher disponible est « ${alt.name} » à ${money(alt.price)}.` : ''} Essayez d'augmenter le budget ou de retirer un critère.`, products: alt ? [alt] : [] };
  }
  const shown = list.slice(0, 4);
  return { text: `J'ai trouvé ${list.length} produit${list.length > 1 ? 's' : ''}${crit ? ' (' + crit + ')' : ''}. Voici ${shown.length > 1 ? 'mes ' + shown.length + ' meilleures pistes' : 'ma meilleure piste'} :`, products: shown, actions };
}

function miniCard(p) {
  const shop = shopOf(p);
  return `<a class="mini" href="#/produit/${p.id}" data-action="close-sheets">
    <img src="${galleryOf(p)[0]}" alt="">
    <span class="info"><strong>${esc(p.name)}</strong><span class="price">${money(p.price)}</span><span class="small muted">${esc(shop.name)} ${isCertified(shop) ? verifiedBadge() : ''}</span>${deliveryBadge(p)}</span>
  </a>`;
}

function compareTable(pair) {
  const [a, b] = pair, cheaper = a.price <= b.price ? 0 : 1;
  const rows = [
    ['Prix', money(a.price), money(b.price), cheaper],
    ['Livraison', a.delivery.sameDay ? 'Jour même' : delayText(a), b.delivery.sameDay ? 'Jour même' : delayText(b), a.delivery.sameDay === b.delivery.sameDay ? -1 : (a.delivery.sameDay ? 0 : 1)],
    ['Stock', a.stock, b.stock, -1],
    ['Boutique', esc(shopOf(a).name) + (isCertified(shopOf(a)) ? ' ✔' : ''), esc(shopOf(b).name) + (isCertified(shopOf(b)) ? ' ✔' : ''), -1],
    ['Détails', (a.specs || []).map(esc).join('<br>') || '—', (b.specs || []).map(esc).join('<br>') || '—', -1]
  ];
  return `<div class="compare-wrap"><table class="compare"><thead><tr><th></th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr></thead><tbody>
    ${rows.map(r => `<tr><th>${r[0]}</th><td class="${r[3] === 0 ? 'win' : ''}">${r[1]}</td><td class="${r[3] === 1 ? 'win' : ''}">${r[2]}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="small" style="margin:8px 0 0">En bref : <strong>${esc(pair[cheaper].name)}</strong> est le moins cher${a.delivery.sameDay !== b.delivery.sameDay ? `, et <strong>${esc((a.delivery.sameDay ? a : b).name)}</strong> arrive le plus vite` : ''}.</p>
  <div class="msg-actions"><a class="btn btn-sm btn-outline" href="#/produit/${a.id}" data-action="close-sheets">Voir ${esc(a.name.split(' ').slice(0, 2).join(' '))}</a><a class="btn btn-sm btn-outline" href="#/produit/${b.id}" data-action="close-sheets">Voir ${esc(b.name.split(' ').slice(0, 2).join(' '))}</a></div>`;
}

function renderAI() {
  const panel = $('#ai-panel');
  if (!state.ai.messages.length) state.ai.messages.push(aiWelcome());
  const msgs = state.ai.messages.map(m => {
    if (m.role === 'user') return `<div class="msg user">${esc(m.text)}</div>`;
    return `<div class="msg bot ${m.compare ? 'wide' : ''}">${esc(m.text).replace(/\n/g, '<br>')}
      ${m.compare ? compareTable(m.compare) : ''}
      ${(m.products || []).map(miniCard).join('')}
      ${(m.actions || []).length ? `<div class="msg-actions">${m.actions.map(a => `<button class="btn btn-sm btn-primary" data-action="${a.action}">${esc(a.label)}</button>`).join('')}</div>` : ''}
    </div>`;
  }).join('');
  const last = state.ai.messages[state.ai.messages.length - 1];
  const chips = Array.isArray(last.chips) ? last.chips : (last.chips === true || state.ai.messages.length === 1 ? AI_CHIPS : AI_CHIPS.slice(0, 4));
  panel.innerHTML = `
    <div class="sheet-head">
      <span class="avatar">${ico('sparkle', 20)}</span>
      <div class="title"><strong>Assistant SokoTN</strong><small>Je vous aide à bien choisir</small></div>
      <button class="icon-btn" data-action="toggle-ai" aria-label="Fermer">${ico('x', 18)}</button>
    </div>
    <div class="messages" id="ai-messages">${msgs}${state.ai.typing ? '<div class="msg bot"><span class="typing"><i></i><i></i><i></i></span></div>' : ''}</div>
    <div class="quick">${chips.map(c => `<button data-action="ai-chip" data-text="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <form class="composer" data-form="ai"><input name="text" type="text" autocomplete="off" placeholder="Ex. Téléphone à moins de 400 000 FC" aria-label="Votre message"><button type="submit" aria-label="Envoyer">${ico('send', 18)}</button></form>`;
  const box = $('#ai-messages'); box.scrollTop = box.scrollHeight;
}

async function aiSend(text) {
  text = text.trim(); if (!text || state.ai.typing) return;
  state.ai.messages.push({ role: 'user', text });
  state.ai.typing = true; renderAI();
  await sleep(650);
  const ans = aiAnswer(text);
  state.ai.typing = false;
  state.ai.messages.push({ role: 'bot', ...ans });
  renderAI();
  const inp = $('#ai-panel input[name=text]'); if (inp && window.innerWidth > 900) inp.focus();
}

function toggleAI(force) {
  state.ai.open = typeof force === 'boolean' ? force : !state.ai.open;
  if (state.ai.open) closeChat();
  $('#ai-panel').hidden = !state.ai.open;
  $('#ai-fab').setAttribute('aria-expanded', state.ai.open);
  if (state.ai.open) renderAI();
}

/* ---------------------------------------------------------------------
   7. CHATBOT DE LA BOUTIQUE ("Assistant automatique de la boutique")
   --------------------------------------------------------------------- */
const chatKey = () => state.chat.shopId + ':' + state.chat.productId;

function openChat(productId) {
  const p = getProduct(productId); if (!p) return;
  toggleAI(false);
  state.chat.open = true; state.chat.shopId = p.shopId; state.chat.productId = productId; state.chat.typing = false;
  const k = chatKey();
  if (!state.chat.threads[k]) {
    const shop = shopOf(p);
    state.chat.threads[k] = [{ role: 'bot', text: `Bonjour ! Je suis l'assistant automatique de ${shop.name}. Je peux répondre à vos questions sur « ${p.name} » : disponibilité, livraison, prix… Le vendeur est prévenu si je ne sais pas répondre.` }];
  }
  $('#chat-modal').hidden = false;
  renderChat();
}
function closeChat() { state.chat.open = false; const m = $('#chat-modal'); if (m) m.hidden = true; }

const CHAT_QUICK = ['Est-ce disponible aujourd\'hui ?', 'Quels sont les frais de livraison ?', 'Le prix est-il négociable ?', 'Y a-t-il une garantie ?', 'Quels sont vos horaires ?', 'Comment payer ?'];

function renderChat() {
  const p = getProduct(state.chat.productId); if (!p) return;
  const shop = shopOf(p), msgs = state.chat.threads[chatKey()] || [];
  $('#chat-modal').innerHTML = `
    <div class="sheet-head">
      <span class="avatar">${esc(shop.name.charAt(0).toUpperCase())}</span>
      <div class="title"><strong>${esc(shop.name)} ${isCertified(shop) ? verifiedBadge() : ''}</strong><small>${esc(shop.location || '')}</small></div>
      <button class="icon-btn" data-action="close-chat" aria-label="Fermer">${ico('x', 18)}</button>
    </div>
    <div class="bot-label">${ico('sparkle', 14)} Assistant automatique de la boutique</div>
    <div class="chat-product"><img src="${galleryOf(p)[0]}" alt=""><div><strong>${esc(p.name)}</strong><div class="price">${money(p.price)}</div></div></div>
    <div class="messages" id="chat-messages">
      ${msgs.map(m => `<div class="msg ${m.role}">${esc(m.text)}</div>`).join('')}
      ${state.chat.typing ? '<div class="msg bot"><span class="typing"><i></i><i></i><i></i></span></div>' : ''}
    </div>
    <div class="quick">${CHAT_QUICK.map(q => `<button data-action="chat-quick" data-text="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <form class="composer" data-form="chat"><input name="text" type="text" autocomplete="off" placeholder="Écrivez votre message…" aria-label="Votre message"><button type="submit" aria-label="Envoyer">${ico('send', 18)}</button></form>`;
  const box = $('#chat-messages'); box.scrollTop = box.scrollHeight;
}

async function chatSend(text) {
  text = text.trim(); if (!text || state.chat.typing) return;
  const k = chatKey(), p = getProduct(state.chat.productId);
  state.chat.threads[k].push({ role: 'user', text });
  state.chat.typing = true; renderChat();
  await sleep(750);
  if (!state.chat.open) { state.chat.typing = false; return; }
  state.chat.typing = false;
  state.chat.threads[k].push({ role: 'bot', text: chatReply(shopOf(p), p, text) });
  renderChat();
  const inp = $('#chat-modal input[name=text]'); if (inp && window.innerWidth > 900) inp.focus();
}

function chatReply(shop, p, raw) {
  const t = norm(raw), fees = CONFIG.deliveryFees;
  const eta = p.delivery.sameDay ? `livré le jour même pour toute commande avant ${CONFIG.sameDayCutoff}` : `livré sous ${delayText(p)}`;
  if (/\b(bonjour|salut|hello|bonsoir|mambo)\b/.test(t)) return `Bonjour ! Comment puis-je vous aider au sujet de « ${p.name} » ?`;
  if (/merci/.test(t)) return 'Avec plaisir ! N\'hésitez pas à ajouter l\'article au panier quand vous êtes prêt(e).';
  if (/vendeur|humain|parler|appeler|contact|numero/.test(t)) return `Je transmets votre demande à ${shop.name}. Le vendeur vous répondra dès que possible${shop.phone ? ' ou vous pouvez l\'appeler au ' + shop.phone : ''}.`;
  if (/dispo|aujourd|stock|reste|encore|jour meme|en vente/.test(t)) {
    if (p.stock < 1) return `Désolé, « ${p.name} » est actuellement en rupture de stock.`;
    return p.delivery.sameDay
      ? `Oui ! Il reste ${p.stock} exemplaire${p.stock > 1 ? 's' : ''} de « ${p.name} ». Il est ${eta}.`
      : `Oui, ${p.stock} exemplaire${p.stock > 1 ? 's sont' : ' est'} en stock, mais cet article n'est pas livré le jour même : il est ${eta}.`;
  }
  if (/livraison|livrer|frais|delai|expedi|combien de temps|quand/.test(t)) {
    return `Cet article est ${eta}. Les frais de livraison sont de ${money(p.delivery.sameDay ? fees.sameDay : fees.standard)} par boutique à ${shop.location ? shop.location.split(',').pop().trim() : 'en ville'}. Vous pouvez renseigner votre adresse ou votre position GPS au moment de commander.`;
  }
  if (/negoci|prix|reduc|rabais|remise|promo|dernier|baisser|cher/.test(t)) return `Le prix affiché est de ${money(p.price)}. ${shop.negotiation || 'Le prix est fixe.'}`;
  if (/garantie|retour|echange|rembours|defaut|abime/.test(t)) return shop.warranty || 'Contactez le vendeur pour les conditions de garantie.';
  if (/paiement|payer|getapay|mobile money|airtel|orange|mpesa|m-pesa|africell|cash|espece/.test(t)) return 'Le paiement se fait par Mobile Money via Getapay (Airtel Money, Orange Money, M-Pesa, Africell Money) au moment de la commande, de façon sécurisée.';
  if (/horaire|ouvert|ferme|heure/.test(t)) return `${shop.name} est ouvert : ${shop.hours || 'du lundi au samedi'}.`;
  if (/adresse|localisation|ou etes|ou se trouve|retrait|passer/.test(t)) return `Nous sommes situés à ${shop.location || 'Lubumbashi'}. La livraison à domicile est disponible depuis l'application.`;
  if (/couleur|taille|pointure|modele|marque|memoire|caract|detail|photo/.test(t)) return `${p.desc}${p.specs ? ' Caractéristiques : ' + p.specs.join(' ; ') + '.' : ''} Pour un choix précis (taille, couleur, modèle), je transmets votre message au vendeur.`;
  return 'Je n\'ai pas bien compris, mais je peux vous renseigner sur la disponibilité, la livraison, le prix, la garantie ou le paiement. Utilisez les questions rapides ci-dessous, ou je transmets votre message au vendeur.';
}

async function passwordDigest(password, saltBase64) {
  const salt = Uint8Array.from(atob(saltBase64), character => character.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    key,
    256
  );
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('');
}

/* ---------------------------------------------------------------------
   8. ACTIONS, FORMULAIRES & DÉMARRAGE
   --------------------------------------------------------------------- */
const actions = {
  'toggle-badge': el => { const was = el.classList.contains('open'); $$('.verified.open').forEach(v => v.classList.remove('open')); if (!was) el.classList.add('open'); },
  'open-product': el => go('#/produit/' + el.dataset.id),
  'add-cart': el => {
    const qty = el.dataset.from === 'product' ? Math.max(1, parseInt($('#pqty')?.value, 10) || 1) : 1;
    addToCart(el.dataset.id, qty);
  },
  'pqty': el => {
    const i = $('#pqty'); if (!i) return;
    const max = parseInt(i.max, 10) || 1;
    i.value = Math.min(max, Math.max(1, (parseInt(i.value, 10) || 1) + parseInt(el.dataset.d, 10)));
  },
  'thumb': el => {
    const imgs = galleryOf(getProduct(parseRoute().arg));
    $('#gal-main').src = imgs[+el.dataset.i];
    $$('.thumb').forEach(t => t.classList.toggle('active', t === el));
  },
  'set-cat': el => { state.filters.cat = el.dataset.cat; render(); },
  'set-search': el => {
    state.filters.cat = el.dataset.cat || 'all';
    state.filters.q = el.dataset.query || '';
    $('#search-input').value = state.filters.q;
    go('#/');
  },
  'service-filter': el => {
    const filter = el.dataset.service;
    if (filter === 'automotive' || filter === 'health' || filter === 'taxi') {
      toast('Les annonces de cette rubrique seront bientôt disponibles.');
      return;
    }
    state.filters.cat = filter === 'construction' ? 'hardware' : filter === 'clothing' ? 'clothes' : 'all';
    state.filters.q = '';
    state.filters.sameDay = filter === 'delivery';
    $('#search-input').value = '';
    go('#/');
    setTimeout(() => document.querySelector('#catalogue')?.scrollIntoView({ behavior: 'smooth' }), 0);
  },
  'sort-cheapest': () => {
    state.filters.cat = 'all';
    state.filters.q = '';
    state.filters.sort = 'asc';
    $('#search-input').value = '';
    go('#/');
    setTimeout(() => document.querySelector('#catalogue')?.scrollIntoView({ behavior: 'smooth' }), 0);
  },
  'toggle-saved': el => {
    const exists = state.saved.includes(el.dataset.id);
    state.saved = exists ? state.saved.filter(id => id !== el.dataset.id) : [...state.saved, el.dataset.id];
    save();
    render();
    toast(exists ? 'Produit retiré de vos enregistrements.' : 'Produit ajouté à vos enregistrements.');
  },
  'upgrade-seller': () => {
    if (!state.user || state.user.role !== 'client') return;
    state.user = { ...state.user, role: 'seller' };
    localStorage.setItem('sokotn_session', JSON.stringify(state.user));
    if (!state.myShop) {
      state.myShop = {
        id: 'mine', name: state.user.name, phone: state.user.phone, category: 'general',
        location: 'Lubumbashi', certStatus: 'none', hours: 'Lun–Sam, 8 h – 18 h',
        negotiation: 'Contactez le vendeur pour négocier.',
        warranty: 'Contactez le vendeur pour les conditions de retour.'
      };
      save();
    }
    window.dispatchEvent(new CustomEvent('sokotn:account', { detail: state.user }));
    go('#/vendeur');
    toast('Votre espace vendeur est activé.');
  },
  'toggle-sameday': () => { state.filters.sameDay = !state.filters.sameDay; render(); },
  'reset-filters': () => { state.filters = { cat: 'all', q: '', sameDay: false, sort: 'default' }; $('#search-input').value = ''; render(); },
  'cart-qty': el => {
    const line = state.cart.find(i => i.id === el.dataset.id), p = getProduct(el.dataset.id); if (!line || !p) return;
    const next = line.qty + parseInt(el.dataset.d, 10);
    if (next < 1) return;
    if (next > p.stock) { toast('Stock maximum atteint.'); return; }
    line.qty = next; save(); render();
  },
  'cart-remove': el => { state.cart = state.cart.filter(i => i.id !== el.dataset.id); save(); render(); },
  'goto-step': el => { state.step = el.dataset.step; render(); window.scrollTo(0, 0); },
  'use-gps': () => useGPS(),
  'pay': () => startPayment(),
  'cancel-pay': () => { clearPayTimers(); state.pay.stage = 'form'; render(); },
  'finish-order': () => { state.pay.stage = 'form'; state.step = 'cart'; state.pay.op = ''; },
  'toggle-ai': () => toggleAI(),
  'close-sheets': () => { toggleAI(false); closeChat(); },
  'ai-chip': el => aiSend(el.dataset.text),
  'ai-apply-sameday': () => { state.filters = { ...state.filters, cat: 'all', q: '', sameDay: true }; $('#search-input').value = ''; toggleAI(false); go('#/'); render(); toast('Filtre « Livrable aujourd\'hui » appliqué'); },
  'open-chat': el => openChat(el.dataset.id),
  'close-chat': () => closeChat(),
  'chat-quick': el => chatSend(el.dataset.text),
  'seller-tab': el => { state.sellerTab = el.dataset.tab; render(); },
  'delete-product': el => {
    if (!confirm('Supprimer ce produit du catalogue ?')) return;
    state.products = state.products.filter(p => p.id !== el.dataset.id);
    state.cart = state.cart.filter(i => i.id !== el.dataset.id);
    save(); render(); toast('Produit supprimé');
  },
  'reset-shop': () => {
    if (!confirm('Supprimer votre boutique et tous vos produits ? (démo)')) return;
    clearTimeout(certTimer);
    state.products = state.products.filter(p => p.shopId !== 'mine');
    state.cart = state.cart.filter(i => getProduct(i.id));
    state.myShop = null; state.sellerTab = 'products'; save(); render();
  }
};

let started = false;

function startSokoTN() {
  if (started || window.sokoTNStarted) return;
  started = true;
  window.sokoTNStarted = true;

document.addEventListener('click', e => {
  if (!e.target.closest('.verified')) $$('.verified.open').forEach(v => v.classList.remove('open'));
  const el = e.target.closest('[data-action]');
  if (!el || !actions[el.dataset.action]) return;
  actions[el.dataset.action](el, e);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { toggleAI(false); closeChat(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card[data-action="open-product"]')) { e.preventDefault(); go('#/produit/' + e.target.dataset.id); }
});

/* Liaison champ → état (ex. data-bind="delivery.name") */
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.bind) {
    const [obj, key] = t.dataset.bind.split('.');
    state[obj][key] = t.value;
    if (obj === 'pay') state.pay.error = '';
    if (obj === 'delivery') save();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset && t.dataset.bind && t.type === 'radio') state[t.dataset.bind.split('.')[0]][t.dataset.bind.split('.')[1]] = t.value;
  const kind = t.dataset && t.dataset.change;
  if (kind === 'sort') { state.filters.sort = t.value; renderGrid(); }
  if (kind === 'delivery-mode') $('#custom-days').hidden = t.value !== 'custom';
  if (kind === 'photo-preview') {
    const img = $('#photo-preview'), f = t.files && t.files[0];
    if (f) { img.src = URL.createObjectURL(f); img.hidden = false; } else img.hidden = true;
  }
});

/* Recherche instantanée */
$('#search-input').addEventListener('input', e => {
  state.filters.q = e.target.value;
  if (parseRoute().name !== 'home') go('#/'); else renderGrid();
});
$('#search-form').addEventListener('submit', e => { e.preventDefault(); if (parseRoute().name !== 'home') go('#/'); });

/* Formulaires */
document.addEventListener('submit', async e => {
  const form = e.target.closest('form[data-form]'); if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form, fd = new FormData(form);

  if (kind === 'account-register') {
    const email = String(fd.get('email')).trim().toLowerCase();
    const password = String(fd.get('password'));
    const role = String(fd.get('role'));
    try {
      const accounts = JSON.parse(localStorage.getItem('sokotn_accounts') || '[]');
      if (accounts.some(account => account.email === email)) {
        toast('Un compte existe déjà pour cette adresse e-mail.');
        return;
      }
      const saltBytes = crypto.getRandomValues(new Uint8Array(16));
      const salt = btoa(String.fromCharCode(...saltBytes));
      const profile = {
        id: `u${Date.now()}`,
        name: String(fd.get('name')).trim(),
        email,
        phone: String(fd.get('phone')).trim(),
        role
      };
      const record = { ...profile, salt, passwordHash: await passwordDigest(password, salt) };
      localStorage.setItem('sokotn_accounts', JSON.stringify([...accounts, record]));
      localStorage.setItem('sokotn_session', JSON.stringify(profile));
      state.user = profile;
      if (role === 'seller' && !state.myShop) {
        state.myShop = {
          id: 'mine', name: profile.name, phone: profile.phone, category: 'general',
          location: 'Lubumbashi', certStatus: 'none', hours: 'Lun–Sam, 8 h – 18 h',
          negotiation: 'Contactez le vendeur pour négocier.',
          warranty: 'Contactez le vendeur pour les conditions de retour.'
        };
        save();
      }
      window.dispatchEvent(new CustomEvent('sokotn:account', { detail: profile }));
      toast('Votre compte a été créé.');
      go(role === 'seller' ? '#/vendeur' : '#/');
    } catch (error) {
      console.error('Échec de la création du compte local.', error);
      toast('Impossible de créer le compte sur cet appareil. Vérifiez le stockage du navigateur.');
    }
  }

  else if (kind === 'account-login') {
    try {
      const email = String(fd.get('email')).trim().toLowerCase();
      const accounts = JSON.parse(localStorage.getItem('sokotn_accounts') || '[]');
      const record = accounts.find(account => account.email === email);
      if (!record || await passwordDigest(String(fd.get('password')), record.salt) !== record.passwordHash) {
        toast('Adresse e-mail ou mot de passe incorrect.');
        return;
      }
      const { id, name, phone, role } = record;
      state.user = { id, name, email, phone, role };
      localStorage.setItem('sokotn_session', JSON.stringify(state.user));
      window.dispatchEvent(new CustomEvent('sokotn:account', { detail: state.user }));
      toast('Vous êtes connecté.');
      go(role === 'seller' ? '#/vendeur' : '#/');
    } catch (error) {
      console.error('Échec de la connexion au compte local.', error);
      toast('Impossible de se connecter sur cet appareil. Vérifiez le stockage du navigateur.');
    }
  }

  else if (kind === 'logout') {
    localStorage.removeItem('sokotn_session');
    state.user = null;
    window.dispatchEvent(new CustomEvent('sokotn:account', { detail: null }));
    render();
    toast('Vous êtes déconnecté.');
  }

  else if (kind === 'delivery') { save(); state.step = 'payment'; render(); window.scrollTo(0, 0); }

  else if (kind === 'ai') { const v = fd.get('text'); form.reset(); aiSend(String(v)); }
  else if (kind === 'chat') { const v = fd.get('text'); form.reset(); chatSend(String(v)); }

  else if (kind === 'shop-register') {
    state.myShop = {
      id: 'mine', name: String(fd.get('name')).trim(), phone: String(fd.get('phone')).trim(),
      category: fd.get('category'), location: String(fd.get('location')).trim(),
      certStatus: 'none', hours: 'Lun–Sam, 8 h – 18 h', negotiation: 'Contactez le vendeur pour négocier.', warranty: 'Contactez le vendeur pour les conditions de retour.'
    };
    state.sellerTab = 'publish'; save(); render(); toast('Boutique créée ! Publiez votre premier produit.');
  }

  else if (kind === 'publish') {
    const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Publication…';
    const file = form.querySelector('#n-photo').files[0];
    const image = file ? await compressImage(file) : null;
    const cat = catOf(fd.get('cat'));
    const custom = fd.get('delivery') === 'custom';
    let min = Math.max(1, parseInt(fd.get('min'), 10) || 1), max = Math.max(min, parseInt(fd.get('max'), 10) || min);
    const p = {
      id: 'u' + Date.now(), name: String(fd.get('name')).trim(), cat: cat.id,
      price: Math.max(1, parseInt(fd.get('price'), 10) || 1), stock: Math.max(1, parseInt(fd.get('stock'), 10) || 1),
      shopId: 'mine', hue: cat.hue, desc: String(fd.get('desc')).trim(),
      delivery: custom ? { sameDay: false, min, max } : { sameDay: true }
    };
    if (image) p.image = image;
    state.products.unshift(p);
    if (!save()) { state.products.shift(); btn.disabled = false; btn.textContent = 'Publier dans le catalogue'; return; }
    state.filters = { cat: 'all', q: '', sameDay: false, sort: 'default' }; $('#search-input').value = '';
    toast('Produit publié : il est visible dans le catalogue !');
    go('#/');
  }

  else if (kind === 'cert') {
    const f = form.querySelector('#c-file').files[0];
    state.myShop.certStatus = 'review';
    state.myShop.certDocs = { type: String(fd.get('type')), number: String(fd.get('number')), fileName: f ? f.name : '' };
    save(); scheduleCertification(); render(); toast('Demande envoyée : examen en cours.');
  }
});

window.addEventListener('hashchange', render);

/* Démarrage */
  loadState();
  scheduleCertification();
  render();
}

window.startSokoTN ??= startSokoTN;

})();
