import { createClient } from '@supabase/supabase-js';
import { DEFAULT_RATE } from './currency.js';

// Les boutiques sont publiques : « * » reste compatible avant et après les migrations.
export const PRODUCT_SELECT = '*, shops!products_shop_id_fkey(*)';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  || import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl?.startsWith('https://')
  && supabasePublishableKey
  && !supabasePublishableKey.includes('COLLER_ICI')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey)
  : null;

export function mapProduct(row) {
  const shop = Array.isArray(row.shops) ? row.shops[0] || {} : row.shops || {};
  return {
    id: row.id,
    name: row.name,
    cat: row.category_id,
    price: Number(row.price_fc),
    originalPrice: row.original_price_fc == null ? null : Number(row.original_price_fc),
    currency: row.price_currency === 'USD' ? 'USD' : 'FC',
    priceAmount: Number(row.price_amount ?? row.price_fc),
    originalPriceAmount: row.original_price_amount != null ? Number(row.original_price_amount) : (row.original_price_fc == null ? null : Number(row.original_price_fc)),
    shopRate: Number(shop.exchange_rate) || DEFAULT_RATE,
    shopLogo: shop.logo_url || '',
    promotionEndsAt: row.promotion_ends_at || null,
    createdAt: row.created_at || '',
    views: Number(row.view_count || 0),
    stock: row.stock,
    shopId: row.shop_id,
    shopName: shop.name || 'Boutique',
    shopPhone: shop.phone || '',
    shopLocation: shop.location || '',
    shopAddress: shop.address || '',
    shopDescription: shop.description || '',
    shopServices: shop.services || '',
    shopAIEnabled: Boolean(shop.ai_enabled),
    shopAIInstructions: shop.ai_instructions || '',
    shopPrivacyPolicy: shop.privacy_policy || shop.ai_privacy_policy || '',
    image: row.image_urls?.[0] || '',
    images: row.image_urls || [],
    desc: row.description,
    specs: Array.isArray(row.specs) ? row.specs : [],
    delivery: {
      sameDay: row.delivery_same_day,
      min: row.min_delivery_days,
      max: row.max_delivery_days
    },
    certified: Boolean(shop.certified)
  };
}

export function mapShop(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    phone: row.phone || '',
    location: row.location || 'Goma',
    address: row.address || '',
    category: row.category_id || '',
    description: row.description || '',
    services: row.services || '',
    certified: Boolean(row.certified),
    certificationStatus: row.certification_status || 'none',
    aiEnabled: Boolean(row.ai_enabled),
    aiInstructions: row.ai_instructions || '',
    aiPrivacyPolicy: row.ai_privacy_policy || '',
    logoUrl: row.logo_url || '',
    deliveryPolicy: row.delivery_policy || '',
    privacyPolicy: row.privacy_policy || '',
    acceptsCash: row.accepts_cash ?? true,
    acceptsMobileMoney: Boolean(row.accepts_mobile_money),
    acceptsCredit: Boolean(row.accepts_credit),
    latitude: row.latitude,
    longitude: row.longitude,
    deliveryZones: Array.isArray(row.delivery_zones) ? row.delivery_zones : [],
    exchangeRate: Number(row.exchange_rate) || DEFAULT_RATE,
    storefront: row.storefront && typeof row.storefront === 'object' ? row.storefront : {}
  };
}

export async function fetchProducts() {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('status', 'active')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(mapProduct);
}

export async function fetchShops() {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const { data, error } = await supabase
    .from('shops')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (error) throw error;
  return data.map(mapShop);
}
