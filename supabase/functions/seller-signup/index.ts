import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

function text(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

async function hashIp(ip: string, secret: string) {
  const bytes = new TextEncoder().encode(`${secret}:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ success: false, error: 'Méthode non autorisée.' }, 405);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceKey) {
      console.error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY absent des secrets Edge.');
      return json({ success: false, error: 'La création des comptes vendeurs est momentanément indisponible.' }, 503);
    }

    const body = await request.json();
    const email = text(body?.email, 254).toLowerCase();
    const password = typeof body?.password === 'string' ? body.password : '';
    const supplied = body?.metadata && typeof body.metadata === 'object' ? body.metadata : {};
    const fullName = text(supplied.full_name, 120);
    const phone = text(supplied.phone, 24);
    const shopName = text(supplied.shop_name, 120);
    const shopPhone = text(supplied.shop_phone, 24) || phone;
    const shopLocation = text(supplied.shop_location, 80) || 'Goma';
    const shopAddress = text(supplied.shop_address, 200);
    const shopCategory = text(supplied.shop_category, 80);
    const shopDescription = text(supplied.shop_description, 1000) || `Boutique locale à ${shopLocation}.`;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ success: false, error: 'Saisissez une adresse e-mail valide.' });
    }
    if (password.length < 8 || password.length > 128) {
      return json({ success: false, error: 'Le mot de passe doit contenir entre 8 et 128 caractères.' });
    }
    if (!fullName || !/^\+243\d{9}$/.test(phone) || !shopName || !/^\+243\d{9}$/.test(shopPhone) || !shopAddress || !shopCategory) {
      return json({ success: false, error: 'Vérifiez votre nom, vos numéros, ainsi que le nom, la catégorie et l’adresse de la boutique.' });
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const forwardedFor = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
    const clientIp = request.headers.get('cf-connecting-ip') || forwardedFor || 'unknown';
    const ipHash = await hashIp(clientIp, serviceKey);
    const hourWindow = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString();
    const { data: allowed, error: rateError } = await supabase.rpc('consume_seller_signup_rate_limit', {
      p_ip_hash: ipHash,
      p_window_started_at: hourWindow,
      p_max_attempts: 5
    });
    if (rateError) {
      console.error('La limite de création vendeur est indisponible.', rateError);
      return json({ success: false, error: 'La création de compte est temporairement indisponible. Réessayez plus tard.' }, 503);
    }
    if (!allowed) return json({ success: false, error: 'Trop de tentatives depuis cet accès. Réessayez dans un moment.' }, 429);

    const { error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role: 'vendeur',
        full_name: fullName,
        phone,
        home_address: text(supplied.home_address, 200),
        shop_name: shopName,
        shop_phone: shopPhone,
        shop_location: shopLocation,
        shop_address: shopAddress,
        shop_category: shopCategory,
        shop_description: shopDescription,
        shop_services: text(supplied.shop_services, 500),
        shop_business_id: text(supplied.shop_business_id, 100)
      }
    });
    if (error) {
      const authMessage = `${error.code || ''} ${error.message}`.toLowerCase();
      if (/already|registered|exists/.test(authMessage)) {
        return json({ success: false, error: 'Cette adresse e-mail est déjà utilisée. Connectez-vous ou choisissez une autre adresse.' });
      }
      console.error('Impossible de créer le compte vendeur.', error);
      return json({ success: false, error: 'Le compte vendeur n’a pas pu être créé. Vérifiez les informations puis réessayez.' });
    }

    return json({ success: true });
  } catch (error) {
    console.error('Erreur interne pendant la création du compte vendeur.', error);
    return json({ success: false, error: 'La création du compte vendeur a échoué. Réessayez.' }, 500);
  }
});
