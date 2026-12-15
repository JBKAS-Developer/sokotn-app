-- Confiance et livraison :
--   1. KYC adapté à Goma (pièces courantes, preuve d'activité, adresse, Mobile Money, référence locale)
--   2. Avis : photos, réponse de la boutique, note de confiance des boutiques
--   3. Suivi de livraison : étapes horodatées, livreur, code de réception à 4 chiffres

-- ---------------------------------------------------------------------
-- 1. KYC adapté à Goma
-- ---------------------------------------------------------------------
alter table public.certification_requests
  add column if not exists id_type text not null default '',
  add column if not exists id_number text not null default '',
  add column if not exists details jsonb not null default '{}'::jsonb;
alter table public.certification_requests alter column business_id set default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'certification_requests_id_type_check') then
    alter table public.certification_requests add constraint certification_requests_id_type_check
      check (id_type in ('', 'voter_card', 'passport', 'driving_licence', 'refugee_card', 'service_card', 'loss_certificate'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'certification_requests_details_size') then
    alter table public.certification_requests add constraint certification_requests_details_size
      check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 8000 and char_length(id_number) <= 60);
  end if;
end;
$$;

-- Ne pas effacer un numéro RCCM déjà connu quand la nouvelle demande n'en a pas.
create or replace function public.handle_certification_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shops
  set business_id = coalesce(nullif(btrim(new.business_id), ''), business_id),
      certification_status = 'review'
  where id = new.shop_id;
  return new;
end;
$$;

drop function if exists public.admin_list_certifications(text);
create or replace function public.admin_list_certifications(p_status text default 'review')
returns table (id uuid, shop_id uuid, shop_name text, shop_logo text, shop_location text, shop_phone text, owner_id uuid, owner_name text,
  owner_email text, owner_phone text, business_id text, id_type text, id_number text, details jsonb, document_paths text[], status text,
  review_note text, reviewer_name text, created_at timestamptz, reviewed_at timestamptz, emailed_at timestamptz, previous_requests bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('shops.certify');
  return query
  select c.id, s.id, s.name, s.logo_url, s.location, s.phone, p.id, p.full_name, u.email::text, p.phone, c.business_id,
         c.id_type, c.id_number, c.details, c.document_paths,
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

-- ---------------------------------------------------------------------
-- 2. Avis : photos, réponse de la boutique, confiance
-- ---------------------------------------------------------------------
alter table public.product_reviews
  add column if not exists photo_urls text[] not null default '{}',
  add column if not exists seller_reply text not null default '',
  add column if not exists seller_replied_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_reviews_photos_limit') then
    alter table public.product_reviews add constraint product_reviews_photos_limit
      check (cardinality(photo_urls) <= 3 and char_length(seller_reply) <= 1000);
  end if;
end;
$$;

-- Les photos doivent venir de l'espace « review-photos » de l'auteur.
drop policy if exists "Buyers review delivered purchases" on public.product_reviews;
create policy "Buyers review delivered purchases"
  on public.product_reviews for insert
  to authenticated
  with check (
    buyer_id = (select auth.uid())
    and public.can_review_product(order_id, product_id, buyer_id)
    and seller_reply = ''
    and seller_replied_at is null
    and not exists (
      select 1 from unnest(photo_urls) as url
      where url not like '%/storage/v1/object/public/review-photos/' || buyer_id::text || '/%'
    )
  );

grant select (photo_urls, seller_reply, seller_replied_at) on public.product_reviews to anon, authenticated;
grant insert (photo_urls) on public.product_reviews to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Review photos are public" on storage.objects;
create policy "Review photos are public"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'review-photos');
drop policy if exists "Buyers upload review photos" on storage.objects;
create policy "Buyers upload review photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'review-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop function if exists public.get_product_reviews(uuid);
create or replace function public.get_product_reviews(p_product_id uuid)
returns table (id uuid, order_id uuid, rating integer, comment text, created_at timestamptz, author_name text, author_avatar text,
  photo_urls text[], seller_reply text, seller_replied_at timestamptz, shop_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.order_id, r.rating, r.comment, r.created_at,
         nullif(split_part(btrim(p.full_name), ' ', 1), ''),
         nullif(p.avatar_url, ''),
         r.photo_urls, r.seller_reply, r.seller_replied_at, s.name
  from public.product_reviews r
  left join public.profiles p on p.id = r.buyer_id
  left join public.products pr on pr.id = r.product_id
  left join public.shops s on s.id = pr.shop_id
  where r.product_id = p_product_id
  order by r.created_at desc
  limit 30;
$$;

-- Avis reçus par la boutique du vendeur connecté.
create or replace function public.seller_list_reviews(p_unanswered boolean default false, p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, product_id uuid, product_name text, product_image text, rating integer, comment text, photo_urls text[],
  seller_reply text, seller_replied_at timestamptz, created_at timestamptz, author_name text, author_avatar text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, pr.id, pr.name, pr.image_urls[1], r.rating, r.comment, r.photo_urls, r.seller_reply, r.seller_replied_at, r.created_at,
         nullif(split_part(btrim(p.full_name), ' ', 1), ''), nullif(p.avatar_url, '')
  from public.product_reviews r
  join public.products pr on pr.id = r.product_id
  join public.shops s on s.id = pr.shop_id and s.owner_id = (select auth.uid())
  left join public.profiles p on p.id = r.buyer_id
  where not coalesce(p_unanswered, false) or r.seller_reply = ''
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.reply_to_review(p_review uuid, p_reply text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  review_row public.product_reviews;
  product_name text;
  shop_name text;
  reply text := btrim(coalesce(p_reply, ''));
begin
  if (select auth.uid()) is null then raise exception 'Connectez-vous pour répondre.'; end if;
  select r.* into review_row from public.product_reviews r where r.id = p_review for update;
  if not found then raise exception 'Avis introuvable.'; end if;
  select pr.name, s.name into product_name, shop_name
  from public.products pr join public.shops s on s.id = pr.shop_id
  where pr.id = review_row.product_id and s.owner_id = (select auth.uid());
  if not found then raise exception 'Seule la boutique qui vend ce produit peut répondre à cet avis.' using errcode = '42501'; end if;
  if char_length(reply) > 1000 then raise exception 'La réponse ne peut pas dépasser 1 000 caractères.'; end if;
  if reply <> '' and char_length(reply) < 2 then raise exception 'Votre réponse est trop courte.'; end if;

  update public.product_reviews
  set seller_reply = reply, seller_replied_at = case when reply = '' then null else now() end
  where id = p_review;

  if reply <> '' and review_row.seller_reply = '' then
    insert into public.notifications (user_id, title, body, link, kind)
    values (review_row.buyer_id, shop_name || ' a répondu à votre avis',
            'À propos de « ' || product_name || ' » : ' || left(reply, 200), '#/compte', 'review');
  end if;
end;
$$;

-- Indicateurs de confiance d'une boutique (publics).
create or replace function public.get_shop_trust(p_shop uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with reviews as (
    select r.rating, r.seller_reply
    from public.product_reviews r join public.products pr on pr.id = r.product_id
    where pr.shop_id = p_shop
  )
  select jsonb_build_object(
    'rating', (select round(avg(rating)::numeric, 1) from reviews),
    'reviewCount', (select count(*) from reviews),
    'breakdown', (select jsonb_build_object('5', count(*) filter (where rating = 5), '4', count(*) filter (where rating = 4),
                  '3', count(*) filter (where rating = 3), '2', count(*) filter (where rating = 2), '1', count(*) filter (where rating = 1)) from reviews),
    'replyRate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where seller_reply <> '') / count(*)) end from reviews),
    'deliveredOrders', (select count(distinct o.id) from public.orders o
                        join public.order_items oi on oi.order_id = o.id
                        join public.products pr on pr.id = oi.product_id
                        where pr.shop_id = p_shop and o.status = 'delivered'),
    'memberSince', s.created_at,
    'certified', coalesce(s.certified, false)
  )
  from public.shops s
  where s.id = p_shop and s.is_active;
$$;

-- Note moyenne de chaque produit (pour les cartes du catalogue).
create or replace function public.get_product_ratings(p_products uuid[])
returns table (product_id uuid, rating numeric, review_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select r.product_id, round(avg(r.rating)::numeric, 1), count(*)
  from public.product_reviews r
  where r.product_id = any(coalesce(p_products, '{}'))
  group by r.product_id;
$$;

-- ---------------------------------------------------------------------
-- 3. Suivi de livraison
-- ---------------------------------------------------------------------
alter table public.orders
  add column if not exists courier_name text not null default '',
  add column if not exists courier_phone text not null default '',
  add column if not exists delivered_at timestamptz,
  add column if not exists delivery_confirmed_by text not null default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_courier_check') then
    alter table public.orders add constraint orders_courier_check
      check (char_length(courier_name) <= 80 and char_length(courier_phone) <= 30 and delivery_confirmed_by in ('', 'code', 'buyer', 'admin'));
  end if;
end;
$$;

-- Code de réception : visible uniquement par le client, donné au livreur à la remise du colis.
create table if not exists public.order_delivery_codes (
  order_id uuid primary key references public.orders (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  failed_attempts integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.order_delivery_codes enable row level security;
revoke all on public.order_delivery_codes from public, anon, authenticated;
grant select (order_id, code) on public.order_delivery_codes to authenticated;
drop policy if exists "Buyers read their delivery code" on public.order_delivery_codes;
create policy "Buyers read their delivery code"
  on public.order_delivery_codes for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.buyer_id = (select auth.uid())));

-- Journal des étapes de chaque commande.
create table if not exists public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status text not null,
  note text not null default '',
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on public.order_events (order_id, id);
alter table public.order_events enable row level security;
revoke all on public.order_events from public, anon, authenticated;
grant select on public.order_events to authenticated;
drop policy if exists "Order participants read order events" on public.order_events;
create policy "Order participants read order events"
  on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.buyer_id = (select auth.uid()) or public.is_order_seller(o.id))));

create or replace function public.order_created_tracking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.order_delivery_codes (order_id, code)
  values (new.id, lpad((floor(random() * 10000))::int::text, 4, '0'))
  on conflict (order_id) do nothing;
  insert into public.order_events (order_id, status, note, actor_id)
  values (new.id, new.status, 'Commande reçue', new.buyer_id);
  return new;
end;
$$;

drop trigger if exists orders_created_tracking on public.orders;
create trigger orders_created_tracking
after insert on public.orders
for each row execute function public.order_created_tracking();

create or replace function public.order_status_tracking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    insert into public.order_events (order_id, status, note, actor_id)
    values (new.id, new.status, coalesce(nullif(current_setting('sokotn.order_note', true), ''), ''), (select auth.uid()));
  end if;
  return new;
end;
$$;

drop trigger if exists orders_status_tracking on public.orders;
create trigger orders_status_tracking
after update of status on public.orders
for each row execute function public.order_status_tracking();

-- Commandes existantes : un code pour celles en cours, et l'historique connu.
insert into public.order_delivery_codes (order_id, code)
select o.id, lpad((floor(random() * 10000))::int::text, 4, '0')
from public.orders o
where not exists (select 1 from public.order_delivery_codes c where c.order_id = o.id);

insert into public.order_events (order_id, status, note, actor_id, created_at)
select o.id, 'pending', 'Commande reçue', o.buyer_id, o.created_at
from public.orders o
where not exists (select 1 from public.order_events e where e.order_id = o.id);
insert into public.order_events (order_id, status, note, created_at)
select o.id, o.status, '', o.updated_at
from public.orders o
where o.status <> 'pending'
  and not exists (select 1 from public.order_events e where e.order_id = o.id and e.status = o.status);

-- Notifications de suivi plus claires.
create or replace function public.notify_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ref text := '#' || upper(right(new.id::text, 8));
  title text;
  body text;
begin
  if new.status is not distinct from old.status then return new; end if;
  case new.status
    when 'confirmed' then title := 'Commande confirmée'; body := 'La boutique a confirmé votre commande ' || ref || '.';
    when 'preparing' then title := 'Commande en préparation'; body := 'Votre commande ' || ref || ' est en cours de préparation.';
    when 'shipped' then
      title := 'Votre commande est en route';
      body := 'La commande ' || ref || ' est en route.'
        || case when new.courier_name <> '' then ' Livreur : ' || new.courier_name || case when new.courier_phone <> '' then ' (' || new.courier_phone || ')' else '' end || '.' else '' end
        || ' À la réception, donnez au livreur le code affiché dans votre commande.';
    when 'delivered' then title := 'Commande livrée'; body := 'La commande ' || ref || ' est livrée. Merci ! Vous pouvez maintenant laisser un avis sur vos articles.';
    when 'cancelled' then title := 'Commande annulée'; body := 'La commande ' || ref || ' a été annulée.';
    else title := 'Mise à jour de votre commande'; body := 'Le statut de la commande ' || ref || ' a changé.';
  end case;
  insert into public.notifications (user_id, title, body, link, kind)
  values (new.buyer_id, title, body, '#/compte', 'order');
  return new;
end;
$$;

-- Le vendeur fait avancer la commande ; la livraison se confirme avec le code du client.
drop function if exists public.update_seller_order_status(uuid, text);
create or replace function public.update_seller_order_status(
  p_order_id uuid,
  p_status text,
  p_code text default null,
  p_courier_name text default null,
  p_courier_phone text default null,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status text;
  item_count integer;
  seller_item_count integer;
begin
  if (select auth.uid()) is null then raise exception 'Connectez-vous pour continuer.'; end if;
  if p_status not in ('confirmed', 'preparing', 'shipped', 'delivered', 'cancelled') then
    raise exception 'Statut de commande non pris en charge.';
  end if;

  select o.status into current_status from public.orders o where o.id = p_order_id for update;
  if not found then raise exception 'Commande introuvable.'; end if;
  if not public.is_order_seller(p_order_id) then raise exception 'Seule la boutique de cette commande peut la mettre à jour.'; end if;

  select count(*), count(*) filter (where s.owner_id = (select auth.uid()))
  into item_count, seller_item_count
  from public.order_items oi
  left join public.products p on p.id = oi.product_id
  left join public.shops s on s.id = p.shop_id
  where oi.order_id = p_order_id;
  if item_count = 0 or item_count <> seller_item_count then
    raise exception 'Cette commande contient des articles d’autres boutiques : son statut ne peut pas être modifié ici.';
  end if;

  if not (
    (current_status = 'pending' and p_status in ('confirmed', 'cancelled'))
    or (current_status = 'confirmed' and p_status in ('preparing', 'cancelled'))
    or (current_status = 'preparing' and p_status in ('shipped', 'cancelled'))
    or (current_status = 'shipped' and p_status = 'delivered')
  ) then
    raise exception 'Cette étape n’est pas possible pour le moment.';
  end if;

  if p_status = 'delivered' and coalesce(current_setting('sokotn.via_code', true), '') <> '1' then
    raise exception 'Pour confirmer la livraison, saisissez le code de réception que le client vous donne.';
  end if;

  perform set_config('sokotn.order_note', left(btrim(coalesce(p_note, '')), 300), true);
  update public.orders
  set status = p_status,
      courier_name = case when p_courier_name is not null then left(btrim(p_courier_name), 80) else courier_name end,
      courier_phone = case when p_courier_phone is not null then left(btrim(p_courier_phone), 30) else courier_phone end,
      delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
      delivery_confirmed_by = case when p_status = 'delivered' then 'code' else delivery_confirmed_by end,
      payment_status = case when p_status = 'delivered' and payment_method = 'cash' then 'paid' else payment_status end
  where id = p_order_id;
end;
$$;

-- Confirme la livraison avec le code du client. Renvoie false si le code est faux
-- (l'essai raté est compté ; au bout de 5 essais, seul le client peut confirmer).
create or replace function public.confirm_delivery_with_code(p_order_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  code_row public.order_delivery_codes;
begin
  if not public.is_order_seller(p_order_id) then raise exception 'Seule la boutique de cette commande peut confirmer la livraison.'; end if;
  select * into code_row from public.order_delivery_codes where order_id = p_order_id for update;
  if not found then raise exception 'Cette commande n’a pas de code de réception.'; end if;
  if code_row.failed_attempts >= 5 then
    raise exception 'Trop d’essais avec un mauvais code. Le client peut confirmer la réception depuis son compte.';
  end if;
  if btrim(coalesce(p_code, '')) <> code_row.code then
    update public.order_delivery_codes set failed_attempts = failed_attempts + 1 where order_id = p_order_id;
    return false;
  end if;
  perform set_config('sokotn.via_code', '1', true);
  perform public.update_seller_order_status(p_order_id, 'delivered', null, null, null, 'Code de réception vérifié');
  perform set_config('sokotn.via_code', '', true);
  return true;
end;
$$;

-- Livreur (nom et téléphone) modifiable par la boutique avant la livraison.
create or replace function public.seller_set_courier(p_order_id uuid, p_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_order_seller(p_order_id) then raise exception 'Seule la boutique de cette commande peut indiquer le livreur.'; end if;
  update public.orders
  set courier_name = left(btrim(coalesce(p_name, '')), 80), courier_phone = left(btrim(coalesce(p_phone, '')), 30)
  where id = p_order_id and status not in ('delivered', 'cancelled');
  if not found then raise exception 'Cette commande est déjà terminée.'; end if;
end;
$$;

-- Le client confirme lui-même la réception (si le livreur n'a pas saisi le code).
create or replace function public.buyer_confirm_delivery(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('sokotn.order_note', 'Réception confirmée par le client', true);
  update public.orders
  set status = 'delivered', delivered_at = now(), delivery_confirmed_by = 'buyer',
      payment_status = case when payment_method = 'cash' then 'paid' else payment_status end
  where id = p_order_id and buyer_id = (select auth.uid()) and status = 'shipped';
  if not found then raise exception 'Vous pouvez confirmer la réception quand la commande est en route.'; end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------
revoke all on function public.admin_list_certifications(text), public.get_product_reviews(uuid), public.seller_list_reviews(boolean, integer, integer),
  public.reply_to_review(uuid, text), public.get_shop_trust(uuid), public.get_product_ratings(uuid[]),
  public.update_seller_order_status(uuid, text, text, text, text, text), public.confirm_delivery_with_code(uuid, text),
  public.seller_set_courier(uuid, text, text), public.buyer_confirm_delivery(uuid),
  public.order_created_tracking(), public.order_status_tracking()
from public, anon;
grant execute on function public.admin_list_certifications(text), public.seller_list_reviews(boolean, integer, integer),
  public.reply_to_review(uuid, text), public.update_seller_order_status(uuid, text, text, text, text, text),
  public.confirm_delivery_with_code(uuid, text), public.seller_set_courier(uuid, text, text), public.buyer_confirm_delivery(uuid)
to authenticated;
grant execute on function public.get_product_reviews(uuid), public.get_shop_trust(uuid), public.get_product_ratings(uuid[]) to anon, authenticated;
