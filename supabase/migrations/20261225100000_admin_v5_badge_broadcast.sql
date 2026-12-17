-- =====================================================================
-- SokoTN · Administration v5
--   1. Nettoyage : suppression de tous les comptes sauf trois.
--   2. Notifications de l'équipe : seulement les événements qui demandent
--      une action (plus de notification pour chaque clic).
--   3. Badge « Certifiée » (badge bleu) : conditions strictes, contrôle
--      obligatoire, attribution réservée au super administrateur, retrait
--      automatique après des litiges perdus.
--   4. Annonces : notification et/ou e-mail à tout le monde ou à un groupe.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Suppression des comptes (une seule fois, à l'application de la migration)
--    Garde-fou : si l'un des trois comptes à garder est introuvable (faute
--    de frappe…), la migration s'arrête et RIEN n'est supprimé.
-- ---------------------------------------------------------------------
do $$
declare
  keep text[] := array['jeanbaptistekasalya@gmail.com', 'palukunzadi@gmail.com', 'kabobemulumba@gmail.com'];
  missing text;
  doomed uuid[];
  removed integer;
begin
  select string_agg(k, ', ') into missing
  from unnest(keep) k
  where not exists (select 1 from auth.users u where lower(u.email) = k);
  if missing is not null then
    raise exception 'Comptes à conserver introuvables : %. Aucune suppression effectuée.', missing;
  end if;

  select coalesce(array_agg(u.id), '{}') into doomed
  from auth.users u where lower(coalesce(u.email, '')) <> all(keep);
  removed := coalesce(array_length(doomed, 1), 0);
  if removed = 0 then return; end if;

  -- Les commandes des comptes supprimés (le lien acheteur n'est pas en cascade).
  delete from public.orders where buyer_id = any(doomed);
  delete from auth.users where id = any(doomed);

  -- Pas de rafale de notifications « compte supprimé » pour l'équipe.
  delete from public.notifications where created_at = now() and kind = 'admin';
  delete from public.activity_events where created_at = now();

  insert into public.admin_audit_log (actor_id, action, target_type, target_id, details)
  values (null, 'accounts.purge', 'auth.users', '', jsonb_build_object('removed', removed, 'kept', keep));
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Notifications de l'équipe : uniquement ce qui demande une action
-- ---------------------------------------------------------------------
create or replace function public.admin_event_notifies(p_event text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_event in (
    'certification.requested',  -- demande de badge à examiner
    'story.reported',           -- contenu signalé
    'payout.requested',         -- argent à verser
    'return.escalated',         -- litige à arbitrer
    'shop.created'              -- nouvelle boutique à surveiller
  );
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
  if not public.admin_event_notifies(new.event_type) then return null; end if;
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

-- Les anciennes notifications « bruit » disparaissent.
delete from public.notifications
where kind = 'admin' and details ? 'eventType' and not public.admin_event_notifies(details ->> 'eventType');

-- ---------------------------------------------------------------------
-- 3. Badge « Certifiée »
-- ---------------------------------------------------------------------
insert into public.app_settings (key, value, is_public) values
  ('certification', jsonb_build_object(
    'minDays', 30, 'minDeliveredOrders', 10, 'minBuyers', 5,
    'minRating', 4, 'minReviews', 3, 'cooldownDays', 30, 'maxLostDisputes', 2
  ), true)
on conflict (key) do nothing;

create or replace function public.admin_update_settings(p_values jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  allowed text[] := array['branding','announcement','support','maintenance','seo','signups','moderation','certification'];
begin
  perform public.admin_require('settings.manage');
  for k in select jsonb_object_keys(coalesce(p_values, '{}'::jsonb)) loop
    if not (k = any(allowed)) then raise exception 'Paramètre inconnu : %', k; end if;
    if jsonb_typeof(p_values -> k) <> 'object' or pg_column_size(p_values -> k) > 8000 then raise exception 'Valeur invalide pour %', k; end if;
    if k = 'certification' and not public.is_super_admin() then
      raise exception 'Seul le super administrateur peut modifier les conditions du badge.';
    end if;
    update public.app_settings set value = p_values -> k, updated_by = (select auth.uid()), updated_at = now() where key = k;
  end loop;
  perform public.admin_log('settings.update', 'app_settings', array_to_string(array(select jsonb_object_keys(p_values)), ','), p_values);
end;
$$;

-- Litiges perdus : SokoTN a donné raison au client.
create or replace function public.shop_lost_disputes(p_shop uuid, p_days integer default 90)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.order_returns
  where shop_id = p_shop and status = 'resolved' and resolved_by = 'admin'
    and resolution in ('refund', 'partial_refund', 'exchange', 'repair')
    and resolved_at > now() - make_interval(days => p_days);
$$;
revoke execute on function public.shop_lost_disputes(uuid, integer) from public, anon, authenticated;

-- Conditions à remplir : liste lisible par le vendeur et par l'équipe.
create or replace function public.shop_certification_checks(p_shop uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cfg jsonb := coalesce((select value from public.app_settings where key = 'certification'), '{}'::jsonb);
  s public.shops%rowtype;
  owner public.profiles%rowtype;
  age_days integer;
  delivered integer;
  buyers integer;
  rating numeric;
  reviews integer;
  lost integer;
  open_escalated integer;
  last_reject timestamptz;
  min_days integer := coalesce((cfg ->> 'minDays')::integer, 30);
  min_orders integer := coalesce((cfg ->> 'minDeliveredOrders')::integer, 10);
  min_buyers integer := coalesce((cfg ->> 'minBuyers')::integer, 5);
  min_rating numeric := coalesce((cfg ->> 'minRating')::numeric, 4);
  min_reviews integer := coalesce((cfg ->> 'minReviews')::integer, 3);
  cooldown integer := coalesce((cfg ->> 'cooldownDays')::integer, 30);
begin
  select * into s from public.shops where id = p_shop;
  if s.id is null then return '[]'::jsonb; end if;
  select * into owner from public.profiles where id = s.owner_id;
  age_days := floor(extract(epoch from now() - s.created_at) / 86400);
  select count(distinct o.id), count(distinct o.buyer_id) into delivered, buyers
  from public.orders o
  where o.status = 'delivered'
    and exists (select 1 from public.order_items oi join public.products p on p.id = oi.product_id where oi.order_id = o.id and p.shop_id = p_shop);
  select round(avg(r.rating)::numeric, 1), count(*) into rating, reviews
  from public.product_reviews r join public.products p on p.id = r.product_id where p.shop_id = p_shop;
  lost := public.shop_lost_disputes(p_shop, 90);
  select count(*) into open_escalated from public.order_returns where shop_id = p_shop and status = 'escalated';
  select max(reviewed_at) into last_reject from public.certification_requests where shop_id = p_shop and status = 'rejected';

  return jsonb_build_array(
    jsonb_build_object('id', 'age', 'label', format('Boutique ouverte depuis au moins %s jours', min_days),
      'ok', age_days >= min_days, 'value', format('%s jour(s)', age_days)),
    jsonb_build_object('id', 'orders', 'label', format('Au moins %s commandes livrées', min_orders),
      'ok', delivered >= min_orders, 'value', format('%s livrée(s)', delivered)),
    jsonb_build_object('id', 'buyers', 'label', format('Au moins %s clients différents', min_buyers),
      'ok', buyers >= min_buyers, 'value', format('%s client(s)', buyers)),
    jsonb_build_object('id', 'rating', 'label', format('Note moyenne d’au moins %s/5 sur %s avis ou plus', replace(min_rating::text, '.', ','), min_reviews),
      'ok', reviews >= min_reviews and coalesce(rating, 0) >= min_rating,
      'value', case when reviews = 0 then 'aucun avis' else format('%s/5 · %s avis', replace(rating::text, '.', ','), reviews) end),
    jsonb_build_object('id', 'disputes', 'label', 'Aucun litige perdu ces 90 derniers jours et aucun arbitrage en cours',
      'ok', lost = 0 and open_escalated = 0, 'value', format('%s perdu(s) · %s en arbitrage', lost, open_escalated)),
    jsonb_build_object('id', 'profile', 'label', 'Vitrine complète : logo ou photo, téléphone et adresse',
      'ok', (coalesce(s.logo_url, '') <> '' or coalesce(owner.avatar_url, '') <> '') and btrim(s.phone) <> '' and btrim(s.address) <> '',
      'value', case when (coalesce(s.logo_url, '') <> '' or coalesce(owner.avatar_url, '') <> '') and btrim(s.phone) <> '' and btrim(s.address) <> '' then 'complète' else 'à compléter' end),
    jsonb_build_object('id', 'cooldown', 'label', format('Pas de refus dans les %s derniers jours', cooldown),
      'ok', last_reject is null or last_reject < now() - make_interval(days => cooldown),
      'value', case when last_reject is null then 'aucun refus' else 'dernier refus le ' || to_char(last_reject, 'DD/MM/YYYY') end)
  );
end;
$$;
revoke execute on function public.shop_certification_checks(uuid) from public, anon, authenticated;

create or replace function public.seller_certification_checks()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare shop uuid;
begin
  select id into shop from public.shops where owner_id = auth.uid();
  if shop is null then raise exception 'Boutique introuvable'; end if;
  return public.shop_certification_checks(shop);
end;
$$;
revoke all on function public.seller_certification_checks() from public, anon;
grant execute on function public.seller_certification_checks() to authenticated;

create or replace function public.admin_certification_checks(p_shop uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('shops.certify');
  return public.shop_certification_checks(p_shop);
end;
$$;
revoke all on function public.admin_certification_checks(uuid) from public, anon;
grant execute on function public.admin_certification_checks(uuid) to authenticated;

-- Une demande n'est acceptée que si toutes les conditions sont remplies.
create or replace function public.guard_certification_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  missing text;
begin
  if exists (select 1 from public.certification_requests where shop_id = new.shop_id and status = 'review') then
    raise exception 'Une demande est déjà en cours d’examen.';
  end if;
  if exists (select 1 from public.shops where id = new.shop_id and certification_status = 'certified') then
    raise exception 'Votre boutique a déjà le badge.';
  end if;
  select string_agg(c ->> 'label', ' ; ') into missing
  from jsonb_array_elements(public.shop_certification_checks(new.shop_id)) c
  where not (c ->> 'ok')::boolean;
  if missing is not null then
    raise exception 'Votre boutique ne remplit pas encore toutes les conditions du badge : %.', missing;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_certification_request() from public, anon, authenticated;
drop trigger if exists certification_requests_guard on public.certification_requests;
create trigger certification_requests_guard before insert on public.certification_requests
for each row execute function public.guard_certification_request();

-- Décision : contrôle complet, badge attribué par le super administrateur seulement.
alter table public.certification_requests
  add column if not exists review_checks text[] not null default '{}';

drop function if exists public.admin_review_certification(uuid, boolean, text);
create or replace function public.admin_review_certification(
  p_request uuid,
  p_approve boolean,
  p_note text default '',
  p_checks text[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_shop uuid;
  owner uuid;
  note text := left(btrim(coalesce(p_note, '')), 600);
  required text[] := array['identity', 'selfie', 'activity', 'momo', 'call'];
  missing text;
begin
  perform public.admin_require('shops.certify');
  if p_approve then
    if not public.is_super_admin() then
      raise exception 'Seul le super administrateur peut attribuer le badge. Vous pouvez refuser la demande ou laisser une note.';
    end if;
    if exists (select 1 from unnest(required) r where not (r = any(coalesce(p_checks, '{}')))) then
      raise exception 'Cochez tous les points de contrôle avant d’attribuer le badge.';
    end if;
    select shop_id into target_shop from public.certification_requests where id = p_request and status = 'review';
    if target_shop is null then raise exception 'Demande introuvable ou déjà traitée.'; end if;
    select string_agg(c ->> 'label', ' ; ') into missing
    from jsonb_array_elements(public.shop_certification_checks(target_shop)) c
    where not (c ->> 'ok')::boolean and c ->> 'id' <> 'cooldown';
    if missing is not null then raise exception 'La boutique ne remplit plus les conditions : %.', missing; end if;
  elsif char_length(note) < 5 then
    raise exception 'Expliquez au vendeur pourquoi sa demande est refusée.';
  end if;

  update public.certification_requests
  set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now(),
      review_note = note, reviewed_by = (select auth.uid()), review_checks = coalesce(p_checks, '{}')
  where id = p_request and status = 'review'
  returning shop_id into target_shop;
  if target_shop is null then raise exception 'Demande introuvable ou déjà traitée.'; end if;
  update public.shops
  set certified = p_approve, certification_status = case when p_approve then 'certified' else 'rejected' end
  where id = target_shop returning owner_id into owner;
  perform public.admin_notify(owner,
    case when p_approve then 'Badge « Certifiée » attribué ✔' else 'Demande de badge refusée' end,
    case when p_approve then 'Votre boutique a passé tous les contrôles : le badge apparaît maintenant sur votre vitrine et vos produits. Il peut être retiré en cas de litiges perdus.' || case when note <> '' then ' Message de l’équipe : ' || note else '' end
         else 'Votre demande de badge n’a pas été acceptée. Motif : ' || rtrim(note, '.') || '. Vous pourrez en envoyer une nouvelle après le délai d’attente.' end,
    '#/compte', 'kyc');
  perform public.admin_log(case when p_approve then 'certification.approve' else 'certification.reject' end, 'shops', target_shop::text,
    jsonb_build_object('note', note, 'request', p_request, 'checks', p_checks));
end;
$$;
revoke all on function public.admin_review_certification(uuid, boolean, text, text[]) from public, anon;
grant execute on function public.admin_review_certification(uuid, boolean, text, text[]) to authenticated;

-- Retrait du badge (super administrateur).
create or replace function public.admin_revoke_certification(p_shop uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare owner uuid;
begin
  perform public.admin_require('shops.certify');
  if not public.is_super_admin() then raise exception 'Seul le super administrateur peut retirer le badge.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Indiquez le motif du retrait.'; end if;
  update public.shops set certified = false, certification_status = 'none'
  where id = p_shop and certification_status = 'certified' returning owner_id into owner;
  if owner is null then raise exception 'Cette boutique n’a pas le badge.'; end if;
  perform public.admin_notify(owner, 'Badge « Certifiée » retiré', 'Motif : ' || btrim(p_reason), '#/compte', 'kyc');
  perform public.admin_log('certification.revoke', 'shops', p_shop::text, jsonb_build_object('reason', p_reason));
end;
$$;
revoke all on function public.admin_revoke_certification(uuid, text) from public, anon;
grant execute on function public.admin_revoke_certification(uuid, text) to authenticated;

-- Retrait automatique : trop de litiges perdus en 90 jours.
create or replace function public.auto_revoke_certification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  limit_lost integer := coalesce((select (value ->> 'maxLostDisputes')::integer from public.app_settings where key = 'certification'), 2);
  owner uuid;
begin
  if new.status = 'resolved' and new.resolved_by = 'admin'
     and new.resolution in ('refund', 'partial_refund', 'exchange', 'repair')
     and old.status is distinct from 'resolved'
     and public.shop_lost_disputes(new.shop_id, 90) >= limit_lost then
    update public.shops set certified = false, certification_status = 'none'
    where id = new.shop_id and certification_status = 'certified' returning owner_id into owner;
    if owner is not null then
      insert into public.notifications (user_id, title, body, link, kind)
      values (owner, 'Badge « Certifiée » retiré', format('Votre boutique a perdu %s litiges en 90 jours. Le badge pourra être redemandé lorsque les conditions seront de nouveau remplies.', limit_lost), '#/compte', 'kyc');
      insert into public.admin_audit_log (actor_id, action, target_type, target_id, details)
      values (null, 'certification.auto_revoke', 'shops', new.shop_id::text, jsonb_build_object('return', new.id));
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function public.auto_revoke_certification() from public, anon, authenticated;
drop trigger if exists order_returns_badge_guard on public.order_returns;
create trigger order_returns_badge_guard after update of status on public.order_returns
for each row execute function public.auto_revoke_certification();

-- ---------------------------------------------------------------------
-- 4. Annonces ciblées (notification et e-mail)
-- ---------------------------------------------------------------------
create table if not exists public.admin_broadcasts (
  id uuid primary key default gen_random_uuid(),
  audience text not null,
  title text not null,
  body text not null default '',
  link text not null default '',
  send_email boolean not null default false,
  recipients integer not null default 0,
  email_status text not null default 'none' check (email_status in ('none', 'queued', 'sending', 'sent', 'partial', 'failed', 'not_configured')),
  emails_sent integer not null default 0,
  emails_failed integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table public.admin_broadcasts enable row level security;
revoke all on public.admin_broadcasts from anon, authenticated;

create or replace function public.broadcast_audience_ids(p_audience text)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.shops s on s.owner_id = p.id
  where p.blocked_at is null
    and case p_audience
      when 'all' then true
      when 'clients' then p.role = 'client'
      when 'sellers' then p.role = 'vendeur'
      when 'sellers_certified' then p.role = 'vendeur' and s.certification_status = 'certified'
      when 'sellers_uncertified' then p.role = 'vendeur' and coalesce(s.certification_status, 'none') <> 'certified'
      when 'sellers_kyc_pending' then p.role = 'vendeur' and s.certification_status = 'review'
      when 'sellers_no_products' then p.role = 'vendeur' and not exists (select 1 from public.products x where x.shop_id = s.id and x.status = 'active')
      when 'inactive' then coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
      when 'team' then exists (select 1 from public.admin_members m where m.user_id = p.id and m.active)
      else false
    end;
$$;
revoke execute on function public.broadcast_audience_ids(text) from public, anon, authenticated;

create or replace function public.admin_broadcast_audiences()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb := '{}'::jsonb;
  a text;
begin
  perform public.admin_require('broadcast.send');
  foreach a in array array['all', 'clients', 'sellers', 'sellers_certified', 'sellers_uncertified', 'sellers_kyc_pending', 'sellers_no_products', 'inactive', 'team'] loop
    result := result || jsonb_build_object(a, (select count(*) from public.broadcast_audience_ids(a)));
  end loop;
  return result;
end;
$$;
revoke all on function public.admin_broadcast_audiences() from public, anon;
grant execute on function public.admin_broadcast_audiences() to authenticated;

drop function if exists public.admin_broadcast(text, text, text);
create or replace function public.admin_broadcast(
  p_audience text,
  p_title text,
  p_body text,
  p_link text default '',
  p_email boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  sent integer;
  link text := btrim(coalesce(p_link, ''));
begin
  perform public.admin_require('broadcast.send');
  if p_audience not in ('all', 'clients', 'sellers', 'sellers_certified', 'sellers_uncertified', 'sellers_kyc_pending', 'sellers_no_products', 'inactive', 'team') then
    raise exception 'Public invalide.';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'Le titre est trop court.'; end if;
  if link <> '' and link !~ '^(#/|https://)' then raise exception 'Le lien doit commencer par #/ ou https://'; end if;
  if (select count(*) from public.admin_broadcasts where created_by = auth.uid() and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'Trop d’annonces envoyées d’un coup. Patientez une minute.';
  end if;

  insert into public.admin_broadcasts (audience, title, body, link, send_email, created_by, email_status)
  values (p_audience, left(btrim(p_title), 120), left(coalesce(p_body, ''), 2000), link, coalesce(p_email, false), auth.uid(),
          case when coalesce(p_email, false) then 'queued' else 'none' end)
  returning id into new_id;

  insert into public.notifications (user_id, title, body, link, kind)
  select a.user_id, left(btrim(p_title), 120), left(coalesce(p_body, ''), 1000), link, 'announcement'
  from public.broadcast_audience_ids(p_audience) a;
  get diagnostics sent = row_count;
  update public.admin_broadcasts set recipients = sent, finished_at = case when not coalesce(p_email, false) then now() end where id = new_id;

  if coalesce(p_email, false) and sent > 0 then
    begin
      perform net.http_post(
        url := 'https://bnxaapravfptxxboguaz.supabase.co/functions/v1/send-email',
        body := jsonb_build_object('kind', 'broadcast', 'id', new_id),
        headers := '{"Content-Type": "application/json"}'::jsonb
      );
    exception when others then
      update public.admin_broadcasts set email_status = 'failed' where id = new_id;
    end;
  end if;

  perform public.admin_log('broadcast.send', 'admin_broadcasts', new_id::text,
    jsonb_build_object('audience', p_audience, 'title', p_title, 'recipients', sent, 'email', coalesce(p_email, false)));
  return jsonb_build_object('id', new_id, 'recipients', sent);
end;
$$;
revoke all on function public.admin_broadcast(text, text, text, text, boolean) from public, anon;
grant execute on function public.admin_broadcast(text, text, text, text, boolean) to authenticated;

create or replace function public.admin_list_broadcasts(p_limit integer default 50)
returns table (id uuid, audience text, title text, body text, link text, send_email boolean, recipients integer,
  email_status text, emails_sent integer, emails_failed integer, created_at timestamptz, finished_at timestamptz, author_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('broadcast.send');
  return query
  select b.id, b.audience, b.title, b.body, b.link, b.send_email, b.recipients, b.email_status, b.emails_sent, b.emails_failed,
         b.created_at, b.finished_at, p.full_name
  from public.admin_broadcasts b left join public.profiles p on p.id = b.created_by
  order by b.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;
revoke all on function public.admin_list_broadcasts(integer) from public, anon;
grant execute on function public.admin_list_broadcasts(integer) to authenticated;

-- Adresses e-mail d'une annonce : lues uniquement par la fonction d'envoi (clé de service).
create or replace function public.broadcast_email_recipients(p_broadcast uuid)
returns table (email text, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text, p.full_name
  from public.admin_broadcasts b
  cross join lateral public.broadcast_audience_ids(b.audience) a
  join auth.users u on u.id = a.user_id
  join public.profiles p on p.id = a.user_id
  where b.id = p_broadcast and coalesce(u.email, '') <> '';
$$;
revoke execute on function public.broadcast_email_recipients(uuid) from public, anon, authenticated;
grant execute on function public.broadcast_email_recipients(uuid) to service_role;
grant select, update on public.admin_broadcasts to service_role;
