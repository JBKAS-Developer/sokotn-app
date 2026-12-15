-- Console admin v3 : seul un super administrateur peut bloquer un compte,
-- avec un motif obligatoire. Personne ne peut bloquer son propre compte
-- ni celui d'un super administrateur.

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
    'isSuperAdmin', public.is_super_admin(p.id),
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

create or replace function public.admin_set_user_blocked(p_user uuid, p_blocked boolean, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('users.view');
  if not public.is_super_admin() then
    raise exception 'Seul le super administrateur peut bloquer ou débloquer un compte.' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then raise exception 'Vous ne pouvez pas bloquer votre propre compte.'; end if;
  if p_blocked and public.is_super_admin(p_user) then
    raise exception 'Un super administrateur ne peut pas être bloqué.' using errcode = '42501';
  end if;
  if p_blocked and length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Précisez le motif du blocage (5 caractères au moins).';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'Compte introuvable.'; end if;
  update public.profiles
  set blocked_at = case when p_blocked then now() else null end,
      blocked_reason = case when p_blocked then left(btrim(p_reason), 300) else '' end
  where id = p_user;
  update auth.users set banned_until = case when p_blocked then 'infinity'::timestamptz else null end where id = p_user;
  if p_blocked then
    update public.shops set is_active = false where owner_id = p_user;
  end if;
  perform public.admin_log(case when p_blocked then 'user.block' else 'user.unblock' end, 'profiles', p_user::text, jsonb_build_object('reason', p_reason));
end;
$$;

-- users.manage n'accorde plus le blocage : on le retire des rôles autres que super administrateur.
update public.admin_roles set permissions = array_remove(permissions, 'users.manage') where id <> 'super_admin';
