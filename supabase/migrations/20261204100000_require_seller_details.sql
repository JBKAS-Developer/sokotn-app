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
  if account_role = 'vendeur' and (
    nullif(btrim(metadata ->> 'shop_name'), '') is null
    or nullif(btrim(metadata ->> 'shop_phone'), '') is null
    or nullif(btrim(metadata ->> 'shop_address'), '') is null
    or nullif(btrim(metadata ->> 'shop_category'), '') is null
    or nullif(btrim(metadata ->> 'shop_description'), '') is null
  ) then
    raise exception 'Les coordonnées et la présentation de la boutique sont obligatoires.';
  end if;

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
      btrim(metadata ->> 'shop_name'),
      btrim(metadata ->> 'shop_phone'),
      coalesce(nullif(btrim(metadata ->> 'shop_location'), ''), 'Goma'),
      btrim(metadata ->> 'shop_address'),
      metadata ->> 'shop_category',
      btrim(metadata ->> 'shop_description'),
      coalesce(metadata ->> 'shop_services', ''),
      coalesce(metadata ->> 'shop_business_id', '')
    );
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
