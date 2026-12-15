-- =====================================================================
-- Espace administrateur SokoTN
--   * rôles et permissions, équipe d'administration, super administrateurs
--   * journal d'audit (actions des administrateurs)
--   * activité en direct (actions de tous les utilisateurs) + notifications
--     aux super administrateurs
--   * paramètres de l'application (nom, logo, couleur, annonces, maintenance,
--     inscriptions, modération)
--   * fonctions de gestion (utilisateurs, boutiques, certifications, produits,
--     stories, commandes, retours, retraits, annonces)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Catalogue des permissions
-- ---------------------------------------------------------------------
create or replace function public.admin_permission_catalog()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'dashboard.view', 'activity.view', 'users.view', 'users.manage',
    'shops.view', 'shops.manage', 'shops.certify', 'products.manage',
    'stories.moderate', 'orders.view', 'orders.manage', 'returns.manage',
    'payouts.view', 'payouts.manage', 'broadcast.send', 'settings.manage',
    'audit.view', 'team.manage'
  ]::text[];
$$;

-- ---------------------------------------------------------------------
-- 2. Rôles, membres de l'équipe, journal, activité, paramètres
-- ---------------------------------------------------------------------
create table if not exists public.admin_roles (
  id text primary key check (id ~ '^[a-z0-9_-]{2,40}$'),
  label text not null check (char_length(btrim(label)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 300),
  permissions text[] not null default '{}',
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role_id text not null references public.admin_roles (id) on update cascade,
  active boolean not null default true,
  muted_events text[] not null default '{}',
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  target_type text not null default '',
  target_id text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

create table if not exists public.activity_events (
  id bigint generated always as identity primary key,
  actor_id uuid,
  event_type text not null,
  title text not null,
  body text not null default '',
  target_type text not null default '',
  target_id text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists activity_events_created_idx on public.activity_events (created_at desc);
create index if not exists activity_events_type_idx on public.activity_events (event_type, created_at desc);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_reason text not null default '';

-- Rôles prédéfinis (le super administrateur a toujours tout).
insert into public.admin_roles (id, label, description, permissions, is_system) values
  ('super_admin', 'Super administrateur',
   'Accès complet : équipe, rôles, paramètres de l’application, toutes les données et toutes les actions.',
   public.admin_permission_catalog(), true),
  ('admin', 'Administrateur',
   'Gère les utilisateurs, boutiques, produits, commandes, retours, retraits et annonces. Ne gère pas l’équipe.',
   array['dashboard.view','activity.view','users.view','users.manage','shops.view','shops.manage','shops.certify','products.manage','stories.moderate','orders.view','orders.manage','returns.manage','payouts.view','payouts.manage','broadcast.send','audit.view'], true),
  ('moderator', 'Modérateur',
   'Surveille le contenu : boutiques, certifications, produits et stories signalées. Pas d’accès à l’argent.',
   array['dashboard.view','activity.view','users.view','shops.view','shops.certify','products.manage','stories.moderate'], true),
  ('support', 'Support client',
   'Aide les clients et vendeurs : consulte comptes, commandes et retours, arbitre les litiges.',
   array['dashboard.view','users.view','shops.view','orders.view','returns.manage'], true),
  ('finance', 'Finance',
   'Suit l’argent : commandes, retraits des vendeurs et paiements.',
   array['dashboard.view','orders.view','payouts.view','payouts.manage'], true)
on conflict (id) do nothing;

-- Paramètres par défaut.
insert into public.app_settings (key, value, is_public) values
  ('branding', jsonb_build_object('appName', 'SokoTN', 'tagline', 'Le marché local de Goma', 'logoUrl', '', 'brandColor', '#d71f2b'), true),
  ('announcement', jsonb_build_object('enabled', false, 'text', '', 'link', ''), true),
  ('support', jsonb_build_object('email', 'sokotn10@gmail.com', 'phone', '', 'whatsapp', ''), true),
  ('maintenance', jsonb_build_object('enabled', false, 'message', 'SokoTN est en cours de maintenance. Revenez dans quelques minutes.'), true),
  ('seo', jsonb_build_object('description', 'Découvrez les boutiques de Goma, échangez avec les vendeurs et trouvez les produits qu’il vous faut sur SokoTN.'), true),
  ('signups', jsonb_build_object('clients', true, 'sellers', true), false),
  ('moderation', jsonb_build_object('autoHideStoryReports', 3), false),
  ('bootstrap', jsonb_build_object('superAdminEmail', 'jeanbaptistekasalya@gmail.com'), false)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 3. Contrôle d'accès
-- ---------------------------------------------------------------------
create or replace function public.admin_permissions(p_user uuid default null)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when m.role_id = 'super_admin' then public.admin_permission_catalog()
    else coalesce(array(select unnest(r.permissions) intersect select unnest(public.admin_permission_catalog()) except select 'team.manage'), '{}')
  end
  from public.admin_members m
  join public.admin_roles r on r.id = m.role_id
  join public.profiles p on p.id = m.user_id
  where m.user_id = coalesce(p_user, (select auth.uid())) and m.active and p.blocked_at is null;
$$;

create or replace function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_permission = any(public.admin_permissions()), false);
$$;

create or replace function public.is_super_admin(p_user uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_members m join public.profiles p on p.id = m.user_id
    where m.user_id = coalesce(p_user, (select auth.uid())) and m.role_id = 'super_admin' and m.active and p.blocked_at is null
  );
$$;

create or replace function public.admin_require(p_permission text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission(p_permission) then
    raise exception 'Accès refusé : permission « % » requise.', p_permission using errcode = '42501';
  end if;
end;
$$;

create or replace function public.admin_log(p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_audit_log (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), p_action, coalesce(p_target_type, ''), coalesce(p_target_id, ''), coalesce(p_details, '{}'::jsonb));
$$;

-- Notification à un utilisateur (utilisée par les actions d'administration).
create or replace function public.admin_notify(p_user uuid, p_title text, p_body text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body) select p_user, p_title, p_body where p_user is not null;
$$;

-- Il doit toujours rester au moins un super administrateur actif.
create or replace function public.protect_last_super_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (tg_op = 'DELETE' and old.role_id = 'super_admin' and old.active)
     or (tg_op = 'UPDATE' and old.role_id = 'super_admin' and old.active and (new.role_id <> 'super_admin' or not new.active)) then
    if not exists (
      select 1 from public.admin_members
      where role_id = 'super_admin' and active and user_id <> old.user_id
    ) then
      raise exception 'Impossible : il doit rester au moins un super administrateur actif.' using errcode = '22023';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists admin_members_protect_last on public.admin_members;
create trigger admin_members_protect_last before update or delete on public.admin_members
for each row execute function public.protect_last_super_admin();

-- Le super administrateur initial (adresse du propriétaire).
insert into public.admin_members (user_id, role_id)
select u.id, 'super_admin'
from auth.users u
join public.profiles p on p.id = u.id
where lower(u.email) = 'jeanbaptistekasalya@gmail.com'
on conflict (user_id) do update set role_id = 'super_admin', active = true;

-- Si ce compte est créé plus tard, il devient super administrateur automatiquement.
create or replace function public.bootstrap_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted text := lower(coalesce((select value ->> 'superAdminEmail' from public.app_settings where key = 'bootstrap'), ''));
begin
  if wanted <> '' and exists (select 1 from auth.users u where u.id = new.id and lower(u.email) = wanted) then
    insert into public.admin_members (user_id, role_id) values (new.id, 'super_admin')
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_bootstrap_super_admin on public.profiles;
create trigger profiles_bootstrap_super_admin after insert on public.profiles
for each row execute function public.bootstrap_super_admin();

-- Inscriptions ouvertes ou fermées (réglage de l'administration).
create or replace function public.enforce_signup_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  signups jsonb := coalesce((select value from public.app_settings where key = 'signups'), '{}'::jsonb);
begin
  if new.role = 'vendeur' and coalesce((signups ->> 'sellers')::boolean, true) = false then
    raise exception 'Les inscriptions des vendeurs sont temporairement fermées.';
  end if;
  if new.role = 'client' and coalesce((signups ->> 'clients')::boolean, true) = false then
    raise exception 'Les inscriptions sont temporairement fermées.';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_enforce_signups on public.profiles;
create trigger profiles_enforce_signups before insert on public.profiles
for each row execute function public.enforce_signup_settings();

-- ---------------------------------------------------------------------
-- 4. Sécurité des tables (lecture contrôlée, écriture par fonctions)
-- ---------------------------------------------------------------------
alter table public.admin_roles enable row level security;
alter table public.admin_members enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.activity_events enable row level security;
alter table public.app_settings enable row level security;

revoke all on public.admin_roles, public.admin_members, public.admin_audit_log, public.activity_events, public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant select on public.activity_events to authenticated;

drop policy if exists "Public settings are readable" on public.app_settings;
create policy "Public settings are readable" on public.app_settings for select to anon, authenticated
using (is_public or public.has_admin_permission('settings.manage'));

drop policy if exists "Admins read activity" on public.activity_events;
create policy "Admins read activity" on public.activity_events for select to authenticated
using (public.has_admin_permission('activity.view'));

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activity_events') then
    execute 'alter publication supabase_realtime add table public.activity_events';
  end if;
end;
$$;

-- Les administrateurs habilités lisent les documents de certification.
drop policy if exists "Admins read seller KYC documents" on storage.objects;
create policy "Admins read seller KYC documents" on storage.objects for select to authenticated
using (bucket_id = 'seller-kyc-documents' and public.has_admin_permission('shops.certify'));

-- ---------------------------------------------------------------------
-- 5. Activité en direct : actions de tous les utilisateurs
-- ---------------------------------------------------------------------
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
        body := format('%s · %s FC', actor_name, to_char((rec ->> 'total_fc')::numeric, 'FM999G999G999'));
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
      body := format('%s · %s FC (%s)', coalesce(shop_name, 'boutique'), to_char((rec ->> 'amount_fc')::numeric, 'FM999G999G999'), rec ->> 'status');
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

-- Connexions (sécurité).
create or replace function public.record_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at and exists (select 1 from public.profiles where id = new.id) then
    insert into public.activity_events (actor_id, event_type, title, body, target_type, target_id)
    values (new.id, 'user.login', 'Connexion',
      format('%s s’est connecté.', coalesce(nullif(btrim((select full_name from public.profiles where id = new.id)), ''), new.email)),
      'profiles', new.id::text);
  end if;
  return null;
end;
$$;
drop trigger if exists auth_users_record_sign_in on auth.users;
create trigger auth_users_record_sign_in after update of last_sign_in_at on auth.users
for each row execute function public.record_sign_in();

do $$
declare
  t text;
begin
  foreach t in array array['profiles','shops','products','stories','story_reports','orders','order_returns',
    'seller_payout_requests','certification_requests','product_reviews','conversations','messages',
    'shop_follows','favorites','coupons'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_record_activity', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.record_activity()', t || '_record_activity', t);
  end loop;
end;
$$;

-- Chaque événement est notifié aux super administrateurs (sauf leurs propres actions
-- et les types qu'ils ont choisi de mettre en sourdine).
create or replace function public.notify_super_admins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, title, body)
  select m.user_id, '[Admin] ' || new.title, new.body
  from public.admin_members m
  where m.role_id = 'super_admin' and m.active
    and m.user_id is distinct from new.actor_id
    and not (new.event_type = any(m.muted_events));
  return null;
end;
$$;
drop trigger if exists activity_events_notify on public.activity_events;
create trigger activity_events_notify after insert on public.activity_events
for each row execute function public.notify_super_admins();

-- Masquage automatique d'une story après N signalements.
create or replace function public.auto_hide_reported_story()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  threshold integer := coalesce((select (value ->> 'autoHideStoryReports')::integer from public.app_settings where key = 'moderation'), 0);
begin
  if threshold > 0 and (select count(*) from public.story_reports where story_id = new.story_id) >= threshold then
    update public.stories set expires_at = least(expires_at, now()) where id = new.story_id;
  end if;
  return null;
end;
$$;
drop trigger if exists story_reports_auto_hide on public.story_reports;
create trigger story_reports_auto_hide after insert on public.story_reports
for each row execute function public.auto_hide_reported_story();

revoke execute on function public.record_activity(), public.record_sign_in(), public.notify_super_admins(),
  public.auto_hide_reported_story(), public.protect_last_super_admin(), public.bootstrap_super_admin(),
  public.enforce_signup_settings() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Fonctions de l'espace administrateur
-- ---------------------------------------------------------------------
create or replace function public.admin_me()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'roleId', m.role_id, 'roleLabel', r.label, 'isSuper', m.role_id = 'super_admin',
    'permissions', to_jsonb(public.admin_permissions()), 'mutedEvents', to_jsonb(m.muted_events)
  )
  from public.admin_members m join public.admin_roles r on r.id = m.role_id
  where m.user_id = (select auth.uid()) and m.active and cardinality(public.admin_permissions()) > 0;
$$;

create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('dashboard.view');
  return jsonb_build_object(
    'clients', (select count(*) from public.profiles where role = 'client'),
    'sellers', (select count(*) from public.profiles where role = 'vendeur'),
    'newUsers7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'blockedUsers', (select count(*) from public.profiles where blocked_at is not null),
    'shopsActive', (select count(*) from public.shops where is_active),
    'shopsSuspended', (select count(*) from public.shops where not is_active),
    'shopsCertified', (select count(*) from public.shops where certified),
    'products', (select count(*) from public.products where status = 'active'),
    'ordersToday', (select count(*) from public.orders where created_at >= date_trunc('day', now())),
    'ordersTotal', (select count(*) from public.orders),
    'ordersPending', (select count(*) from public.orders where status in ('pending','confirmed','preparing','shipped')),
    'revenueDelivered', (select coalesce(sum(total_fc), 0) from public.orders where status = 'delivered'),
    'revenue30d', (select coalesce(sum(total_fc), 0) from public.orders where status <> 'cancelled' and created_at > now() - interval '30 days'),
    'pendingCertifications', (select count(*) from public.certification_requests where status = 'review'),
    'pendingReports', (select count(distinct story_id) from public.story_reports r join public.stories s on s.id = r.story_id where s.expires_at > now()),
    'pendingPayouts', (select count(*) from public.seller_payout_requests where status in ('requested','processing')),
    'pendingReturns', (select count(*) from public.order_returns where status = 'requested'),
    'messages7d', (select count(*) from public.messages where created_at > now() - interval '7 days'),
    'signupsByDay', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'count', (select count(*) from public.profiles where created_at::date = d::date)) order by d), '[]'::jsonb)
                     from generate_series(current_date - 13, current_date, interval '1 day') d),
    'ordersByDay', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'count', (select count(*) from public.orders where created_at::date = d::date)) order by d), '[]'::jsonb)
                     from generate_series(current_date - 13, current_date, interval '1 day') d)
  );
end;
$$;

create or replace function public.admin_activity(p_limit integer default 50, p_before bigint default null, p_type text default '')
returns table (id bigint, event_type text, title text, body text, target_type text, target_id text, created_at timestamptz, actor_id uuid, actor_name text, actor_avatar text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('activity.view');
  return query
  select e.id, e.event_type, e.title, e.body, e.target_type, e.target_id, e.created_at, e.actor_id, p.full_name, p.avatar_url
  from public.activity_events e left join public.profiles p on p.id = e.actor_id
  where (p_before is null or e.id < p_before)
    and (coalesce(p_type, '') = '' or e.event_type like p_type || '%')
  order by e.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

create or replace function public.admin_set_muted_events(p_events text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.admin_members set muted_events = coalesce(p_events, '{}'), updated_at = now()
  where user_id = (select auth.uid());
end;
$$;

-- Utilisateurs
create or replace function public.admin_list_users(p_search text default '', p_role text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, full_name text, email text, phone text, role text, avatar_url text, created_at timestamptz,
  last_sign_in_at timestamptz, blocked_at timestamptz, blocked_reason text, admin_role text, shop_id uuid, shop_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_search, ''));
begin
  perform public.admin_require('users.view');
  return query
  select p.id, p.full_name, u.email::text, p.phone, p.role, p.avatar_url, p.created_at, u.last_sign_in_at,
         p.blocked_at, p.blocked_reason, ar.label, s.id, s.name
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.admin_members m on m.user_id = p.id and m.active
  left join public.admin_roles ar on ar.id = m.role_id
  left join public.shops s on s.owner_id = p.id
  where (q = '' or p.full_name ilike '%' || q || '%' or u.email ilike '%' || q || '%' or p.phone ilike '%' || q || '%' or s.name ilike '%' || q || '%')
    and (coalesce(p_role, '') = '' or (p_role = 'admin' and m.role_id is not null) or (p_role = 'blocked' and p.blocked_at is not null) or p.role = p_role)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_set_user_blocked(p_user uuid, p_blocked boolean, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('users.manage');
  if p_user = (select auth.uid()) then raise exception 'Vous ne pouvez pas bloquer votre propre compte.'; end if;
  if public.is_super_admin(p_user) and not public.is_super_admin() then
    raise exception 'Seul un super administrateur peut bloquer un super administrateur.' using errcode = '42501';
  end if;
  update public.profiles
  set blocked_at = case when p_blocked then now() else null end,
      blocked_reason = case when p_blocked then left(coalesce(p_reason, ''), 300) else '' end
  where id = p_user;
  update auth.users set banned_until = case when p_blocked then 'infinity'::timestamptz else null end where id = p_user;
  if p_blocked then
    update public.shops set is_active = false where owner_id = p_user;
  end if;
  perform public.admin_log(case when p_blocked then 'user.block' else 'user.unblock' end, 'profiles', p_user::text, jsonb_build_object('reason', p_reason));
end;
$$;

-- Boutiques et certifications
create or replace function public.admin_list_shops(p_search text default '', p_status text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, name text, owner_id uuid, owner_name text, owner_email text, logo_url text, category_id text, location text,
  phone text, is_active boolean, certified boolean, certification_status text, product_count bigint, order_count bigint, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_search, ''));
begin
  perform public.admin_require('shops.view');
  return query
  select s.id, s.name, s.owner_id, p.full_name, u.email::text, s.logo_url, s.category_id, s.location, s.phone, s.is_active, s.certified,
         s.certification_status,
         (select count(*) from public.products pr where pr.shop_id = s.id),
         (select count(distinct oi.order_id) from public.order_items oi join public.products pr on pr.id = oi.product_id where pr.shop_id = s.id),
         s.created_at
  from public.shops s
  join public.profiles p on p.id = s.owner_id
  join auth.users u on u.id = s.owner_id
  where (q = '' or s.name ilike '%' || q || '%' or p.full_name ilike '%' || q || '%' or u.email ilike '%' || q || '%')
    and (coalesce(p_status, '') = '' or (p_status = 'active' and s.is_active) or (p_status = 'suspended' and not s.is_active) or (p_status = 'certified' and s.certified))
  order by s.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_set_shop_active(p_shop uuid, p_active boolean, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  shop_name text;
begin
  perform public.admin_require('shops.manage');
  update public.shops set is_active = p_active where id = p_shop returning owner_id, name into owner, shop_name;
  if owner is null then raise exception 'Boutique introuvable.'; end if;
  perform public.admin_notify(owner,
    case when p_active then 'Votre boutique est de nouveau en ligne' else 'Votre boutique a été suspendue' end,
    case when p_active then format('%s est à nouveau visible par les clients.', shop_name)
         else format('%s n’est plus visible. Motif : %s', shop_name, coalesce(nullif(p_reason, ''), 'non précisé')) end);
  perform public.admin_log(case when p_active then 'shop.reactivate' else 'shop.suspend' end, 'shops', p_shop::text, jsonb_build_object('reason', p_reason, 'name', shop_name));
end;
$$;

create or replace function public.admin_list_certifications(p_status text default 'review')
returns table (id uuid, shop_id uuid, shop_name text, owner_name text, owner_email text, business_id text, document_paths text[], status text, created_at timestamptz, reviewed_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('shops.certify');
  return query
  select c.id, s.id, s.name, p.full_name, u.email::text, c.business_id, c.document_paths, c.status, c.created_at, c.reviewed_at
  from public.certification_requests c
  join public.shops s on s.id = c.shop_id
  join public.profiles p on p.id = s.owner_id
  join auth.users u on u.id = s.owner_id
  where coalesce(p_status, '') = '' or c.status = p_status
  order by c.created_at desc
  limit 200;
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
begin
  perform public.admin_require('shops.certify');
  update public.certification_requests
  set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now()
  where id = p_request returning shop_id into target_shop;
  if target_shop is null then raise exception 'Demande introuvable.'; end if;
  update public.shops
  set certified = p_approve, certification_status = case when p_approve then 'certified' else 'rejected' end
  where id = target_shop returning owner_id into owner;
  perform public.admin_notify(owner,
    case when p_approve then 'Boutique certifiée ✔' else 'Certification refusée' end,
    case when p_approve then 'Félicitations : le badge « Certifiée » apparaît maintenant sur votre vitrine.'
         else format('Votre demande n’a pas été acceptée. %s', coalesce(nullif(p_note, ''), 'Vérifiez vos documents puis renvoyez une demande.')) end);
  perform public.admin_log(case when p_approve then 'certification.approve' else 'certification.reject' end, 'shops', target_shop::text, jsonb_build_object('note', p_note));
end;
$$;

-- Produits
create or replace function public.admin_list_products(p_search text default '', p_status text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, name text, shop_id uuid, shop_name text, price_fc numeric, status text, image_url text, stock integer, view_count bigint, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_search, ''));
begin
  perform public.admin_require('products.manage');
  return query
  select pr.id, pr.name, s.id, s.name, pr.price_fc, pr.status, pr.image_urls[1], pr.stock, pr.view_count, pr.created_at
  from public.products pr join public.shops s on s.id = pr.shop_id
  where (q = '' or pr.name ilike '%' || q || '%' or s.name ilike '%' || q || '%')
    and (coalesce(p_status, '') = '' or pr.status = p_status)
  order by pr.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_set_product_status(p_product uuid, p_status text, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  product_name text;
begin
  perform public.admin_require('products.manage');
  if p_status not in ('active', 'archived', 'draft') then raise exception 'Statut invalide.'; end if;
  update public.products set status = p_status where id = p_product returning name into product_name;
  if product_name is null then raise exception 'Produit introuvable.'; end if;
  select s.owner_id into owner from public.products pr join public.shops s on s.id = pr.shop_id where pr.id = p_product;
  if p_status <> 'active' then
    perform public.admin_notify(owner, 'Produit retiré par SokoTN', format('« %s » n’est plus visible. Motif : %s', product_name, coalesce(nullif(p_reason, ''), 'non précisé')));
  end if;
  perform public.admin_log('product.' || p_status, 'products', p_product::text, jsonb_build_object('reason', p_reason, 'name', product_name));
end;
$$;

-- Stories signalées
create or replace function public.admin_list_story_reports()
returns table (story_id uuid, shop_id uuid, shop_name text, image_url text, media_type text, text text, expires_at timestamptz, report_count bigint, reasons text[], last_report_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('stories.moderate');
  return query
  select s.id, sh.id, sh.name, s.image_url, s.media_type, s.text, s.expires_at, count(r.id), array_agg(r.reason order by r.created_at desc), max(r.created_at)
  from public.story_reports r
  join public.stories s on s.id = r.story_id
  join public.shops sh on sh.id = s.shop_id
  group by s.id, sh.id
  order by max(r.created_at) desc
  limit 200;
end;
$$;

create or replace function public.admin_moderate_story(p_story uuid, p_remove boolean, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
begin
  perform public.admin_require('stories.moderate');
  select sh.owner_id into owner from public.stories s join public.shops sh on sh.id = s.shop_id where s.id = p_story;
  if p_remove then
    delete from public.stories where id = p_story;
    perform public.admin_notify(owner, 'Story retirée par SokoTN', format('Une de vos stories a été retirée. Motif : %s', coalesce(nullif(p_reason, ''), 'signalements')));
  else
    delete from public.story_reports where story_id = p_story;
  end if;
  perform public.admin_log(case when p_remove then 'story.remove' else 'story.dismiss_reports' end, 'stories', p_story::text, jsonb_build_object('reason', p_reason));
end;
$$;

-- Commandes
create or replace function public.admin_list_orders(p_search text default '', p_status text default '', p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, buyer_id uuid, buyer_name text, recipient_name text, recipient_phone text, neighborhood text, total_fc numeric,
  status text, payment_method text, payment_status text, created_at timestamptz, shops text, item_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_search, ''));
begin
  perform public.admin_require('orders.view');
  return query
  select o.id, o.buyer_id, p.full_name, o.recipient_name, o.recipient_phone, o.neighborhood, o.total_fc, o.status, o.payment_method,
         o.payment_status, o.created_at,
         (select string_agg(distinct s.name, ', ') from public.order_items oi join public.products pr on pr.id = oi.product_id join public.shops s on s.id = pr.shop_id where oi.order_id = o.id),
         (select coalesce(sum(oi.quantity), 0) from public.order_items oi where oi.order_id = o.id)
  from public.orders o join public.profiles p on p.id = o.buyer_id
  where (q = '' or o.id::text ilike q || '%' or upper(right(o.id::text, 8)) = upper(q) or p.full_name ilike '%' || q || '%' or o.recipient_name ilike '%' || q || '%' or o.recipient_phone ilike '%' || q || '%')
    and (coalesce(p_status, '') = '' or o.status = p_status)
  order by o.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_cancel_order(p_order uuid, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('orders.manage');
  update public.orders set status = 'cancelled' where id = p_order and status <> 'delivered';
  if not found then raise exception 'Commande introuvable ou déjà livrée.'; end if;
  perform public.admin_log('order.cancel', 'orders', p_order::text, jsonb_build_object('reason', p_reason));
end;
$$;

-- Retours et litiges
create or replace function public.admin_list_returns(p_status text default '')
returns table (id uuid, order_id uuid, buyer_name text, shop_id uuid, shop_name text, reason text, status text, seller_response text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('returns.manage');
  return query
  select r.id, r.order_id, p.full_name, s.id, s.name, r.reason, r.status, r.seller_response, r.created_at
  from public.order_returns r join public.profiles p on p.id = r.buyer_id join public.shops s on s.id = r.shop_id
  where coalesce(p_status, '') = '' or r.status = p_status
  order by r.created_at desc
  limit 200;
end;
$$;

create or replace function public.admin_resolve_return(p_return uuid, p_status text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  buyer uuid;
  seller uuid;
begin
  perform public.admin_require('returns.manage');
  if p_status not in ('approved', 'rejected', 'resolved') then raise exception 'Décision invalide.'; end if;
  update public.order_returns
  set status = p_status,
      seller_response = btrim(seller_response || case when coalesce(p_note, '') <> '' then E'\n[SokoTN] ' || p_note else '' end)
  where id = p_return returning buyer_id, (select owner_id from public.shops where id = shop_id) into buyer, seller;
  if buyer is null then raise exception 'Retour introuvable.'; end if;
  perform public.admin_notify(buyer, 'Décision sur votre retour', format('SokoTN a statué : %s. %s', p_status, coalesce(p_note, '')));
  perform public.admin_notify(seller, 'Décision sur un retour', format('SokoTN a statué : %s. %s', p_status, coalesce(p_note, '')));
  perform public.admin_log('return.' || p_status, 'order_returns', p_return::text, jsonb_build_object('note', p_note));
end;
$$;

-- Retraits des vendeurs
create or replace function public.admin_list_payouts(p_status text default '')
returns table (id uuid, shop_id uuid, shop_name text, seller_name text, amount_fc numeric, operator text, phone text, status text, provider_reference text, created_at timestamptz, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('payouts.view');
  return query
  select r.id, s.id, s.name, p.full_name, r.amount_fc, r.operator, r.phone, r.status, r.provider_reference, r.created_at, r.updated_at
  from public.seller_payout_requests r join public.shops s on s.id = r.shop_id join public.profiles p on p.id = r.seller_id
  where coalesce(p_status, '') = '' or r.status = p_status
  order by r.created_at desc
  limit 200;
end;
$$;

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
    format('Votre demande de %s FC est %s.%s', to_char(amount, 'FM999G999G999'),
      case p_status when 'paid' then 'payée' when 'processing' then 'en cours de traitement' else 'refusée' end,
      case when p_status = 'paid' then ' Référence : ' || p_reference else '' end));
  perform public.admin_log('payout.' || p_status, 'seller_payout_requests', p_payout::text, jsonb_build_object('reference', p_reference, 'amount_fc', amount));
end;
$$;

-- Annonces (notifications à tous, aux clients ou aux vendeurs)
create or replace function public.admin_broadcast(p_audience text, p_title text, p_body text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  sent integer;
begin
  perform public.admin_require('broadcast.send');
  if p_audience not in ('all', 'client', 'vendeur') then raise exception 'Public invalide.'; end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'Le titre est trop court.'; end if;
  insert into public.notifications (user_id, title, body)
  select p.id, left(btrim(p_title), 120), left(coalesce(p_body, ''), 1000)
  from public.profiles p
  where p.blocked_at is null and (p_audience = 'all' or p.role = p_audience);
  get diagnostics sent = row_count;
  perform public.admin_log('broadcast.send', 'notifications', p_audience, jsonb_build_object('title', p_title, 'body', p_body, 'recipients', sent));
  return sent;
end;
$$;

-- Équipe et rôles (super administrateurs uniquement)
create or replace function public.admin_list_team()
returns table (user_id uuid, full_name text, email text, avatar_url text, account_role text, role_id text, role_label text, active boolean, created_at timestamptz, added_by_name text, last_sign_in_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('team.manage');
  return query
  select m.user_id, p.full_name, u.email::text, p.avatar_url, p.role, m.role_id, r.label, m.active, m.created_at, a.full_name, u.last_sign_in_at
  from public.admin_members m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  join public.admin_roles r on r.id = m.role_id
  left join public.profiles a on a.id = m.added_by
  order by (m.role_id = 'super_admin') desc, m.created_at;
end;
$$;

create or replace function public.admin_list_roles()
returns table (id text, label text, description text, permissions text[], is_system boolean, member_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.admin_me() is null then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  return query
  select r.id, r.label, r.description,
         case when r.id = 'super_admin' then public.admin_permission_catalog() else r.permissions end,
         r.is_system, (select count(*) from public.admin_members m where m.role_id = r.id)
  from public.admin_roles r
  order by r.is_system desc, r.label;
end;
$$;

create or replace function public.admin_find_user(p_email text)
returns table (id uuid, full_name text, email text, avatar_url text, role text, admin_role text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('team.manage');
  return query
  select p.id, p.full_name, u.email::text, p.avatar_url, p.role, ar.label
  from auth.users u join public.profiles p on p.id = u.id
  left join public.admin_members m on m.user_id = p.id
  left join public.admin_roles ar on ar.id = m.role_id
  where lower(u.email) = lower(btrim(p_email));
end;
$$;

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
      format('Vous avez reçu le rôle « %s ». Ouvrez le menu de votre compte puis « Administration ».', role_label));
  end if;
  perform public.admin_log(case when existed then 'team.update' else 'team.add' end, 'profiles', p_user::text, jsonb_build_object('role', p_role, 'active', p_active));
end;
$$;

create or replace function public.admin_remove_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('team.manage');
  delete from public.admin_members where user_id = p_user;
  perform public.admin_notify(p_user, 'Accès administrateur retiré', 'Vous n’avez plus accès à l’espace d’administration de SokoTN.');
  perform public.admin_log('team.remove', 'profiles', p_user::text, '{}'::jsonb);
end;
$$;

create or replace function public.admin_save_role(p_id text, p_label text, p_description text, p_permissions text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text[] := array(select distinct unnest(coalesce(p_permissions, '{}')) intersect select unnest(public.admin_permission_catalog()) except select 'team.manage');
begin
  perform public.admin_require('team.manage');
  if p_id = 'super_admin' then raise exception 'Le rôle super administrateur ne peut pas être modifié.'; end if;
  insert into public.admin_roles (id, label, description, permissions)
  values (lower(btrim(p_id)), btrim(p_label), coalesce(p_description, ''), clean)
  on conflict (id) do update set label = excluded.label, description = excluded.description, permissions = excluded.permissions, updated_at = now();
  perform public.admin_log('role.save', 'admin_roles', p_id, jsonb_build_object('label', p_label, 'permissions', clean));
end;
$$;

create or replace function public.admin_delete_role(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('team.manage');
  if exists (select 1 from public.admin_roles where id = p_id and is_system) then raise exception 'Les rôles prédéfinis ne peuvent pas être supprimés.'; end if;
  if exists (select 1 from public.admin_members where role_id = p_id) then raise exception 'Ce rôle est encore attribué à des membres.'; end if;
  delete from public.admin_roles where id = p_id;
  perform public.admin_log('role.delete', 'admin_roles', p_id, '{}'::jsonb);
end;
$$;

-- Paramètres de l'application
create or replace function public.admin_update_settings(p_values jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  allowed text[] := array['branding','announcement','support','maintenance','seo','signups','moderation'];
begin
  perform public.admin_require('settings.manage');
  for k in select jsonb_object_keys(coalesce(p_values, '{}'::jsonb)) loop
    if not (k = any(allowed)) then raise exception 'Paramètre inconnu : %', k; end if;
    if jsonb_typeof(p_values -> k) <> 'object' or pg_column_size(p_values -> k) > 8000 then raise exception 'Valeur invalide pour %', k; end if;
    update public.app_settings set value = p_values -> k, updated_by = (select auth.uid()), updated_at = now() where key = k;
  end loop;
  perform public.admin_log('settings.update', 'app_settings', array_to_string(array(select jsonb_object_keys(p_values)), ','), p_values);
end;
$$;

create or replace function public.admin_audit(p_limit integer default 100, p_before bigint default null)
returns table (id bigint, action text, target_type text, target_id text, details jsonb, created_at timestamptz, actor_id uuid, actor_name text, actor_avatar text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('audit.view');
  return query
  select l.id, l.action, l.target_type, l.target_id, l.details, l.created_at, l.actor_id, p.full_name, p.avatar_url
  from public.admin_audit_log l left join public.profiles p on p.id = l.actor_id
  where p_before is null or l.id < p_before
  order by l.id desc
  limit least(greatest(coalesce(p_limit, 100), 1), 300);
end;
$$;

-- Droits d'exécution : uniquement les comptes connectés (chaque fonction vérifie la permission).
do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_me()', 'admin_dashboard()', 'admin_activity(integer, bigint, text)', 'admin_set_muted_events(text[])',
    'admin_list_users(text, text, integer, integer)', 'admin_set_user_blocked(uuid, boolean, text)',
    'admin_list_shops(text, text, integer, integer)', 'admin_set_shop_active(uuid, boolean, text)',
    'admin_list_certifications(text)', 'admin_review_certification(uuid, boolean, text)',
    'admin_list_products(text, text, integer, integer)', 'admin_set_product_status(uuid, text, text)',
    'admin_list_story_reports()', 'admin_moderate_story(uuid, boolean, text)',
    'admin_list_orders(text, text, integer, integer)', 'admin_cancel_order(uuid, text)',
    'admin_list_returns(text)', 'admin_resolve_return(uuid, text, text)',
    'admin_list_payouts(text)', 'admin_update_payout(uuid, text, text)',
    'admin_broadcast(text, text, text)', 'admin_list_team()', 'admin_list_roles()', 'admin_find_user(text)',
    'admin_save_member(uuid, text, boolean)', 'admin_remove_member(uuid)',
    'admin_save_role(text, text, text, text[])', 'admin_delete_role(text)',
    'admin_update_settings(jsonb)', 'admin_audit(integer, bigint)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

revoke execute on function public.admin_require(text), public.admin_log(text, text, text, jsonb), public.admin_notify(uuid, text, text),
  public.admin_permissions(uuid) from public, anon, authenticated;
-- has_admin_permission est utilisée par les règles de lecture (y compris pour les visiteurs anonymes :
-- elle renvoie alors simplement « non »).
grant execute on function public.has_admin_permission(text) to anon, authenticated;
revoke execute on function public.is_super_admin(uuid) from public, anon, authenticated;
