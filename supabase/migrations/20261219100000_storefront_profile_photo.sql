-- Vendeur : une seule photo de profil (elle sert aussi de logo de boutique)
-- et vitrine personnalisable (bannière, accroche, couleur, produits vedettes).

-- 1. Les photos existantes : la photo de profil l'emporte, sinon le logo devient la photo.
update public.shops s
set logo_url = p.avatar_url
from public.profiles p
where p.id = s.owner_id and coalesce(p.avatar_url, '') <> '' and s.logo_url is distinct from p.avatar_url;

update public.profiles p
set avatar_url = s.logo_url
from public.shops s
where s.owner_id = p.id and coalesce(p.avatar_url, '') = '' and coalesce(s.logo_url, '') <> '';

-- 2. Quand un vendeur change sa photo de profil, sa boutique prend la même.
create or replace function public.sync_seller_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.avatar_url is distinct from old.avatar_url and new.role = 'vendeur' then
    update public.shops set logo_url = coalesce(new.avatar_url, '') where owner_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_sync_seller_photo on public.profiles;
create trigger profiles_sync_seller_photo
after update of avatar_url on public.profiles
for each row execute function public.sync_seller_photo();
revoke execute on function public.sync_seller_photo() from public, anon, authenticated;

-- 3. Réglages de la vitrine (bannière, titre, accroche, bouton, couleur, annonce, vedettes).
alter table public.shops
  add column if not exists storefront jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shops_storefront_check') then
    alter table public.shops add constraint shops_storefront_check
      check (jsonb_typeof(storefront) = 'object' and pg_column_size(storefront) < 16000);
  end if;
end;
$$;

grant update (storefront) on public.shops to authenticated;
