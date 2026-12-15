// Prix affichés dans la devise choisie par le vendeur, avec conversion au taux de sa boutique.
export const DEFAULT_RATE = 2400;
export const CURRENCY_MODES = [
  { id: 'auto', label: 'Devise du vendeur', short: 'Auto' },
  { id: 'FC', label: 'Franc congolais (FC)', short: 'FC' },
  { id: 'USD', label: 'Dollar américain ($)', short: 'USD' }
];

export function formatAmount(amount, currency) {
  const value = Number(amount || 0);
  if (currency === 'USD') {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  }
  return `${Math.round(value).toLocaleString('fr-FR')} FC`;
}

export function rateOf(product) {
  const rate = Number(product?.shopRate);
  return Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_RATE;
}

// Valeur d'un produit dans une devise donnée (prix actuel ou prix barré).
export function productValue(product, currency, field = 'price') {
  const original = field === 'original';
  const amount = original ? product.originalPriceAmount : product.priceAmount;
  const fcValue = original ? product.originalPrice : product.price;
  const sourceCurrency = product.currency || 'FC';
  if (amount == null && fcValue == null) return null;
  if (currency === sourceCurrency) return Number(amount ?? fcValue);
  if (currency === 'FC') return Number(fcValue ?? Number(amount) * rateOf(product));
  return Number(fcValue ?? amount) / rateOf(product);
}

export function displayCurrencyFor(product, mode) {
  return mode === 'FC' || mode === 'USD' ? mode : (product.currency || 'FC');
}

export function formatProductPrice(product, mode, field = 'price') {
  const currency = displayCurrencyFor(product, mode);
  const value = productValue(product, currency, field);
  return value == null ? '' : formatAmount(value, currency);
}

// Équivalent dans l'autre devise, au taux du vendeur (affiché en petit).
export function formatProductEquivalent(product, mode) {
  const shown = displayCurrencyFor(product, mode);
  const other = shown === 'USD' ? 'FC' : 'USD';
  return `≈ ${formatAmount(productValue(product, other), other)}`;
}

// Devise d'un ensemble d'articles (panier) : la devise commune en mode automatique, sinon FC.
export function currencyForItems(products, mode) {
  if (mode === 'FC' || mode === 'USD') return mode;
  const currencies = new Set(products.map(product => product.currency || 'FC'));
  return currencies.size === 1 ? [...currencies][0] : 'FC';
}

// Convertit un montant en FC (frais, remises) avec le taux d'une boutique.
export function fcTo(valueFc, currency, rate = DEFAULT_RATE) {
  return currency === 'USD' ? Number(valueFc || 0) / (rate || DEFAULT_RATE) : Number(valueFc || 0);
}
