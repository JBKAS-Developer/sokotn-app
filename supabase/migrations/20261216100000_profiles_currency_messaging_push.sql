-- SokoTN : profils, devises des produits, messagerie enrichie et notifications push.
-- Migration idempotente : elle peut être relancée sans risque.

---------------------------------------------------------------------------
-- 1. Droits manquants qui faisaient échouer l'enregistrement du profil
--    (un « revoke update on profiles » de la première migration retirait
--    aussi les droits par colonne accordés juste avant).
---------------------------------------------------------------------------
grant update (full_name, phone, home_address, avatar_url) on public.profiles to authenticated;
grant update (delivery_zones) on public.shops to authenticated;

---------------------------------------------------------------------------
-- 2. Devise choisie par le vendeur et taux de change de la boutique
---------------------------------------------------------------------------
alter table public.shops
  add column if not exists exchange_rate numeric(12, 2) not null default 2400;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shops_exchange_rate_positive') then
    alter table public.shops add constraint shops_exchange_rate_positive check (exchange_rate > 0);
  end if;
end;
$$;
grant update (exchange_rate) on public.shops to authenticated;

alter table public.products
  add column if not exists price_currency text not null default 'FC',
  add column if not exists price_amount numeric(14, 2),
  add column if not exists original_price_amount numeric(14, 2);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_price_currency_check') then
    alter table public.products add constraint products_price_currency_check check (price_currency in ('FC', 'USD'));
  end if;
end;
$$;

update public.products set price_amount = price_fc where price_amount is null;
update public.products set original_price_amount = original_price_fc
where original_price_amount is null and original_price_fc is not null;

-- price_fc reste la référence des commandes : il est recalculé à partir du prix
-- saisi par le vendeur et du taux de sa boutique.
create or replace function public.sync_product_price_fc()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  shop_rate numeric;
begin
  -- Compatibilité avec les anciennes versions de l'application qui n'envoient que price_fc.
  if new.price_amount is null then
    new.price_amount := new.price_fc;
    new.price_currency := 'FC';
    new.original_price_amount := coalesce(new.original_price_amount, new.original_price_fc);
  elsif tg_op = 'UPDATE'
    and new.price_fc is distinct from old.price_fc
    and new.price_amount is not distinct from old.price_amount
    and new.price_currency is not distinct from old.price_currency then
    new.price_amount := new.price_fc;
    new.price_currency := 'FC';
  end if;
  if tg_op = 'UPDATE'
    and new.original_price_fc is distinct from old.original_price_fc
    and new.original_price_amount is not distinct from old.original_price_amount then
    new.original_price_amount := new.original_price_fc;
  end if;

  if new.price_currency = 'USD' then
    select s.exchange_rate into shop_rate from public.shops s where s.id = new.shop_id;
    shop_rate := coalesce(shop_rate, 2400);
    new.price_fc := round(new.price_amount * shop_rate, 2);
    new.original_price_fc := case when new.original_price_amount is null then null else round(new.original_price_amount * shop_rate, 2) end;
  else
    new.price_fc := new.price_amount;
    new.original_price_fc := new.original_price_amount;
  end if;
  return new;
end;
$$;

drop trigger if exists products_sync_price_fc on public.products;
create trigger products_sync_price_fc
before insert or update on public.products
for each row execute function public.sync_product_price_fc();

-- Quand le vendeur change son taux, les prix en dollars sont reconvertis en FC.
create or replace function public.resync_usd_prices()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.exchange_rate is distinct from old.exchange_rate then
    update public.products
    set price_amount = price_amount
    where shop_id = new.id and price_currency = 'USD';
  end if;
  return new;
end;
$$;

drop trigger if exists shops_resync_usd_prices on public.shops;
create trigger shops_resync_usd_prices
after update of exchange_rate on public.shops
for each row execute function public.resync_usd_prices();

revoke execute on function public.sync_product_price_fc() from public, anon, authenticated;
revoke execute on function public.resync_usd_prices() from public, anon, authenticated;

---------------------------------------------------------------------------
-- 3. Messagerie : accusés de réception, photos et messages vocaux
---------------------------------------------------------------------------
alter table public.messages
  add column if not exists delivered_at timestamptz,
  add column if not exists attachment_path text,
  add column if not exists attachment_type text,
  add column if not exists attachment_duration numeric(6, 1);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'messages_attachment_type_check') then
    alter table public.messages add constraint messages_attachment_type_check check (attachment_type is null or attachment_type in ('image', 'audio'));
  end if;
end;
$$;

-- Un message peut ne contenir qu'une photo ou un vocal.
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check
  check (char_length(body) <= 5000 and (char_length(btrim(body)) >= 1 or attachment_path is not null));

grant insert (attachment_path, attachment_type, attachment_duration) on public.messages to authenticated;
grant update (delivered_at, read_at) on public.messages to authenticated;

-- Seul le destinataire peut marquer un message comme reçu ou lu.
create or replace function public.protect_message_receipts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.sender_id = (select auth.uid()) then
    new.read_at := old.read_at;
    new.delivered_at := old.delivered_at;
  end if;
  if new.read_at is not null and new.delivered_at is null then
    new.delivered_at := new.read_at;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_protect_receipts on public.messages;
create trigger messages_protect_receipts
before update on public.messages
for each row execute function public.protect_message_receipts();
revoke execute on function public.protect_message_receipts() from public, anon, authenticated;

-- Nom et photo de l'interlocuteur (le vendeur voit le nom du client).
create or replace function public.get_conversation_contacts()
returns table (conversation_id uuid, user_id uuid, full_name text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, p.id, p.full_name, p.avatar_url
  from public.conversations c
  join public.profiles p
    on p.id = case when c.customer_id = (select auth.uid()) then c.seller_id else c.customer_id end
  where c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid());
$$;
revoke execute on function public.get_conversation_contacts() from public, anon;
grant execute on function public.get_conversation_contacts() to authenticated;

-- Pièces jointes privées : chemin « <conversation>/<expéditeur>/<fichier> ».
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'message-attachments', 'message-attachments', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/x-m4a']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Participants read message attachments" on storage.objects;
create policy "Participants read message attachments"
on storage.objects for select to authenticated
using (
  bucket_id = 'message-attachments'
  and exists (
    select 1 from public.conversations c
    where c.id::text = (storage.foldername(name))[1]
      and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  )
);

drop policy if exists "Participants upload message attachments" on storage.objects;
create policy "Participants upload message attachments"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'message-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1 from public.conversations c
    where c.id::text = (storage.foldername(name))[1]
      and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  )
);

-- Les mises à jour (accusés de lecture) sont diffusées en temps réel.
alter table public.messages replica identity full;

---------------------------------------------------------------------------
-- 4. Notifications push (Web Push)
---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

drop policy if exists "Users read their push subscriptions" on public.push_subscriptions;
create policy "Users read their push subscriptions"
on public.push_subscriptions for select to authenticated
using (user_id = (select auth.uid()));

revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to authenticated;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Connexion requise';
  end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 then
    raise exception 'Abonnement invalide';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update
  set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
      user_agent = excluded.user_agent, created_at = now();
end;
$$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions
  where endpoint = p_endpoint and user_id = (select auth.uid());
$$;

revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
revoke execute on function public.delete_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;

-- Journal anti-doublon : chaque message ou notification n'est poussé qu'une fois.
create table if not exists public.push_deliveries (
  kind text not null,
  record_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (kind, record_id)
);
alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from anon, authenticated;

create extension if not exists pg_net with schema extensions;

create or replace function public.queue_push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://bnxaapravfptxxboguaz.supabase.co/functions/v1/send-push',
    body := jsonb_build_object('kind', tg_argv[0], 'id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return new;
exception when others then
  -- Une panne de l'envoi push ne doit jamais bloquer un message ou une notification.
  return new;
end;
$$;
revoke execute on function public.queue_push_notification() from public, anon, authenticated;

drop trigger if exists messages_queue_push on public.messages;
create trigger messages_queue_push
after insert on public.messages
for each row execute function public.queue_push_notification('message');

drop trigger if exists notifications_queue_push on public.notifications;
create trigger notifications_queue_push
after insert on public.notifications
for each row execute function public.queue_push_notification('notification');
