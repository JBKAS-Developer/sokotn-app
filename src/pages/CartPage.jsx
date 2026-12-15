// Panier et commande.
import { useEffect, useState } from 'react';
import { DEFAULT_RATE, currencyForItems, formatAmount, productValue } from '../lib/currency.js';
import { CONFIG } from '../../data.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck, faLocationDot, faPen, faMinus, faMoneyBillWave, faPlus, faShieldHalved, faShoppingCart, faStore, faTrash, faTriangleExclamation, faTruckFast, faUser, faWallet } from '@fortawesome/free-solid-svg-icons';
import { money, productImageSource, submitCheckout } from '../app/shared.jsx';
import { supabase } from '../lib/supabase.js';
import { AddressPicker } from '../components/marketplace/MarketplaceTools.jsx';
import { useApp } from '../app/AppContext.js';

export function CartPage() {
  const { activeCoupons, appliedCoupon, cartCount, cartProducts, cashOnDelivery, changeQuantity, checkout, couponCode, databaseAddresses, databaseShops, deliveryLabel, displayCurrency, navigate, openProduct, orderSubmitting, profile, removeFromCart, resetAuthForm, setAccountView, setAppliedCoupon, setCart, setCashOnDelivery, setCheckout, setCouponCode, setDatabaseNotifications, setDatabaseOrders, setNotice, setOrderSubmitting, useDeviceLocation } = useApp();
  const [editContact, setEditContact] = useState(false);
  // On pré-remplit ce que l'on connaît déjà : adresse par défaut, nom et téléphone du compte.
  useEffect(() => {
    if (!profile) return;
    const fallback = databaseAddresses.find(address => address.is_default) || null;
    setCheckout(current => {
      if (current.name && current.phone && current.quartier) return current;
      return {
        ...current,
        selectedAddressId: current.selectedAddressId || fallback?.id || '',
        name: current.name || fallback?.recipient_name || profile.name || '',
        phone: current.phone || fallback?.phone || profile.phone || '',
        quartier: current.quartier || fallback?.neighborhood || '',
        address: current.address || fallback?.street_address || '',
        landmark: current.landmark || fallback?.landmark || ''
      };
    });
  }, [profile, databaseAddresses, setCheckout]);
  const total = cartProducts.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  // Affichage dans la devise des vendeurs (ou celle choisie) ; la commande reste calculée en FC.
  const cartCurrency = currencyForItems(cartProducts.map(item => item.product), displayCurrency);
  const lineValue = (product, qty) => productValue(product, cartCurrency) * qty;
  const displaySubtotal = cartProducts.reduce((sum, item) => sum + lineValue(item.product, item.qty), 0);
  const cartRate = cartCurrency === 'USD' && displaySubtotal > 0 ? total / displaySubtotal : DEFAULT_RATE;
  const cartMoney = valueFc => formatAmount(cartCurrency === 'USD' ? valueFc / cartRate : valueFc, cartCurrency);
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
  // Quartiers desservis par les boutiques du panier (avec frais) pour aider le choix.
  const servedZones = [...new Map(deliveryByShop.flatMap(item => item.shop?.deliveryZones || [])
    .filter(zone => zone?.name).map(zone => [String(zone.name).trim().toLocaleLowerCase('fr'), String(zone.name).trim()])).values()];
  const contactMissing = !String(checkout.name || '').trim() || !String(checkout.phone || '').trim();
  const showContactFields = editContact || contactMissing;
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
            <div className="cart-line-price"><strong>{formatAmount(lineValue(product, qty), cartCurrency)}</strong>{qty > 1 && <small>{formatAmount(lineValue(product, 1), cartCurrency)} / unité</small>}</div>
          </article>)}
        </section>

        {profile ? <form id="checkout-form" className="card checkout-form" onSubmit={event => submitCheckout(event, { orderSubmitting, setNotice, supabase, profile, cartProducts, setDatabaseOrders, setDatabaseNotifications, setOrderSubmitting, checkout, cashOnDelivery, appliedCoupon, setAppliedCoupon, setCouponCode, setCheckout, setCart })}>
          <h2><span className="step-number">1</span> Livraison</h2>
          {<AddressPicker addresses={databaseAddresses} selectedId={checkout.selectedAddressId} onSelect={address => setCheckout(current => ({ ...current, selectedAddressId: address?.id || '', name: address?.recipient_name || current.name, phone: address?.phone || current.phone, quartier: address?.neighborhood || '', address: address?.street_address || '', landmark: address?.landmark || '' }))} />}
          <div className="form-grid">
            <label>Quartier<input required list="checkout-quartiers" autoComplete="address-level3" placeholder="Ex. Katindo" value={checkout.quartier || ''} onChange={event => setCheckout(current => ({ ...current, quartier: event.target.value }))} />
              {servedZones.length > 0 && <datalist id="checkout-quartiers">{servedZones.map(zone => <option key={zone} value={zone} />)}</datalist>}
            </label>
            <label>Adresse précise<input required autoComplete="street-address" placeholder="Avenue, numéro ou un repère connu" value={checkout.address || ''} onChange={event => setCheckout(current => ({ ...current, address: event.target.value }))} /></label>
          </div>
          <button className="link-button" type="button" onClick={useDeviceLocation}><FontAwesomeIcon icon={faLocationDot} /> {String(checkout.landmark || '').startsWith('Position GPS') ? 'Position ajoutée ✓ — aide le livreur à vous trouver' : 'Ajouter ma position (facultatif)'}</button>
          {showContactFields
            ? <div className="form-grid checkout-contact-fields">
              <label>Nom pour la livraison<input required autoComplete="name" placeholder="Nom complet" value={checkout.name || ''} onChange={event => setCheckout(current => ({ ...current, name: event.target.value }))} /></label>
              <label>Téléphone<input required type="tel" autoComplete="tel" placeholder="+243 8…" value={checkout.phone || ''} onChange={event => setCheckout(current => ({ ...current, phone: event.target.value }))} /></label>
            </div>
            : <div className="checkout-contact"><FontAwesomeIcon icon={faUser} /><span><strong>{checkout.name}</strong><small>Le livreur vous appellera au {checkout.phone}</small></span><button className="link-button" type="button" onClick={() => setEditContact(true)}><FontAwesomeIcon icon={faPen} /> Modifier</button></div>}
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
          <div><dt>Sous-total ({cartCount} article{cartCount > 1 ? 's' : ''})</dt><dd>{formatAmount(displaySubtotal, cartCurrency)}</dd></div>
          <div><dt>Livraison estimée</dt><dd>{cartMoney(shippingFee)}</dd></div>
          {appliedCoupon && <div className="summary-discount"><dt>Code {appliedCoupon.code} <button className="link-button" type="button" onClick={() => { setAppliedCoupon(null); setCouponCode(''); }}>Retirer</button></dt><dd>− {cartMoney(discount)}</dd></div>}
        </dl>
        {!appliedCoupon && <div className="coupon-field"><input aria-label="Code de réduction" value={couponCode} onChange={event => setCouponCode(event.target.value.toUpperCase())} placeholder="Code de réduction" /><button className="button button-outline" type="button" disabled={!couponCode.trim()} onClick={applyCoupon}>Appliquer</button></div>}
        <div className="summary-total"><span>Total</span><strong>{cartMoney(grandTotal)}</strong></div>
        {cartCurrency === 'USD' && <small className="muted-text">Soit {money(grandTotal)} au taux des vendeurs — la commande est enregistrée en FC.</small>}
        {profile
          ? <button className="button button-primary button-lg button-block" form="checkout-form" type="submit" disabled={orderSubmitting || hasUnavailableZone}><FontAwesomeIcon icon={faTruckFast} /> {orderSubmitting ? 'Enregistrement…' : 'Valider la commande'}</button>
          : <button className="button button-primary button-lg button-block" type="button" onClick={() => { resetAuthForm({ mode: 'login' }); navigate('#/compte'); }}>Se connecter pour commander</button>}
        <p className="summary-note"><FontAwesomeIcon icon={faShieldHalved} /> Frais calculés par boutique selon vos quartiers et les délais déclarés. Les conversions utilisent le taux fixé par chaque vendeur.</p>
      </aside>
    </div>
  </div>;
}
