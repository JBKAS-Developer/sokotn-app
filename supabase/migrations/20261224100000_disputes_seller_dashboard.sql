-- =====================================================================
-- SokoTN · Litiges et retours, tableau de bord vendeur
--   1. Litiges : motif, souhait du client, photos, discussion à trois
--      (client, boutique, SokoTN), escalade vers SokoTN, décision finale.
--   2. Argent bloqué pendant un litige et remboursements décidés
--      déduits du solde que le vendeur peut retirer.
--   3. Tableau de bord vendeur : ventes, vues, conversion, produits phares,
--      commandes en retard, litiges, note et solde.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Litiges : nouvelles colonnes
-- ---------------------------------------------------------------------
alter table public.order_returns
  add column if not exists category text not null default 'other',
  add column if not exists desired_outcome text not null default 'refund',
  add column if not exists photo_urls text[] not null default '{}',
  add column if not exists resolution text not null default '',
  add column if not exists refund_amount_fc numeric(14, 2) not null default 0,
  add column if not exists seller_responded_at timestamptz,
  add column if not exists escalated_at timestamptz,
  add column if not exists escalation_reason text not null default '',
  add column if not exists resolved_at timestamptz,
  add column if not exists resolved_by text not null default '';

alter table public.order_returns drop constraint if exists order_returns_status_check;
alter table public.order_returns add constraint order_returns_status_check
  check (status in ('requested', 'approved', 'rejected', 'escalated', 'resolved', 'cancelled'));
alter table public.order_returns drop constraint if exists order_returns_category_check;
alter table public.order_returns add constraint order_returns_category_check
  check (category in ('not_received', 'damaged', 'wrong_item', 'not_as_described', 'missing_item', 'fake', 'other'));
alter table public.order_returns drop constraint if exists order_returns_outcome_check;
alter table public.order_returns add constraint order_returns_outcome_check
  check (desired_outcome in ('refund', 'exchange', 'repair', 'partial_refund'));
alter table public.order_returns drop constraint if exists order_returns_resolution_check;
alter table public.order_returns add constraint order_returns_resolution_check
  check (resolution in ('', 'refund', 'partial_refund', 'exchange', 'repair', 'no_action', 'withdrawn'));
alter table public.order_returns drop constraint if exists order_returns_photos_check;
alter table public.order_returns add constraint order_returns_photos_check
  check (coalesce(array_length(photo_urls, 1), 0) <= 4);
alter table public.order_returns drop constraint if exists order_returns_refund_check;
alter table public.order_returns add constraint order_returns_refund_check check (refund_amount_fc >= 0);
alter table public.order_returns drop constraint if exists order_returns_resolved_by_check;
alter table public.order_returns add constraint order_returns_resolved_by_check
  check (resolved_by in ('', 'buyer', 'seller', 'admin'));

-- Les anciennes demandes déjà traitées gardent une trace cohérente.
update public.order_returns set seller_responded_at = updated_at
where seller_responded_at is null and status in ('approved', 'rejected', 'resolved');
update public.order_returns set resolved_at = updated_at, resolved_by = 'seller'
where resolved_at is null and status = 'resolved';

create index if not exists order_returns_status_idx on public.order_returns(status, created_at desc);

-- Montant concerné par un litige : la part de la boutique dans la commande.
create or replace function public.return_shop_amount(p_order uuid, p_shop uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(oi.unit_price_fc * oi.quantity), 0)
  from public.order_items oi join public.products p on p.id = oi.product_id
  where oi.order_id = p_order and p.shop_id = p_shop;
$$;
revoke execute on function public.return_shop_amount(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Discussion du litige
-- ---------------------------------------------------------------------
create table if not exists public.order_return_messages (
  id bigint generated always as identity primary key,
  return_id uuid not null references public.order_returns(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_role text not null check (author_role in ('buyer', 'seller', 'admin', 'system')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  photo_urls text[] not null default '{}' check (coalesce(array_length(photo_urls, 1), 0) <= 4),
  created_at timestamptz not null default now()
);
create index if not exists order_return_messages_return_idx on public.order_return_messages(return_id, id);
alter table public.order_return_messages enable row level security;
revoke all on public.order_return_messages from anon, authenticated;

-- Photos de preuve : chacun dépose dans son propre dossier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dispute-photos', 'dispute-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Dispute photos are readable" on storage.objects;
create policy "Dispute photos are readable" on storage.objects for select to authenticated
  using (bucket_id = 'dispute-photos');
drop policy if exists "Users upload dispute photos" on storage.objects;
create policy "Users upload dispute photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'dispute-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Une photo n'est acceptée que si elle vient du dossier de son auteur.
create or replace function public.dispute_photos_valid(p_photos text[], p_user uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_length(p_photos, 1), 0) <= 4
    and not exists (
      select 1 from unnest(coalesce(p_photos, '{}'::text[])) u
      where position('/storage/v1/object/public/dispute-photos/' || p_user::text || '/' in u) = 0
    );
$$;

-- Rôle de l'utilisateur courant dans un litige (null : aucun accès).
create or replace function public.dispute_role(p_return uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when r.buyer_id = (select auth.uid()) then 'buyer'
    when s.owner_id = (select auth.uid()) then 'seller'
    when public.has_admin_permission('returns.manage') then 'admin'
    else null
  end
  from public.order_returns r join public.shops s on s.id = r.shop_id
  where r.id = p_return;
$$;
revoke execute on function public.dispute_role(uuid) from public, anon;
grant execute on function public.dispute_role(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Ouvrir un litige (client)
-- ---------------------------------------------------------------------
create or replace function public.open_order_dispute(
  p_order_id uuid,
  p_shop_id uuid,
  p_category text,
  p_outcome text,
  p_reason text,
  p_photos text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  ord public.orders%rowtype;
  target_shop uuid;
  shop_count integer;
  new_id uuid;
  owner uuid;
begin
  if auth.uid() is null then raise exception 'Connectez-vous pour signaler un problème.'; end if;
  select * into ord from public.orders where id = p_order_id and buyer_id = auth.uid();
  if ord.id is null then raise exception 'Commande introuvable.'; end if;
  if p_category not in ('not_received', 'damaged', 'wrong_item', 'not_as_described', 'missing_item', 'fake', 'other') then
    raise exception 'Choisissez le type de problème.';
  end if;
  if p_outcome not in ('refund', 'exchange', 'repair', 'partial_refund') then raise exception 'Choisissez la solution souhaitée.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 2000 then
    raise exception 'Expliquez le problème en 10 à 2 000 caractères.';
  end if;
  if not public.dispute_photos_valid(p_photos, auth.uid()) then raise exception 'Photos invalides (4 au maximum).'; end if;

  if p_category = 'not_received' then
    if ord.status not in ('shipped', 'delivered') then
      raise exception 'Vous pourrez signaler une commande non reçue une fois qu’elle est en route.';
    end if;
  elsif ord.status <> 'delivered' then
    raise exception 'Ce problème peut être signalé après la livraison.';
  end if;
  if ord.status = 'delivered' and coalesce(ord.delivered_at, ord.updated_at) < now() - interval '7 days' then
    raise exception 'Le délai de 7 jours après la livraison est dépassé. Contactez le service client.';
  end if;

  select count(distinct p.shop_id), min(p.shop_id::text)::uuid into shop_count, target_shop
  from public.order_items oi join public.products p on p.id = oi.product_id where oi.order_id = p_order_id;
  if p_shop_id is not null then
    if not exists (select 1 from public.order_items oi join public.products p on p.id = oi.product_id
                   where oi.order_id = p_order_id and p.shop_id = p_shop_id) then
      raise exception 'Cette boutique ne fait pas partie de la commande.';
    end if;
    target_shop := p_shop_id;
  elsif shop_count > 1 then
    raise exception 'Choisissez la boutique concernée.';
  end if;
  if target_shop is null then raise exception 'Commande introuvable.'; end if;

  if exists (select 1 from public.order_returns where order_id = p_order_id and shop_id = target_shop) then
    raise exception 'Un litige existe déjà pour cette commande avec cette boutique.';
  end if;

  insert into public.order_returns (order_id, buyer_id, shop_id, reason, category, desired_outcome, photo_urls)
  values (p_order_id, auth.uid(), target_shop, btrim(p_reason), p_category, p_outcome, coalesce(p_photos, '{}'))
  returning id into new_id;

  select owner_id into owner from public.shops where id = target_shop;
  insert into public.notifications (user_id, title, body, link, kind)
  values (owner, 'Nouveau litige', format('Commande #%s : un client signale un problème. Répondez sous 48 h.', upper(right(p_order_id::text, 8))),
          '#/compte/retours', 'order');
  return new_id;
end;
$$;
revoke all on function public.open_order_dispute(uuid, uuid, text, text, text, text[]) from public, anon;
grant execute on function public.open_order_dispute(uuid, uuid, text, text, text, text[]) to authenticated;

-- L'ancienne fonction reste utilisable : elle ouvre un litige « autre ».
create or replace function public.request_order_return(p_order_id uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.open_order_dispute(p_order_id, null, 'other', 'refund', p_reason, '{}');
  return 1;
end;
$$;

-- ---------------------------------------------------------------------
-- Réponse de la boutique
-- ---------------------------------------------------------------------
drop function if exists public.respond_to_order_return(uuid, text, text);
create or replace function public.respond_to_order_return(
  p_return_id uuid,
  p_status text,
  p_response text default '',
  p_resolution text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.order_returns%rowtype;
  response text := left(btrim(coalesce(p_response, '')), 2000);
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select r.* into rec from public.order_returns r join public.shops s on s.id = r.shop_id
  where r.id = p_return_id and s.owner_id = auth.uid() for update of r;
  if rec.id is null then raise exception 'Litige introuvable.'; end if;

  if p_status = 'approved' then
    if rec.status <> 'requested' then raise exception 'Ce litige a déjà reçu une réponse.'; end if;
  elsif p_status = 'rejected' then
    if rec.status <> 'requested' then raise exception 'Ce litige a déjà reçu une réponse.'; end if;
    if char_length(response) < 10 then raise exception 'Expliquez votre refus au client (10 caractères minimum).'; end if;
  elsif p_status = 'resolved' then
    if rec.status <> 'approved' then raise exception 'Acceptez d’abord la demande avant de la clôturer.'; end if;
    if p_resolution not in ('refund', 'partial_refund', 'exchange', 'repair') then
      raise exception 'Indiquez la solution apportée au client.';
    end if;
  else
    raise exception 'Statut de litige invalide.';
  end if;

  update public.order_returns
  set status = p_status,
      seller_response = case when response <> '' then response else seller_response end,
      seller_responded_at = coalesce(seller_responded_at, now()),
      resolution = case when p_status = 'resolved' then p_resolution else resolution end,
      refund_amount_fc = case when p_status = 'resolved' and p_resolution = 'refund'
                              then public.return_shop_amount(rec.order_id, rec.shop_id) else refund_amount_fc end,
      resolved_at = case when p_status = 'resolved' then now() else resolved_at end,
      resolved_by = case when p_status = 'resolved' then 'seller' else resolved_by end,
      updated_at = now()
  where id = p_return_id;

  if response <> '' then
    insert into public.order_return_messages (return_id, author_id, author_role, body)
    values (p_return_id, auth.uid(), 'seller', response);
  end if;

  insert into public.notifications (user_id, title, body, link, kind)
  values (rec.buyer_id,
    case p_status when 'approved' then 'Litige accepté par la boutique'
                  when 'rejected' then 'La boutique a refusé votre demande'
                  else 'Litige résolu' end,
    case p_status when 'approved' then 'La boutique accepte votre demande. Suivez la discussion pour organiser la solution.'
                  when 'rejected' then 'Si vous n’êtes pas d’accord, vous pouvez demander l’arbitrage de SokoTN.'
                  else 'La boutique indique avoir réglé le problème. Vous pouvez encore demander l’arbitrage de SokoTN si ce n’est pas le cas.' end,
    '#/compte/retours', 'order');
end;
$$;
revoke all on function public.respond_to_order_return(uuid, text, text, text) from public, anon;
grant execute on function public.respond_to_order_return(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Actions du client : retirer, confirmer la résolution, faire arbitrer
-- ---------------------------------------------------------------------
create or replace function public.buyer_update_dispute(p_return_id uuid, p_action text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.order_returns%rowtype;
  owner uuid;
  note text := left(btrim(coalesce(p_note, '')), 2000);
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into rec from public.order_returns where id = p_return_id and buyer_id = auth.uid() for update;
  if rec.id is null then raise exception 'Litige introuvable.'; end if;
  select owner_id into owner from public.shops where id = rec.shop_id;

  if p_action = 'cancel' then
    if rec.status in ('resolved', 'cancelled') then raise exception 'Ce litige est déjà clôturé.'; end if;
    update public.order_returns set status = 'cancelled', resolution = 'withdrawn', resolved_at = now(),
      resolved_by = 'buyer', updated_at = now() where id = rec.id;
    insert into public.order_return_messages (return_id, author_id, author_role, body)
    values (rec.id, auth.uid(), 'system', 'Le client a retiré sa demande.' || case when note <> '' then ' ' || note else '' end);
    insert into public.notifications (user_id, title, body, link, kind)
    values (owner, 'Litige retiré', 'Le client a retiré sa demande.', '#/compte/retours', 'order');

  elsif p_action = 'confirm' then
    if rec.status <> 'approved' then raise exception 'Seule une demande acceptée peut être confirmée.'; end if;
    update public.order_returns set status = 'resolved', resolution = case rec.desired_outcome when 'partial_refund' then 'partial_refund' else rec.desired_outcome end,
      refund_amount_fc = case when rec.desired_outcome = 'refund' then public.return_shop_amount(rec.order_id, rec.shop_id) else 0 end,
      resolved_at = now(), resolved_by = 'buyer', updated_at = now() where id = rec.id;
    insert into public.order_return_messages (return_id, author_id, author_role, body)
    values (rec.id, auth.uid(), 'system', 'Le client confirme que le problème est réglé.');
    insert into public.notifications (user_id, title, body, link, kind)
    values (owner, 'Litige clôturé', 'Le client confirme que le problème est réglé. Merci !', '#/compte/retours', 'order');

  elsif p_action = 'escalate' then
    if char_length(note) < 10 then raise exception 'Expliquez à SokoTN pourquoi vous n’êtes pas d’accord (10 caractères minimum).'; end if;
    if rec.status = 'rejected'
       or (rec.status = 'resolved' and rec.resolved_by = 'seller' and rec.resolved_at > now() - interval '7 days')
       or (rec.status = 'requested' and rec.created_at < now() - interval '48 hours')
       or (rec.status = 'approved' and coalesce(rec.seller_responded_at, rec.updated_at) < now() - interval '5 days') then
      update public.order_returns set status = 'escalated', escalated_at = now(), escalation_reason = note,
        resolution = '', resolved_at = null, resolved_by = '', refund_amount_fc = 0, updated_at = now()
      where id = rec.id;
      insert into public.order_return_messages (return_id, author_id, author_role, body)
      values (rec.id, auth.uid(), 'buyer', 'Arbitrage demandé : ' || note);
      insert into public.notifications (user_id, title, body, link, kind)
      values (owner, 'SokoTN examine un litige', 'Le client a demandé l’arbitrage de SokoTN. Ajoutez vos explications et vos preuves dans la discussion.', '#/compte/retours', 'order');
    elsif rec.status = 'requested' then
      raise exception 'La boutique a 48 heures pour répondre. Vous pourrez demander l’arbitrage ensuite.';
    elsif rec.status = 'approved' then
      raise exception 'La boutique a accepté votre demande. Laissez-lui 5 jours pour régler le problème.';
    else
      raise exception 'Ce litige ne peut plus être envoyé à SokoTN.';
    end if;
  else
    raise exception 'Action inconnue.';
  end if;
end;
$$;
revoke all on function public.buyer_update_dispute(uuid, text, text) from public, anon;
grant execute on function public.buyer_update_dispute(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Discussion : lire et écrire
-- ---------------------------------------------------------------------
create or replace function public.get_dispute_thread(p_return_id uuid)
returns table (id bigint, author_role text, author_name text, body text, photo_urls text[], created_at timestamptz, is_mine boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.dispute_role(p_return_id) is null then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  return query
  select m.id, m.author_role,
         case m.author_role when 'admin' then 'SokoTN' when 'system' then 'SokoTN' else coalesce(p.full_name, '') end,
         m.body, m.photo_urls, m.created_at, m.author_id = auth.uid()
  from public.order_return_messages m left join public.profiles p on p.id = m.author_id
  where m.return_id = p_return_id
  order by m.id;
end;
$$;
revoke all on function public.get_dispute_thread(uuid) from public, anon;
grant execute on function public.get_dispute_thread(uuid) to authenticated;

create or replace function public.post_dispute_message(p_return_id uuid, p_body text, p_photos text[] default '{}')
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  role text := public.dispute_role(p_return_id);
  rec public.order_returns%rowtype;
  owner uuid;
  new_id bigint;
  recent integer;
begin
  if role is null then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then raise exception 'Message vide ou trop long.'; end if;
  if not public.dispute_photos_valid(p_photos, auth.uid()) then raise exception 'Photos invalides (4 au maximum).'; end if;
  select * into rec from public.order_returns where id = p_return_id;
  if rec.status in ('resolved', 'cancelled') and role <> 'admin' then raise exception 'Ce litige est clôturé.'; end if;
  select count(*) into recent from public.order_return_messages
  where return_id = p_return_id and author_id = auth.uid() and created_at > now() - interval '1 minute';
  if recent >= 6 then raise exception 'Trop de messages. Patientez une minute.'; end if;

  insert into public.order_return_messages (return_id, author_id, author_role, body, photo_urls)
  values (p_return_id, auth.uid(), role, btrim(p_body), coalesce(p_photos, '{}')) returning id into new_id;

  select owner_id into owner from public.shops where id = rec.shop_id;
  insert into public.notifications (user_id, title, body, link, kind)
  select u, case role when 'admin' then 'Message de SokoTN sur un litige' else 'Nouveau message sur un litige' end,
         left(btrim(p_body), 140), '#/compte/retours', 'order'
  from unnest(array[rec.buyer_id, owner]) u
  where u is distinct from auth.uid();
  return new_id;
end;
$$;
revoke all on function public.post_dispute_message(uuid, text, text[]) from public, anon;
grant execute on function public.post_dispute_message(uuid, text, text[]) to authenticated;

-- ---------------------------------------------------------------------
-- Administration : liste et décision finale
-- ---------------------------------------------------------------------
drop function if exists public.admin_list_returns(text);
create or replace function public.admin_list_returns(p_status text default '')
returns table (
  id uuid, order_id uuid, buyer_id uuid, buyer_name text, buyer_phone text, shop_id uuid, shop_name text,
  reason text, category text, desired_outcome text, photo_urls text[], status text, seller_response text,
  resolution text, refund_amount_fc numeric, amount_fc numeric, order_status text, payment_method text,
  escalation_reason text, escalated_at timestamptz, resolved_at timestamptz, resolved_by text,
  message_count integer, created_at timestamptz, updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require('returns.manage');
  return query
  select r.id, r.order_id, r.buyer_id, p.full_name, coalesce(p.phone, ''), s.id, s.name,
         r.reason, r.category, r.desired_outcome, r.photo_urls, r.status, r.seller_response,
         r.resolution, r.refund_amount_fc, public.return_shop_amount(r.order_id, r.shop_id), o.status, o.payment_method,
         r.escalation_reason, r.escalated_at, r.resolved_at, r.resolved_by,
         (select count(*)::integer from public.order_return_messages m where m.return_id = r.id),
         r.created_at, r.updated_at
  from public.order_returns r
  join public.profiles p on p.id = r.buyer_id
  join public.shops s on s.id = r.shop_id
  join public.orders o on o.id = r.order_id
  where coalesce(p_status, '') = ''
     or r.status = p_status
     or (p_status = 'open' and r.status in ('requested', 'approved', 'rejected', 'escalated'))
  order by (r.status = 'escalated') desc, r.updated_at desc
  limit 300;
end;
$$;
revoke all on function public.admin_list_returns(text) from public, anon;
grant execute on function public.admin_list_returns(text) to authenticated;

drop function if exists public.admin_resolve_return(uuid, text, text);
create or replace function public.admin_resolve_return(
  p_return uuid,
  p_decision text,
  p_note text,
  p_refund_amount numeric default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.order_returns%rowtype;
  owner uuid;
  total numeric;
  amount numeric := 0;
  labels jsonb := '{"refund":"remboursement complet","partial_refund":"remboursement partiel","exchange":"échange du produit","repair":"réparation","no_action":"aucune compensation"}';
begin
  perform public.admin_require('returns.manage');
  if p_decision not in ('refund', 'partial_refund', 'exchange', 'repair', 'no_action') then raise exception 'Décision invalide.'; end if;
  if char_length(btrim(coalesce(p_note, ''))) < 5 then raise exception 'Expliquez la décision (5 caractères minimum).'; end if;
  select * into rec from public.order_returns where id = p_return for update;
  if rec.id is null then raise exception 'Litige introuvable.'; end if;
  if rec.status = 'cancelled' then raise exception 'Le client a retiré ce litige.'; end if;
  total := public.return_shop_amount(rec.order_id, rec.shop_id);
  if p_decision = 'refund' then amount := total;
  elsif p_decision = 'partial_refund' then
    if p_refund_amount is null or p_refund_amount <= 0 or p_refund_amount > total then
      raise exception 'Indiquez un montant entre 1 et % FC.', total;
    end if;
    amount := round(p_refund_amount, 2);
  end if;

  update public.order_returns
  set status = 'resolved', resolution = p_decision, refund_amount_fc = amount,
      resolved_at = now(), resolved_by = 'admin', updated_at = now()
  where id = rec.id;

  insert into public.order_return_messages (return_id, author_id, author_role, body)
  values (rec.id, auth.uid(), 'admin', format('Décision de SokoTN : %s%s. %s',
    labels ->> p_decision, case when amount > 0 then ' (' || public.format_fc(amount) || ')' else '' end, btrim(p_note)));

  select owner_id into owner from public.shops where id = rec.shop_id;
  perform public.admin_notify(rec.buyer_id, 'Décision de SokoTN sur votre litige',
    format('%s%s. %s', upper(left(labels ->> p_decision, 1)), substr(labels ->> p_decision, 2), btrim(p_note)), '#/compte/retours', 'order');
  perform public.admin_notify(owner, 'Décision de SokoTN sur un litige',
    format('%s%s. %s', upper(left(labels ->> p_decision, 1)), substr(labels ->> p_decision, 2), btrim(p_note)), '#/compte/retours', 'order');
  perform public.admin_log('return.' || p_decision, 'order_returns', rec.id::text,
    jsonb_build_object('note', p_note, 'refund', amount));
end;
$$;
revoke all on function public.admin_resolve_return(uuid, text, text, numeric) from public, anon;
grant execute on function public.admin_resolve_return(uuid, text, text, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Solde vendeur : argent bloqué par un litige et remboursements
-- ---------------------------------------------------------------------
create or replace function public.shop_balance(p_shop uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with sales as (
    select coalesce(sum(oi.unit_price_fc * oi.quantity), 0) as paid
    from public.order_items oi join public.orders o on o.id = oi.order_id join public.products p on p.id = oi.product_id
    where p.shop_id = p_shop and o.payment_status = 'paid'
  ), held as (
    select coalesce(sum(public.return_shop_amount(r.order_id, r.shop_id)), 0) as amount
    from public.order_returns r join public.orders o on o.id = r.order_id
    where r.shop_id = p_shop and r.status in ('requested', 'approved', 'rejected', 'escalated') and o.payment_status = 'paid'
  ), refunds as (
    select coalesce(sum(refund_amount_fc), 0) as amount from public.order_returns
    where shop_id = p_shop and status = 'resolved'
  ), payouts as (
    select coalesce(sum(amount_fc), 0) as amount from public.seller_payout_requests
    where shop_id = p_shop and status in ('requested', 'processing', 'paid')
  )
  select jsonb_build_object(
    'paidSales', sales.paid,
    'held', held.amount,
    'refunded', refunds.amount,
    'payouts', payouts.amount,
    'available', greatest(sales.paid - held.amount - refunds.amount - payouts.amount, 0)
  )
  from sales, held, refunds, payouts;
$$;
revoke execute on function public.shop_balance(uuid) from public, anon, authenticated;

create or replace function public.request_seller_payout(p_amount_fc numeric, p_operator text, p_phone text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  seller_shop uuid;
  balance jsonb;
  request_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select id into seller_shop from public.shops where owner_id = auth.uid();
  if seller_shop is null then raise exception 'Boutique introuvable'; end if;
  if p_amount_fc is null or p_amount_fc <= 0 or btrim(coalesce(p_phone, '')) = '' or p_operator not in ('airtel', 'orange', 'mpesa', 'africell') then
    raise exception 'Informations de retrait invalides';
  end if;
  perform 1 from public.shops where id = seller_shop for update;
  balance := public.shop_balance(seller_shop);
  if p_amount_fc > (balance ->> 'available')::numeric then
    raise exception 'Le montant dépasse votre solde disponible (%). Les sommes liées à un litige en cours sont bloquées.',
      public.format_fc((balance ->> 'available')::numeric);
  end if;
  insert into public.seller_payout_requests (seller_id, shop_id, amount_fc, operator, phone)
  values (auth.uid(), seller_shop, p_amount_fc, p_operator, btrim(p_phone)) returning id into request_id;
  return request_id;
end;
$$;

create or replace function public.seller_balance()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare seller_shop uuid;
begin
  select id into seller_shop from public.shops where owner_id = auth.uid();
  if seller_shop is null then raise exception 'Boutique introuvable'; end if;
  return public.shop_balance(seller_shop);
end;
$$;
revoke all on function public.seller_balance() from public, anon;
grant execute on function public.seller_balance() to authenticated;

-- ---------------------------------------------------------------------
-- 3. Tableau de bord vendeur
-- ---------------------------------------------------------------------
create or replace function public.seller_dashboard(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set timezone = 'Africa/Lubumbashi'
as $$
declare
  shop uuid;
  days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  since timestamptz;
  prev_since timestamptz;
  weekly boolean;
  result jsonb;
begin
  select id into shop from public.shops where owner_id = auth.uid();
  if shop is null then raise exception 'Boutique introuvable'; end if;
  since := date_trunc('day', now()) - make_interval(days => days - 1);
  prev_since := since - make_interval(days => days);
  weekly := days > 31;

  with lines as (
    select o.id as order_id, o.buyer_id, o.status, o.created_at,
           coalesce(o.delivered_at, o.updated_at) as delivered_on,
           oi.product_id, oi.product_name, oi.quantity, oi.unit_price_fc * oi.quantity as amount
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    join public.products p on p.id = oi.product_id
    where p.shop_id = shop and o.created_at >= prev_since
  ),
  cur as (select * from lines where created_at >= since),
  prev as (select * from lines where created_at < since),
  orders_cur as (select order_id, min(buyer_id::text) as buyer, min(status) as status, min(created_at) as created_at, sum(amount) as amount from cur group by order_id),
  views as (
    select v.viewed_on, v.viewer_id, v.product_id from public.product_view_events v
    join public.products p on p.id = v.product_id
    where p.shop_id = shop and v.viewed_on >= prev_since::date
  ),
  buckets as (
    select b::date as day
    from generate_series(case when weekly then date_trunc('week', since) else since end,
                         date_trunc('day', now()),
                         case when weekly then interval '1 week' else interval '1 day' end) b
  )
  select jsonb_build_object(
    'days', days,
    'weekly', weekly,
    'sales', (select coalesce(sum(amount), 0) from cur where status <> 'cancelled'),
    'salesPrev', (select coalesce(sum(amount), 0) from prev where status <> 'cancelled'),
    'delivered', (select coalesce(sum(amount), 0) from cur where status = 'delivered'),
    'orders', (select count(*) from orders_cur where status <> 'cancelled'),
    'ordersPrev', (select count(distinct order_id) from prev where status <> 'cancelled'),
    'cancelled', (select count(*) from orders_cur where status = 'cancelled'),
    'customers', (select count(distinct buyer) from orders_cur where status <> 'cancelled'),
    'returningCustomers', (
      select count(*) from (
        select o.buyer_id from public.orders o
        where o.status <> 'cancelled' and o.buyer_id::text in (select buyer from orders_cur)
          and exists (select 1 from public.order_items oi join public.products p on p.id = oi.product_id where oi.order_id = o.id and p.shop_id = shop)
        group by o.buyer_id having count(*) > 1
      ) x),
    'views', (select count(*) from views where viewed_on >= since::date),
    'viewsPrev', (select count(*) from views where viewed_on < since::date),
    'visitors', (select count(distinct viewer_id) from views where viewed_on >= since::date),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', bk.day,
        'sales', coalesce((select sum(c.amount) from cur c where c.status <> 'cancelled'
                  and (case when weekly then date_trunc('week', c.created_at) else date_trunc('day', c.created_at) end)::date = bk.day), 0),
        'orders', coalesce((select count(distinct c.order_id) from cur c where c.status <> 'cancelled'
                  and (case when weekly then date_trunc('week', c.created_at) else date_trunc('day', c.created_at) end)::date = bk.day), 0),
        'views', coalesce((select count(*) from views v where v.viewed_on >= since::date
                  and (case when weekly then date_trunc('week', v.viewed_on) else date_trunc('day', v.viewed_on) end)::date = bk.day), 0)
      ) order by bk.day), '[]'::jsonb)
      from buckets bk),
    'statuses', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from orders_cur group by status) s),
    'weekdays', (
      select coalesce(jsonb_object_agg(d, n), '{}'::jsonb)
      from (select extract(isodow from created_at)::int d, count(*) n from orders_cur where status <> 'cancelled' group by 1) w),
    'topProducts', (
      select coalesce(jsonb_agg(t order by (t ->> 'quantity')::numeric desc, (t ->> 'views')::numeric desc), '[]'::jsonb)
      from (
        select jsonb_build_object(
          'id', p.id, 'name', p.name, 'image', p.image_urls[1], 'stock', p.stock, 'price', p.price_fc,
          'quantity', coalesce((select sum(c.quantity) from cur c where c.product_id = p.id and c.status <> 'cancelled'), 0),
          'revenue', coalesce((select sum(c.amount) from cur c where c.product_id = p.id and c.status <> 'cancelled'), 0),
          'views', (select count(*) from views v where v.product_id = p.id and v.viewed_on >= since::date)
        ) t
        from public.products p
        where p.shop_id = shop and p.status = 'active'
        order by coalesce((select sum(c.quantity) from cur c where c.product_id = p.id and c.status <> 'cancelled'), 0) desc,
                 (select count(*) from views v where v.product_id = p.id and v.viewed_on >= since::date) desc
        limit 5
      ) x),
    'lowStock', (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'stock', p.stock, 'image', p.image_urls[1]) order by p.stock), '[]'::jsonb)
      from (select * from public.products where shop_id = shop and status = 'active' and stock < 5 order by stock limit 6) p),
    'late', (
      select coalesce(jsonb_agg(l order by (l ->> 'since')), '[]'::jsonb)
      from (
        select jsonb_build_object('id', o.id, 'status', o.status, 'recipient', o.recipient_name, 'total', o.total_fc,
               'since', coalesce((select max(e.created_at) from public.order_events e where e.order_id = o.id), o.created_at)) l
        from public.orders o
        where o.status in ('pending', 'confirmed', 'preparing', 'shipped')
          and exists (select 1 from public.order_items oi join public.products p on p.id = oi.product_id where oi.order_id = o.id and p.shop_id = shop)
          and coalesce((select max(e.created_at) from public.order_events e where e.order_id = o.id), o.created_at)
              < now() - case o.status when 'pending' then interval '24 hours' when 'shipped' then interval '72 hours' else interval '48 hours' end
        limit 10
      ) x),
    'disputes', jsonb_build_object(
      'open', (select count(*) from public.order_returns where shop_id = shop and status in ('requested', 'approved', 'rejected', 'escalated')),
      'toAnswer', (select count(*) from public.order_returns where shop_id = shop and status = 'requested'),
      'escalated', (select count(*) from public.order_returns where shop_id = shop and status = 'escalated'),
      'period', (select count(*) from public.order_returns where shop_id = shop and created_at >= since)
    ),
    'rating', (
      select jsonb_build_object('average', round(avg(r.rating)::numeric, 1), 'count', count(*),
                                'unanswered', count(*) filter (where coalesce(r.seller_reply, '') = ''))
      from public.product_reviews r join public.products p on p.id = r.product_id where p.shop_id = shop),
    'balance', public.shop_balance(shop)
  ) into result;
  return result;
end;
$$;
revoke all on function public.seller_dashboard(integer) from public, anon;
grant execute on function public.seller_dashboard(integer) to authenticated;

-- ---------------------------------------------------------------------
-- Journal d’activité : libellés clairs pour les litiges
-- ---------------------------------------------------------------------
create or replace function public.record_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  prev jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  actor uuid := (select auth.uid());
  actor_name text;
  kind text;
  title text;
  body text := '';
  target_type text := tg_table_name;
  target_id text := coalesce(rec ->> 'id', '');
  shop_name text;
begin
  -- Les suppressions en cascade (ex. produit supprimé avec ses favoris) ne sont pas des actions.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return null; end if;
  -- Messages et signalements : seule la création compte (le contenu reste privé).
  if tg_table_name in ('messages', 'story_reports', 'conversations', 'product_reviews') and tg_op <> 'INSERT' then return null; end if;
  if tg_op = 'UPDATE' then
    -- On ignore les changements techniques (compteurs, stock, horodatage, accusés de lecture).
    if (rec - array['updated_at','view_count','stock','read_at','delivered_at','last_seen_at']::text[])
       = (prev - array['updated_at','view_count','stock','read_at','delivered_at','last_seen_at']::text[]) then
      return null;
    end if;
  end if;

  if tg_table_name = 'profiles' and tg_op = 'INSERT' then actor := (rec ->> 'id')::uuid; end if;
  actor_name := coalesce(nullif(btrim((select full_name from public.profiles where id = actor)), ''), 'Un utilisateur');
  if rec ? 'shop_id' then shop_name := (select name from public.shops where id = (rec ->> 'shop_id')::uuid); end if;

  case tg_table_name
    when 'profiles' then
      if tg_op = 'INSERT' then
        kind := 'user.signup'; title := 'Nouvelle inscription';
        body := format('%s a créé un compte %s.', coalesce(nullif(rec ->> 'full_name', ''), 'Un utilisateur'), case when rec ->> 'role' = 'vendeur' then 'vendeur' else 'client' end);
      elsif tg_op = 'DELETE' then
        kind := 'user.deleted'; title := 'Compte supprimé';
        body := format('%s a supprimé son compte.', coalesce(nullif(rec ->> 'full_name', ''), 'Un utilisateur'));
      else
        if (rec ->> 'blocked_at') is distinct from (prev ->> 'blocked_at') then return null; end if;
        kind := 'user.profile'; title := 'Profil modifié';
        body := format('%s a modifié son profil.', coalesce(nullif(rec ->> 'full_name', ''), actor_name));
      end if;
    when 'shops' then
      kind := case tg_op when 'INSERT' then 'shop.created' else 'shop.updated' end;
      title := case tg_op when 'INSERT' then 'Nouvelle boutique' else 'Boutique modifiée' end;
      body := format('%s · %s', rec ->> 'name', actor_name);
    when 'products' then
      kind := 'product.' || lower(tg_op);
      title := case tg_op when 'INSERT' then 'Nouveau produit' when 'UPDATE' then 'Produit modifié' else 'Produit supprimé' end;
      body := format('%s · %s', rec ->> 'name', coalesce(shop_name, 'boutique'));
    when 'stories' then
      kind := 'story.' || case tg_op when 'INSERT' then 'published' else 'deleted' end;
      title := case tg_op when 'INSERT' then 'Nouvelle story' else 'Story supprimée' end;
      body := coalesce(shop_name, 'Une boutique');
    when 'story_reports' then
      kind := 'story.reported'; title := 'Story signalée';
      body := format('%s : « %s »', actor_name, left(rec ->> 'reason', 120));
      target_id := coalesce(rec ->> 'story_id', '');
    when 'orders' then
      if tg_op = 'INSERT' then
        kind := 'order.created'; title := 'Nouvelle commande';
        body := format('%s · %s', actor_name, public.format_fc((rec ->> 'total_fc')::numeric));
      else
        if (rec ->> 'status') is not distinct from (prev ->> 'status') then return null; end if;
        kind := 'order.status'; title := 'Commande mise à jour';
        body := format('#%s : %s → %s', upper(right(rec ->> 'id', 8)), prev ->> 'status', rec ->> 'status');
      end if;
    when 'order_returns' then
      if tg_op = 'UPDATE' and (rec ->> 'status') is not distinct from (prev ->> 'status') then return null; end if;
      kind := case when tg_op = 'INSERT' then 'return.requested'
                   when rec ->> 'status' = 'escalated' then 'return.escalated'
                   else 'return.updated' end;
      title := case when tg_op = 'INSERT' then 'Nouveau litige'
                    when rec ->> 'status' = 'escalated' then 'Arbitrage demandé'
                    else 'Litige mis à jour' end;
      body := format('%s · %s', coalesce(shop_name, 'boutique'), case rec ->> 'status'
        when 'requested' then 'en attente de la boutique' when 'approved' then 'accepté par la boutique'
        when 'rejected' then 'refusé par la boutique' when 'escalated' then 'le client demande l’arbitrage de SokoTN'
        when 'resolved' then 'résolu' when 'cancelled' then 'retiré par le client' else coalesce(rec ->> 'status', '') end);
    when 'seller_payout_requests' then
      kind := case tg_op when 'INSERT' then 'payout.requested' else 'payout.updated' end;
      title := case tg_op when 'INSERT' then 'Demande de retrait' else 'Retrait mis à jour' end;
      body := format('%s · %s (%s)', coalesce(shop_name, 'boutique'), public.format_fc((rec ->> 'amount_fc')::numeric), rec ->> 'status');
    when 'certification_requests' then
      kind := 'certification.' || case tg_op when 'INSERT' then 'requested' else 'updated' end;
      title := 'Certification'; body := format('%s · %s', coalesce(shop_name, 'boutique'), rec ->> 'status');
    when 'product_reviews' then
      kind := 'review.created'; title := 'Nouvel avis';
      body := format('%s a noté un produit %s/5.', actor_name, rec ->> 'rating');
    when 'conversations' then
      kind := 'conversation.started'; title := 'Nouvelle discussion';
      body := format('%s · %s', actor_name, coalesce(shop_name, 'boutique'));
    when 'messages' then
      -- Le contenu des messages reste privé : seul le fait qu'un message a été envoyé est enregistré.
      kind := 'message.sent'; title := 'Message envoyé';
      body := format('%s a envoyé %s.', actor_name, case rec ->> 'attachment_type' when 'image' then 'une photo' when 'audio' then 'un message vocal' else 'un message' end);
      target_id := coalesce(rec ->> 'conversation_id', '');
    when 'shop_follows' then
      kind := 'shop.' || case tg_op when 'INSERT' then 'followed' else 'unfollowed' end;
      title := case tg_op when 'INSERT' then 'Nouvel abonné' else 'Désabonnement' end;
      body := format('%s · %s', actor_name, coalesce(shop_name, 'boutique'));
      target_id := coalesce(rec ->> 'shop_id', '');
    when 'favorites' then
      kind := 'product.' || case tg_op when 'INSERT' then 'saved' else 'unsaved' end;
      title := case tg_op when 'INSERT' then 'Ajout aux favoris' else 'Retrait des favoris' end;
      body := format('%s · %s', actor_name, coalesce((select name from public.products where id = (rec ->> 'product_id')::uuid), 'produit'));
      target_id := coalesce(rec ->> 'product_id', '');
    when 'coupons' then
      kind := 'coupon.' || lower(tg_op); title := 'Code promo';
      body := format('%s · %s', rec ->> 'code', coalesce(shop_name, 'boutique'));
    else
      kind := tg_table_name || '.' || lower(tg_op); title := tg_table_name; body := actor_name;
  end case;

  insert into public.activity_events (actor_id, event_type, title, body, target_type, target_id)
  values (actor, kind, title, body, target_type, target_id);
  return null;
end;
$$;
