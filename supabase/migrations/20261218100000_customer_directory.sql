-- Annuaire des clients pour les vendeurs, conversation ouverte par un vendeur,
-- et nom + photo des auteurs d'avis.

-- 1. Un client peut choisir de ne pas apparaître dans l'annuaire des vendeurs.
alter table public.profiles
  add column if not exists discoverable boolean not null default true;
grant update (discoverable) on public.profiles to authenticated;

create index if not exists profiles_role_idx on public.profiles (role);

-- 2. Liste des clients visibles (vendeur avec une boutique active uniquement).
-- Seuls le nom, la photo et la date d'inscription sont exposés.
create or replace function public.list_customers(p_search text default '', p_limit integer default 30, p_offset integer default 0)
returns table (user_id uuid, full_name text, avatar_url text, member_since timestamptz, conversation_id uuid, order_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  my_shop uuid;
  clean_search text := btrim(coalesce(p_search, ''));
begin
  select s.id into my_shop
  from public.shops s
  where s.owner_id = (select auth.uid()) and s.is_active;
  if my_shop is null then
    raise exception 'Réservé aux vendeurs ayant une boutique active.' using errcode = '42501';
  end if;

  return query
  select p.id, p.full_name, p.avatar_url, p.created_at, c.id,
    (select count(distinct o.id) from public.orders o
       join public.order_items oi on oi.order_id = o.id
       join public.products pr on pr.id = oi.product_id
      where o.buyer_id = p.id and pr.shop_id = my_shop)
  from public.profiles p
  left join public.conversations c on c.customer_id = p.id and c.shop_id = my_shop
  where p.role = 'client'
    and p.id <> (select auth.uid())
    and (p.discoverable or c.id is not null)
    and (clean_search = '' or p.full_name ilike '%' || replace(replace(clean_search, '%', ''), '_', '') || '%')
  order by (c.id is not null) desc, nullif(btrim(p.full_name), '') nulls last, p.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- 3. Le vendeur ouvre (ou retrouve) une discussion avec un client.
create or replace function public.start_customer_conversation(p_customer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_shop uuid;
  conversation uuid;
begin
  select s.id into my_shop
  from public.shops s
  where s.owner_id = (select auth.uid()) and s.is_active;
  if my_shop is null then
    raise exception 'Réservé aux vendeurs ayant une boutique active.' using errcode = '42501';
  end if;

  select c.id into conversation
  from public.conversations c
  where c.customer_id = p_customer_id and c.shop_id = my_shop;
  if conversation is not null then
    return conversation;
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_customer_id and p.role = 'client' and p.discoverable
  ) then
    raise exception 'Ce client ne peut pas être contacté.' using errcode = '42501';
  end if;

  insert into public.conversations (customer_id, shop_id, seller_id)
  values (p_customer_id, my_shop, (select auth.uid()))
  on conflict (customer_id, shop_id) do update set customer_id = excluded.customer_id
  returning id into conversation;
  return conversation;
end;
$$;

-- 4. Avis avec le prénom et la photo de l'auteur.
create or replace function public.get_product_reviews(p_product_id uuid)
returns table (id uuid, order_id uuid, rating integer, comment text, created_at timestamptz, author_name text, author_avatar text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.order_id, r.rating, r.comment, r.created_at,
         nullif(split_part(btrim(p.full_name), ' ', 1), ''),
         nullif(p.avatar_url, '')
  from public.product_reviews r
  left join public.profiles p on p.id = r.buyer_id
  where r.product_id = p_product_id
  order by r.created_at desc
  limit 30;
$$;

revoke execute on function public.list_customers(text, integer, integer) from public, anon;
revoke execute on function public.start_customer_conversation(uuid) from public, anon;
revoke execute on function public.get_product_reviews(uuid) from public;
grant execute on function public.list_customers(text, integer, integer) to authenticated;
grant execute on function public.start_customer_conversation(uuid) to authenticated;
grant execute on function public.get_product_reviews(uuid) to anon, authenticated;

-- 5. Fiche de l'interlocuteur : nom, photo, rôle, ancienneté, commandes dans la boutique.
drop function if exists public.get_conversation_contacts();
create function public.get_conversation_contacts()
returns table (conversation_id uuid, user_id uuid, full_name text, avatar_url text, role text, member_since timestamptz, order_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, p.id, p.full_name, p.avatar_url, p.role, p.created_at,
    (select count(distinct o.id) from public.orders o
       join public.order_items oi on oi.order_id = o.id
       join public.products pr on pr.id = oi.product_id
      where o.buyer_id = c.customer_id and pr.shop_id = c.shop_id)
  from public.conversations c
  join public.profiles p
    on p.id = case when c.customer_id = (select auth.uid()) then c.seller_id else c.customer_id end
  where c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid());
$$;
revoke execute on function public.get_conversation_contacts() from public, anon;
grant execute on function public.get_conversation_contacts() to authenticated;
