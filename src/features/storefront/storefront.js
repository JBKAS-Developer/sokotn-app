// Réglages de la vitrine d'une boutique (stockés dans shops.storefront).
export const STOREFRONT_THEMES = [
  { id: 'rouge', label: 'Rouge', color: '#d71f2b' },
  { id: 'nuit', label: 'Nuit', color: '#1f2937' },
  { id: 'foret', label: 'Forêt', color: '#15803d' },
  { id: 'ocean', label: 'Océan', color: '#1d4ed8' },
  { id: 'soleil', label: 'Soleil', color: '#c2410c' },
  { id: 'violet', label: 'Violet', color: '#7c3aed' }
];

export const MAX_FEATURED = 4;

export function normalizeStorefront(value) {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const text = (input, max) => (typeof input === 'string' ? input.slice(0, max) : '');
  const position = Number(raw.coverPosition);
  return {
    coverUrl: text(raw.coverUrl, 600),
    coverPosition: Number.isFinite(position) ? Math.min(100, Math.max(0, position)) : 50,
    headline: text(raw.headline, 80),
    tagline: text(raw.tagline, 180),
    ctaLabel: text(raw.ctaLabel, 30),
    theme: STOREFRONT_THEMES.some(theme => theme.id === raw.theme) ? raw.theme : 'rouge',
    announcement: text(raw.announcement, 100),
    featuredIds: Array.isArray(raw.featuredIds) ? raw.featuredIds.filter(id => typeof id === 'string').slice(0, MAX_FEATURED) : []
  };
}

export function themeColor(themeId) {
  return (STOREFRONT_THEMES.find(theme => theme.id === themeId) || STOREFRONT_THEMES[0]).color;
}

// Valeurs affichées quand le vendeur n'a encore rien personnalisé.
export function storefrontView(shop, settings) {
  const firstSentence = (shop?.description || '').split(/(?<=[.!?])\s/)[0] || '';
  return {
    ...settings,
    headline: settings.headline || shop?.name || 'Ma boutique',
    tagline: settings.tagline || firstSentence || 'Découvrez nos produits, livrés rapidement à Goma.',
    ctaLabel: settings.ctaLabel || 'Voir les produits',
    color: themeColor(settings.theme)
  };
}
