import { CATEGORIES, CONFIG, OPERATORS, PRODUCTS, QUARTIERS, SHOPS } from './data.js';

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

const ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  gps: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  truck: '<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/>'
};
const ico = (name, size = 18) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;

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
  state.myShop = saved.myShop || null;
  if (saved.delivery) Object.assign(state.delivery, saved.delivery, { gpsStatus: saved.delivery.gps ? 'done' : 'idle' });
  if (!state.myShop) state.products = state.products.filter(p => p.shopId !== 'mine');
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      cart: state.cart,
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

/* ---------- Images (génération d'images de remplacement) ---------- */
function placeholder(p, i = 0) {
  const h = [p.hue, (p.hue + 35) % 360, (p.hue + 300) % 360][i % 3];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},70%,93%)"/><stop offset="1" stop-color="hsl(${h},60%,78%)"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><text x="200" y="${i === 1 ? 190 : 175}" font-size="${i === 1 ? 150 : 110}" text-anchor="middle">${p.emoji || '📦'}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
// Pour utiliser de vraies photos : ajoutez  images: ['img/a.jpg','img/b.jpg']  dans le produit (data.js).
const galleryOf = p => p.image ? [p.image] : (Array.isArray(p.images) && p.images.length ? p.images : [0, 1, 2].map(i => placeholder(p, i)));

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
  else if (r.name === 'seller') html = viewSeller();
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

/* ---------------------------------------------------------------------
   4a. VUE : ACCUEIL & CATALOGUE
   --------------------------------------------------------------------- */
function viewHome() {
  const f = state.filters;
  return `
  <section class="hero"><div class="container">
    <h1>Le marché près de chez vous, livré chez vous.</h1>
    <p>Alimentation, mode, téléphones, ordinateurs et outils : achetez auprès de boutiques locales et payez par Mobile Money.</p>
    <div class="hero-points">
      <span>${ico('bolt', 15)} Livraison le jour même</span>
      <span>${VERIFIED_SVG.replace('currentColor', '#fff').replace('stroke="#fff"', 'stroke="#15803D"')} Boutiques certifiées</span>
      <span>${ico('truck', 15)} Paiement Getapay</span>
    </div>
  </div></section>

  <div class="container">
    <div class="chips" role="tablist" aria-label="Catégories">
      <button class="chip ${f.cat === 'all' ? 'active' : ''}" data-action="set-cat" data-cat="all">Tout</button>
      ${CATEGORIES.map(c => `<button class="chip ${f.cat === c.id ? 'active' : ''}" data-action="set-cat" data-cat="${c.id}"><span aria-hidden="true">${c.emoji}</span> ${esc(c.short)}</button>`).join('')}
    </div>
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
      <div class="ico-big">🔍</div><h3>Aucun produit trouvé</h3>
      <p>Essayez un autre mot-clé, retirez le filtre « Livrable aujourd'hui » ou changez de catégorie.</p>
      <button class="btn btn-outline" data-action="reset-filters">Réinitialiser les filtres</button>
    </div>`;
}

function productCard(p) {
  const shop = shopOf(p);
  return `
  <article class="card" data-action="open-product" data-id="${p.id}" tabindex="0" role="link" aria-label="${esc(p.name)}">
    <div class="card-img"><img src="${galleryOf(p)[0]}" alt="${esc(p.name)}" loading="lazy">${deliveryBadge(p)}</div>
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
          <span class="badge badge-soft">${cat.emoji} ${esc(cat.label)}</span>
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
    return `<div class="container"><div class="empty" style="margin-top:24px"><div class="ico-big">🛒</div><h3>Votre panier est vide</h3><p>Ajoutez des produits pour passer commande.</p><a class="btn btn-primary" href="#/">Voir le catalogue</a></div></div>`;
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
  if (!mine.length) return `<div class="empty"><div class="ico-big">📦</div><h3>Aucun produit publié</h3><p>Publiez votre premier produit : il apparaîtra tout de suite dans le catalogue.</p><button class="btn btn-primary" data-action="seller-tab" data-tab="publish">Publier un produit</button></div>`;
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
  if (started) return;
  started = true;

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

  if (kind === 'delivery') { save(); state.step = 'payment'; render(); window.scrollTo(0, 0); }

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
      shopId: 'mine', emoji: cat.emoji, hue: cat.hue, desc: String(fd.get('desc')).trim(),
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

window.startSokoTN = startSokoTN;

})();
