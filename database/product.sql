create schema fusein_private;
revoke all on schema fusein_private from public;
grant usage on schema fusein_private to anon, authenticated;
create table fusein_private.gateway (digest text primary key);
create table fusein_private.invites (
 email text primary key check(email=lower(email)), founder boolean not null default false
);
alter table fusein_private.gateway enable row level security;
alter table fusein_private.invites enable row level security;
revoke all on all tables in schema fusein_private from public,anon,authenticated;

-- Bind requests to the server and a still-active verified Auth session.
create function fusein_private.server_ok() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from fusein_private.gateway where digest=encode(sha256(convert_to(
 current_setting('request.headers',true)::jsonb->>'x-fusein-server','UTF8')),'hex'))
$$;
create function fusein_private.allowed(admin_only boolean) returns boolean language sql stable security definer set search_path='' as $$
 select fusein_private.server_ok() and exists(
 select from auth.users u join auth.sessions s on s.user_id=u.id
 join fusein_private.invites i on lower(u.email)=i.email
 where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
 and s.id=(auth.jwt()->>'session_id')::uuid and (s.not_after is null or s.not_after>now())
 and (not admin_only or i.founder))
$$;
create function public.member_access(admin_only boolean) returns boolean language sql stable security invoker set search_path='' as $$
 select fusein_private.allowed(admin_only)
$$;
revoke all on function public.member_access(boolean) from public,anon;
grant execute on function public.member_access(boolean) to authenticated;

-- Keep V7 service-only rate counter private behind a constrained wrapper.
create function fusein_private.check_rate(p_key text,p_scope text,p_limit int) returns boolean
 language plpgsql security definer set search_path='' as $$
begin
 if not fusein_private.server_ok() then return false; end if;
 return public.fusein_rate_limit(p_key,p_scope,p_limit);
end $$;
create function public.gateway_rate(p_key text,p_scope text,p_limit int) returns boolean
 language sql security invoker set search_path='' as $$
 select fusein_private.check_rate(p_key,p_scope,p_limit)
$$;
revoke all on function public.gateway_rate(text,text,int) from public,authenticated;
grant execute on function public.gateway_rate(text,text,int) to anon;
revoke execute on all functions in schema fusein_private from public,anon,authenticated;
grant execute on function fusein_private.check_rate(text,text,int),fusein_private.server_ok() to anon;
grant execute on function fusein_private.allowed(boolean) to authenticated;

grant insert(name,email,role,focus,company,pillar,message,consent_version,consented_at) on public.fusein_inquiries to anon;
create policy intake on public.fusein_inquiries for insert to anon with check ((select fusein_private.server_ok()));
grant select,delete,update(status) on public.fusein_inquiries to authenticated;
create policy founder on public.fusein_inquiries for all to authenticated using ((select fusein_private.allowed(true)));

create table public.profiles(
 id uuid primary key default auth.uid() references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 2 and 80),
 headline text not null check(length(trim(headline)) between 3 and 120),
 skills text not null check(length(trim(skills)) between 2 and 240),
 bio text not null default '' check(length(bio)<=800),
 created_at timestamptz not null default now()
);
create table public.entries(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references public.profiles on delete cascade,
 kind text not null check(kind in ('Portfolio','Request','Service','IP','Academy','Careers','Industry')),
 title text not null check(length(trim(title)) between 4 and 120),
 details text not null check(length(trim(details)) between 10 and 1600),
 link text not null default '' check(link='' or (link ~ '^https://[^/ ]+' and length(link)<=500)),
 closed boolean not null default false, created_at timestamptz not null default now()
);
create index entries_owner on public.entries(owner);
create index entries_kind on public.entries(kind,created_at desc);
create table public.proposals(
 id uuid primary key default gen_random_uuid(),
 entry uuid not null references public.entries on delete cascade,
 sender uuid not null default auth.uid() references public.profiles on delete cascade,
 message text not null check(length(trim(message)) between 10 and 1200),
 created_at timestamptz not null default now(), unique(entry,sender)
);
create index proposals_sender on public.proposals(sender);
alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.proposals enable row level security;
revoke all on public.profiles,public.entries,public.proposals from public,anon,authenticated;
grant select on public.profiles,public.entries,public.proposals to authenticated;
grant insert(id,name,headline,skills,bio),update(id,name,headline,skills,bio) on public.profiles to authenticated;
grant insert(kind,title,details,link),update(closed),delete on public.entries to authenticated;
grant insert(entry,message),delete on public.proposals to authenticated;
create policy directory on public.profiles for select to authenticated using ((select fusein_private.allowed(false)));
create policy own_profile on public.profiles for insert to authenticated with check (id=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy edit_profile on public.profiles for update to authenticated using (id=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy catalogue on public.entries for select to authenticated using ((select fusein_private.allowed(false)));
create policy author on public.entries for all to authenticated using (owner=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy participants on public.proposals for select to authenticated using (
 (select fusein_private.allowed(false)) and (sender=(select auth.uid()) or exists(select from public.entries e where e.id=entry and e.owner=(select auth.uid()))));
create policy respond on public.proposals for insert to authenticated with check (
 (select fusein_private.allowed(false)) and sender=(select auth.uid()) and exists(
 select from public.entries e where e.id=entry and not e.closed and e.owner<>(select auth.uid()) and e.kind<>'Portfolio'));
create policy withdraw on public.proposals for delete to authenticated using (sender=(select auth.uid()) and (select fusein_private.allowed(false)));
