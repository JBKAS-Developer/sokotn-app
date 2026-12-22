create or replace function public.convert_client_to_seller(
  p_shop_name text,
  p_shop_phone text,
  p_shop_location text default 'Goma',
  p_shop_address text default '',
  p_shop_category text default '',
  p_shop_description text default '',
  p_shop_services text default '',
  p_shop_business_id text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  profile_row public.profiles%rowtype;
  normalized_phone text;
  shop_location text;
  shop_address text;
  shop_id uuid;
begin
  if uid is null then
    raise exception 'Connectez-vous pour ouvrir une boutique.';
  end if;

  select * into profile_row from public.profiles where id = uid;
  if not found then
    raise exception 'Votre profil est introuvable.';
  end if;
  if profile_row.blocked_at is not null then
    raise exception 'Ce compte est bloqué.';
  end if;
  if profile_row.role = 'vendeur' then
    raise exception 'Ce compte est déjà vendeur.';
  end if;
  if exists (select 1 from public.shops where owner_id = uid) then
    raise exception 'Une boutique est déjà associée à ce compte.';
  end if;

  normalized_phone := nullif(btrim(p_shop_phone), '');
  if nullif(btrim(p_shop_name), '') is null
    or normalized_phone is null
    or normalized_phone !~ '^\+243[0-9]{9}$'
    or nullif(btrim(p_shop_category), '') is null
  then
    raise exception 'Renseignez le nom de la boutique, un numéro valide et une catégorie.';
  end if;
  if not exists (select 1 from public.categories where id = btrim(p_shop_category)) then
    raise exception 'La catégorie choisie pour la boutique n’existe pas.';
  end if;

  shop_location := coalesce(nullif(btrim(p_shop_location), ''), 'Goma');
  shop_address := coalesce(nullif(btrim(p_shop_address), ''), shop_location);

  update public.profiles
  set role = 'vendeur',
      phone = normalized_phone,
      updated_at = now()
  where id = uid;

  insert into public.shops (
    owner_id, name, phone, location, address, category_id,
    description, services, business_id
  )
  values (
    uid,
    btrim(p_shop_name),
    normalized_phone,
    shop_location,
    shop_address,
    btrim(p_shop_category),
    coalesce(nullif(btrim(p_shop_description), ''), 'Boutique locale sur SokoTN.'),
    coalesce(btrim(p_shop_services), ''),
    coalesce(btrim(p_shop_business_id), '')
  )
  returning id into shop_id;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object(
    'role', 'vendeur',
    'full_name', profile_row.full_name,
    'phone', normalized_phone,
    'home_address', profile_row.home_address,
    'shop_name', btrim(p_shop_name),
    'shop_phone', normalized_phone,
    'shop_location', shop_location,
    'shop_address', shop_address,
    'shop_category', btrim(p_shop_category),
    'shop_description', coalesce(nullif(btrim(p_shop_description), ''), 'Boutique locale sur SokoTN.'),
    'shop_services', coalesce(btrim(p_shop_services), ''),
    'shop_business_id', coalesce(btrim(p_shop_business_id), '')
  )
  where id = uid;

  return jsonb_build_object('shop_id', shop_id);
end;
$$;

revoke execute on function public.convert_client_to_seller(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.convert_client_to_seller(text, text, text, text, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
