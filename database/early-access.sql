-- Dedicated FuseIn project only. Review and apply before enabling intake.
begin;
create table public.fusein_inquiries(
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
 name text not null check(char_length(name) between 2 and 100),
 email text not null check(char_length(email) between 3 and 254 and email=lower(email)),
 role text not null check(role in ('early_user','founding_collaborator','investor','industry_partner')),
 focus text not null check(char_length(focus) between 1 and 80),
 company text not null default '' check(char_length(company)<=120),
 pillar text not null check(pillar in ('Network','Academy','Marketplace','Careers','Industry','Multiple / not sure')),
 message text not null default '' check(char_length(message)<=500),
 consent_version text not null, consented_at timestamptz not null,
 status text not null default 'new' check(status in ('new','reviewing','contacted','closed')),
 unique(email,role)
);
create index fusein_inquiries_created on public.fusein_inquiries(created_at desc,id desc);
create index fusein_inquiries_role_status on public.fusein_inquiries(role,status);
alter table public.fusein_inquiries enable row level security;
revoke all on public.fusein_inquiries from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.fusein_inquiries to service_role;
create table public.fusein_rate_buckets(
 key text not null check(key ~ '^[0-9a-f]{64}$'),
 scope text not null check(scope in ('intake','login')),
 bucket timestamptz not null, hits integer not null check(hits>0),
 primary key(key,scope,bucket)
);
alter table public.fusein_rate_buckets enable row level security;
revoke all on public.fusein_rate_buckets from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.fusein_rate_buckets to service_role;
create function public.fusein_rate_limit(p_key text,p_scope text,p_limit integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer; b timestamptz:=date_trunc('hour',now());
begin
 if p_scope not in ('intake','login') or p_limit not between 1 and 20 or p_key !~ '^[0-9a-f]{64}$' then return false; end if;
 delete from public.fusein_rate_buckets where bucket < now()-interval '48 hours';
 insert into public.fusein_rate_buckets(key,scope,bucket,hits) values(p_key,p_scope,b,1)
 on conflict(key,scope,bucket) do update set hits=least(public.fusein_rate_buckets.hits+1,1000000) returning hits into n;
 return n<=p_limit;
end;
$$;
revoke all on function public.fusein_rate_limit(text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.fusein_rate_limit(text,text,integer) to service_role;
commit;
