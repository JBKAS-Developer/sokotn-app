-- SokoTN — sécurité des comptes.
-- 1. Double authentification (2FA) obligatoire pour l'équipe d'administration :
--    les droits admin ne s'appliquent que si la session a été validée par un code
--    (niveau « aal2 » de Supabase Auth). Un mot de passe volé ne suffit plus.
-- 2. Alertes de sécurité : mot de passe modifié, adresse e-mail modifiée,
--    2FA activée ou désactivée → notification dans l'application + e-mail.
-- 3. Message de l'équipe à un seul utilisateur (audience « user:<id> »).

-- ---------------------------------------------------------------------
-- 1. Niveau de la session et droits admin
-- ---------------------------------------------------------------------
create or replace function public.session_is_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;
grant execute on function public.session_is_aal2() to anon, authenticated;

-- Sans argument (l'utilisateur courant) : aucun droit tant que la 2FA n'est pas validée.
-- Avec un identifiant (listes, notifications d'équipe) : rôle réel du membre.
create or replace function public.admin_permissions(p_user uuid default null)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user is null and not public.session_is_aal2() then '{}'::text[]
    else (
      select case
        when m.role_id = 'super_admin' then public.admin_permission_catalog()
        else coalesce(array(select unnest(r.permissions) intersect select unnest(public.admin_permission_catalog()) except select 'team.manage'), '{}')
      end
      from public.admin_members m
      join public.admin_roles r on r.id = m.role_id
      join public.profiles p on p.id = m.user_id
      where m.user_id = coalesce(p_user, (select auth.uid())) and m.active and p.blocked_at is null
    )
  end;
$$;

create or replace function public.is_super_admin(p_user uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (p_user is not null or public.session_is_aal2()) and exists (
    select 1 from public.admin_members m join public.profiles p on p.id = m.user_id
    where m.user_id = coalesce(p_user, (select auth.uid())) and m.role_id = 'super_admin' and m.active and p.blocked_at is null
  );
$$;

-- Renvoie le rôle même sans 2FA validée, pour que l'application puisse demander le code.
create or replace function public.admin_me()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'roleId', m.role_id, 'roleLabel', r.label, 'isSuper', m.role_id = 'super_admin',
    'permissions', to_jsonb(public.admin_permissions()), 'mutedEvents', to_jsonb(m.muted_events),
    'mfaRequired', true, 'mfaVerified', public.session_is_aal2()
  )
  from public.admin_members m
  join public.admin_roles r on r.id = m.role_id
  join public.profiles p on p.id = m.user_id
  where m.user_id = (select auth.uid()) and m.active and p.blocked_at is null;
$$;

-- ---------------------------------------------------------------------
-- 2. Alertes de sécurité
-- ---------------------------------------------------------------------
create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('password_changed', 'email_changed', 'mfa_enabled', 'mfa_disabled')),
  created_at timestamptz not null default now(),
  emailed_at timestamptz
);
create index if not exists security_events_user_idx on public.security_events (user_id, created_at desc);
alter table public.security_events enable row level security;
revoke all on public.security_events from anon, authenticated;
grant select, update on public.security_events to service_role;

drop policy if exists "security_events_own_read" on public.security_events;
create policy "security_events_own_read" on public.security_events for select to authenticated
using (user_id = (select auth.uid()));
grant select on public.security_events to authenticated;

create or replace function public.record_security_event(p_user uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  title text;
  body text;
begin
  if p_user is null or not exists (select 1 from public.profiles where id = p_user) then return; end if;
  -- Une seule alerte du même type par minute (évite les doublons).
  if exists (select 1 from public.security_events where user_id = p_user and kind = p_kind and created_at > now() - interval '1 minute') then return; end if;

  insert into public.security_events (user_id, kind) values (p_user, p_kind) returning id into new_id;

  title := case p_kind
    when 'password_changed' then 'Votre mot de passe a été modifié'
    when 'email_changed' then 'Votre adresse e-mail a été modifiée'
    when 'mfa_enabled' then 'Double authentification activée'
    else 'Double authentification désactivée'
  end;
  body := 'Si ce n’est pas vous, changez votre mot de passe tout de suite et contactez le support SokoTN.';
  insert into public.notifications (user_id, title, body, link, kind)
  values (p_user, title, body, '#/compte', 'security');

  begin
    perform net.http_post(
      url := 'https://bnxaapravfptxxboguaz.supabase.co/functions/v1/send-email',
      body := jsonb_build_object('kind', 'security', 'id', new_id),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  exception when others then
    null; -- l'alerte reste visible dans l'application
  end;
end;
$$;
revoke execute on function public.record_security_event(uuid, text) from public, anon, authenticated;

create or replace function public.on_auth_user_security_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(old.encrypted_password, '') <> '' and new.encrypted_password is distinct from old.encrypted_password then
    perform public.record_security_event(new.id, 'password_changed');
  end if;
  if old.email is not null and new.email is distinct from old.email then
    perform public.record_security_event(new.id, 'email_changed');
  end if;
  return new;
exception when others then
  return new; -- ne jamais bloquer une opération de connexion
end;
$$;

create or replace function public.on_mfa_factor_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status::text = 'verified' and old.status::text is distinct from 'verified' then
    perform public.record_security_event(new.user_id, 'mfa_enabled');
  elsif tg_op = 'DELETE' and old.status::text = 'verified' then
    perform public.record_security_event(old.user_id, 'mfa_disabled');
  end if;
  return coalesce(new, old);
exception when others then
  return coalesce(new, old);
end;
$$;
revoke execute on function public.on_auth_user_security_change(), public.on_mfa_factor_change() from public, anon, authenticated;

-- Les tables auth appartiennent à Supabase : si la création du déclencheur est refusée,
-- la migration continue (les alertes seront simplement absentes).
do $$
begin
  begin
    drop trigger if exists sokotn_security_change on auth.users;
    create trigger sokotn_security_change
      after update of encrypted_password, email on auth.users
      for each row execute function public.on_auth_user_security_change();
  exception when others then
    raise warning 'Alerte mot de passe/e-mail non installée : %', sqlerrm;
  end;
  begin
    drop trigger if exists sokotn_mfa_change on auth.mfa_factors;
    create trigger sokotn_mfa_change
      after update of status or delete on auth.mfa_factors
      for each row execute function public.on_mfa_factor_change();
  exception when others then
    raise warning 'Alerte 2FA non installée : %', sqlerrm;
  end;
end;
$$;

-- Adresse e-mail et contenu d'une alerte : lus uniquement par la fonction d'envoi.
create or replace function public.security_event_email(p_event uuid)
returns table (email text, full_name text, kind text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text, p.full_name, e.kind, e.created_at
  from public.security_events e
  join auth.users u on u.id = e.user_id
  left join public.profiles p on p.id = e.user_id
  where e.id = p_event;
$$;
revoke execute on function public.security_event_email(uuid) from public, anon, authenticated;
grant execute on function public.security_event_email(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 3. Message à un seul utilisateur
-- ---------------------------------------------------------------------
create or replace function public.broadcast_audience_ids(p_audience text)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.shops s on s.owner_id = p.id
  where case
    when p_audience like 'user:%' then p.id::text = substr(p_audience, 6)
    else p.blocked_at is null and case p_audience
      when 'all' then true
      when 'clients' then p.role = 'client'
      when 'sellers' then p.role = 'vendeur'
      when 'sellers_certified' then p.role = 'vendeur' and s.certification_status = 'certified'
      when 'sellers_uncertified' then p.role = 'vendeur' and coalesce(s.certification_status, 'none') <> 'certified'
      when 'sellers_kyc_pending' then p.role = 'vendeur' and s.certification_status = 'review'
      when 'sellers_no_products' then p.role = 'vendeur' and not exists (select 1 from public.products x where x.shop_id = s.id and x.status = 'active')
      when 'inactive' then coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
      when 'team' then exists (select 1 from public.admin_members m where m.user_id = p.id and m.active)
      else false
    end
  end;
$$;
revoke execute on function public.broadcast_audience_ids(text) from public, anon, authenticated;

create or replace function public.admin_broadcast(
  p_audience text,
  p_title text,
  p_body text,
  p_link text default '',
  p_email boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  sent integer;
  link text := btrim(coalesce(p_link, ''));
  single boolean := coalesce(p_audience, '') ~ '^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  perform public.admin_require('broadcast.send');
  if not single and p_audience not in ('all', 'clients', 'sellers', 'sellers_certified', 'sellers_uncertified', 'sellers_kyc_pending', 'sellers_no_products', 'inactive', 'team') then
    raise exception 'Public invalide.';
  end if;
  if single and not exists (select 1 from public.profiles where id = substr(p_audience, 6)::uuid) then
    raise exception 'Utilisateur introuvable.';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'Le titre est trop court.'; end if;
  if link <> '' and link !~ '^(#/|https://)' then raise exception 'Le lien doit commencer par #/ ou https://'; end if;
  if (select count(*) from public.admin_broadcasts where created_by = auth.uid() and created_at > now() - interval '1 minute') >= (case when single then 10 else 3 end) then
    raise exception 'Trop d’envois d’un coup. Patientez une minute.';
  end if;

  insert into public.admin_broadcasts (audience, title, body, link, send_email, created_by, email_status)
  values (p_audience, left(btrim(p_title), 120), left(coalesce(p_body, ''), 2000), link, coalesce(p_email, false), auth.uid(),
          case when coalesce(p_email, false) then 'queued' else 'none' end)
  returning id into new_id;

  insert into public.notifications (user_id, title, body, link, kind)
  select a.user_id, left(btrim(p_title), 120), left(coalesce(p_body, ''), 1000), link, 'announcement'
  from public.broadcast_audience_ids(p_audience) a;
  get diagnostics sent = row_count;
  update public.admin_broadcasts set recipients = sent, finished_at = case when not coalesce(p_email, false) then now() end where id = new_id;

  if coalesce(p_email, false) and sent > 0 then
    begin
      perform net.http_post(
        url := 'https://bnxaapravfptxxboguaz.supabase.co/functions/v1/send-email',
        body := jsonb_build_object('kind', 'broadcast', 'id', new_id),
        headers := '{"Content-Type": "application/json"}'::jsonb
      );
    exception when others then
      update public.admin_broadcasts set email_status = 'failed' where id = new_id;
    end;
  end if;

  perform public.admin_log(case when single then 'user.message' else 'broadcast.send' end, case when single then 'profiles' else 'admin_broadcasts' end,
    case when single then substr(p_audience, 6) else new_id::text end,
    jsonb_build_object('audience', p_audience, 'title', p_title, 'recipients', sent, 'email', coalesce(p_email, false), 'broadcast', new_id));
  return jsonb_build_object('id', new_id, 'recipients', sent);
end;
$$;
revoke all on function public.admin_broadcast(text, text, text, text, boolean) from public, anon;
grant execute on function public.admin_broadcast(text, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 4. 2FA appliquée par la base pour tous ceux qui l'ont activée
-- ---------------------------------------------------------------------
-- Un compte avec 2FA connecté seulement par mot de passe (aal1) ne peut ni lire
-- ni modifier de données tant que le code n'a pas été saisi : la règle est
-- ajoutée à chaque table protégée (politique « restrictive »).
create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.session_is_aal2() or not exists (
    select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status::text = 'verified'
  );
$$;
grant execute on function public.mfa_satisfied() to anon, authenticated;

do $$
declare
  r record;
begin
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
  loop
    execute format('drop policy if exists mfa_guard on public.%I', r.relname);
    execute format('create policy mfa_guard on public.%I as restrictive for all to authenticated using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()))', r.relname);
  end loop;
  begin
    drop policy if exists mfa_guard on storage.objects;
    create policy mfa_guard on storage.objects as restrictive for all to authenticated
      using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));
  exception when others then
    raise warning 'Règle 2FA non ajoutée aux fichiers : %', sqlerrm;
  end;
end;
$$;
