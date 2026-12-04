/* =====================================================================
   SokoTN — data.js
   ---------------------------------------------------------------------
   Configuration et listes de catégories statiques. Les comptes, boutiques,
   produits et commandes sont lus et écrits dans Supabase.
   ===================================================================== */

/* ---------- Configuration générale ---------- */
export const CONFIG = {
  currency: 'FC',                 // Devise affichée (FC = franc congolais). Mettez 'TND', '$', etc.
  locale: 'fr-FR',                // Format des nombres
  deliveryFees: {                 // Frais de livraison PAR BOUTIQUE
    sameDay: 2000,                //   si tous les articles de la boutique sont livrés le jour même
    standard: 3500                //   sinon
  },
  sameDayCutoff: '16 h',          // Heure limite pour la livraison le jour même
  countryCode: '+243',            // Indicatif téléphonique
  certificationDemoDelayMs: 7000, // Démo : durée avant que "En cours d'examen" devienne "Certifiée"
  useRealGPS: false               // true = utilise le vrai GPS du navigateur, false = simulation
};

/* ---------- Catégories ---------- */
export const CATEGORIES = [
  { id: 'food',        label: 'Alimentation du jour',               short: 'Alimentation',  emoji: '🛒', hue: 120,
    keywords: ['alimentation', 'manger', 'nourriture', 'haricot', 'tomate', 'gateau', 'sucre', 'farine', 'riz', 'huile', 'mandazi', 'legume', 'courses'] },
  { id: 'clothes',     label: 'Vêtements',                          short: 'Vêtements',     emoji: '👕', hue: 330,
    keywords: ['vetement', 'robe', 'chemise', 'chaussure', 'basket', 'costume', 'habit', 'pagne', 'mode'] },
  { id: 'phones',      label: 'Téléphones',                         short: 'Téléphones',    emoji: '📱', hue: 210,
    keywords: ['telephone', 'smartphone', 'phone', 'samsung', 'tecno', 'infinix', 'iphone', 'xiaomi', 'redmi', 'itel', 'portable'] },
  { id: 'computers',   label: 'Ordinateurs',                        short: 'Ordinateurs',   emoji: '💻', hue: 250,
    keywords: ['ordinateur', 'laptop', 'pc', 'informatique', 'hp', 'lenovo', 'dell'] },
  { id: 'accessories', label: 'Accessoires téléphones/ordinateurs', short: 'Accessoires',   emoji: '🎧', hue: 180,
    keywords: ['accessoire', 'chargeur', 'ecouteur', 'coque', 'souris', 'powerbank', 'power bank', 'cable', 'sac a dos'] },
  { id: 'hardware',    label: 'Outils de quincaillerie',            short: 'Quincaillerie', emoji: '🔧', hue: 30,
    keywords: ['outil', 'quincaillerie', 'marteau', 'perceuse', 'cadenas', 'bricol', 'peinture', 'rallonge', 'tournevis'] }
];

/* Les boutiques et produits viennent exclusivement de Supabase. */

/* ---------- Opérateurs Mobile Money (via Getapay) ---------- */
export const OPERATORS = [
  { id: 'airtel',  name: 'Airtel Money',  hint: '99 / 97 / 98' },
  { id: 'orange',  name: 'Orange Money',  hint: '84 / 85 / 89' },
  { id: 'mpesa',   name: 'M-Pesa',        hint: '81 / 82 / 83' },
  { id: 'africell', name: 'Africell Money', hint: '90 / 91' }
];

/* ---------- Quartiers (positions approximatives, pour la démo) ---------- */
export const QUARTIERS = [
  { name: 'Goma', lat: -1.6740, lng: 29.2280 }
];
