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
    stock: row.stock,
    shopId: row.shop_id,
    shopName: shop.name || 'Boutique',
    shopPhone: shop.phone || '',
    shopLocation: shop.location || '',
    shopAddress: shop.address || '',
    shopDescription: shop.description || '',
    shopServices: shop.services || '',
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
    aiEnabled: Boolean(row.ai_enabled)
  };
}

export async function fetchProducts() {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const { data, error } = await supabase
    .from('products')
    .select('*, shops!products_shop_id_fkey(id, name, certified, phone, location, address, description, services)')
    .eq('status', 'active')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(mapProduct);
}

export async function fetchShops() {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const { data, error } = await supabase
    .from('shops')
    .select('id, owner_id, name, phone, location, address, category_id, description, services, certified, certification_status, ai_enabled')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (error) throw error;
  return data.map(mapShop);
}
