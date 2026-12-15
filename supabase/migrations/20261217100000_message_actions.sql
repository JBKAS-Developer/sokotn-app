-- Actions sur les messages façon WhatsApp : répondre, modifier, supprimer,
-- épingler et marquer comme important.

-- 1. Nouvelles colonnes
alter table public.messages
  add column if not exists reply_to_id uuid references public.messages (id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists pinned_at timestamptz,
  add column if not exists pinned_by uuid references public.profiles (id) on delete set null;

create index if not exists messages_reply_to_idx on public.messages (reply_to_id) where reply_to_id is not null;

-- Un message supprimé pour tout le monde n'a plus de texte ni de pièce jointe.
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check
  check (
    char_length(body) <= 5000
    and (char_length(btrim(body)) >= 1 or attachment_path is not null or deleted_at is not null)
  );

-- La réponse doit viser un message de la même discussion.
create or replace function public.check_message_reply()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.reply_to_id is not null and not exists (
    select 1 from public.messages m
    where m.id = new.reply_to_id and m.conversation_id = new.conversation_id
  ) then
    new.reply_to_id := null;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_check_reply on public.messages;
create trigger messages_check_reply
before insert on public.messages
for each row execute function public.check_message_reply();
revoke execute on function public.check_message_reply() from public, anon, authenticated;

grant insert (reply_to_id) on public.messages to authenticated;

-- 2. Préférences personnelles : « supprimer pour moi » et « important »
create table if not exists public.message_user_states (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  starred_at timestamptz,
  hidden_at timestamptz,
  primary key (message_id, user_id)
);

alter table public.message_user_states enable row level security;

drop policy if exists "Users manage their own message states" on public.message_user_states;
create policy "Users manage their own message states"
on public.message_user_states for all to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.id = message_id
      and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  )
);

grant select, insert, update, delete on public.message_user_states to authenticated;

-- 3. Modifier son propre message (5 minutes maximum après l'envoi)
create or replace function public.edit_message(p_message_id uuid, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.messages;
  clean_body text := btrim(coalesce(p_body, ''));
begin
  select * into target from public.messages where id = p_message_id for update;
  if not found or target.sender_id <> (select auth.uid()) then
    raise exception 'Vous ne pouvez modifier que vos propres messages.' using errcode = '42501';
  end if;
  if target.deleted_at is not null then
    raise exception 'Ce message a été supprimé.' using errcode = '22023';
  end if;
  if target.created_at < now() - interval '5 minutes' then
    raise exception 'Un message ne peut plus être modifié 5 minutes après son envoi.' using errcode = '22023';
  end if;
  if char_length(clean_body) > 5000 or (clean_body = '' and target.attachment_path is null) then
    raise exception 'Le message ne peut pas être vide.' using errcode = '22023';
  end if;
  if clean_body = target.body then
    return target;
  end if;

  update public.messages
  set body = clean_body, edited_at = now()
  where id = p_message_id
  returning * into target;
  return target;
end;
$$;

-- 4. Supprimer pour tout le monde (5 minutes maximum après l'envoi).
-- Renvoie le chemin de l'ancienne pièce jointe pour que l'application l'efface.
create or replace function public.delete_message_for_everyone(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.messages;
begin
  select * into target from public.messages where id = p_message_id for update;
  if not found or target.sender_id <> (select auth.uid()) then
    raise exception 'Vous ne pouvez supprimer pour tout le monde que vos propres messages.' using errcode = '42501';
  end if;
  if target.deleted_at is not null then
    return null;
  end if;
  if target.created_at < now() - interval '5 minutes' then
    raise exception 'Un message ne peut plus être supprimé pour tout le monde 5 minutes après son envoi.' using errcode = '22023';
  end if;

  update public.messages
  set body = '',
      attachment_path = null,
      attachment_type = null,
      attachment_duration = null,
      story_id = null,
      story_snapshot = '{}'::jsonb,
      pinned_at = null,
      pinned_by = null,
      deleted_at = now()
  where id = p_message_id;

  return target.attachment_path;
end;
$$;

-- 5. Épingler un message (visible par les deux participants)
create or replace function public.set_message_pinned(p_message_id uuid, p_pinned boolean)
returns public.messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.messages;
begin
  select m.* into target
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where m.id = p_message_id
    and (c.customer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  for update of m;
  if not found then
    raise exception 'Message introuvable.' using errcode = '42501';
  end if;
  if target.deleted_at is not null then
    raise exception 'Ce message a été supprimé.' using errcode = '22023';
  end if;

  update public.messages
  set pinned_at = case when p_pinned then now() else null end,
      pinned_by = case when p_pinned then (select auth.uid()) else null end
  where id = p_message_id
  returning * into target;
  return target;
end;
$$;

revoke execute on function public.edit_message(uuid, text) from public, anon;
revoke execute on function public.delete_message_for_everyone(uuid) from public, anon;
revoke execute on function public.set_message_pinned(uuid, boolean) from public, anon;
grant execute on function public.edit_message(uuid, text) to authenticated;
grant execute on function public.delete_message_for_everyone(uuid) to authenticated;
grant execute on function public.set_message_pinned(uuid, boolean) to authenticated;

-- 6. L'expéditeur peut effacer ses propres pièces jointes.
drop policy if exists "Senders delete their message attachments" on storage.objects;
create policy "Senders delete their message attachments"
on storage.objects for delete to authenticated
using (
  bucket_id = 'message-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);
