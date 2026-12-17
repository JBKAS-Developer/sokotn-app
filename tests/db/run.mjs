// Tests des règles de la base SokoTN (droits, litiges, badge, livraison, annonces…).
// Toutes les migrations sont appliquées dans une base PostgreSQL en mémoire (PGlite),
// puis des scénarios vérifient ce qui doit être accepté ou refusé.
// Lancer : npm run test:db
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../supabase/migrations');
let failures = 0;
const check = (label, condition, detail = '') => {
  if (condition) console.log('✔', label);
  else { failures += 1; console.log('✘ ÉCHEC', label, detail); }
};
const db = new PGlite();

const preamble = `
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth; create schema storage; create schema extensions; create schema net;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}',
  last_sign_in_at timestamptz, banned_until timestamptz, created_at timestamptz default now(), encrypted_password text default '');
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, status text default 'unverified');
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('sub', nullif(current_setting('request.jwt.claim.sub', true), ''), 'aal', coalesce(nullif(current_setting('request.jwt.claim.aal', true), ''), 'aal1')) $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$ select 1::bigint $$;
create publication supabase_realtime;
grant usage on schema public, auth, storage to anon, authenticated;
grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
`;
await db.exec(preamble);

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  let sql = fs.readFileSync(path.join(dir, file), 'utf8').replace(/create extension[^;]*;/gi, '');
  if (file.startsWith('20261225')) {
    // Comptes avant la purge : 3 à garder, 2 à supprimer (dont un vendeur avec commande).
    const mk = async (email, meta) => (await db.query('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [email, meta])).rows[0].id;
    globalThis.keepIds = [await mk('JeanBaptisteKasalya@gmail.com', { full_name: 'JB', role: 'client' }), await mk('palukunzadi@gmail.com', { full_name: 'P', role: 'client' }), await mk('kabobemulumba@gmail.com', { full_name: 'K', role: 'client' })];
    const gone = await mk('vieux@test.cd', { full_name: 'Vieux', role: 'client' });
    await mk('vieuxvendeur@test.cd', { full_name: 'VV', role: 'vendeur', shop_name: 'Vieille', phone: '+243990000009', location: 'Goma', shop_category: 'clothes' });
    await db.query('insert into public.orders (buyer_id, payment_method, recipient_name, recipient_phone, neighborhood, street_address, subtotal_fc, total_fc) values ($1, "cash", "a", "b", "c", "d", 1, 1)'.replace(/\x22/g, "'"), [gone]);
    console.log('avant purge', (await db.query('select count(*)::int n from auth.users')).rows[0].n);
  }
  try {
    await db.exec(sql);
    console.log('OK  ', file);
  } catch (error) {
    console.log('ÉCHEC MIGRATION', file, '→', error.message, error.position ? `@${error.position}: ${sql.slice(error.position - 200, Number(error.position) + 100)}` : '');
    process.exit(1);
  }
}

const q = async (sql, params) => (await db.query(sql, params)).rows;
// Par défaut, session validée par la 2FA (aal2) ; asAal1 simule un simple mot de passe.
let sessionAal = 'aal2';
const as = async (uid, sql, params) => {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid || ''}', false); select set_config('request.jwt.claim.aal', '${sessionAal}', false);`);
  try { return await q(sql, params); } finally { await db.exec('reset role;'); }
};
const expectFail = async (label, fn) => { try { await fn(); failures += 1; console.log('✘ ÉCHEC : accepté alors que ce devait être refusé →', label); } catch (e) { console.log('refusé ok:', label, '→', e.message); } };

const mkUser = async (email, meta) => (await q(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, meta]))[0].id;
const purgedEmails = (await q('select lower(email) e from auth.users order by 1')).map(r => r.e).join(', ');
console.log('après purge', purgedEmails, 'commandes', (await q('select count(*)::int n from public.orders'))[0].n);
const owner = globalThis.keepIds[0]; void mkUser;
const __unused = ('JeanBaptisteKasalya@gmail.com', { full_name: 'Propriétaire', role: 'client' });
const seller = await mkUser('vendeur@test.cd', { full_name: 'Vendeur', role: 'vendeur', shop_name: 'Boutique Test', phone: '+243990000000', location: 'Goma', shop_category: 'clothes' });
const client = await mkUser('client@test.cd', { full_name: 'Client', role: 'client' });
console.log('profils', await q(`select full_name, role from public.profiles order by created_at`));
console.log('membres', await q(`select user_id = $1 as is_owner, role_id from public.admin_members`, [owner]));
console.log('admin_me owner', (await as(owner, 'select public.admin_me() as me'))[0].me);
console.log('admin_me client', (await as(client, 'select public.admin_me() as me'))[0].me);
console.log('settings anon', (await as(null, 'select key from public.app_settings order by key')).map((r) => r.key).join(','));
console.log('settings owner', (await as(owner, 'select key from public.app_settings order by key')).map((r) => r.key).join(','));
await expectFail('client → admin_dashboard', () => as(client, 'select public.admin_dashboard()'));
console.log('dashboard', JSON.stringify((await as(owner, 'select public.admin_dashboard() d'))[0].d).slice(0, 200));
// login
await q(`update auth.users set last_sign_in_at = now() where id = $1`, [client]);
const shop = (await q(`select id from public.shops where owner_id = $1`, [seller]))[0]?.id;
console.log('shop', shop);
if (shop) {
  await as(seller, `insert into public.products (shop_id, category_id, name, price_fc, status) values ($1, (select id from public.categories limit 1), 'Chemise', 1000, 'active')`, [shop]).catch((e) => console.log('produit:', e.message));
}
await as(client, `select public.admin_activity()`).catch((e) => console.log('refusé ok: client activity →', e.message));
console.log('activité', (await as(owner, 'select event_type, title, body from public.admin_activity(20)')).map((r) => `${r.event_type} | ${r.body}`));
console.log('notifs owner', (await q(`select title, body from public.notifications where user_id = $1 order by created_at`, [owner])).length);
console.log('activity rows visible client', (await as(client, 'select count(*)::int n from public.activity_events'))[0].n);
// team
const found = await as(owner, `select * from public.admin_find_user('vendeur@test.cd')`);
console.log('find', found.map((r) => r.full_name));
await as(owner, `select public.admin_save_member($1, 'moderator', true)`, [seller]);
console.log('seller me', (await as(seller, 'select public.admin_me() me'))[0].me);
await expectFail('modérateur → team', () => as(seller, 'select * from public.admin_list_team()'));
await expectFail('modérateur → payouts', () => as(seller, 'select * from public.admin_list_payouts()'));
console.log('modérateur produits', (await as(seller, `select name from public.admin_list_products()`)).length);
await expectFail('retirer le dernier super admin', () => as(owner, `select public.admin_remove_member($1)`, [owner]));
await as(owner, `select public.admin_save_role('livraison', 'Livraison', 'Suit les commandes', array['orders.view','team.manage','bogus'])`);
console.log('roles', (await as(owner, 'select id, permissions from public.admin_list_roles()')).map((r) => `${r.id}:${r.permissions.length}`).join(' '));
await as(owner, `select public.admin_update_settings('{"branding":{"appName":"SokoTN Pro","tagline":"x","logoUrl":"","brandColor":"#000000"}}'::jsonb)`);
await expectFail('clé inconnue', () => as(owner, `select public.admin_update_settings('{"bootstrap":{}}'::jsonb)`));
console.log('branding', (await as(null, `select value from public.app_settings where key = 'branding'`))[0].value);
await as(owner, `select public.admin_set_user_blocked($1, true, 'Fraude')`, [client]);
console.log('bloqué', (await q(`select blocked_at is not null b, (select banned_until from auth.users where id = $1) ban from public.profiles where id = $1`, [client]))[0]);
await as(owner, `select public.admin_set_user_blocked($1, false, '')`, [client]);
console.log('broadcast', (await as(owner, `select public.admin_broadcast('all', 'Bonjour Goma', 'Nouveautés')`))[0]);
console.log('audit', (await as(owner, 'select action from public.admin_audit()')).map((r) => r.action).join(', '));
await as(owner, `select public.admin_set_shop_active($1, false, 'Test')`, [shop]);
console.log('list shops', (await as(owner, `select name, is_active, product_count from public.admin_list_shops()`)));
console.log('list users', (await as(owner, `select full_name, email, admin_role from public.admin_list_users()`)));
console.log('orders', (await as(owner, `select count(*) from public.admin_list_orders()`)));
console.log('returns/payouts/certs/stories', (await as(owner, `select (select count(*) from public.admin_list_returns()) a, (select count(*) from public.admin_list_payouts()) b, (select count(*) from public.admin_list_certifications('')) c, (select count(*) from public.admin_list_story_reports()) d`)));
// delete account cascade
await q(`delete from auth.users where id = $1`, [client]);
console.log('compte supprimé ok, events:', (await q(`select event_type from public.activity_events order by id desc limit 3`)).map((r) => r.event_type));
await as(owner, `select public.admin_set_muted_events(array['message.sent'])`);
console.log('signup fermé');
await as(owner, `select public.admin_update_settings('{"signups":{"clients":false,"sellers":true}}'::jsonb)`);
await expectFail('inscription client fermée', () => mkUser('x@y.cd', { full_name: 'X', role: 'client' }));

console.log('---- V2 ----');
await as(owner, `select public.admin_update_settings('{"signups":{"clients":true,"sellers":true}}'::jsonb)`);
for (const period of ['24h', '7d', '30d', '90d', 'all']) {
  const d = (await as(owner, 'select public.admin_dashboard($1) d', [period]))[0].d;
  console.log('dashboard', period, d.unit, 'buckets', d.series.length, 'newClients', d.newClients, 'orders', d.orders);
}
const ev = (await q(`select id from public.activity_events where event_type = 'product.insert' limit 1`))[0].id;
const detail = (await as(owner, 'select public.admin_activity_event($1) d', [ev]))[0].d;
console.log('event detail', detail.title, '| actor', detail.actor?.name, '| target', JSON.stringify(detail.target));
const ud = (await as(owner, 'select public.admin_user_detail($1) d', [seller]))[0].d;
console.log('user detail', ud.name, ud.email, 'shop', ud.shop?.name, 'products', ud.shop?.products, 'activity', ud.recentActivity.length);
// KYC
await as(owner, `select public.admin_save_member($1, 'moderator', true)`, [seller]);
const seller2 = await mkUser('vendeur2@test.cd', { full_name: 'Vendeuse Deux', role: 'vendeur', shop_name: 'Boutique Deux', phone: '+243990000009', location: 'Goma', shop_category: 'clothes' });
const shop2 = (await q(`select id from public.shops where owner_id = $1`, [seller2]))[0].id;
await q(`update public.app_settings set value = '{"minDays":0,"minDeliveredOrders":0,"minBuyers":0,"minRating":0,"minReviews":0,"cooldownDays":0,"maxLostDisputes":2}' where key = 'certification'`);
await q(`update public.shops set logo_url = 'x', address = 'Av. Test' where id = $1`, [shop2]);
await as(seller2, `insert into public.certification_requests (shop_id, business_id, document_paths) values ($1, 'RCCM-1', array['${seller2}/a/kycFront-x.jpg'])`, [shop2]);
console.log('notif modérateur (KYC)', (await q(`select title, link, kind from public.notifications where user_id = $1 and kind = 'admin' order by created_at desc limit 2`, [seller])));
const kyc = await as(owner, `select id, shop_name, owner_email, status, previous_requests from public.admin_list_certifications('review')`);
console.log('kyc list', kyc);
await expectFail('refus sans motif', () => as(owner, `select public.admin_review_certification($1, false, '')`, [kyc[0].id]));
await as(owner, `select public.admin_review_certification($1, false, 'Photo floue, merci de renvoyer')`, [kyc[0].id]);
await expectFail('double décision', () => as(owner, `select public.admin_review_certification($1, true, '')`, [kyc[0].id]));
console.log('notif vendeur', (await q(`select title, body, link, kind from public.notifications where user_id = $1 order by created_at desc limit 1`, [seller2])));
console.log('kyc après', (await as(owner, `select status, review_note, reviewer_name from public.admin_list_certifications('')`)));
console.log('shop2', (await q(`select certified, certification_status from public.shops where id = $1`, [shop2])));
// avis & coupons
console.log('reviews', (await as(owner, `select count(*) from public.admin_list_reviews()`)));
await as(seller2, `insert into public.coupons (shop_id, code, discount_type, discount_value) values ($1, 'PROMO10', 'percent', 10)`, [shop2]).catch(e => console.log('coupon insert:', e.message));
const coupons = await as(owner, `select id, code, active from public.admin_list_coupons()`);
console.log('coupons', coupons);
if (coupons[0]) { await as(owner, `select public.admin_set_coupon_active($1, false, 'Abus')`, [coupons[0].id]); console.log('coupon après', (await q(`select active from public.coupons where id = $1`, [coupons[0].id]))); }
await expectFail('modérateur → coupons', () => as(seller, `select * from public.admin_list_coupons()`));
console.log('modérateur avis ok', (await as(seller, `select count(*) from public.admin_list_reviews()`)));
await as(owner, `select public.admin_resend_certification_email($1)`, [kyc[0].id]);
console.log('renvoi e-mail ok', (await q(`select decision_emailed_at from public.certification_requests where id = $1`, [kyc[0].id])));
await expectFail('renvoi KYC non décidé', () => as(owner, `select public.admin_resend_certification_email(gen_random_uuid())`));
console.log('perms modérateur', (await as(seller, 'select public.admin_me() me'))[0].me.permissions.includes('reviews.moderate'));
console.log('FIN');
// --- v3 blocage
await expectFail('modérateur → bloquer', () => as(seller, `select public.admin_set_user_blocked($1, true, 'Fraude avérée')`, [client]));
await expectFail('super → bloquer sans motif', () => as(owner, `select public.admin_set_user_blocked($1, true, 'ab')`, [client]));
await expectFail('super → se bloquer', () => as(owner, `select public.admin_set_user_blocked($1, true, 'Test motif')`, [owner]));
await as(owner, `select public.admin_set_user_blocked($1, true, 'Fraude avérée')`, [seller]);
console.log('bloqué v3', (await as(owner, `select public.admin_user_detail($1)->>'blockedReason' r`, [seller]))[0]);
await as(owner, `select public.admin_set_user_blocked($1, false, '')`, [seller]);
console.log('detail super', (await as(owner, `select public.admin_user_detail($1) d`, [owner]))[0].d.isSuperAdmin, (await as(owner, `select public.admin_user_detail($1) d`, [seller]))[0].d.isSuperAdmin);
console.log('roles v3', (await as(owner, "select id, ('users.manage' = any(permissions)) m from public.admin_list_roles() order by id")).map(r => `${r.id}:${r.m}`).join(' '));
// --- v4 livraison, avis, KYC
const buyer = await mkUser('acheteur@test.cd', { full_name: 'Acheteur Goma', role: 'client' });
const prod = (await q(`select id from public.products where shop_id = $1 limit 1`, [shop]))[0].id;
await q(`update public.products set status = 'active' where id = $1`, [prod]);
const mkOrder = async () => {
  const id = (await q(`insert into public.orders (buyer_id, payment_method, recipient_name, recipient_phone, neighborhood, street_address, subtotal_fc, total_fc) values ($1, 'cash', 'Acheteur', '+243990000001', 'Himbi', 'Av. du Lac', 1000, 1000) returning id`, [buyer]))[0].id;
  await q(`insert into public.order_items (order_id, product_id, product_name, unit_price_fc, quantity) values ($1, $2, 'Chemise', 1000, 1)`, [id, prod]);
  return id;
};
const o1 = await mkOrder();
console.log('code client', (await as(buyer, `select code from public.order_delivery_codes where order_id = $1`, [o1])).length, 'code vendeur', (await as(seller, `select code from public.order_delivery_codes where order_id = $1`, [o1])).length);
await as(seller, `select public.update_seller_order_status($1, 'confirmed')`, [o1]);
await as(seller, `select public.update_seller_order_status($1, 'preparing')`, [o1]);
await as(seller, `select public.update_seller_order_status($1, 'shipped', null, 'Patrick moto', '+243970000000')`, [o1]);
await expectFail('livrée sans code', () => as(seller, `select public.update_seller_order_status($1, 'delivered')`, [o1]));
console.log('mauvais code →', (await as(seller, `select public.confirm_delivery_with_code($1, '0000x') ok`, [o1]))[0].ok, (await q(`select failed_attempts from public.order_delivery_codes where order_id = $1`, [o1]))[0]);
const realCode = (await as(buyer, `select code from public.order_delivery_codes where order_id = $1`, [o1]))[0].code;
await expectFail('client → confirmer avec code', () => as(buyer, `select public.confirm_delivery_with_code($1, $2)`, [o1, realCode]));
console.log('bon code →', (await as(seller, `select public.confirm_delivery_with_code($1, $2) ok`, [o1, realCode]))[0].ok);
console.log('commande', (await q(`select status, payment_status, delivery_confirmed_by, courier_name from public.orders where id = $1`, [o1]))[0]);
console.log('étapes', (await as(buyer, `select status, note from public.order_events where order_id = $1 order by id`, [o1])).map(e => `${e.status}${e.note ? ' (' + e.note + ')' : ''}`).join(' → '));
console.log('notifs client', (await q(`select title, kind from public.notifications where user_id = $1 order by created_at`, [buyer])).map(n => n.title).join(' | '));
const o2 = await mkOrder();
await as(seller, `select public.update_seller_order_status($1, 'confirmed')`, [o2]);
await expectFail('client confirme trop tôt', () => as(buyer, `select public.buyer_confirm_delivery($1)`, [o2]));
await as(seller, `select public.update_seller_order_status($1, 'preparing')`, [o2]);
await as(seller, `select public.update_seller_order_status($1, 'shipped')`, [o2]);
await as(buyer, `select public.buyer_confirm_delivery($1)`, [o2]);
console.log('o2', (await q(`select status, delivery_confirmed_by from public.orders where id = $1`, [o2]))[0]);
// avis
await expectFail('photo étrangère', () => as(buyer, `insert into public.product_reviews (product_id, order_id, buyer_id, rating, comment, photo_urls) values ($1, $2, $3, 4, 'Bien', array['https://x.supabase.co/storage/v1/object/public/review-photos/autre/a.jpg'])`, [prod, o1, buyer]));
await as(buyer, `insert into public.product_reviews (product_id, order_id, buyer_id, rating, comment, photo_urls) values ($1, $2, $3, 4, 'Très bien', array['https://x.supabase.co/storage/v1/object/public/review-photos/' || $4 || '/a.jpg'])`, [prod, o1, buyer, buyer]);
const rev = (await q(`select id from public.product_reviews where order_id = $1`, [o1]))[0].id;
await expectFail('client répond à un avis', () => as(buyer, `select public.reply_to_review($1, 'merci')`, [rev]));
await as(seller, `select public.reply_to_review($1, 'Merci pour votre confiance !')`, [rev]);
console.log('avis', (await as(null, `select rating, author_name, photo_urls, seller_reply, shop_name from public.get_product_reviews($1)`, [prod]))[0]);
console.log('avis vendeur', (await as(seller, `select count(*)::int n from public.seller_list_reviews(false)`))[0], 'sans réponse', (await as(seller, `select count(*)::int n from public.seller_list_reviews(true)`))[0]);
await q(`update public.shops set is_active = true where id = $1`, [shop]);
console.log('confiance', (await as(null, `select public.get_shop_trust($1) t`, [shop]))[0].t);
console.log('notes produits', await as(null, `select * from public.get_product_ratings(array[$1]::uuid[])`, [prod]));
console.log('notif réponse', (await q(`select title, kind from public.notifications where user_id = $1 and kind = 'review'`, [buyer])));
// KYC
await as(seller2, `insert into public.certification_requests (shop_id, business_id, id_type, id_number, details, document_paths) values ($1, '', 'voter_card', '12345678', '{"commune":"Goma","quartier":"Himbi"}', array['x/kycFront.jpg'])`, [shop2]);
console.log('kyc', (await as(owner, `select shop_name, id_type, id_number, details from public.admin_list_certifications('review')`)).find(r => r.id_type));
await expectFail('type de pièce inconnu', () => as(seller2, `insert into public.certification_requests (shop_id, id_type) values ($1, 'bidon')`, [shop2]));
// ===== v5 : litiges et tableau de bord =====
console.log('--- v5 ---');
const o3 = await mkOrder();
await as(seller, `select public.update_seller_order_status($1, 'confirmed')`, [o3]);
await expectFail('litige avant livraison (abîmé)', () => as(buyer, `select public.open_order_dispute($1, null, 'damaged', 'refund', 'Le produit est cassé à la réception', '{}')`, [o3]));
await expectFail('non reçu avant expédition', () => as(buyer, `select public.open_order_dispute($1, null, 'not_received', 'refund', 'Je n ai rien reçu du tout', '{}')`, [o3]));
await expectFail('photo étrangère', () => as(buyer, `select public.open_order_dispute($1, null, 'damaged', 'refund', 'Le produit est cassé à la réception', array['https://x/storage/v1/object/public/dispute-photos/autre/a.jpg'])`, [o1]));
await expectFail('vendeur ouvre un litige', () => as(seller, `select public.open_order_dispute($1, null, 'damaged', 'refund', 'Le produit est cassé à la réception', '{}')`, [o1]));
const d1 = (await as(buyer, `select public.open_order_dispute($1, null, 'damaged', 'exchange', 'Le produit est cassé à la réception', array['https://x/storage/v1/object/public/dispute-photos/' || $2 || '/a.jpg']) id`, [o1, buyer]))[0].id;
console.log('litige ouvert', (await q(`select status, category, desired_outcome, array_length(photo_urls,1) n from public.order_returns where id=$1`, [d1]))[0]);
await expectFail('doublon', () => as(buyer, `select public.open_order_dispute($1, null, 'other', 'refund', 'Encore un autre souci ici', '{}')`, [o1]));
await expectFail('escalade trop tôt', () => as(buyer, `select public.buyer_update_dispute($1, 'escalate', 'Pas de réponse de la boutique')`, [d1]));
await expectFail('refus sans explication', () => as(seller, `select public.respond_to_order_return($1, 'rejected', 'non')`, [d1]));
await as(seller, `select public.respond_to_order_return($1, 'rejected', 'Le produit était intact au départ, voir photo.')`, [d1]);
await as(buyer, `select public.post_dispute_message($1, 'Voici une autre photo du colis', '{}')`, [d1]);
await expectFail('inconnu lit la discussion', () => as(client, `select * from public.get_dispute_thread($1)`, [d1]));
await expectFail('lecture directe des messages', () => as(buyer, `select * from public.order_return_messages`));
console.log('discussion vendeur', (await as(seller, `select author_role, author_name, body, is_mine from public.get_dispute_thread($1)`, [d1])).map(m => `${m.author_role}:${m.body.slice(0,30)}:${m.is_mine}`));
console.log('solde avant (bloqué)', (await as(seller, `select public.seller_balance() b`))[0].b);
await as(buyer, `select public.buyer_update_dispute($1, 'escalate', 'La boutique refuse alors que le produit est cassé')`, [d1]);
console.log('après escalade', (await q(`select status, escalation_reason from public.order_returns where id=$1`, [d1]))[0]);
console.log('admins notifiés', (await q(`select title, body from public.notifications where user_id=$1 and kind='admin' order by created_at desc limit 1`, [owner]))[0]);
console.log('liste admin', (await as(owner, `select status, category, amount_fc, message_count, buyer_phone from public.admin_list_returns('open')`))[0]);
await as(owner, `select public.post_dispute_message($1, 'SokoTN examine les photos.', '{}')`, [d1]);
await expectFail('remboursement partiel trop élevé', () => as(owner, `select public.admin_resolve_return($1, 'partial_refund', 'Moitié du prix', 999999)`, [d1]));
await expectFail('client tranche', () => as(buyer, `select public.admin_resolve_return($1, 'refund', 'Je décide moi-même')`, [d1]));
await as(owner, `select public.admin_resolve_return($1, 'partial_refund', 'Le colis était abîmé, partage des torts.', 400)`, [d1]);
console.log('décision', (await q(`select status, resolution, refund_amount_fc, resolved_by from public.order_returns where id=$1`, [d1]))[0]);
console.log('solde après', (await as(seller, `select public.seller_balance() b`))[0].b);
await expectFail('retrait au-delà du solde', () => as(seller, `select public.request_seller_payout(5000, 'mpesa', '+243990000000')`));
console.log('discussion finale', (await as(buyer, `select author_role, body from public.get_dispute_thread($1)`, [d1])).map(m => m.author_role + ':' + m.body.slice(0, 50)));
// litige accepté puis confirmé par le client
const d2 = (await as(buyer, `select public.open_order_dispute($1, null, 'wrong_item', 'refund', 'Ce n est pas la bonne couleur', '{}') id`, [o2]))[0].id;
await as(seller, `select public.respond_to_order_return($1, 'approved', 'Désolé, nous remboursons.')`, [d2]);
await as(buyer, `select public.buyer_update_dispute($1, 'confirm')`, [d2]);
console.log('d2', (await q(`select status, resolution, refund_amount_fc, resolved_by from public.order_returns where id=$1`, [d2]))[0]);
await expectFail('message sur litige clos', () => as(buyer, `select public.post_dispute_message($1, 'encore', '{}')`, [d2]));
console.log('notifs vendeur litige', (await q(`select title from public.notifications where user_id=$1 and link='#/compte/retours'`, [seller])).map(n => n.title).join(' | '));
// tableau de bord
for (const d of [7, 90]) {
  const dash = (await as(seller, `select public.seller_dashboard($1) d`, [d]))[0].d;
  console.log('dashboard', d, JSON.stringify({ ...dash, series: dash.series.length + ' points', last: dash.series.at(-1) }).slice(0, 900));
}
await expectFail('dashboard client', () => as(buyer, `select public.seller_dashboard(30)`));
// ===== v6 : badge, notifications admin, annonces =====
console.log('--- v6 ---');
await q(`update public.app_settings set value = '{"minDays":30,"minDeliveredOrders":10,"minBuyers":5,"minRating":4,"minReviews":3,"cooldownDays":30,"maxLostDisputes":2}' where key = 'certification'`);
console.log('conditions vendeur', (await as(seller, `select public.seller_certification_checks() c`))[0].c.map(c => `${c.ok ? '✔' : '✘'} ${c.id} (${c.value})`).join(' | '));
await q(`update public.shops set certification_status = 'none', certified = false where id = $1`, [shop]);
await expectFail('demande non éligible', () => as(seller, `insert into public.certification_requests (shop_id, id_type, id_number, document_paths) values ($1, 'voter_card', '1', array['x/kycFront.jpg'])`, [shop]));
// rendre la boutique éligible (seuils bas) puis tester l'approbation
await q(`update public.app_settings set value = '{"minDays":0,"minDeliveredOrders":1,"minBuyers":1,"minRating":4,"minReviews":1,"cooldownDays":0,"maxLostDisputes":2}' where key = 'certification'`);
await q(`update public.shops set logo_url = 'x', address = 'Av. Test' where id = $1`, [shop]);
console.log('conditions assouplies', (await as(seller, `select public.seller_certification_checks() c`))[0].c.filter(c => !c.ok).map(c => c.id));
// le litige perdu d1 bloque encore la condition « disputes »
await q(`update public.order_returns set resolved_at = now() - interval '100 days' where shop_id = $1`, [shop]);
await as(seller, `insert into public.certification_requests (shop_id, id_type, id_number, document_paths) values ($1, 'voter_card', '1', array['x/kycFront.jpg'])`, [shop]);
const creq = (await q(`select id from public.certification_requests where shop_id = $1 and status = 'review'`, [shop]))[0].id;
await expectFail('deuxième demande en cours', () => as(seller, `insert into public.certification_requests (shop_id, id_type, id_number, document_paths) values ($1, 'voter_card', '1', array['x/kycFront.jpg'])`, [shop]));
await expectFail('approbation sans contrôle', () => as(owner, `select public.admin_review_certification($1, true, '', array['identity'])`, [creq]));
// modérateur avec shops.certify ne peut pas attribuer
const modo = globalThis.keepIds[1];
await q(`insert into public.admin_roles (id, label, permissions) values ('certif', 'Certif', array['shops.certify']) on conflict do nothing`).catch(e => console.log('role', e.message));
await q(`insert into public.admin_members (user_id, role_id) values ($1, 'certif') on conflict (user_id) do update set role_id = 'certif'`, [modo]);
await expectFail('modérateur attribue le badge', () => as(modo, `select public.admin_review_certification($1, true, '', array['identity','selfie','activity','momo','call'])`, [creq]));
await as(owner, `select public.admin_review_certification($1, true, 'Bienvenue', array['identity','selfie','activity','momo','call'])`, [creq]);
console.log('badge', (await q(`select certification_status, certified from public.shops where id = $1`, [shop]))[0]);
// retrait automatique après 2 litiges perdus
await q(`update public.order_returns set resolved_at = now() where shop_id = $1`, [shop]);
const o4 = await mkOrder();
for (const st of ['confirmed', 'preparing', 'shipped']) await as(seller, `select public.update_seller_order_status($1, $2)`, [o4, st]);
await as(buyer, `select public.buyer_confirm_delivery($1)`, [o4]);
const d4 = (await as(buyer, `select public.open_order_dispute($1, null, 'not_received', 'refund', 'Jamais reçu ce colis là', '{}') id`, [o4]))[0].id;
await as(seller, `select public.respond_to_order_return($1, 'rejected', 'Le livreur a bien remis le colis.')`, [d4]);
await as(buyer, `select public.buyer_update_dispute($1, 'escalate', 'Je n ai jamais reçu le colis')`, [d4]);
await as(owner, `select public.admin_resolve_return($1, 'refund', 'Pas de preuve de livraison')`, [d4]);
console.log('après 2e litige perdu', (await q(`select certification_status, certified from public.shops where id = $1`, [shop]))[0], (await q(`select title from public.notifications where user_id = $1 and kind = 'kyc' order by created_at desc limit 1`, [seller]))[0]);
await expectFail('modérateur retire le badge', () => as(modo, `select public.admin_revoke_certification($1, 'test test')`, [shop]));
// notifications admin filtrées
const before = (await q(`select count(*)::int n from public.notifications where user_id = $1 and kind = 'admin'`, [owner]))[0].n;
await as(seller, `update public.products set name = 'Chemise bleue' where id = $1`, [prod]);
const after = (await q(`select count(*)::int n from public.notifications where user_id = $1 and kind = 'admin'`, [owner]))[0].n;
console.log('notif admin après modif produit', before, '→', after, '| types restants', (await q(`select distinct details->>'eventType' t from public.notifications where user_id = $1 and kind = 'admin'`, [owner])).map(r => r.t).join(','));
// annonces
console.log('publics', (await as(owner, `select public.admin_broadcast_audiences() a`))[0].a);
await expectFail('client envoie une annonce', () => as(buyer, `select public.admin_broadcast('all', 'Promo', 'x')`));
await expectFail('lien invalide', () => as(owner, `select public.admin_broadcast('all', 'Promo', 'x', 'javascript:alert(1)')`));
const b1 = (await as(owner, `select public.admin_broadcast('sellers_uncertified', 'Obtenez le badge', 'Voici comment…', '#/compte', true) r`))[0].r;
console.log('annonce', b1, (await as(owner, `select audience, recipients, email_status from public.admin_list_broadcasts()`))[0]);
console.log('destinataires e-mail', (await q(`select email from public.broadcast_email_recipients($1)`, [b1.id])).map(r => r.email));
await expectFail('client lit les e-mails', () => as(buyer, `select * from public.broadcast_email_recipients($1)`, [b1.id]));
console.log('notif reçue', (await q(`select title, kind, link from public.notifications where kind = 'announcement' limit 1`))[0]);

// ===== Livraison à tarif unique =====
console.log('--- livraison ---');
const o5 = await mkOrder();
const fee5 = (await q(`select subtotal_fc::numeric s, shipping_fee_fc::numeric f, total_fc::numeric t from public.orders where id = $1`, [o5]))[0];
check('frais de livraison unique de 2 500 FC', Number(fee5.f) === 2500 && Number(fee5.t) === Number(fee5.s) + 2500, JSON.stringify(fee5));
await q(`update public.orders set shipping_fee_fc = 0, total_fc = 1 where id = $1`, [o5]);
const fee5b = (await q(`select shipping_fee_fc::numeric f, total_fc::numeric t from public.orders where id = $1`, [o5]))[0];
check('impossible de modifier les frais ou le total d’une commande', Number(fee5b.f) === 2500 && Number(fee5b.t) === Number(fee5.t), JSON.stringify(fee5b));
await as(owner, `select public.admin_update_settings('{"delivery":{"feeFc":3000}}'::jsonb)`);
await expectFail('frais négatifs', () => as(owner, `select public.admin_update_settings('{"delivery":{"feeFc":-5}}'::jsonb)`));
const o6 = await mkOrder();
check('nouveau tarif appliqué aux nouvelles commandes seulement', Number((await q(`select shipping_fee_fc::numeric f from public.orders where id = $1`, [o6]))[0].f) === 3000 && Number((await q(`select shipping_fee_fc::numeric f from public.orders where id = $1`, [o5]))[0].f) === 2500);
await as(seller, `update public.shops set delivery_zones = '[{"name":"Himbi","fee_fc":9000}]' where id = $1`, [shop]).catch(() => {});
check('zones de livraison désactivées', (await q(`select delivery_zones from public.shops where id = $1`, [shop]))[0].delivery_zones.length === 0);

// ===== Sécurité des comptes =====
console.log('--- sécurité ---');
const asAal1 = async (uid, sql, params) => { sessionAal = 'aal1'; try { return await as(uid, sql, params); } finally { sessionAal = 'aal2'; } };
const me1 = (await asAal1(owner, `select public.admin_me() m`))[0].m;
check('admin sans 2FA : rôle connu mais aucun droit', me1 && me1.isSuper === true && me1.mfaVerified === false && me1.permissions.length === 0, JSON.stringify(me1));
await expectFail('tableau de bord admin sans 2FA', () => asAal1(owner, `select public.admin_dashboard()`));
await expectFail('blocage d’un compte sans 2FA', () => asAal1(owner, `select public.admin_set_user_blocked($1, true, 'test')`, [client]));
const me2 = (await as(owner, `select public.admin_me() m`))[0].m;
check('admin avec 2FA : droits complets', me2.mfaVerified === true && me2.permissions.length > 5, JSON.stringify(me2).slice(0, 120));
const secUser = await mkUser('securite@test.cd', { full_name: 'Sécu', role: 'client' });
check('client : pas de fiche admin', (await as(client, `select public.admin_me() m`))[0].m === null);
await q(`update auth.users set encrypted_password = 'ancien' where id = $1`, [secUser]);
await q(`update auth.users set encrypted_password = 'nouveau' where id = $1`, [secUser]);
const factor = (await q(`insert into auth.mfa_factors (user_id) values ($1) returning id`, [secUser]))[0].id;
await q(`update auth.mfa_factors set status = 'verified' where id = $1`, [factor]);
await q(`delete from auth.mfa_factors where id = $1`, [factor]);
const events = (await q(`select kind from public.security_events where user_id = $1 order by created_at`, [secUser])).map(r => r.kind).join(',');
check('alertes : mot de passe, 2FA activée puis désactivée', events === 'password_changed,mfa_enabled,mfa_disabled', events);
check('alertes : notifications « security » créées', (await q(`select count(*)::int n from public.notifications where user_id = $1 and kind = 'security'`, [secUser]))[0].n === 3);
check('alertes : chacun ne voit que les siennes', (await as(seller, `select count(*)::int n from public.security_events`))[0].n === 0 && (await as(secUser, `select count(*)::int n from public.security_events`))[0].n === 3);
const annBefore = (await q(`select count(*)::int n from public.notifications where kind = 'announcement'`))[0].n;
await as(owner, `select public.admin_broadcast($1, 'Message perso', 'Bonjour', '', false)`, ['user:' + secUser]);
const personal = await q(`select user_id from public.notifications where kind = 'announcement' and title = 'Message perso'`);
check('message à un seul utilisateur', personal.length === 1 && personal[0].user_id === secUser && (await q(`select count(*)::int n from public.notifications where kind = 'announcement'`))[0].n === annBefore + 1);
await expectFail('message à un utilisateur inexistant', () => as(owner, `select public.admin_broadcast($1, 'Message', 'x', '', false)`, ['user:00000000-0000-0000-0000-000000000000']));
const ownNotifs = () => `select count(*)::int n from public.notifications where user_id = '${secUser}'`;
check('sans 2FA activée : accès normal par mot de passe', (await asAal1(secUser, ownNotifs()))[0].n > 0);
await q(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [secUser]);
check('2FA activée : rien n’est lisible avant le code', (await asAal1(secUser, ownNotifs()))[0].n === 0);
check('2FA activée : tout est lisible après le code', (await as(secUser, ownNotifs()))[0].n > 0);
await expectFail('2FA activée : écriture refusée avant le code', async () => { const pid = (await q(`select id from public.products limit 1`))[0].id; await asAal1(secUser, `insert into public.favorites (user_id, product_id) values ($1, $2)`, [secUser, pid]); });
check('les autres comptes ne sont pas affectés', (await asAal1(seller, `select count(*)::int n from public.notifications`))[0].n > 0);
await expectFail('message individuel par un client', () => as(client, `select public.admin_broadcast($1, 'Message', 'x', '', false)`, ['user:' + seller]));

// ===== Vérifications clés (le script échoue si l'une d'elles ne passe pas) =====
console.log('--- vérifications ---');
check('purge : seuls les 3 comptes conservés restent', purgedEmails === 'jeanbaptistekasalya@gmail.com, kabobemulumba@gmail.com, palukunzadi@gmail.com', purgedEmails);
const order1 = (await q(`select status, payment_status, delivery_confirmed_by from public.orders where id = $1`, [o1]))[0];
check('livraison confirmée par code → livrée et payée', order1.status === 'delivered' && order1.payment_status === 'paid' && order1.delivery_confirmed_by === 'code', JSON.stringify(order1));
const dec1 = (await q(`select status, resolution, refund_amount_fc::numeric r from public.order_returns where id = $1`, [d1]))[0];
check('arbitrage : remboursement partiel de 400 FC', dec1.status === 'resolved' && dec1.resolution === 'partial_refund' && Number(dec1.r) === 400, JSON.stringify(dec1));
const shopNow = (await q(`select certification_status from public.shops where id = $1`, [shop]))[0];
check('badge retiré après 2 litiges perdus', shopNow.certification_status === 'none', JSON.stringify(shopNow));
check('annonce : notification « announcement » créée', (await q(`select count(*)::int n from public.notifications where kind = 'announcement'`))[0].n > 0);
const strayAdmin = await q(`select title, details->>'eventType' t, created_at from public.notifications where kind = 'admin' and details ? 'eventType' and not public.admin_event_notifies(details->>'eventType')`);
check('notifications admin : aucun événement non prévu', strayAdmin.length === 0, JSON.stringify(strayAdmin.slice(0, 3)));

console.log(failures ? `\n${failures} échec(s).` : '\nTous les tests passent.');
process.exit(failures ? 1 : 0);
