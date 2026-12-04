alter table public.shops
  add column if not exists logo_url text not null default '',
  add column if not exists delivery_policy text not null default '',
  add column if not exists privacy_policy text not null default '',
  add column if not exists accepts_cash boolean not null default true,
  add column if not exists accepts_mobile_money boolean not null default false,
  add column if not exists accepts_credit boolean not null default false,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

alter table public.messages
  add column if not exists story_id uuid references public.stories(id) on delete set null,
  add column if not exists story_snapshot jsonb not null default '{}'::jsonb;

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

  insert into public.profiles (id, role, full_name, phone, home_address, avatar_url)
  values (
    new.id,
    account_role,
    coalesce(nullif(btrim(metadata ->> 'full_name'), ''), nullif(btrim(metadata ->> 'name'), ''), ''),
    coalesce(metadata ->> 'phone', ''),
    coalesce(metadata ->> 'home_address', ''),
    coalesce(metadata ->> 'avatar_url', metadata ->> 'picture', '')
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

create table if not exists public.conversation_labels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table if not exists public.conversation_label_members (
  label_id uuid not null references public.conversation_labels(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (label_id, conversation_id)
);

create table if not exists public.conversation_user_states (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  hidden_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

alter table public.conversation_labels enable row level security;
alter table public.conversation_label_members enable row level security;
alter table public.conversation_user_states enable row level security;

create policy "Users manage their conversation labels"
on public.conversation_labels for all to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

create policy "Users manage their own label memberships"
on public.conversation_label_members for all to authenticated
using (
  owner_id = (select auth.uid())
  and exists (select 1 from public.conversation_labels l where l.id = label_id and l.owner_id = (select auth.uid()))
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  )
)
with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.conversation_labels l where l.id = label_id and l.owner_id = (select auth.uid()))
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  )
);

create policy "Users manage their own conversation visibility"
on public.conversation_user_states for all to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  )
);

grant select, insert, update, delete on public.conversation_labels,
  public.conversation_label_members, public.conversation_user_states to authenticated;
grant update (
  logo_url, delivery_policy, privacy_policy, accepts_cash, accepts_mobile_money,
  accepts_credit, latitude, longitude
) on public.shops to authenticated;
grant insert (conversation_id, sender_id, body, story_id, story_snapshot)
  on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
