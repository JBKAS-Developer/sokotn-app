create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  account_role text := case when metadata ->> 'role' = 'vendeur' then 'vendeur' else 'client' end;
  account_phone text := coalesce(metadata ->> 'phone', '');
  shop_category text := nullif(btrim(metadata ->> 'shop_category'), '');
begin
  if account_role = 'vendeur' and (
    nullif(btrim(metadata ->> 'shop_name'), '') is null
    or shop_category is null
  ) then
    raise exception 'Le nom et la catégorie principale de la boutique sont obligatoires.';
  end if;

  if account_role = 'vendeur' and not exists (
    select 1 from public.categories where id = shop_category
  ) then
    raise exception 'La catégorie choisie pour la boutique n’existe pas.';
  end if;

  insert into public.profiles (id, role, full_name, phone, home_address, avatar_url)
  values (
    new.id,
    account_role,
    coalesce(nullif(btrim(metadata ->> 'full_name'), ''), nullif(btrim(metadata ->> 'name'), ''), ''),
    account_phone,
    coalesce(metadata ->> 'home_address', ''),
    coalesce(metadata ->> 'avatar_url', metadata ->> 'picture', '')
  )
  on conflict (id) do nothing;

  if account_role = 'vendeur' then
    insert into public.shops (
      owner_id, name, phone, location, address, category_id,
      description, services, business_id
    )
    values (
      new.id,
      btrim(metadata ->> 'shop_name'),
      coalesce(nullif(btrim(metadata ->> 'shop_phone'), ''), account_phone),
      coalesce(nullif(btrim(metadata ->> 'shop_location'), ''), 'Goma'),
      coalesce(nullif(btrim(metadata ->> 'shop_address'), ''), 'Goma'),
      shop_category,
      coalesce(nullif(btrim(metadata ->> 'shop_description'), ''), 'Boutique locale sur SokoTN.'),
      coalesce(metadata ->> 'shop_services', ''),
      coalesce(metadata ->> 'shop_business_id', '')
    )
    on conflict (owner_id) do nothing;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
