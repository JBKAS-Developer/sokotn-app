alter table public.shops
  add column if not exists delivery_zones jsonb not null default '[]'::jsonb;
alter table public.products
  add column if not exists original_price_fc numeric(14,2),
  add column if not exists promotion_ends_at timestamptz,
  add column if not exists view_count bigint not null default 0;
alter table public.stories
  add column if not exists view_count bigint not null default 0;
alter table public.orders
  add column if not exists discount_fc numeric(14,2) not null default 0,
  add column if not exists coupon_id uuid,
  add column if not exists coupon_code text;
alter table public.certification_requests
  add column if not exists document_paths text[] not null default '{}';

create table if not exists public.shop_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, shop_id)
);

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  code text not null check (code = upper(btrim(code)) and char_length(code) between 3 and 32),
  discount_type text not null check (discount_type in ('percent','fixed')),
  discount_value numeric(14,2) not null check (discount_value > 0),
  minimum_subtotal_fc numeric(14,2) not null default 0 check (minimum_subtotal_fc >= 0),
  maximum_discount_fc numeric(14,2),
  max_uses integer check (max_uses is null or max_uses > 0),
  usage_count integer not null default 0 check (usage_count >= 0),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (code),
  check (discount_type <> 'percent' or discount_value <= 100),
  check (maximum_discount_fc is null or maximum_discount_fc > 0),
  check (expires_at is null or expires_at > starts_at)
);

create table if not exists public.coupon_redemptions (
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  discount_fc numeric(14,2) not null check (discount_fc > 0),
  redeemed_at timestamptz not null default now(),
  primary key (coupon_id, buyer_id),
  unique (order_id, coupon_id)
);

alter table public.orders
  add constraint orders_coupon_id_fkey foreign key (coupon_id) references public.coupons(id) on delete set null;

create table if not exists public.order_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 10 and 2000),
  status text not null default 'requested' check (status in ('requested','approved','rejected','resolved')),
  seller_response text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, shop_id)
);

create table if not exists public.seller_payout_requests (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  amount_fc numeric(14,2) not null check (amount_fc > 0),
  operator text not null check (operator in ('airtel','orange','mpesa','africell')),
  phone text not null check (char_length(btrim(phone)) between 8 and 20),
  status text not null default 'requested' check (status in ('requested','processing','paid','rejected')),
  provider_reference text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.saved_mobile_wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 40),
  operator text not null check (operator in ('airtel','orange','mpesa','africell')),
  phone text not null check (char_length(btrim(phone)) between 8 and 20),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, operator, phone)
);

create table if not exists public.product_view_events (
  product_id uuid not null references public.products(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_on date not null default current_date,
  primary key (product_id, viewer_id, viewed_on)
);
create table if not exists public.story_view_events (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_on date not null default current_date,
  primary key (story_id, viewer_id, viewed_on)
);

create index if not exists coupons_shop_active_idx on public.coupons(shop_id, active, expires_at);
create index if not exists order_returns_shop_status_idx on public.order_returns(shop_id, status, created_at desc);
create index if not exists seller_payout_requests_shop_status_idx on public.seller_payout_requests(shop_id, status, created_at desc);
create index if not exists product_view_events_product_date_idx on public.product_view_events(product_id, viewed_on desc);
create index if not exists story_view_events_story_date_idx on public.story_view_events(story_id, viewed_on desc);

alter table public.shop_follows enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.order_returns enable row level security;
alter table public.seller_payout_requests enable row level security;
alter table public.saved_mobile_wallets enable row level security;
alter table public.product_view_events enable row level security;
alter table public.story_view_events enable row level security;

create policy "Customers manage their followed shops" on public.shop_follows for all to authenticated
  using (follower_id = (select auth.uid())) with check (follower_id = (select auth.uid()));
create policy "Sellers read their followers" on public.shop_follows for select to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

create policy "Active coupons are public" on public.coupons for select to anon, authenticated
  using (active and starts_at <= now() and (expires_at is null or expires_at > now()) and (max_uses is null or usage_count < max_uses));
create policy "Sellers manage their shop coupons" on public.coupons for all to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
create policy "Buyers read their coupon uses" on public.coupon_redemptions for select to authenticated
  using (buyer_id = (select auth.uid()));

create policy "Order participants read return requests" on public.order_returns for select to authenticated
  using (buyer_id = (select auth.uid()) or exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
create policy "Sellers handle return requests" on public.order_returns for update to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

create policy "Sellers read payout requests" on public.seller_payout_requests for select to authenticated
  using (seller_id = (select auth.uid()));
create policy "Users manage saved mobile wallets" on public.saved_mobile_wallets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Product owners read aggregated view events" on public.product_view_events for select to authenticated
  using (exists (select 1 from public.products p join public.shops s on s.id = p.shop_id where p.id = product_id and s.owner_id = (select auth.uid())));
create policy "Story owners read aggregated view events" on public.story_view_events for select to authenticated
  using (exists (select 1 from public.stories st join public.shops s on s.id = st.shop_id where st.id = story_id and s.owner_id = (select auth.uid())));

revoke all on public.shop_follows, public.coupons, public.coupon_redemptions, public.order_returns,
  public.seller_payout_requests, public.saved_mobile_wallets, public.product_view_events, public.story_view_events from anon, authenticated;
grant select, insert, delete on public.shop_follows to authenticated;
grant select on public.shop_follows to authenticated;
grant select on public.coupons to anon, authenticated;
grant insert, update, delete on public.coupons to authenticated;
grant select on public.coupon_redemptions to authenticated;
grant select on public.order_returns to authenticated;
grant select on public.seller_payout_requests to authenticated;
grant select, insert, update, delete on public.saved_mobile_wallets to authenticated;
grant select on public.product_view_events, public.story_view_events to authenticated;
grant select, insert, update on public.products to authenticated;
grant select, insert, update on public.stories to authenticated;

create or replace function public.record_product_view(p_product_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.product_view_events(product_id, viewer_id)
  select p.id, auth.uid() from public.products p join public.shops s on s.id = p.shop_id
  where p.id = p_product_id and p.status = 'active' and s.owner_id <> auth.uid()
  on conflict do nothing;
  if found then update public.products set view_count = view_count + 1 where id = p_product_id; end if;
end;
$$;
create or replace function public.record_story_view(p_story_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.story_view_events(story_id, viewer_id)
  select st.id, auth.uid() from public.stories st join public.shops s on s.id = st.shop_id
  where st.id = p_story_id and st.expires_at > now() and s.owner_id <> auth.uid()
  on conflict do nothing;
  if found then update public.stories set view_count = view_count + 1 where id = p_story_id; end if;
end;
$$;
revoke all on function public.record_product_view(uuid), public.record_story_view(uuid) from public, anon;
grant execute on function public.record_product_view(uuid), public.record_story_view(uuid) to authenticated;

create or replace function public.request_order_return(p_order_id uuid, p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  inserted_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(btrim(coalesce(p_reason,''))) not between 10 and 2000 then raise exception 'Expliquez votre demande en 10 à 2 000 caractères'; end if;
  if not exists (select 1 from public.orders o where o.id = p_order_id and o.buyer_id = auth.uid() and o.status = 'delivered') then
    raise exception 'Une demande de retour est possible après livraison uniquement';
  end if;
  if exists (select 1 from public.order_returns r where r.order_id = p_order_id and r.buyer_id = auth.uid()) then
    raise exception 'Une demande de retour existe déjà pour cette commande';
  end if;
  insert into public.order_returns(order_id,buyer_id,shop_id,reason)
  select p_order_id, auth.uid(), s.id, btrim(p_reason)
  from public.order_items oi join public.products p on p.id = oi.product_id join public.shops s on s.id = p.shop_id
  where oi.order_id = p_order_id
  on conflict (order_id,shop_id) do nothing;
  get diagnostics inserted_count = row_count;
  if inserted_count > 0 then
    insert into public.notifications(user_id,title,body)
    select distinct s.owner_id, 'Demande de retour', 'Un client a envoyé une demande de retour pour une commande livrée.'
    from public.order_items oi join public.products p on p.id = oi.product_id join public.shops s on s.id = p.shop_id
    where oi.order_id = p_order_id and s.owner_id <> auth.uid();
  end if;
  return inserted_count;
end;
$$;
revoke all on function public.request_order_return(uuid,text) from public, anon;
grant execute on function public.request_order_return(uuid,text) to authenticated;

create or replace function public.request_seller_payout(p_amount_fc numeric, p_operator text, p_phone text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  seller_shop uuid;
  available_balance numeric(14,2);
  request_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select id into seller_shop from public.shops where owner_id = auth.uid();
  if seller_shop is null then raise exception 'Boutique introuvable'; end if;
  if p_amount_fc is null or p_amount_fc <= 0 or btrim(coalesce(p_phone,'')) = '' or p_operator not in ('airtel','orange','mpesa','africell') then raise exception 'Informations de retrait invalides'; end if;
  select coalesce((select sum(oi.unit_price_fc * oi.quantity)
    from public.order_items oi join public.orders o on o.id = oi.order_id join public.products p on p.id = oi.product_id
    where p.shop_id = seller_shop and o.payment_status = 'paid'),0)
    - coalesce((select sum(amount_fc) from public.seller_payout_requests where shop_id = seller_shop and status in ('requested','processing','paid')),0)
  into available_balance;
  if p_amount_fc > greatest(available_balance,0) then raise exception 'Le montant dépasse votre solde disponible'; end if;
  insert into public.seller_payout_requests(seller_id,shop_id,amount_fc,operator,phone)
  values(auth.uid(),seller_shop,p_amount_fc,p_operator,btrim(p_phone)) returning id into request_id;
  return request_id;
end;
$$;
revoke all on function public.request_seller_payout(numeric,text,text) from public, anon;
grant execute on function public.request_seller_payout(numeric,text,text) to authenticated;

create or replace function public.save_delivery_address(
  p_id uuid, p_recipient_name text, p_phone text, p_neighborhood text,
  p_street_address text, p_landmark text, p_is_default boolean
)
returns public.addresses language plpgsql security definer set search_path = '' as $$
declare saved public.addresses%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if nullif(btrim(p_recipient_name),'') is null or nullif(btrim(p_phone),'') is null
    or nullif(btrim(p_neighborhood),'') is null or nullif(btrim(p_street_address),'') is null then
    raise exception 'Renseignez le nom, le téléphone, le quartier et l’adresse';
  end if;
  if coalesce(p_is_default,false) then update public.addresses set is_default=false where user_id=auth.uid(); end if;
  if p_id is null then
    insert into public.addresses(user_id,recipient_name,phone,neighborhood,street_address,landmark,is_default)
    values(auth.uid(),btrim(p_recipient_name),btrim(p_phone),btrim(p_neighborhood),btrim(p_street_address),coalesce(btrim(p_landmark),''),coalesce(p_is_default,false))
    returning * into saved;
  else
    update public.addresses set recipient_name=btrim(p_recipient_name),phone=btrim(p_phone),neighborhood=btrim(p_neighborhood),
      street_address=btrim(p_street_address),landmark=coalesce(btrim(p_landmark),''),is_default=coalesce(p_is_default,false)
    where id=p_id and user_id=auth.uid() returning * into saved;
    if saved.id is null then raise exception 'Adresse introuvable'; end if;
  end if;
  return saved;
end;
$$;
create or replace function public.delete_delivery_address(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  delete from public.addresses where id=p_id and user_id=auth.uid();
  if not found then raise exception 'Adresse introuvable'; end if;
end;
$$;
revoke all on function public.save_delivery_address(uuid,text,text,text,text,text,boolean), public.delete_delivery_address(uuid) from public, anon;
grant execute on function public.save_delivery_address(uuid,text,text,text,text,text,boolean), public.delete_delivery_address(uuid) to authenticated;

create or replace function public.respond_to_order_return(p_return_id uuid, p_status text, p_response text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare return_row public.order_returns%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_status not in ('approved','rejected','resolved') then raise exception 'Statut de retour invalide'; end if;
  select r.* into return_row from public.order_returns r join public.shops s on s.id=r.shop_id
  where r.id=p_return_id and s.owner_id=auth.uid() for update;
  if return_row.id is null then raise exception 'Demande de retour introuvable'; end if;
  if return_row.status not in ('requested','approved') or (return_row.status='requested' and p_status='resolved') then
    raise exception 'Cette demande ne peut pas passer à ce statut';
  end if;
  update public.order_returns set status=p_status, seller_response=left(btrim(coalesce(p_response,'')),2000), updated_at=now() where id=p_return_id;
  insert into public.notifications(user_id,title,body) values(return_row.buyer_id,'Mise à jour de votre demande de retour',
    case p_status when 'approved' then 'La boutique a accepté votre demande. Contactez-la pour organiser le retour.' when 'rejected' then 'La boutique a répondu à votre demande. Consultez les détails dans votre compte.' else 'La boutique a clôturé votre demande de retour.' end);
end;
$$;
revoke all on function public.respond_to_order_return(uuid,text,text) from public, anon;
grant execute on function public.respond_to_order_return(uuid,text,text) to authenticated;

create or replace function public.create_order_with_coupon(
  p_items jsonb, p_recipient_name text, p_recipient_phone text, p_neighborhood text,
  p_street_address text, p_landmark text, p_payment_method text, p_operator text default null,
  p_coupon_code text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  order_uuid uuid;
  coupon_row public.coupons%rowtype;
  eligible_subtotal numeric(14,2);
  discount_amount numeric(14,2) := 0;
  shipping_amount numeric(14,2);
  shop_row record;
  zone_fee numeric(14,2);
begin
  order_uuid := public.create_order(p_items,p_recipient_name,p_recipient_phone,p_neighborhood,p_street_address,p_landmark,p_payment_method,p_operator);

  if exists (
    select 1 from public.order_items oi join public.products p on p.id = oi.product_id join public.shops s on s.id = p.shop_id
    where oi.order_id = order_uuid and jsonb_array_length(s.delivery_zones) > 0
      and not exists (select 1 from jsonb_array_elements(s.delivery_zones) z where lower(btrim(z->>'name')) = lower(btrim(p_neighborhood)))
  ) then raise exception 'Votre quartier n’est pas desservi par une boutique du panier'; end if;

  select coalesce(sum(case
    when jsonb_array_length(s.delivery_zones) = 0 then case when exists (
      select 1 from public.order_items oi join public.products p on p.id = oi.product_id
      where oi.order_id = order_uuid and p.shop_id = s.id and not p.delivery_same_day
    ) then 3500 else 2000 end
    else coalesce((select (z->>'fee_fc')::numeric from jsonb_array_elements(s.delivery_zones) z
      where lower(btrim(z->>'name')) = lower(btrim(p_neighborhood)) limit 1), -1)
  end),0)
  into shipping_amount
  from public.shops s
  where exists (select 1 from public.order_items oi join public.products p on p.id = oi.product_id where oi.order_id = order_uuid and p.shop_id = s.id);
  if shipping_amount < 0 then raise exception 'Votre quartier n’est pas desservi par une boutique du panier'; end if;
  update public.orders set shipping_fee_fc = shipping_amount, total_fc = subtotal_fc + shipping_amount where id = order_uuid;

  if nullif(upper(btrim(p_coupon_code)),'') is not null then
    select * into coupon_row from public.coupons c
    where c.code = upper(btrim(p_coupon_code)) and c.active and c.starts_at <= now()
      and exists (select 1 from public.order_items oi join public.products p on p.id = oi.product_id where oi.order_id = order_uuid and p.shop_id = c.shop_id)
      and (c.expires_at is null or c.expires_at > now()) and (c.max_uses is null or c.usage_count < c.max_uses)
    for update;
    if not found then raise exception 'Ce code est invalide, expiré ou déjà utilisé'; end if;
    select coalesce(sum(oi.unit_price_fc * oi.quantity),0) into eligible_subtotal
    from public.order_items oi join public.products p on p.id = oi.product_id
    where oi.order_id = order_uuid and p.shop_id = coupon_row.shop_id;
    if eligible_subtotal < coupon_row.minimum_subtotal_fc then raise exception 'Le minimum d’achat requis pour ce code n’est pas atteint'; end if;
    if eligible_subtotal = 0 then raise exception 'Ce code ne s’applique à aucun article de cette commande'; end if;
    discount_amount := case when coupon_row.discount_type = 'percent'
      then round(eligible_subtotal * coupon_row.discount_value / 100, 2)
      else least(eligible_subtotal, coupon_row.discount_value) end;
    if coupon_row.maximum_discount_fc is not null then discount_amount := least(discount_amount,coupon_row.maximum_discount_fc); end if;
    update public.orders set coupon_id = coupon_row.id, coupon_code = coupon_row.code,
      discount_fc = discount_amount, total_fc = greatest(0,total_fc - discount_amount) where id = order_uuid;
    update public.coupons set usage_count = usage_count + 1 where id = coupon_row.id;
    insert into public.coupon_redemptions(coupon_id,buyer_id,order_id,discount_fc)
    values(coupon_row.id,auth.uid(),order_uuid,discount_amount);
  end if;
  return order_uuid;
end;
$$;
revoke all on function public.create_order_with_coupon(jsonb,text,text,text,text,text,text,text,text) from public, anon;
grant execute on function public.create_order_with_coupon(jsonb,text,text,text,text,text,text,text,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('seller-kyc-documents','seller-kyc-documents',false,10485760,array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set public=false, file_size_limit=10485760, allowed_mime_types=array['image/jpeg','image/png','application/pdf'];
create policy "Sellers upload their private verification files" on storage.objects for insert to authenticated
  with check (bucket_id='seller-kyc-documents' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Sellers read their private verification files" on storage.objects for select to authenticated
  using (bucket_id='seller-kyc-documents' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Sellers replace their private verification files" on storage.objects for update to authenticated
  using (bucket_id='seller-kyc-documents' and (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id='seller-kyc-documents' and (storage.foldername(name))[1]=auth.uid()::text);
