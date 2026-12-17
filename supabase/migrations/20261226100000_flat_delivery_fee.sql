-- =====================================================================
-- SokoTN · Livraison à tarif unique
--   Un seul montant par commande, quel que soit le quartier (2 500 FC par
--   défaut, modifiable dans les paramètres). Les zones et tarifs par
--   boutique ne sont plus utilisés.
-- =====================================================================

insert into public.app_settings (key, value, is_public)
values ('delivery', jsonb_build_object('feeFc', 2500), true)
on conflict (key) do nothing;

create or replace function public.delivery_fee()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select greatest((value ->> 'feeFc')::numeric, 0) from public.app_settings where key = 'delivery'), 2500);
$$;
grant execute on function public.delivery_fee() to anon, authenticated;

-- Le total d'une commande est toujours : articles + livraison − réduction.
create or replace function public.apply_flat_delivery_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.shipping_fee_fc := public.delivery_fee();
  else
    -- Le tarif d'une commande déjà passée ne change pas si le paramètre change.
    new.shipping_fee_fc := old.shipping_fee_fc;
  end if;
  new.total_fc := greatest(new.subtotal_fc + new.shipping_fee_fc - coalesce(new.discount_fc, 0), 0);
  return new;
end;
$$;
revoke execute on function public.apply_flat_delivery_fee() from public, anon, authenticated;
drop trigger if exists orders_flat_delivery_fee on public.orders;
create trigger orders_flat_delivery_fee before insert or update of subtotal_fc, shipping_fee_fc, discount_fc, total_fc on public.orders
for each row execute function public.apply_flat_delivery_fee();

-- Plus de zones par boutique : elles bloquaient certains quartiers.
update public.shops set delivery_zones = '[]'::jsonb where delivery_zones <> '[]'::jsonb;
create or replace function public.clear_shop_delivery_zones()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.delivery_zones := '[]'::jsonb;
  return new;
end;
$$;
drop trigger if exists shops_no_delivery_zones on public.shops;
create trigger shops_no_delivery_zones before insert or update of delivery_zones on public.shops
for each row execute function public.clear_shop_delivery_zones();

-- Le tarif se règle dans les paramètres de l'administration.
create or replace function public.admin_update_settings(p_values jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  allowed text[] := array['branding','announcement','support','maintenance','seo','signups','moderation','certification','delivery'];
begin
  perform public.admin_require('settings.manage');
  for k in select jsonb_object_keys(coalesce(p_values, '{}'::jsonb)) loop
    if not (k = any(allowed)) then raise exception 'Paramètre inconnu : %', k; end if;
    if jsonb_typeof(p_values -> k) <> 'object' or pg_column_size(p_values -> k) > 8000 then raise exception 'Valeur invalide pour %', k; end if;
    if k = 'certification' and not public.is_super_admin() then
      raise exception 'Seul le super administrateur peut modifier les conditions du badge.';
    end if;
    if k = 'delivery' and (jsonb_typeof(p_values -> k -> 'feeFc') <> 'number' or (p_values -> k ->> 'feeFc')::numeric not between 0 and 100000) then
      raise exception 'Frais de livraison invalides (entre 0 et 100 000 FC).';
    end if;
    update public.app_settings set value = p_values -> k, updated_by = (select auth.uid()), updated_at = now() where key = k;
  end loop;
  perform public.admin_log('settings.update', 'app_settings', array_to_string(array(select jsonb_object_keys(p_values)), ','), p_values);
end;
$$;
