create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);

create index if not exists product_reviews_product_created_idx
  on public.product_reviews (product_id, created_at desc);

create or replace function public.can_review_product(
  order_uuid uuid,
  product_uuid uuid,
  buyer_uuid uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select buyer_uuid = (select auth.uid())
    and exists (
      select 1
      from public.orders o
      join public.order_items oi on oi.order_id = o.id
      where o.id = order_uuid
        and o.buyer_id = buyer_uuid
        and o.status = 'delivered'
        and oi.product_id = product_uuid
    );
$$;

alter table public.product_reviews enable row level security;

create policy "Verified product reviews are public"
  on public.product_reviews for select
  to anon, authenticated
  using (true);

create policy "Buyers review delivered purchases"
  on public.product_reviews for insert
  to authenticated
  with check (
    buyer_id = (select auth.uid())
    and public.can_review_product(order_id, product_id, buyer_id)
  );

revoke all on public.product_reviews from public, anon, authenticated;
grant select (id, product_id, order_id, rating, comment, created_at)
  on public.product_reviews to anon, authenticated;
grant insert (product_id, order_id, buyer_id, rating, comment)
  on public.product_reviews to authenticated;
revoke all on function public.can_review_product(uuid, uuid, uuid) from public, anon;
grant execute on function public.can_review_product(uuid, uuid, uuid) to authenticated;
