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
begin
  if account_role = 'vendeur' and (
    nullif(btrim(metadata ->> 'shop_name'), '') is null
    or nullif(btrim(metadata ->> 'shop_category'), '') is null
  ) then
    raise exception 'Le nom et la catégorie principale de la boutique sont obligatoires.';
  end if;

  insert into public.profiles (id, role, full_name, phone, home_address)
  values (
    new.id,
    account_role,
    coalesce(metadata ->> 'full_name', ''),
    account_phone,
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
      coalesce(nullif(btrim(metadata ->> 'shop_phone'), ''), account_phone),
      coalesce(nullif(btrim(metadata ->> 'shop_location'), ''), 'Goma'),
      coalesce(metadata ->> 'shop_address', ''),
      metadata ->> 'shop_category',
      coalesce(metadata ->> 'shop_description', ''),
      coalesce(metadata ->> 'shop_services', ''),
      coalesce(metadata ->> 'shop_business_id', '')
    );
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
