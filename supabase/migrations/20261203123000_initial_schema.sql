create extension if not exists pgcrypto;

create table if not exists public.categories (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

insert into public.categories (id, name) values
  ('food', 'Alimentation du jour'),
  ('clothes', 'Vêtements'),
  ('phones', 'Téléphones'),
  ('computers', 'Ordinateurs'),
  ('accessories', 'Accessoires téléphones/ordinateurs'),
  ('hardware', 'Outils de quincaillerie'),
  ('automobile', 'Automobile'),
  ('beauty', 'Beauté'),
  ('health', 'Santé'),
  ('home', 'Maison et électroménager'),
  ('construction', 'Construction'),
  ('services', 'Services'),
  ('delivery', 'Livraison'),
  ('taxi', 'Taxi')
on conflict (id) do update set name = excluded.name;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'client' check (role in ('client', 'vendeur')),
  full_name text not null default '',
  phone text not null default '',
  home_address text not null default '',
  avatar_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null,
  phone text not null default '',
  location text not null default '',
  address text not null default '',
  category_id text references public.categories (id) on delete set null,
  description text not null default '',
  services text not null default '',
  business_id text not null default '',
  certified boolean not null default false,
  certification_status text not null default 'none' check (certification_status in ('none', 'review', 'certified', 'rejected')),
  ai_enabled boolean not null default false,
  ai_instructions text not null default '',
  ai_privacy_policy text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  category_id text not null references public.categories (id),
  name text not null,
  description text not null default '',
  price_fc numeric(14, 2) not null check (price_fc > 0),
  stock integer not null default 1 check (stock >= 0),
  image_urls text[] not null default '{}',
  specs jsonb not null default '[]'::jsonb,
  delivery_same_day boolean not null default true,
  min_delivery_days integer not null default 1 check (min_delivery_days >= 1),
  max_delivery_days integer not null default 1 check (max_delivery_days >= min_delivery_days),
  status text not null default 'active' check (status in ('draft', 'active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  recipient_name text not null,
  phone text not null,
  neighborhood text not null,
  street_address text not null,
  landmark text not null default '',
  latitude double precision,
  longitude double precision,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.cart_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled')),
  payment_method text not null check (payment_method in ('cash', 'mobile_money')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
  operator text,
  recipient_name text not null,
  recipient_phone text not null,
  neighborhood text not null,
  street_address text not null,
  landmark text not null default '',
  subtotal_fc numeric(14, 2) not null check (subtotal_fc >= 0),
  shipping_fee_fc numeric(14, 2) not null default 0 check (shipping_fee_fc >= 0),
  total_fc numeric(14, 2) not null check (total_fc >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  unit_price_fc numeric(14, 2) not null check (unit_price_fc >= 0),
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  image_url text not null,
  text text not null default '',
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (customer_id, shop_id),
  check (customer_id <> seller_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(body) between 1 and 5000),
  is_automated boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.certification_requests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  business_id text not null,
  status text not null default 'review' check (status in ('review', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists products_shop_id_idx on public.products (shop_id);
create index if not exists products_category_status_idx on public.products (category_id, status);
create index if not exists orders_buyer_created_idx on public.orders (buyer_id, created_at desc);
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists stories_active_idx on public.stories (expires_at desc);
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger shops_set_updated_at before update on public.shops
for each row execute function public.set_updated_at();
create trigger products_set_updated_at before update on public.products
for each row execute function public.set_updated_at();
create trigger orders_set_updated_at before update on public.orders
for each row execute function public.set_updated_at();

create or replace function public.create_order(
  p_items jsonb,
  p_recipient_name text,
  p_recipient_phone text,
  p_neighborhood text,
  p_street_address text,
  p_landmark text,
  p_payment_method text,
  p_operator text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
  product_row record;
  lines jsonb := '[]'::jsonb;
  subtotal numeric(14, 2) := 0;
  shipping_total numeric(14, 2) := 0;
  order_uuid uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Items must be supplied as a JSON array';
  end if;
  if jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'The order must contain between 1 and 50 items';
  end if;
  if nullif(trim(p_recipient_name), '') is null
    or nullif(trim(p_recipient_phone), '') is null
    or nullif(trim(p_neighborhood), '') is null
    or nullif(trim(p_street_address), '') is null then
    raise exception 'Delivery details are required';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash', 'mobile_money') then
    raise exception 'Unsupported payment method';
  end if;
  if p_payment_method = 'mobile_money'
    and (p_operator is null or p_operator not in ('airtel', 'orange', 'mpesa', 'africell')) then
    raise exception 'Unsupported Mobile Money operator';
  end if;

  for item in
    select product_id::uuid as product_id, sum(quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as requested(product_id text, quantity integer)
    group by product_id::uuid
  loop
    if item.quantity is null or item.quantity < 1 then
      raise exception 'Each quantity must be greater than zero';
    end if;
    select p.id, p.shop_id, p.name, p.price_fc, p.stock, p.delivery_same_day
    into product_row
    from public.products p
    where p.id = item.product_id and p.status = 'active'
    for update;
    if not found then
      raise exception 'A product is no longer available';
    end if;
    if product_row.stock < item.quantity then
      raise exception 'Insufficient stock for product %', product_row.name;
    end if;

    subtotal := subtotal + product_row.price_fc * item.quantity;
    lines := lines || jsonb_build_array(jsonb_build_object(
      'product_id', product_row.id,
      'shop_id', product_row.shop_id,
      'product_name', product_row.name,
      'unit_price_fc', product_row.price_fc,
      'quantity', item.quantity,
      'same_day', product_row.delivery_same_day
    ));
  end loop;

  select coalesce(sum(case when shop.has_standard_delivery then 3500 else 2000 end), 0)
  into shipping_total
  from (
    select shop_id, bool_or(not same_day) as has_standard_delivery
    from jsonb_to_recordset(lines) as line(shop_id uuid, same_day boolean)
    group by shop_id
  ) as shop;

  insert into public.orders (
    buyer_id, payment_method, payment_status, operator, recipient_name,
    recipient_phone, neighborhood, street_address, landmark,
    subtotal_fc, shipping_fee_fc, total_fc
  )
  values (
    auth.uid(), p_payment_method,
    case when p_payment_method = 'cash' then 'unpaid' else 'pending' end,
    p_operator, trim(p_recipient_name), trim(p_recipient_phone),
    trim(p_neighborhood), trim(p_street_address), coalesce(trim(p_landmark), ''),
    subtotal, shipping_total, subtotal + shipping_total
  )
  returning id into order_uuid;

  for item in
    select product_id, product_name, unit_price_fc, quantity
    from jsonb_to_recordset(lines) as line(
      product_id uuid, product_name text, unit_price_fc numeric, quantity integer
    )
  loop
    update public.products
    set stock = stock - item.quantity
    where id = item.product_id;
    insert into public.order_items (order_id, product_id, product_name, unit_price_fc, quantity)
    values (order_uuid, item.product_id, item.product_name, item.unit_price_fc, item.quantity);
  end loop;

  insert into public.addresses (
    user_id, recipient_name, phone, neighborhood, street_address, landmark, is_default
  )
  values (
    auth.uid(), trim(p_recipient_name), trim(p_recipient_phone),
    trim(p_neighborhood), trim(p_street_address), coalesce(trim(p_landmark), ''),
    not exists (select 1 from public.addresses a where a.user_id = auth.uid())
  );
  insert into public.notifications (user_id, title, body)
  values (auth.uid(), 'Commande enregistrée', 'Votre commande est enregistrée et va être traitée.');
  insert into public.notifications (user_id, title, body)
  select distinct s.owner_id, 'Nouvelle commande', 'Une nouvelle commande contient un article de votre boutique.'
  from public.order_items oi
  join public.products p on p.id = oi.product_id
  join public.shops s on s.id = p.shop_id
  where oi.order_id = order_uuid;
  delete from public.cart_items where user_id = auth.uid();

  return order_uuid;
end;
$$;

create or replace function public.is_order_seller(order_uuid uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    join public.shops s on s.id = p.shop_id
    where oi.order_id = order_uuid and s.owner_id = (select auth.uid())
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  account_role text := case when metadata ->> 'role' = 'vendeur' then 'vendeur' else 'client' end;
begin
  insert into public.profiles (id, role, full_name, phone, home_address)
  values (
    new.id,
    account_role,
    coalesce(metadata ->> 'full_name', ''),
    coalesce(metadata ->> 'phone', ''),
    coalesce(metadata ->> 'home_address', '')
  );

  if account_role = 'vendeur' then
    insert into public.shops (
      owner_id, name, phone, location, address, category_id,
      description, services, business_id
    )
    values (
      new.id,
      coalesce(metadata ->> 'shop_name', 'Ma boutique'),
      coalesce(metadata ->> 'shop_phone', ''),
      coalesce(metadata ->> 'shop_location', ''),
      coalesce(metadata ->> 'shop_address', ''),
      nullif(metadata ->> 'shop_category', ''),
      coalesce(metadata ->> 'shop_description', ''),
      coalesce(metadata ->> 'shop_services', ''),
      coalesce(metadata ->> 'shop_business_id', '')
    );
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.handle_certification_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shops
  set business_id = new.business_id, certification_status = 'review'
  where id = new.shop_id;
  return new;
end;
$$;

create trigger certification_request_submitted
after insert on public.certification_requests
for each row execute function public.handle_certification_request();

create or replace function public.notify_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    insert into public.notifications (user_id, title, body)
    values (
      new.buyer_id,
      'Mise à jour de votre commande',
      'Le statut de votre commande est maintenant : ' || new.status || '.'
    );
  end if;
  return new;
end;
$$;

create trigger order_status_changed
after update of status on public.orders
for each row execute function public.notify_order_status_change();

alter table public.categories enable row level security;
alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.products enable row level security;
alter table public.addresses enable row level security;
alter table public.favorites enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.stories enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.certification_requests enable row level security;
alter table public.notifications enable row level security;

create policy "Categories are readable by everyone"
on public.categories for select to anon, authenticated using (true);

create policy "Profiles are private to their owner"
on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Users create their own profile"
on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "Users update their own profile"
on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Active shops are public"
on public.shops for select to anon, authenticated using (is_active or owner_id = (select auth.uid()));
create policy "Sellers create their own shop"
on public.shops for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Sellers update their own shop"
on public.shops for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "Active products are public"
on public.products for select to anon, authenticated
using (
  status = 'active'
  or exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid()))
);
create policy "Sellers create products in their shop"
on public.products for insert to authenticated
with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
create policy "Sellers update products in their shop"
on public.products for update to authenticated
using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
create policy "Sellers delete products in their shop"
on public.products for delete to authenticated
using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

create policy "Users manage their addresses"
on public.addresses for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users manage their favorites"
on public.favorites for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users manage their cart"
on public.cart_items for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Order participants can read orders"
on public.orders for select to authenticated
using (
  buyer_id = (select auth.uid())
  or public.is_order_seller(id)
);
create policy "Customers create their own orders"
on public.orders for insert to authenticated
with check (buyer_id = (select auth.uid()));
create policy "Sellers update order status"
on public.orders for update to authenticated
using (
  public.is_order_seller(id)
)
with check (
  public.is_order_seller(id)
);
create policy "Order participants read order items"
on public.order_items for select to authenticated
using (
  exists (select 1 from public.orders o where o.id = order_id and o.buyer_id = (select auth.uid()))
  or exists (
    select 1 from public.products p
    join public.shops s on s.id = p.shop_id
    where p.id = product_id and s.owner_id = (select auth.uid())
  )
);

create policy "Unexpired stories are public"
on public.stories for select to anon, authenticated using (expires_at > now());
create policy "Sellers manage stories in their shop"
on public.stories for all to authenticated
using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

create policy "Conversation participants can read conversations"
on public.conversations for select to authenticated
using (customer_id = (select auth.uid()) or seller_id = (select auth.uid()));
create policy "Customers open conversations with a shop"
on public.conversations for insert to authenticated
with check (
  customer_id = (select auth.uid())
  and exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = seller_id and s.is_active)
);
create policy "Conversation participants can read messages"
on public.messages for select to authenticated
using (exists (
  select 1 from public.conversations c
  where c.id = conversation_id and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
));
create policy "Participants send their own messages"
on public.messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  )
);
create policy "Participants mark messages as read"
on public.messages for update to authenticated
using (exists (
  select 1 from public.conversations c
  where c.id = conversation_id and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
))
with check (exists (
  select 1 from public.conversations c
  where c.id = conversation_id and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
));

create policy "Sellers read their certification requests"
on public.certification_requests for select to authenticated
using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
create policy "Sellers submit certification requests"
on public.certification_requests for insert to authenticated
with check (
  status = 'review'
  and exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid()))
);
create policy "Users read their notifications"
on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Users update their notifications"
on public.notifications for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant usage on schema public to anon, authenticated;
revoke all on table public.categories, public.profiles, public.shops, public.products,
  public.addresses, public.favorites, public.cart_items, public.orders, public.order_items, public.stories,
  public.conversations, public.messages, public.certification_requests, public.notifications
from anon, authenticated;
grant select on public.categories, public.shops, public.products, public.stories to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, home_address, avatar_url) on public.profiles to authenticated;
grant update (
  name, phone, location, address, category_id, description, services,
  business_id, ai_enabled, ai_instructions, ai_privacy_policy, is_active
) on public.shops to authenticated;
grant select, insert, update, delete on public.products, public.addresses,
  public.favorites, public.cart_items, public.stories, public.conversations, public.certification_requests
to authenticated;
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant select, update (read_at) on public.notifications to authenticated;
grant select on public.orders, public.order_items to authenticated;
grant update (status) on public.orders to authenticated;
revoke insert, update, delete on public.profiles, public.orders, public.order_items from authenticated;
revoke execute on function public.create_order(jsonb, text, text, text, text, text, text, text) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_certification_request() from public, anon, authenticated;
revoke execute on function public.notify_order_status_change() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
grant execute on function public.create_order(jsonb, text, text, text, text, text, text, text) to authenticated;
revoke execute on function public.is_order_seller(uuid) from public, anon;
grant execute on function public.is_order_seller(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('story-images', 'story-images', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Product and story images are public"
on storage.objects for select to anon, authenticated
using (bucket_id in ('product-images', 'story-images'));
create policy "Users upload images into their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('product-images', 'story-images')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "Users update images in their own folder"
on storage.objects for update to authenticated
using ((storage.foldername(name))[1] = (select auth.uid())::text)
with check ((storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users delete images in their own folder"
on storage.objects for delete to authenticated
using ((storage.foldername(name))[1] = (select auth.uid())::text);
