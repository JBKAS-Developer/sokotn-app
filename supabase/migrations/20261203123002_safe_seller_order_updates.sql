create or replace function public.update_seller_order_status(
  p_order_id uuid,
  p_status text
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
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_status not in ('confirmed', 'preparing', 'shipped', 'delivered', 'cancelled') then
    raise exception 'Unsupported order status';
  end if;

  select o.status
  into current_status
  from public.orders o
  where o.id = p_order_id
  for update;
  if not found then
    raise exception 'Order not found';
  end if;
  if not public.is_order_seller(p_order_id) then
    raise exception 'Only a seller on this order can update it';
  end if;

  select count(*), count(*) filter (where s.owner_id = auth.uid())
  into item_count, seller_item_count
  from public.order_items oi
  left join public.products p on p.id = oi.product_id
  left join public.shops s on s.id = p.shop_id
  where oi.order_id = p_order_id;
  if item_count = 0 or item_count <> seller_item_count then
    raise exception 'Seller status updates are available only when every item belongs to your shop';
  end if;

  if not (
    (current_status = 'pending' and p_status in ('confirmed', 'cancelled'))
    or (current_status = 'confirmed' and p_status in ('preparing', 'cancelled'))
    or (current_status = 'preparing' and p_status in ('shipped', 'cancelled'))
    or (current_status = 'shipped' and p_status = 'delivered')
  ) then
    raise exception 'Invalid order status transition';
  end if;

  update public.orders
  set status = p_status
  where id = p_order_id;
end;
$$;

revoke update (status) on public.orders from authenticated;
revoke all on function public.update_seller_order_status(uuid, text) from public, anon;
grant execute on function public.update_seller_order_status(uuid, text) to authenticated;
