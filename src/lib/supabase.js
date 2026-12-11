import { createClient } from '@supabase/supabase-js';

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
    deliveryZones: Array.isArray(row.delivery_zones) ? row.delivery_zones : []
  };
}

export async function fetchProducts() {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const { data, error } = await supabase
    .from('products')
    .select('*, shops!products_shop_id_fkey(id, name, certified, phone, location, address, description, services, ai_enabled, ai_instructions, ai_privacy_policy, privacy_policy)')
    .eq('status', 'active')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(mapProduct);
}

export async function fetchShops() {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const { data, error } = await supabase
    .from('shops')
    .select('id, owner_id, name, phone, location, address, category_id, description, services, certified, certification_status, ai_enabled, ai_instructions, ai_privacy_policy, logo_url, delivery_policy, privacy_policy, accepts_cash, accepts_mobile_money, accepts_credit, latitude, longitude, delivery_zones')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (error) throw error;
  return data.map(mapShop);
}
