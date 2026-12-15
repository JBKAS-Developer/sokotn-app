-- =====================================================================
-- Espace administrateur — deuxième étape
--   * notifications détaillées (lien, type, détails) reçues en direct
--   * notifications des administrateurs selon leurs permissions
--   * tableau de bord filtrable (24 h, 7 j, 30 j, 90 j, tout)
--   * détail d'un événement et fiche complète d'un utilisateur
--   * KYC : note de décision, notification et e-mail au vendeur
--   * modération des avis clients et des codes promo
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. Montants lisibles (1 250 000 FC) dans les textes générés
-- ---------------------------------------------------------------------
create or replace function public.format_fc(p_value numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(to_char(round(coalesce(p_value, 0)), 'FM999,999,999,990'), ',', ' ') || ' FC';
$$;

-- Activité : mêmes règles qu'avant, montants au format local.
create or replace function public.record_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  prev jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  actor uuid := (select auth.uid());
  actor_name text;
  kind text;
  title text;
  body text := '';
  target_type text := tg_table_name;
  target_id text := coalesce(rec ->> 'id', '');
  shop_name text;
begin
  -- Les suppressions en cascade (ex. produit supprimé avec ses favoris) ne sont pas des actions.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return null; end if;
  -- Messages et signalements : seule la création compte (le contenu reste privé).
  if tg_table_name in ('messages', 'story_reports', 'conversations', 'product_reviews') and tg_op <> 'INSERT' then return null; end if;
  if tg_op = 'UPDATE' then
    -- On ignore les changements techniques (compteurs, stock, horodatage, accusés de lecture).
    if (rec - array['updated_at','view_count','stock','read_at','delivered_at','last_seen_at']::text[])
       = (prev - array['updated_at','view_count','stock','read_at','delivered_at','last_seen_at']::text[]) then
      return null;
    end if;
  end if;

  if tg_table_name = 'profiles' and tg_op = 'INSERT' then actor := (rec ->> 'id')::uuid; end if;
  actor_name := coalesce(nullif(btrim((select full_name from public.profiles where id = actor)), ''), 'Un utilisateur');
  if rec ? 'shop_id' then shop_name := (select name from public.shops where id = (rec ->> 'shop_id')::uuid); end if;

  case tg_table_name
    when 'profiles' then
      if tg_op = 'INSERT' then
        kind := 'user.signup'; title := 'Nouvelle inscription';
        body := format('%s a créé un compte %s.', coalesce(nullif(rec ->> 'full_name', ''), 'Un utilisateur'), case when rec ->> 'role' = 'vendeur' then 'vendeur' else 'client' end);
      elsif tg_op = 'DELETE' then
        kind := 'user.deleted'; title := 'Compte supprimé';
        body := format('%s a supprimé son compte.', coalesce(nullif(rec ->> 'full_name', ''), 'Un utilisateur'));
      else
        if (rec ->> 'blocked_at') is distinct from (prev ->> 'blocked_at') then return null; end if;
        kind := 'user.profile'; title := 'Profil modifié';
        body := format('%s a modifié son profil.', coalesce(nullif(rec ->> 'full_name', ''), actor_name));
      end if;
    when 'shops' then
      kind := case tg_op when 'INSERT' then 'shop.created' else 'shop.updated' end;
      title := case tg_op when 'INSERT' then 'Nouvelle boutique' else 'Boutique modifiée' end;
      body := format('%s · %s', rec ->> 'name', actor_name);
    when 'products' then
      kind := 'product.' || lower(tg_op);
      title := case tg_op when 'INSERT' then 'Nouveau produit' when 'UPDATE' then 'Produit modifié' else 'Produit supprimé' end;
      body := format('%s · %s', rec ->> 'name', coalesce(shop_name, 'boutique'));
    when 'stories' then
      kind := 'story.' || case tg_op when 'INSERT' then 'published' else 'deleted' end;
      title := case tg_op when 'INSERT' then 'Nouvelle story' else 'Story supprimée' end;
      body := coalesce(shop_name, 'Une boutique');
    when 'story_reports' then
      kind := 'story.reported'; title := 'Story signalée';
      body := format('%s : « %s »', actor_name, left(rec ->> 'reason', 120));
      target_id := coalesce(rec ->> 'story_id', '');
    when 'orders' then
      if tg_op = 'INSERT' then
        kind := 'order.created'; title := 'Nouvelle commande';
        body := format('%s · %s', actor_name, public.format_fc((rec ->> 'total_fc')::numeric));
      else
        if (rec ->> 'status') is not distinct from (prev ->> 'status') then return null; end if;
        kind := 'order.status'; title := 'Commande mise à jour';
        body := format('#%s : %s → %s', upper(right(rec ->> 'id', 8)), prev ->> 'status', rec ->> 'status');
      end if;
    when 'order_returns' then
      kind := case tg_op when 'INSERT' then 'return.requested' else 'return.updated' end;
      title := case tg_op when 'INSERT' then 'Demande de retour' else 'Retour mis à jour' end;
      body := format('%s · %s', coalesce(shop_name, 'boutique'), coalesce(rec ->> 'status', ''));
    when 'seller_payout_requests' then
      kind := case tg_op when 'INSERT' then 'payout.requested' else 'payout.updated' end;
      title := case tg_op when 'INSERT' then 'Demande de retrait' else 'Retrait mis à jour' end;
      body := format('%s · %s (%s)', coalesce(shop_name, 'boutique'), public.format_fc((rec ->> 'amount_fc')::numeric), rec ->> 'status');
    when 'certification_requests' then
      kind := 'certification.' || case tg_op when 'INSERT' then 'requested' else 'updated' end;
      title := 'Certification'; body := format('%s · %s', coalesce(shop_name, 'boutique'), rec ->> 'status');
    when 'product_reviews' then
      kind := 'review.created'; title := 'Nouvel avis';
      body := format('%s a noté un produit %s/5.', actor_name, rec ->> 'rating');
    when 'conversations' then
      kind := 'conversation.started'; title := 'Nouvelle discussion';
      body := format('%s · %s', actor_name, coalesce(shop_name, 'boutique'));
    when 'messages' then
      -- Le contenu des messages reste privé : seul le fait qu'un message a été envoyé est enregistré.
      kind := 'message.sent'; title := 'Message envoyé';
      body := format('%s a envoyé %s.', actor_name, case rec ->> 'attachment_type' when 'image' then 'une photo' when 'audio' then 'un message vocal' else 'un message' end);
      target_id := coalesce(rec ->> 'conversation_id', '');
    when 'shop_follows' then
      kind := 'shop.' || case tg_op when 'INSERT' then 'followed' else 'unfollowed' end;
      title := case tg_op when 'INSERT' then 'Nouvel abonné' else 'Désabonnement' end;
      body := format('%s · %s', actor_name, coalesce(shop_name, 'boutique'));
      target_id := coalesce(rec ->> 'shop_id', '');
    when 'favorites' then
      kind := 'product.' || case tg_op when 'INSERT' then 'saved' else 'unsaved' end;
      title := case tg_op when 'INSERT' then 'Ajout aux favoris' else 'Retrait des favoris' end;
      body := format('%s · %s', actor_name, coalesce((select name from public.products where id = (rec ->> 'product_id')::uuid), 'produit'));
      target_id := coalesce(rec ->> 'product_id', '');
    when 'coupons' then
      kind := 'coupon.' || lower(tg_op); title := 'Code promo';
      body := format('%s · %s', rec ->> 'code', coalesce(shop_name, 'boutique'));
    else
      kind := tg_table_name || '.' || lower(tg_op); title := tg_table_name; body := actor_name;
  end case;

  insert into public.activity_events (actor_id, event_type, title, body, target_type, target_id)
  values (actor, kind, title, body, target_type, target_id);
  return null;
end;
$$;
-- ---------------------------------------------------------------------
-- 1. Notifications détaillées et en direct
-- ---------------------------------------------------------------------
alter table public.notifications
  add column if not exists link text not null default '',
  add column if not exists kind text not null default '',
  add column if not exists details jsonb not null default '{}'::jsonb,
  add column if not exists event_id bigint;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end;
$$;

-- Notification adressée à un utilisateur, avec un lien vers l'écran concerné.
drop function if exists public.admin_notify(uuid, text, text);
create or replace function public.admin_notify(p_user uuid, p_title text, p_body text, p_link text default '', p_kind text default 'info')
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body, link, kind)
  select p_user, p_title, p_body, coalesce(p_link, ''), coalesce(p_kind, 'info') where p_user is not null;
$$;
revoke execute on function public.admin_notify(uuid, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Nouvelle permission : modération des avis clients
-- ---------------------------------------------------------------------
create or replace function public.admin_permission_catalog()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'dashboard.view', 'activity.view', 'users.view', 'users.manage',
    'shops.view', 'shops.manage', 'shops.certify', 'products.manage', 'reviews.moderate',
    'stories.moderate', 'orders.view', 'orders.manage', 'returns.manage',
    'payouts.view', 'payouts.manage', 'broadcast.send', 'settings.manage',
    'audit.view', 'team.manage'
  ]::text[];
$$;

update public.admin_roles set permissions = public.admin_permission_catalog() where id = 'super_admin';
update public.admin_roles set permissions = array(select distinct unnest(permissions || array['reviews.moderate'])) where id in ('admin', 'moderator');

-- ---------------------------------------------------------------------
-- 3. Qui reçoit quoi : les super administrateurs reçoivent tout ; les autres
--    membres reçoivent les événements liés à leurs permissions.
-- ---------------------------------------------------------------------
create or replace function public.admin_event_permission(p_event text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_event like 'certification.%' then 'shops.certify'
    when p_event = 'story.reported' then 'stories.moderate'
    when p_event like 'payout.%' then 'payouts.view'
    when p_event like 'return.%' then 'returns.manage'
    when p_event like 'order.%' then 'orders.view'
    when p_event = 'review.created' then 'reviews.moderate'
    when p_event in ('product.insert', 'product.update') then 'products.manage'
    when p_event in ('shop.created', 'shop.updated') then 'shops.view'
    when p_event in ('user.signup', 'user.deleted') then 'users.view'
    else null
  end;
$$;

create or replace function public.notify_super_admins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  needed text := public.admin_event_permission(new.event_type);
begin
  insert into public.notifications (user_id, title, body, link, kind, event_id, details)
  select m.user_id, new.title, new.body, '#/admin/activite/' || new.id, 'admin', new.id,
         jsonb_build_object('eventType', new.event_type, 'targetType', new.target_type, 'targetId', new.target_id)
  from public.admin_members m
  join public.profiles p on p.id = m.user_id and p.blocked_at is null
  where m.active
    and m.user_id is distinct from new.actor_id
    and not (new.event_type = any(m.muted_events))
    and (
      m.role_id = 'super_admin'
      or (needed is not null and needed = any(public.admin_permissions(m.user_id)))
    );
  return null;
end;
$$;
revoke execute on function public.notify_super_admins() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Tableau de bord filtrable
-- ---------------------------------------------------------------------
drop function if exists public.admin_dashboard();
create or replace function public.admin_dashboard(p_period text default '30d')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  period text := case when p_period in ('24h', '7d', '30d', '90d', 'all') then p_period else '30d' end;
  since timestamptz;
  bucket_start timestamptz;
  unit text;
  step interval;
begin
  perform public.admin_require('dashboard.view');
  case period
    when '24h' then since := now() - interval '24 hours'; unit := 'hour'; step := interval '1 hour'; bucket_start := date_trunc('hour', now()) - interval '23 hours';
    when '7d' then since := now() - interval '7 days'; unit := 'day'; step := interval '1 day'; bucket_start := date_trunc('day', now()) - interval '6 days';
    when '30d' then since := now() - interval '30 days'; unit := 'day'; step := interval '1 day'; bucket_start := date_trunc('day', now()) - interval '29 days';
    when '90d' then since := now() - interval '90 days'; unit := 'week'; step := interval '1 week'; bucket_start := date_trunc('week', now()) - interval '12 weeks';
    else
      since := '-infinity'::timestamptz; unit := 'month'; step := interval '1 month';
      bucket_start := greatest(
        date_trunc('month', coalesce((select min(created_at) from public.profiles), now())),
        date_trunc('month', now()) - interval '23 months');
  end case;

  return jsonb_build_object(
    'period', period,
    'unit', unit,
    -- Sur la période choisie
    'newClients', (select count(*) from public.profiles where role = 'client' and created_at >= since),
    'newSellers', (select count(*) from public.profiles where role = 'vendeur' and created_at >= since),
    'newShops', (select count(*) from public.shops where created_at >= since),
    'newProducts', (select count(*) from public.products where created_at >= since),
    'orders', (select count(*) from public.orders where created_at >= since),
    'ordersCancelled', (select count(*) from public.orders where created_at >= since and status = 'cancelled'),
    'ordersDelivered', (select count(*) from public.orders where created_at >= since and status = 'delivered'),
    'revenue', (select coalesce(sum(total_fc), 0) from public.orders where created_at >= since and status <> 'cancelled'),
    'revenueDelivered', (select coalesce(sum(total_fc), 0) from public.orders where created_at >= since and status = 'delivered'),
    'averageBasket', (select coalesce(round(avg(total_fc)), 0) from public.orders where created_at >= since and status <> 'cancelled'),
    'messages', (select count(*) from public.messages where created_at >= since),
    'conversations', (select count(*) from public.conversations where created_at >= since),
    'reviews', (select count(*) from public.product_reviews where created_at >= since),
    'kycSubmitted', (select count(*) from public.certification_requests where created_at >= since),
    'logins', (select count(*) from public.activity_events where event_type = 'user.login' and created_at >= since),
    'activeUsers', (select count(distinct actor_id) from public.activity_events where created_at >= since),
    -- État actuel
    'clients', (select count(*) from public.profiles where role = 'client'),
    'sellers', (select count(*) from public.profiles where role = 'vendeur'),
    'blockedUsers', (select count(*) from public.profiles where blocked_at is not null),
    'shopsActive', (select count(*) from public.shops where is_active),
    'shopsSuspended', (select count(*) from public.shops where not is_active),
    'shopsCertified', (select count(*) from public.shops where certified),
    'products', (select count(*) from public.products where status = 'active'),
    'ordersPending', (select count(*) from public.orders where status in ('pending', 'confirmed', 'preparing', 'shipped')),
    'pendingCertifications', (select count(*) from public.certification_requests where status = 'review'),
    'pendingReports', (select count(distinct r.story_id) from public.story_reports r join public.stories s on s.id = r.story_id),
    'pendingPayouts', (select count(*) from public.seller_payout_requests where status in ('requested', 'processing')),
    'pendingReturns', (select count(*) from public.order_returns where status = 'requested'),
    'topShops', (select coalesce(jsonb_agg(t order by t.revenue desc), '[]'::jsonb) from (
        select s.id, s.name, s.logo_url as "logoUrl", count(distinct o.id) as orders, coalesce(sum(oi.unit_price_fc * oi.quantity), 0) as revenue
        from public.order_items oi
        join public.orders o on o.id = oi.order_id and o.status <> 'cancelled' and o.created_at >= since
        join public.products p on p.id = oi.product_id
        join public.shops s on s.id = p.shop_id
        group by s.id order by revenue desc limit 5) t),
    'series', (select coalesce(jsonb_agg(jsonb_build_object(
        'at', b,
        'signups', (select count(*) from public.profiles where date_trunc(unit, created_at) = b),
        'orders', (select count(*) from public.orders where date_trunc(unit, created_at) = b),
        'revenue', (select coalesce(sum(total_fc), 0) from public.orders where status <> 'cancelled' and date_trunc(unit, created_at) = b)
      ) order by b), '[]'::jsonb)
      from generate_series(bucket_start, date_trunc(unit, now()), step) b)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Détail d'un événement de l'activité
-- ---------------------------------------------------------------------
create or replace function public.admin_activity_event(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.activity_events;
  tid uuid;
  target jsonb := null;
  actor jsonb := null;
begin
  perform public.admin_require('activity.view');
  select * into e from public.activity_events where id = p_id;
  if e.id is null then raise exception 'Événement introuvable.'; end if;
  if e.target_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then tid := e.target_id::uuid; end if;

  select jsonb_build_object('id', p.id, 'name', p.full_name, 'avatar', p.avatar_url, 'role', p.role, 'email', u.email,
           'phone', p.phone, 'blocked', p.blocked_at is not null,
           'shopId', s.id, 'shopName', s.name)
  into actor
  from public.profiles p join auth.users u on u.id = p.id left join public.shops s on s.owner_id = p.id
  where p.id = e.actor_id;

  if tid is not null then
    target := case
      when e.target_type = 'profiles' then (select jsonb_build_object('kind', 'user', 'id', p.id, 'title', p.full_name, 'subtitle', case when p.role = 'vendeur' then 'Compte boutique' else 'Compte client' end) from public.profiles p where p.id = tid)
      when e.target_type in ('shops', 'shop_follows') then (select jsonb_build_object('kind', 'shop', 'id', s.id, 'title', s.name, 'subtitle', concat_ws(' · ', nullif(s.location, ''), case when s.is_active then 'En ligne' else 'Suspendue' end, case when s.certified then 'Certifiée' end)) from public.shops s where s.id = tid)
      when e.target_type in ('products', 'favorites') then (select jsonb_build_object('kind', 'product', 'id', pr.id, 'title', pr.name, 'subtitle', concat_ws(' · ', s.name, public.format_fc(pr.price_fc), pr.status), 'image', pr.image_urls[1]) from public.products pr join public.shops s on s.id = pr.shop_id where pr.id = tid)
      when e.target_type = 'orders' then (select jsonb_build_object('kind', 'order', 'id', o.id, 'title', 'Commande #' || upper(right(o.id::text, 8)), 'subtitle', concat_ws(' · ', o.recipient_name, public.format_fc(o.total_fc), o.status, o.neighborhood)) from public.orders o where o.id = tid)
      when e.target_type in ('stories', 'story_reports') then (select jsonb_build_object('kind', 'story', 'id', st.id, 'title', 'Story de ' || s.name, 'subtitle', coalesce(nullif(st.text, ''), 'Sans texte'), 'image', st.image_url) from public.stories st join public.shops s on s.id = st.shop_id where st.id = tid)
      when e.target_type = 'order_returns' then (select jsonb_build_object('kind', 'return', 'id', r.id, 'title', 'Retour · ' || s.name, 'subtitle', concat_ws(' · ', r.status, left(r.reason, 140))) from public.order_returns r join public.shops s on s.id = r.shop_id where r.id = tid)
      when e.target_type = 'seller_payout_requests' then (select jsonb_build_object('kind', 'payout', 'id', r.id, 'title', 'Retrait · ' || s.name, 'subtitle', concat_ws(' · ', public.format_fc(r.amount_fc), r.operator, r.phone, r.status)) from public.seller_payout_requests r join public.shops s on s.id = r.shop_id where r.id = tid)
      when e.target_type = 'certification_requests' then (select jsonb_build_object('kind', 'kyc', 'id', c.id, 'title', 'KYC · ' || s.name, 'subtitle', c.status) from public.certification_requests c join public.shops s on s.id = c.shop_id where c.id = tid)
      when e.target_type = 'product_reviews' then (select jsonb_build_object('kind', 'review', 'id', rv.id, 'title', rv.rating || '/5 · ' || pr.name, 'subtitle', left(rv.comment, 200)) from public.product_reviews rv join public.products pr on pr.id = rv.product_id where rv.id = tid)
      when e.target_type in ('conversations', 'messages') then (select jsonb_build_object('kind', 'conversation', 'id', c.id, 'title', 'Discussion ' || p.full_name || ' ↔ ' || s.name, 'subtitle', 'Contenu privé : non affiché') from public.conversations c join public.profiles p on p.id = c.customer_id join public.shops s on s.id = c.shop_id where c.id = tid)
      when e.target_type = 'coupons' then (select jsonb_build_object('kind', 'coupon', 'id', cp.id, 'title', 'Code ' || cp.code, 'subtitle', concat_ws(' · ', s.name, case when cp.active then 'Actif' else 'Désactivé' end)) from public.coupons cp join public.shops s on s.id = cp.shop_id where cp.id = tid)
      else null
    end;
  end if;

  return jsonb_build_object(
    'id', e.id, 'eventType', e.event_type, 'title', e.title, 'body', e.body, 'createdAt', e.created_at,
    'targetType', e.target_type, 'targetId', e.target_id, 'actor', actor, 'target', target,
    'related', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'eventType', x.event_type, 'title', x.title, 'body', x.body, 'createdAt', x.created_at) order by x.id desc), '[]'::jsonb)
                from (select * from public.activity_events where actor_id = e.actor_id and id <> e.id order by id desc limit 8) x)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Fiche complète d'un utilisateur
-- ---------------------------------------------------------------------
create or replace function public.admin_user_detail(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
  shop_row public.shops;
begin
  perform public.admin_require('users.view');
  select * into shop_row from public.shops where owner_id = p_user;
  select jsonb_build_object(
    'id', p.id, 'name', p.full_name, 'email', u.email, 'phone', p.phone, 'role', p.role, 'avatar', p.avatar_url,
    'homeAddress', p.home_address, 'createdAt', p.created_at, 'lastSignInAt', u.last_sign_in_at,
    'blockedAt', p.blocked_at, 'blockedReason', p.blocked_reason, 'discoverable', p.discoverable,
    'adminRole', (select r.label from public.admin_members m join public.admin_roles r on r.id = m.role_id where m.user_id = p.id and m.active),
    'buyer', jsonb_build_object(
      'orders', (select count(*) from public.orders where buyer_id = p.id),
      'spent', (select coalesce(sum(total_fc), 0) from public.orders where buyer_id = p.id and status <> 'cancelled'),
      'lastOrderAt', (select max(created_at) from public.orders where buyer_id = p.id),
      'reviews', (select count(*) from public.product_reviews where buyer_id = p.id),
      'favorites', (select count(*) from public.favorites where user_id = p.id),
      'follows', (select count(*) from public.shop_follows where follower_id = p.id)
    ),
    'shop', case when shop_row.id is null then null else jsonb_build_object(
      'id', shop_row.id, 'name', shop_row.name, 'logo', shop_row.logo_url, 'location', shop_row.location, 'phone', shop_row.phone,
      'isActive', shop_row.is_active, 'certified', shop_row.certified, 'certificationStatus', shop_row.certification_status,
      'products', (select count(*) from public.products where shop_id = shop_row.id),
      'productsActive', (select count(*) from public.products where shop_id = shop_row.id and status = 'active'),
      'followers', (select count(*) from public.shop_follows where shop_id = shop_row.id),
      'sales', (select count(distinct oi.order_id) from public.order_items oi join public.products pr on pr.id = oi.product_id where pr.shop_id = shop_row.id),
      'revenue', (select coalesce(sum(oi.unit_price_fc * oi.quantity), 0) from public.order_items oi join public.orders o on o.id = oi.order_id and o.status = 'delivered' join public.products pr on pr.id = oi.product_id where pr.shop_id = shop_row.id),
      'kyc', (select jsonb_build_object('id', c.id, 'status', c.status, 'createdAt', c.created_at, 'reviewedAt', c.reviewed_at, 'note', c.review_note)
              from public.certification_requests c where c.shop_id = shop_row.id order by c.created_at desc limit 1)
    ) end,
    'recentActivity', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'eventType', x.event_type, 'title', x.title, 'body', x.body, 'createdAt', x.created_at) order by x.id desc), '[]'::jsonb)
                       from (select * from public.activity_events where actor_id = p.id order by id desc limit 15) x)
  ) into result
  from public.profiles p join auth.users u on u.id = p.id
  where p.id = p_user;
  if result is null then raise exception 'Compte introuvable.'; end if;
  return result;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. KYC : note de décision, notification et e-mail
-- ---------------------------------------------------------------------
alter table public.certification_requests
  add column if not exists review_note text not null default '',
  add column if not exists reviewed_by uuid,
  add column if not exists decision_emailed_at timestamptz;

drop function if exists public.admin_list_certifications(text);
create or replace function public.admin_list_certifications(p_status text default 'review')
returns table (id uuid, shop_id uuid, shop_name text, shop_logo text, shop_location text, shop_phone text, owner_id uuid, owner_name text,
  owner_email text, owner_phone text, business_id text, document_paths text[], status text, review_note text,
  reviewer_name text, created_at timestamptz, reviewed_at timestamptz, emailed_at timestamptz, previous_requests bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('shops.certify');
  return query
  select c.id, s.id, s.name, s.logo_url, s.location, s.phone, p.id, p.full_name, u.email::text, p.phone, c.business_id, c.document_paths,
         c.status, c.review_note, rv.full_name, c.created_at, c.reviewed_at, c.decision_emailed_at,
         (select count(*) from public.certification_requests x where x.shop_id = c.shop_id and x.created_at < c.created_at)
  from public.certification_requests c
  join public.shops s on s.id = c.shop_id
  join public.profiles p on p.id = s.owner_id
  join auth.users u on u.id = s.owner_id
  left join public.profiles rv on rv.id = c.reviewed_by
  where coalesce(p_status, '') = '' or c.status = p_status
  order by c.created_at desc
  limit 300;
end;
$$;

create or replace function public.admin_review_certification(p_request uuid, p_approve boolean, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_shop uuid;
  owner uuid;
  note text := left(btrim(coalesce(p_note, '')), 600);
begin
  perform public.admin_require('shops.certify');
  if not p_approve and char_length(note) < 5 then raise exception 'Expliquez au vendeur pourquoi sa demande est refusée.'; end if;
  update public.certification_requests
  set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now(),
      review_note = note, reviewed_by = (select auth.uid())
  where id = p_request and status = 'review'
  returning shop_id into target_shop;
  if target_shop is null then raise exception 'Demande introuvable ou déjà traitée.'; end if;
  update public.shops
  set certified = p_approve, certification_status = case when p_approve then 'certified' else 'rejected' end
  where id = target_shop returning owner_id into owner;
  perform public.admin_notify(owner,
    case when p_approve then 'Vérification KYC acceptée ✔' else 'Vérification KYC refusée' end,
    case when p_approve then 'Votre identité est vérifiée : le badge « Certifiée » apparaît maintenant sur votre vitrine et vos produits.' || case when note <> '' then ' Message de l’équipe : ' || note else '' end
         else 'Votre demande de vérification n’a pas été acceptée. Motif : ' || rtrim(note, '.') || '. Vous pouvez envoyer une nouvelle demande depuis votre espace vendeur.' end,
    '#/compte', 'kyc');
  perform public.admin_log(case when p_approve then 'certification.approve' else 'certification.reject' end, 'shops', target_shop::text, jsonb_build_object('note', note, 'request', p_request));
end;
$$;

-- E-mail au vendeur après la décision (fonction send-email, une seule fois par demande).
create or replace function public.queue_certification_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('approved', 'rejected') and old.status is distinct from new.status then
    perform net.http_post(
      url := 'https://bnxaapravfptxxboguaz.supabase.co/functions/v1/send-email',
      body := jsonb_build_object('kind', 'certification', 'id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
  return null;
exception when others then
  -- L'e-mail ne doit jamais bloquer la décision.
  return null;
end;
$$;
drop trigger if exists certification_requests_email on public.certification_requests;
create trigger certification_requests_email after update of status on public.certification_requests
for each row execute function public.queue_certification_email();
revoke execute on function public.queue_certification_email() from public, anon, authenticated;

-- Renvoyer l'e-mail de décision (si le premier envoi a échoué).
create or replace function public.admin_resend_certification_email(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('shops.certify');
  update public.certification_requests set decision_emailed_at = null
  where id = p_request and status in ('approved', 'rejected');
  if not found then raise exception 'Aucune décision à envoyer pour cette demande.'; end if;
  perform net.http_post(
    url := 'https://bnxaapravfptxxboguaz.supabase.co/functions/v1/send-email',
    body := jsonb_build_object('kind', 'certification', 'id', p_request),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  perform public.admin_log('certification.email', 'certification_requests', p_request::text, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Avis clients
-- ---------------------------------------------------------------------
create or replace function public.admin_list_reviews(p_search text default '', p_max_rating integer default 5, p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, rating integer, comment text, created_at timestamptz, product_id uuid, product_name text, product_image text,
  shop_name text, author_id uuid, author_name text, author_avatar text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_search, ''));
begin
  perform public.admin_require('reviews.moderate');
  return query
  select r.id, r.rating, r.comment, r.created_at, pr.id, pr.name, pr.image_urls[1], s.name, p.id, p.full_name, p.avatar_url
  from public.product_reviews r
  join public.products pr on pr.id = r.product_id
  join public.shops s on s.id = pr.shop_id
  join public.profiles p on p.id = r.buyer_id
  where r.rating <= coalesce(p_max_rating, 5)
    and (q = '' or r.comment ilike '%' || q || '%' or pr.name ilike '%' || q || '%' or s.name ilike '%' || q || '%' or p.full_name ilike '%' || q || '%')
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_delete_review(p_review uuid, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  author uuid;
  product_name text;
begin
  perform public.admin_require('reviews.moderate');
  select r.buyer_id, pr.name into author, product_name
  from public.product_reviews r join public.products pr on pr.id = r.product_id where r.id = p_review;
  if author is null then raise exception 'Avis introuvable.'; end if;
  delete from public.product_reviews where id = p_review;
  perform public.admin_notify(author, 'Votre avis a été retiré', format('Votre avis sur « %s » a été retiré par l’équipe. Motif : %s', product_name, coalesce(nullif(btrim(p_reason), ''), 'non conforme aux règles de SokoTN')), '', 'moderation');
  perform public.admin_log('review.delete', 'product_reviews', p_review::text, jsonb_build_object('reason', p_reason, 'name', product_name));
end;
$$;

-- ---------------------------------------------------------------------
-- 9. Codes promo des boutiques
-- ---------------------------------------------------------------------
create or replace function public.admin_list_coupons(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, code text, shop_id uuid, shop_name text, discount_type text, discount_value numeric, minimum_subtotal_fc numeric,
  usage_count integer, max_uses integer, starts_at timestamptz, expires_at timestamptz, active boolean, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_search, ''));
begin
  perform public.admin_require('shops.manage');
  return query
  select c.id, c.code, s.id, s.name, c.discount_type, c.discount_value, c.minimum_subtotal_fc, c.usage_count, c.max_uses,
         c.starts_at, c.expires_at, c.active, c.created_at
  from public.coupons c join public.shops s on s.id = c.shop_id
  where q = '' or c.code ilike '%' || q || '%' or s.name ilike '%' || q || '%'
  order by c.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_set_coupon_active(p_coupon uuid, p_active boolean, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  coupon_code text;
begin
  perform public.admin_require('shops.manage');
  update public.coupons set active = p_active where id = p_coupon returning code into coupon_code;
  if coupon_code is null then raise exception 'Code promo introuvable.'; end if;
  select s.owner_id into owner from public.coupons c join public.shops s on s.id = c.shop_id where c.id = p_coupon;
  if not p_active then
    perform public.admin_notify(owner, 'Code promo désactivé', format('Le code %s a été désactivé par l’équipe. Motif : %s', coupon_code, coalesce(nullif(btrim(p_reason), ''), 'non précisé')), '#/compte', 'moderation');
  end if;
  perform public.admin_log(case when p_active then 'coupon.enable' else 'coupon.disable' end, 'coupons', p_coupon::text, jsonb_build_object('reason', p_reason, 'name', coupon_code));
end;
$$;

-- ---------------------------------------------------------------------
-- 10. Les notifications des actions d'administration gardent un lien utile
-- ---------------------------------------------------------------------
create or replace function public.admin_save_member(p_user uuid, p_role text, p_active boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existed boolean;
  role_label text;
begin
  perform public.admin_require('team.manage');
  select label into role_label from public.admin_roles where id = p_role;
  if role_label is null then raise exception 'Rôle introuvable.'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'Compte introuvable.'; end if;
  existed := exists (select 1 from public.admin_members where user_id = p_user);
  insert into public.admin_members (user_id, role_id, active, added_by)
  values (p_user, p_role, coalesce(p_active, true), (select auth.uid()))
  on conflict (user_id) do update set role_id = excluded.role_id, active = excluded.active, updated_at = now();
  if not existed then
    perform public.admin_notify(p_user, 'Vous faites partie de l’équipe SokoTN',
      format('Vous avez reçu le rôle « %s ». Ouvrez le menu puis « Admin ».', role_label), '#/admin', 'admin');
  end if;
  perform public.admin_log(case when existed then 'team.update' else 'team.add' end, 'profiles', p_user::text, jsonb_build_object('role', p_role, 'active', p_active));
end;
$$;

-- Retraits : montant lisible et lien vers l’espace vendeur.
create or replace function public.admin_update_payout(p_payout uuid, p_status text, p_reference text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  seller uuid;
  amount numeric;
begin
  perform public.admin_require('payouts.manage');
  if p_status not in ('processing', 'paid', 'rejected') then raise exception 'Statut invalide.'; end if;
  if p_status = 'paid' and btrim(coalesce(p_reference, '')) = '' then raise exception 'Indiquez la référence de la transaction Mobile Money.'; end if;
  update public.seller_payout_requests
  set status = p_status, provider_reference = coalesce(nullif(btrim(p_reference), ''), provider_reference), updated_at = now()
  where id = p_payout returning seller_id, amount_fc into seller, amount;
  if seller is null then raise exception 'Demande introuvable.'; end if;
  perform public.admin_notify(seller,
    case p_status when 'paid' then 'Retrait payé' when 'processing' then 'Retrait en cours' else 'Retrait refusé' end,
    format('Votre demande de %s est %s.%s', public.format_fc(amount),
      case p_status when 'paid' then 'payée' when 'processing' then 'en cours de traitement' else 'refusée' end,
      case when p_status = 'paid' then ' Référence : ' || p_reference else '' end), '#/compte', 'payout');
  perform public.admin_log('payout.' || p_status, 'seller_payout_requests', p_payout::text, jsonb_build_object('reference', p_reference, 'amount_fc', amount));
end;
$$;

-- ---------------------------------------------------------------------
-- 11. Droits d'exécution
-- ---------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_dashboard(text)', 'admin_activity_event(bigint)', 'admin_user_detail(uuid)', 'admin_list_certifications(text)',
    'admin_list_reviews(text, integer, integer, integer)', 'admin_delete_review(uuid, text)',
    'admin_list_coupons(text, integer, integer)', 'admin_set_coupon_active(uuid, boolean, text)', 'admin_resend_certification_email(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
revoke execute on function public.admin_event_permission(text) from public, anon, authenticated;
