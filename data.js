/* =====================================================================
   SokoTN — data.js
   ---------------------------------------------------------------------
   TOUTES LES DONNÉES FICTIVES SONT ICI. Modifiez librement :
   - CONFIG      : devise, frais de livraison, options
   - CATEGORIES  : catégories du catalogue
   - SHOPS       : boutiques (certified: true => badge bleu)
   - PRODUCTS    : produits
   - OPERATORS   : opérateurs Mobile Money (Getapay)
   - QUARTIERS   : quartiers proposés pour la livraison / GPS simulé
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

/* ---------- Boutiques ----------
   certified: true  => badge bleu "Boutique certifiée"
   negotiation / warranty / hours : utilisés par le chatbot de la boutique */
export const SHOPS = [
  { id: 's1', name: 'Marché Kenya Frais', phone: '+243 99 000 0001', location: 'Kenya, Lubumbashi', certified: true,
    hours: 'Lun–Sam, 7 h – 19 h', negotiation: 'Prix fixe, mais une remise est possible à partir de 5 unités.',
    warranty: 'Produits frais : remplacement immédiat si un article est abîmé à la livraison.' },
  { id: 's2', name: 'Mama Kapinga Pâtisserie', phone: '+243 99 000 0002', location: 'Bel-Air, Lubumbashi', certified: false,
    hours: 'Tous les jours, 6 h – 18 h', negotiation: 'Prix fixe. Tarif spécial pour les commandes d’événements (nous consulter).',
    warranty: 'Fait le jour même, remplacement si un problème est signalé dans l’heure.' },
  { id: 's3', name: 'Mode Katanga', phone: '+243 99 000 0003', location: 'Centre-ville, Lubumbashi', certified: true,
    hours: 'Lun–Sam, 8 h – 18 h 30', negotiation: 'Petite remise possible dès 2 articles achetés ensemble.',
    warranty: 'Échange possible sous 3 jours si la taille ne convient pas (article non porté).' },
  { id: 's4', name: 'TechZone Lubumbashi', phone: '+243 99 000 0004', location: 'Centre-ville, Lubumbashi', certified: true,
    hours: 'Lun–Sam, 8 h – 19 h', negotiation: 'Prix fixe sur les produits neufs. Offre possible sur les produits reconditionnés.',
    warranty: 'Garantie 6 mois sur les téléphones et ordinateurs, facture fournie.' },
  { id: 's5', name: 'Congo Digital Store', phone: '+243 99 000 0005', location: 'Golf Météo, Lubumbashi', certified: false,
    hours: 'Lun–Sam, 9 h – 18 h', negotiation: 'Le prix est légèrement négociable en cas de paiement immédiat.',
    warranty: 'Garantie 1 mois sur les appareils.' },
  { id: 's6', name: 'Quincaillerie Le Bâtisseur', phone: '+243 99 000 0006', location: 'Kamalondo, Lubumbashi', certified: true,
    hours: 'Lun–Sam, 7 h 30 – 17 h 30', negotiation: 'Remise possible pour les achats en gros (dès 3 pièces).',
    warranty: 'Garantie 3 mois sur l’outillage électrique.' },
  { id: 's7', name: 'Accessoires Plus Golf', phone: '+243 99 000 0007', location: 'Golf Météo, Lubumbashi', certified: false,
    hours: 'Lun–Dim, 9 h – 20 h', negotiation: 'Prix négociable à partir de 2 articles.',
    warranty: 'Échange sous 7 jours en cas de défaut.' }
];

/* ---------- Produits ----------
   delivery : { sameDay: true }  ou  { sameDay: false, min: 2, max: 3 }  (jours)
   hue / emoji : servent à générer l'image de remplacement (remplacez par "image: 'img/xxx.jpg'" si vous avez de vraies photos)
   specs : (facultatif) caractéristiques affichées sur la fiche et dans la comparaison */
export const PRODUCTS = [
  /* ===== Alimentation du jour ===== */
  { id: 'p1', name: 'Haricots rouges (1 kg)', cat: 'food', price: 4500, stock: 80, shopId: 's1', emoji: '🫘', hue: 8,
    delivery: { sameDay: true },
    desc: 'Haricots rouges secs, triés et lavés, cueillis cette saison. Cuisson rapide, idéaux pour le repas du soir. Vendus au kilo, emballage propre.' },
  { id: 'p2', name: 'Tomates fraîches (panier 3 kg)', cat: 'food', price: 9000, stock: 40, shopId: 's1', emoji: '🍅', hue: 4,
    delivery: { sameDay: true },
    desc: 'Tomates mûres du jour, fermes et juteuses, parfaites pour les sauces et les salades. Panier d’environ 3 kg.' },
  { id: 'p3', name: 'Sucre en poudre (5 kg)', cat: 'food', price: 17500, stock: 60, shopId: 's1', emoji: '🍬', hue: 50,
    delivery: { sameDay: true },
    desc: 'Sucre blanc en poudre, sac de 5 kg. Idéal pour la maison, la pâtisserie et les petits commerces.' },
  { id: 'p4', name: 'Gâteaux assortis (boîte de 12)', cat: 'food', price: 15000, stock: 25, shopId: 's2', emoji: '🍰', hue: 340,
    delivery: { sameDay: true },
    desc: 'Assortiment de 12 petits gâteaux faits maison le matin même : nature, chocolat et vanille. Parfait pour une réunion ou un goûter.' },
  { id: 'p5', name: 'Mandazi (sachet de 10)', cat: 'food', price: 3000, stock: 90, shopId: 's2', emoji: '🍩', hue: 35,
    delivery: { sameDay: true },
    desc: 'Mandazi moelleux et légèrement sucrés, frits à la commande. Sachet de 10 pièces.' },
  { id: 'p6', name: 'Farine de maïs (sac de 25 kg)', cat: 'food', price: 48000, stock: 30, shopId: 's1', emoji: '🌽', hue: 48,
    delivery: { sameDay: false, min: 1, max: 2 },
    desc: 'Farine de maïs blanche de qualité, finement moulue, pour la bouillie ou le foufou. Sac de 25 kg livré avec manutention.' },
  { id: 'p7', name: 'Huile de palme (5 L)', cat: 'food', price: 24000, stock: 45, shopId: 's1', emoji: '🛢️', hue: 22,
    delivery: { sameDay: true },
    desc: 'Huile de palme rouge non raffinée, bidon de 5 litres. Goût authentique pour vos sauces.' },
  { id: 'p8', name: 'Riz local (sac de 10 kg)', cat: 'food', price: 32000, stock: 50, shopId: 's1', emoji: '🍚', hue: 90,
    delivery: { sameDay: true },
    desc: 'Riz local à grains longs, bien décortiqué, sac de 10 kg. Se conserve longtemps à l’abri de l’humidité.' },

  /* ===== Vêtements ===== */
  { id: 'p9', name: 'Robe en pagne wax', cat: 'clothes', price: 35000, stock: 12, shopId: 's3', emoji: '👗', hue: 320,
    delivery: { sameDay: false, min: 2, max: 3 },
    desc: 'Robe élégante en pagne wax aux motifs colorés, coupe ajustée avec ceinture. Tailles S à XL (précisez votre taille dans la discussion avec la boutique).',
    specs: ['Tissu : pagne wax 100 % coton', 'Tailles : S, M, L, XL', 'Entretien : lavage à la main'] },
  { id: 'p10', name: 'Chemise homme manches longues', cat: 'clothes', price: 22000, stock: 20, shopId: 's3', emoji: '👔', hue: 215,
    delivery: { sameDay: true },
    desc: 'Chemise en coton léger, coupe classique, adaptée au bureau comme aux sorties. Plusieurs coloris disponibles.',
    specs: ['Tissu : coton', 'Tailles : M à XXL', 'Coloris : blanc, bleu ciel, gris'] },
  { id: 'p11', name: 'Baskets de sport unisexe', cat: 'clothes', price: 45000, stock: 16, shopId: 's3', emoji: '👟', hue: 195,
    delivery: { sameDay: true },
    desc: 'Baskets légères et confortables, semelle antidérapante, idéales pour la marche et le sport.',
    specs: ['Pointures : 38 à 45', 'Semelle antidérapante'] },
  { id: 'p12', name: 'Ensemble enfant en coton', cat: 'clothes', price: 18000, stock: 28, shopId: 's3', emoji: '🧒', hue: 55,
    delivery: { sameDay: true },
    desc: 'Ensemble t-shirt et short en coton doux pour enfant de 4 à 10 ans. Résistant et facile à laver.' },
  { id: 'p13', name: 'Costume sur mesure', cat: 'clothes', price: 180000, stock: 6, shopId: 's3', emoji: '🤵', hue: 230,
    delivery: { sameDay: false, min: 5, max: 7 },
    desc: 'Costume deux pièces confectionné sur mesure par nos tailleurs. Prise de mesures par téléphone ou en boutique, essayage inclus.',
    specs: ['Veste + pantalon', 'Confection sur mesure', 'Retouches incluses'] },

  /* ===== Téléphones ===== */
  { id: 'p14', name: 'Samsung Galaxy A15 128 Go', cat: 'phones', price: 420000, stock: 9, shopId: 's4', emoji: '📱', hue: 220,
    delivery: { sameDay: true },
    desc: 'Smartphone Samsung avec grand écran Super AMOLED, triple caméra et batterie longue durée. Neuf, sous emballage, avec chargeur et garantie.',
    specs: ['Écran : 6,5" Super AMOLED', 'Stockage : 128 Go / 4 Go RAM', 'Batterie : 5 000 mAh', 'Caméra : 50 MP'] },
  { id: 'p15', name: 'Tecno Spark 20 128 Go', cat: 'phones', price: 345000, stock: 14, shopId: 's4', emoji: '📱', hue: 160,
    delivery: { sameDay: true },
    desc: 'Tecno Spark 20 : écran fluide 90 Hz, excellente autonomie et belle caméra pour son prix. Neuf avec accessoires.',
    specs: ['Écran : 6,56" 90 Hz', 'Stockage : 128 Go / 8 Go RAM', 'Batterie : 5 000 mAh', 'Caméra : 50 MP'] },
  { id: 'p16', name: 'Infinix Hot 40i 128 Go', cat: 'phones', price: 310000, stock: 11, shopId: 's5', emoji: '📱', hue: 280,
    delivery: { sameDay: false, min: 1, max: 2 },
    desc: 'Infinix Hot 40i, écran large et batterie endurante. Un bon choix polyvalent pour un petit budget.',
    specs: ['Écran : 6,56" 90 Hz', 'Stockage : 128 Go / 4 Go RAM', 'Batterie : 5 000 mAh', 'Caméra : 50 MP'] },
  { id: 'p17', name: 'iPhone 13 128 Go (reconditionné)', cat: 'phones', price: 1150000, stock: 3, shopId: 's4', emoji: '📱', hue: 0,
    delivery: { sameDay: false, min: 2, max: 3 },
    desc: 'iPhone 13 reconditionné, testé et vérifié par nos techniciens. Batterie en bon état, livré avec câble. Garantie 6 mois.',
    specs: ['Écran : 6,1" OLED', 'Stockage : 128 Go', 'Puce A15 Bionic', 'Double caméra 12 MP'] },
  { id: 'p18', name: 'Xiaomi Redmi 13C 128 Go', cat: 'phones', price: 365000, stock: 7, shopId: 's5', emoji: '📱', hue: 25,
    delivery: { sameDay: true },
    desc: 'Redmi 13C : grand écran, 128 Go de stockage et bonne autonomie. Neuf, sous emballage.',
    specs: ['Écran : 6,74" 90 Hz', 'Stockage : 128 Go / 6 Go RAM', 'Batterie : 5 000 mAh', 'Caméra : 50 MP'] },
  { id: 'p19', name: 'Itel A60 64 Go', cat: 'phones', price: 225000, stock: 18, shopId: 's5', emoji: '📱', hue: 140,
    delivery: { sameDay: true },
    desc: 'Téléphone d’entrée de gamme fiable pour les appels, WhatsApp et les photos du quotidien. Très bon rapport qualité/prix.',
    specs: ['Écran : 6,6"', 'Stockage : 64 Go / 3 Go RAM', 'Batterie : 5 000 mAh', 'Caméra : 8 MP'] },

  /* ===== Ordinateurs ===== */
  { id: 'p20', name: 'HP 15 Core i5 — 8 Go / 256 Go SSD', cat: 'computers', price: 1280000, stock: 5, shopId: 's4', emoji: '💻', hue: 255,
    delivery: { sameDay: false, min: 2, max: 3 },
    desc: 'Ordinateur portable HP 15 pouces, idéal pour le bureau, les études et la gestion. Windows installé, sacoche offerte.',
    specs: ['Processeur : Intel Core i5', 'RAM : 8 Go', 'Stockage : 256 Go SSD', 'Écran : 15,6" Full HD'] },
  { id: 'p21', name: 'Lenovo IdeaPad 3 Ryzen 5', cat: 'computers', price: 1090000, stock: 4, shopId: 's4', emoji: '💻', hue: 200,
    delivery: { sameDay: true },
    desc: 'Lenovo IdeaPad 3 avec processeur Ryzen 5, rapide et fiable. Disponible en boutique, livraison le jour même.',
    specs: ['Processeur : AMD Ryzen 5', 'RAM : 8 Go', 'Stockage : 512 Go SSD', 'Écran : 15,6" Full HD'] },
  { id: 'p22', name: 'Dell Latitude 5490 (reconditionné)', cat: 'computers', price: 780000, stock: 6, shopId: 's5', emoji: '💻', hue: 265,
    delivery: { sameDay: true },
    desc: 'PC portable professionnel reconditionné, robuste et rapide. Parfait pour le travail de bureau à budget maîtrisé.',
    specs: ['Processeur : Intel Core i5 8e gén.', 'RAM : 8 Go', 'Stockage : 256 Go SSD', 'Écran : 14"'] },

  /* ===== Accessoires ===== */
  { id: 'p23', name: 'Chargeur rapide 25 W USB-C', cat: 'accessories', price: 15000, stock: 70, shopId: 's7', emoji: '🔌', hue: 190,
    delivery: { sameDay: true },
    desc: 'Chargeur mural rapide 25 W avec câble USB-C inclus. Compatible Samsung, Tecno, Infinix, Xiaomi et autres.' },
  { id: 'p24', name: 'Écouteurs Bluetooth sans fil', cat: 'accessories', price: 45000, stock: 35, shopId: 's7', emoji: '🎧', hue: 170,
    delivery: { sameDay: true },
    desc: 'Écouteurs Bluetooth 5.3 avec boîtier de charge, son clair et micro intégré. Autonomie jusqu’à 20 h avec le boîtier.' },
  { id: 'p25', name: 'Batterie externe 20 000 mAh', cat: 'accessories', price: 70000, stock: 22, shopId: 's7', emoji: '🔋', hue: 150,
    delivery: { sameDay: true },
    desc: 'Power bank 20 000 mAh, deux sorties USB et charge rapide. Idéal pendant les coupures de courant.' },
  { id: 'p26', name: 'Souris sans fil', cat: 'accessories', price: 18000, stock: 40, shopId: 's7', emoji: '🖱️', hue: 205,
    delivery: { sameDay: true },
    desc: 'Souris sans fil 2,4 GHz, silencieuse et ergonomique. Pile incluse.' },
  { id: 'p27', name: 'Sac à dos ordinateur 15,6"', cat: 'accessories', price: 55000, stock: 15, shopId: 's7', emoji: '🎒', hue: 235,
    delivery: { sameDay: false, min: 1, max: 2 },
    desc: 'Sac à dos résistant à l’eau avec compartiment rembourré pour ordinateur jusqu’à 15,6 pouces.' },
  { id: 'p28', name: 'Pack coque + verre trempé', cat: 'accessories', price: 12000, stock: 55, shopId: 's7', emoji: '🛡️', hue: 120,
    delivery: { sameDay: true },
    desc: 'Pack de protection : coque antichoc et verre trempé. Indiquez le modèle de votre téléphone dans la discussion avec la boutique.' },

  /* ===== Outils de quincaillerie ===== */
  { id: 'p29', name: 'Marteau de menuisier 500 g', cat: 'hardware', price: 12000, stock: 35, shopId: 's6', emoji: '🔨', hue: 15,
    delivery: { sameDay: true },
    desc: 'Marteau robuste, manche antidérapant, tête en acier forgé. Pour la menuiserie et les travaux courants.',
    specs: ['Poids : 500 g', 'Tête en acier forgé', 'Manche antidérapant'] },
  { id: 'p30', name: 'Perceuse sans fil 18 V', cat: 'hardware', price: 210000, stock: 8, shopId: 's6', emoji: '🪛', hue: 35,
    delivery: { sameDay: false, min: 1, max: 2 },
    desc: 'Perceuse-visseuse sans fil 18 V avec 2 batteries, chargeur et coffret. Puissante pour le bois, le métal et le béton léger.',
    specs: ['Tension : 18 V', '2 batteries Li-ion', 'Mandrin 13 mm', 'Coffret fourni'] },
  { id: 'p31', name: 'Boîte à outils 38 pièces', cat: 'hardware', price: 95000, stock: 12, shopId: 's6', emoji: '🧰', hue: 45,
    delivery: { sameDay: true },
    desc: 'Coffret complet : tournevis, clés, pinces, mètre et accessoires. Parfait pour l’entretien de la maison.',
    specs: ['38 pièces', 'Acier chrome-vanadium', 'Coffret de rangement'] },
  { id: 'p32', name: 'Cadenas haute sécurité', cat: 'hardware', price: 9000, stock: 60, shopId: 's6', emoji: '🔒', hue: 0,
    delivery: { sameDay: true },
    desc: 'Cadenas en acier trempé avec anse renforcée, 3 clés fournies. Pour portail, magasin ou valise.' },
  { id: 'p33', name: 'Rallonge électrique 5 m', cat: 'hardware', price: 11000, stock: 42, shopId: 's6', emoji: '🔌', hue: 60,
    delivery: { sameDay: true },
    desc: 'Rallonge de 5 mètres avec 4 prises et interrupteur lumineux. Câble renforcé.' },
  { id: 'p34', name: 'Peinture acrylique blanche (5 L)', cat: 'hardware', price: 48000, stock: 20, shopId: 's6', emoji: '🎨', hue: 200,
    delivery: { sameDay: false, min: 1, max: 2 },
    desc: 'Peinture acrylique blanche mate pour murs intérieurs, bon pouvoir couvrant. Seau de 5 litres (environ 40 m²).' }
];

/* ---------- Opérateurs Mobile Money (via Getapay) ---------- */
export const OPERATORS = [
  { id: 'airtel',  name: 'Airtel Money',  hint: '99 / 97 / 98' },
  { id: 'orange',  name: 'Orange Money',  hint: '84 / 85 / 89' },
  { id: 'mpesa',   name: 'M-Pesa',        hint: '81 / 82 / 83' },
  { id: 'africell', name: 'Africell Money', hint: '90 / 91' }
];

/* ---------- Quartiers (positions approximatives, pour la démo) ---------- */
export const QUARTIERS = [
  { name: 'Centre-ville', lat: -11.6647, lng: 27.4794 },
  { name: 'Golf Météo',   lat: -11.6560, lng: 27.4980 },
  { name: 'Bel-Air',      lat: -11.6790, lng: 27.4900 },
  { name: 'Kenya',        lat: -11.6420, lng: 27.4880 },
  { name: 'Kamalondo',    lat: -11.6700, lng: 27.4620 },
  { name: 'Kampemba',     lat: -11.6860, lng: 27.4720 },
  { name: 'Katuba',       lat: -11.7000, lng: 27.4560 },
  { name: 'Ruashi',       lat: -11.6240, lng: 27.5100 },
  { name: 'Makomeno',     lat: -11.6350, lng: 27.4690 }
];
