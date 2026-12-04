import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey)
  : null;

export function mapProduct(row) {
  const shop = row.shops || {};
  return {
    id: row.id,
    name: row.name,
    cat: row.category_id,
    price: Number(row.price_fc),
    stock: row.stock,
    shopId: row.shop_id,
    shopName: shop.name || 'Boutique locale',
    shopPhone: shop.phone || '',
    shopLocation: shop.location || '',
    shopAddress: shop.address || '',
    shopDescription: shop.description || '',
    shopServices: shop.services || '',
    image: row.image_urls?.[0] || '',
    images: row.image_urls || [],
    desc: row.description,
    specs: row.specs || [],
    delivery: {
      sameDay: row.delivery_same_day,
      min: row.min_delivery_days,
      max: row.max_delivery_days
    },
    certified: Boolean(shop.certified)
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
