create table if not exists public.seller_signup_rate_limits (
  ip_hash text not null,
  window_started_at timestamptz not null,
  attempt_count integer not null default 1 check (attempt_count > 0),
  primary key (ip_hash, window_started_at)
);

alter table public.seller_signup_rate_limits enable row level security;
revoke all on table public.seller_signup_rate_limits from public, anon, authenticated;
grant all on table public.seller_signup_rate_limits to service_role;

create or replace function public.consume_seller_signup_rate_limit(
  p_ip_hash text,
  p_window_started_at timestamptz,
  p_max_attempts integer default 5
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_attempts integer;
begin
  insert into public.seller_signup_rate_limits (ip_hash, window_started_at, attempt_count)
  values (p_ip_hash, p_window_started_at, 1)
  on conflict (ip_hash, window_started_at)
  do update set attempt_count = public.seller_signup_rate_limits.attempt_count + 1
  returning attempt_count into current_attempts;

  delete from public.seller_signup_rate_limits
  where window_started_at < now() - interval '48 hours';

  return current_attempts <= greatest(1, least(coalesce(p_max_attempts, 5), 10));
end;
$$;

revoke all on function public.consume_seller_signup_rate_limit(text, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.consume_seller_signup_rate_limit(text, timestamptz, integer) to service_role;
