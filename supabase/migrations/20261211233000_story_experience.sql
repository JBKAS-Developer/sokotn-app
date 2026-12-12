alter table public.stories
  add column if not exists storage_path text,
  add column if not exists media_type text not null default 'image'
    check (media_type in ('image', 'video')),
  add column if not exists media_filter text not null default 'none'
    check (media_filter in ('none', 'bright', 'warm', 'mono')),
  add column if not exists media_scale numeric(3, 2) not null default 1
    check (media_scale between 1 and 1.8),
  add column if not exists media_position_x smallint not null default 50
    check (media_position_x between 0 and 100),
  add column if not exists media_position_y smallint not null default 50
    check (media_position_y between 0 and 100),
  add column if not exists price_amount numeric(14, 2)
    check (price_amount is null or price_amount >= 0),
  add column if not exists price_currency text not null default 'FC'
    check (price_currency in ('USD', 'FC'));

create table if not exists public.story_reactions (
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (reaction in ('like', 'favorite')),
  created_at timestamptz not null default now(),
  primary key (story_id, user_id, reaction)
);

create table if not exists public.story_reports (
  id bigint generated always as identity primary key,
  story_id uuid not null references public.stories(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 10 and 500),
  created_at timestamptz not null default now(),
  unique (story_id, reporter_id)
);

create index if not exists story_reactions_story_type_idx
  on public.story_reactions(story_id, reaction, created_at desc);
create index if not exists story_reports_story_created_idx
  on public.story_reports(story_id, created_at desc);

alter table public.story_reactions enable row level security;
alter table public.story_reports enable row level security;

drop policy if exists "Story participants read reactions" on public.story_reactions;
create policy "Story participants read reactions"
  on public.story_reactions for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.stories st
      join public.shops s on s.id = st.shop_id
      where st.id = story_id and s.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Customers react to active stories" on public.story_reactions;
create policy "Customers react to active stories"
  on public.story_reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.stories st
      join public.shops s on s.id = st.shop_id
      where st.id = story_id
        and st.expires_at > now()
        and s.owner_id <> (select auth.uid())
    )
  );

drop policy if exists "Users remove their story reactions" on public.story_reactions;
create policy "Users remove their story reactions"
  on public.story_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users report active stories" on public.story_reports;
create policy "Users report active stories"
  on public.story_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1
      from public.stories st
      join public.shops s on s.id = st.shop_id
      where st.id = story_id
        and st.expires_at > now()
        and s.owner_id <> (select auth.uid())
    )
  );

drop policy if exists "Users read their story reports" on public.story_reports;
create policy "Users read their story reports"
  on public.story_reports for select to authenticated
  using (reporter_id = (select auth.uid()));

revoke all on public.story_reactions, public.story_reports from anon, authenticated;
grant select, insert, delete on public.story_reactions to authenticated;
grant select, insert on public.story_reports to authenticated;
grant usage, select on sequence public.story_reports_id_seq to authenticated;

create or replace function public.get_story_reaction_summary(p_story_id uuid)
returns table (
  like_count bigint,
  favorite_count bigint,
  viewer_liked boolean,
  viewer_favorited boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (
      select count(*)
      from public.story_reactions reactions
      where reactions.story_id = p_story_id
        and reactions.reaction = 'like'
        and exists (select 1 from public.stories st where st.id = p_story_id and st.expires_at > now())
    ),
    (
      select count(*)
      from (
        select reactions.user_id
        from public.story_reactions reactions
        where reactions.story_id = p_story_id and reactions.reaction = 'favorite'
        union
        select favorites.user_id
        from public.favorites favorites
        join public.stories st on st.product_id = favorites.product_id
        where st.id = p_story_id and st.expires_at > now()
      ) favorite_users
    ),
    exists (
      select 1 from public.story_reactions reactions
      where reactions.story_id = p_story_id and reactions.user_id = auth.uid() and reactions.reaction = 'like'
        and exists (select 1 from public.stories st where st.id = p_story_id and st.expires_at > now())
    ),
    (
      exists (
        select 1 from public.story_reactions reactions
        where reactions.story_id = p_story_id and reactions.user_id = auth.uid() and reactions.reaction = 'favorite'
      )
      or exists (
        select 1
        from public.favorites favorites
        join public.stories st on st.product_id = favorites.product_id
        where st.id = p_story_id and st.expires_at > now() and favorites.user_id = auth.uid()
      )
    );
$$;

create or replace function public.get_story_interactions(p_story_id uuid)
returns table (
  interaction_type text,
  user_id uuid,
  user_name text,
  avatar_url text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.stories st
    join public.shops s on s.id = st.shop_id
    where st.id = p_story_id and s.owner_id = auth.uid()
  ) then
    raise exception 'Only the story owner can view its interactions';
  end if;

  return query
    select
      'view'::text,
      events.viewer_id,
      coalesce(profile.full_name, 'Utilisateur SokoTN'),
      profile.avatar_url,
      events.viewed_on::timestamptz
    from public.story_view_events events
    left join public.profiles profile on profile.id = events.viewer_id
    where events.story_id = p_story_id
    union all
    select
      reactions.reaction,
      reactions.user_id,
      coalesce(profile.full_name, 'Utilisateur SokoTN'),
      profile.avatar_url,
      reactions.created_at
    from public.story_reactions reactions
    left join public.profiles profile on profile.id = reactions.user_id
    where reactions.story_id = p_story_id and reactions.reaction = 'like'
    union all
    select
      'favorite'::text,
      favorite_users.user_id,
      coalesce(profile.full_name, 'Utilisateur SokoTN'),
      profile.avatar_url,
      favorite_users.created_at
    from (
      select favorite_events.user_id, max(favorite_events.created_at) as created_at
      from (
        select reactions.user_id, reactions.created_at
        from public.story_reactions reactions
        where reactions.story_id = p_story_id and reactions.reaction = 'favorite'
        union all
        select favorites.user_id, favorites.created_at
        from public.favorites favorites
        join public.stories st on st.product_id = favorites.product_id
        where st.id = p_story_id
      ) favorite_events
      group by favorite_events.user_id
    ) favorite_users
    left join public.profiles profile on profile.id = favorite_users.user_id
    order by 5 desc;
end;
$$;

revoke all on function public.get_story_reaction_summary(uuid), public.get_story_interactions(uuid) from public;
grant execute on function public.get_story_reaction_summary(uuid) to anon, authenticated;
grant execute on function public.get_story_interactions(uuid) to authenticated;

update storage.buckets
set file_size_limit = 31457280,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
where id = 'story-images';
