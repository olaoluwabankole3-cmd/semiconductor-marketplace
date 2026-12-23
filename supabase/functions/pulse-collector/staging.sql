begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.pulse_snapshot (
  id smallint primary key check (id = 1),
  checked_at timestamptz not null,
  edition jsonb not null,
  batches jsonb not null
);
alter table public.pulse_snapshot enable row level security;
revoke all on public.pulse_snapshot from public, anon, authenticated;
grant select (id, edition) on public.pulse_snapshot to anon, authenticated;
grant select, insert, update on public.pulse_snapshot to service_role;
create policy pulse_public_read on public.pulse_snapshot
for select to anon, authenticated using (id = 1);

create function public.pulse_publish_snapshot(next_edition jsonb, next_batches jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.pulse_snapshot (id, checked_at, edition, batches)
  values (1, (next_edition->>'checked')::timestamptz, next_edition, next_batches)
  on conflict (id) do update set
    checked_at = excluded.checked_at, edition = excluded.edition, batches = excluded.batches
  where pulse_snapshot.checked_at < excluded.checked_at;
  return found;
end;
$$;
revoke all on function public.pulse_publish_snapshot(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.pulse_publish_snapshot(jsonb,jsonb) to service_role;

do $$
begin
  if not exists (select from vault.secrets where name = 'pulse_staging_job_token') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'pulse_staging_job_token', 'Authenticates the SAGE-Staging Pulse scheduler only');
  end if;
end;
$$;

create function public.pulse_job_authorized(supplied text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select from vault.decrypted_secrets
    where name = 'pulse_staging_job_token' and decrypted_secret = supplied
  );
$$;
revoke all on function public.pulse_job_authorized(text) from public, anon, authenticated;
grant execute on function public.pulse_job_authorized(text) to service_role;

create schema if not exists pulse_internal;
revoke all on schema pulse_internal from public, anon, authenticated;
create function pulse_internal.dispatch()
returns bigint language sql security invoker set search_path = '' as $$
  select net.http_post(
    url := 'https://ftebgucyoplxavcduxbc.supabase.co/functions/v1/pulse-collector',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-pulse-job-token',
      (select decrypted_secret from vault.decrypted_secrets where name = 'pulse_staging_job_token')),
    timeout_milliseconds := 65000
  );
$$;
revoke all on function pulse_internal.dispatch() from public, anon, authenticated;
commit;

-- Enable this recurring job after the Edge Function is deployed.
select cron.schedule('sage-pulse-staging-refresh','28 4,16 * * *',
  $job$select pulse_internal.dispatch()$job$);
