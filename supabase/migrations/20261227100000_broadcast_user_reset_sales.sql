-- =====================================================================
-- 1. Annonce à une personne précise
-- 2. Remise à zéro des ventes de test (commandes, litiges, retraits, avis)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Annonce à une personne précise
-- ---------------------------------------------------------------------
alter table public.admin_broadcasts add column if not exists target_user uuid references public.profiles(id) on delete set null;
alter table public.admin_broadcasts add column if not exists target_name text not null default '';

-- Recherche d'un destinataire (nom, e-mail, téléphone ou boutique).
create or replace function public.admin_broadcast_find_users(p_search text)
returns table (id uuid, full_name text, email text, phone text, role text, avatar_url text, shop_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_search, ''));
begin
  perform public.admin_require('broadcast.send');
  if char_length(q) < 2 then return; end if;
  return query
  select p.id, p.full_name, u.email::text, p.phone, p.role, p.avatar_url, s.name
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.shops s on s.owner_id = p.id
  where p.blocked_at is null
    and (p.full_name ilike '%' || q || '%' or u.email ilike '%' || q || '%' or p.phone ilike '%' || q || '%' or s.name ilike '%' || q || '%')
  order by (lower(u.email) = lower(q)) desc, p.full_name
  limit 8;
end;
$$;
revoke all on function public.admin_broadcast_find_users(text) from public, anon;
grant execute on function public.admin_broadcast_find_users(text) to authenticated;

create or replace function public.admin_broadcast_user(
  p_user uuid,
  p_title text,
  p_body text,
  p_link text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  person record;
  link text := btrim(coalesce(p_link, ''));
begin
  perform public.admin_require('broadcast.send');
  select p.id, coalesce(nullif(btrim(p.full_name), ''), 'Utilisateur') as name, p.blocked_at
  into person from public.profiles p where p.id = p_user;
  if person.id is null then raise exception 'Destinataire introuvable.'; end if;
  if person.blocked_at is not null then raise exception 'Ce compte est bloqué.'; end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'Le titre est trop court.'; end if;
  if link <> '' and link !~ '^(#/|https://)' then raise exception 'Le lien doit commencer par #/ ou https://'; end if;
  if (select count(*) from public.admin_broadcasts where created_by = auth.uid() and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'Trop d’annonces envoyées d’un coup. Patientez une minute.';
  end if;

  insert into public.admin_broadcasts (audience, title, body, link, created_by, target_user, target_name, recipients, finished_at)
  values ('user', left(btrim(p_title), 120), left(coalesce(p_body, ''), 2000), link, auth.uid(), person.id, person.name, 1, now())
  returning id into new_id;

  insert into public.notifications (user_id, title, body, link, kind)
  values (person.id, left(btrim(p_title), 120), left(coalesce(p_body, ''), 1000), link, 'announcement');

  perform public.admin_log('broadcast.send', 'admin_broadcasts', new_id::text,
    jsonb_build_object('audience', 'user', 'user', person.id, 'title', p_title, 'recipients', 1));
  return jsonb_build_object('id', new_id, 'recipients', 1, 'name', person.name);
end;
$$;
revoke all on function public.admin_broadcast_user(uuid, text, text, text) from public, anon;
grant execute on function public.admin_broadcast_user(uuid, text, text, text) to authenticated;

drop function if exists public.admin_list_broadcasts(integer);
create or replace function public.admin_list_broadcasts(p_limit integer default 50)
returns table (id uuid, audience text, title text, body text, link text, send_email boolean, recipients integer,
  email_status text, emails_sent integer, emails_failed integer, created_at timestamptz, finished_at timestamptz, author_name text,
  target_user uuid, target_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('broadcast.send');
  return query
  select b.id, b.audience, b.title, b.body, b.link, b.send_email, b.recipients, b.email_status, b.emails_sent, b.emails_failed,
         b.created_at, b.finished_at, p.full_name, b.target_user, coalesce(nullif(t.full_name, ''), b.target_name)
  from public.admin_broadcasts b
  left join public.profiles p on p.id = b.created_by
  left join public.profiles t on t.id = b.target_user
  order by b.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;
revoke all on function public.admin_list_broadcasts(integer) from public, anon;
grant execute on function public.admin_list_broadcasts(integer) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Remise à zéro des ventes de test
-- Les comptes, boutiques, produits, stories et messages sont conservés.
-- ---------------------------------------------------------------------
-- Le stock retiré par les commandes de test est rendu aux produits.
update public.products p
set stock = p.stock + x.qty
from (
  select oi.product_id, sum(oi.quantity)::integer as qty
  from public.order_items oi
  where oi.product_id is not null
  group by oi.product_id
) x
where p.id = x.product_id;

-- Supprime aussi, en cascade : articles, avis vérifiés, codes de livraison,
-- historique, litiges et leurs messages, utilisations de codes promo.
delete from public.orders;
delete from public.seller_payout_requests;

-- Notifications et journal d'activité liés aux ventes.
delete from public.notifications
where kind in ('order', 'return', 'payout', 'review')
   or (kind = 'admin' and coalesce(link, '') ~ '(commandes|retours|retraits|avis)');
delete from public.activity_events
where event_type like 'order.%' or event_type like 'return.%' or event_type like 'payout.%' or event_type like 'review.%';
