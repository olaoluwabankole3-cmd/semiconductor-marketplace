-- Opt-in migration for an isolated cohort after cohort_review_metrics.sql.
-- Private projects never enter the general feed or its privileged search functions.
begin;
create table fusein_private.cohort_invites(
 digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null default now()+interval '7 days',
 used_at timestamptz
);
alter table fusein_private.cohort_invites enable row level security;
revoke all on fusein_private.cohort_invites from public,anon,authenticated;

create function public.sage_issue_invite(proof text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if fusein_private.allowed(true) is not true then raise insufficient_privilege; end if;
 insert into fusein_private.cohort_invites(digest) values(proof);
 return true;
end $$;
revoke all on function public.sage_issue_invite(text) from public,anon;
grant execute on function public.sage_issue_invite(text) to authenticated;

create function public.sage_invite_available(proof text) returns boolean
language sql security definer set search_path='' as $$
 select exists(select from fusein_private.cohort_invites where digest=proof and used_at is null and expires_at>now())
$$;
revoke all on function public.sage_invite_available(text) from public,anon,authenticated;
grant execute on function public.sage_invite_available(text) to service_role;

-- Auth and invite consumption commit together. Only the admin API sets app_metadata.
create or replace function fusein_private.admit_cohort() returns trigger
language plpgsql security definer set search_path='' as $$
declare proof text;
begin
 -- GoTrue may populate app_metadata after its initial INSERT. Read the final
 -- row before commit. A missing or already consumed code rolls back Auth too.
 select raw_app_meta_data->>'sage_invite' into proof from auth.users where id=new.id;
 update fusein_private.cohort_invites set used_at=clock_timestamp()
 where digest=proof and used_at is null and expires_at>clock_timestamp();
 if not found then raise exception 'A valid invitation is required'; end if;
 return null;
end $$;
revoke all on function fusein_private.admit_cohort() from public,anon,authenticated;
create constraint trigger sage_admission after insert on auth.users deferrable initially deferred
 for each row execute function fusein_private.admit_cohort();

create table fusein_private.cohort_projects(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.profiles on delete cascade,
 version uuid not null default gen_random_uuid(),
 created_at timestamptz not null default clock_timestamp(),
 content jsonb not null,
 archived boolean not null default false
);
create table fusein_private.cohort_access(
 project uuid references fusein_private.cohort_projects on delete cascade,
 member uuid references public.profiles on delete cascade,
 primary key(project,member)
);
create table fusein_private.cohort_reviews(
 like fusein_private.project_reviews including defaults including constraints including indexes,
 foreign key(project) references fusein_private.cohort_projects on delete cascade,
 foreign key(reviewer) references public.profiles on delete cascade
);
alter table fusein_private.cohort_projects enable row level security;
alter table fusein_private.cohort_access enable row level security;
alter table fusein_private.cohort_reviews enable row level security;
revoke all on fusein_private.cohort_projects,fusein_private.cohort_access,fusein_private.cohort_reviews from public,anon,authenticated;

-- Move existing records with their original IDs. Abort instead of cascading through other data.
lock table public.entries,fusein_private.project_reviews in share row exclusive mode;
do $$
declare fk record; linked boolean;
begin
 for fk in select c.conrelid::regclass as rel,a.attname as col from pg_constraint c
  join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
  where c.contype='f' and c.confrelid='public.entries'::regclass
  and c.conrelid<>'fusein_private.project_reviews'::regclass loop
  execute format('select exists(select from %s d join public.entries e on d.%I=e.id where e.kind=''Portfolio'')',fk.rel,fk.col) into linked;
  if linked then raise exception 'Portfolio dependencies require explicit migration: %',fk.rel; end if;
 end loop;
end $$;
insert into fusein_private.cohort_projects(id,owner,version,created_at,content,archived)
 select id,owner,review_version,created_at,to_jsonb(e),closed or review_hold from public.entries e where kind='Portfolio';
insert into fusein_private.cohort_reviews
 select r.* from fusein_private.project_reviews r join fusein_private.cohort_projects p on p.id=r.project;
delete from public.entries where kind='Portfolio';
alter table public.entries add constraint cohort_private_portfolio check(kind<>'Portfolio');

create function public.sage_cohort(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); p fusein_private.cohort_projects%rowtype;
 target uuid:=(payload->>'id')::uuid; peer uuid:=(payload->>'peer')::uuid;
 off_rows integer:=coalesce((payload->>'skip')::integer,0); doc jsonb;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege; end if;
 if off_rows not between 0 and 12000 then return null; end if;
 if op='create' then
  if coalesce(length(trim(payload->>'title')),0) not between 4 and 120
   or coalesce(length(trim(payload->>'details')),0) not between 10 and 1600
   or octet_length(payload::text)>150000 then return null; end if;
  insert into fusein_private.cohort_projects(owner,content) values(actor,payload) returning id into target;
  return jsonb_build_object('id',target);
 elsif op='list' then
  return coalesce((select jsonb_agg(x) from (
   select c.id,c.owner,c.created_at,'Portfolio' as kind,c.content->>'title' as title,
    c.content->>'details' as details,c.content->>'snippet' as snippet,jsonb_build_object('name',a.name) profiles
   from fusein_private.cohort_projects c join public.profiles a on a.id=c.owner
   where not c.archived and (target is null or c.owner=target)
    and (target is not null or c.content->>'snippet' like 'SAGE/1 '||coalesce(payload->>'key','')||'%')
    and (c.owner=actor or exists(select from fusein_private.cohort_access g where g.project=c.id and g.member=actor))
   order by c.created_at desc,c.id limit 13 offset off_rows
  ) x),'[]'::jsonb);
 elsif op='remove' then
  delete from fusein_private.cohort_reviews r using fusein_private.cohort_access g
   where r.id=target and r.reviewer=actor and g.project=r.project and g.member=actor;
  if not found then return null; end if;
  return '{}'::jsonb;
 end if;
 select * into p from fusein_private.cohort_projects where id=target and not archived for update;
 if not found then return null; end if;
 if op in ('access','add','revoke') then
  if actor<>p.owner then return null; end if;
  if op='add' then
   if peer is null or peer=actor or not exists(select from public.profiles where id=peer)
    or exists(select from fusein_private.dm_blocks b where (b.member=actor and b.target=peer) or (b.member=peer and b.target=actor))
    then return null; end if;
   insert into fusein_private.cohort_access values(p.id,peer) on conflict do nothing;
  elsif op='revoke' then
   delete from fusein_private.cohort_access g where g.project=p.id and g.member=peer;
  end if;
  return jsonb_build_object('people',coalesce((select jsonb_agg(x) from (
   select a.id,a.name,a.headline,g.member is not null as selected from public.profiles a
    left join fusein_private.cohort_access g on g.project=p.id and g.member=a.id
    where a.id<>actor order by a.name,a.id
  ) x),'[]'::jsonb));
 end if;
 if actor<>p.owner and not exists(select from fusein_private.cohort_access g where g.member=actor and g.project=p.id)
 then return null; end if;
 if op='write' then
  if actor=p.owner or (payload->>'version')::uuid is distinct from p.version
   or exists(select from fusein_private.dm_blocks b where (b.member=actor and b.target=p.owner) or (b.member=p.owner and b.target=actor))
   then return null; end if;
  insert into fusein_private.cohort_reviews(project,reviewer,skill,note,endorsed)
   values(p.id,actor,payload->>'skill',trim(payload->>'note'),(payload->>'endorsed')::boolean)
   on conflict do nothing;
  if not found then return null; end if;
  return '{}'::jsonb;
 elsif op='project' then
  doc:=p.content;
  return jsonb_build_object('id',p.id,'owner',p.owner,'version',p.version,'title',doc->>'title',
   'details',doc->>'details','snippet',doc->>'snippet','link',doc->>'link','tooling',doc->>'tooling',
   'outcome',doc->>'outcome','contribution',doc->>'contribution',
   'canReview',actor<>p.owner and not exists(select from fusein_private.cohort_reviews r where r.project=p.id and r.reviewer=actor),
   'reviews',coalesce((select jsonb_agg(x) from (
    select r.id,r.reviewer,a.name,r.skill,r.note,r.endorsed,r.created_at
    from fusein_private.cohort_reviews r join public.profiles a on a.id=r.reviewer
    where r.project=p.id order by r.created_at desc,r.id limit 11 offset off_rows
   ) x),'[]'::jsonb));
 end if;
 return null;
end $$;
revoke all on function public.sage_cohort(text,jsonb) from public,anon;
grant execute on function public.sage_cohort(text,jsonb) to authenticated;

-- Apply after beta_metrics.sql and reputation.sql. Keep the existing function grants.
-- Aggregate existing records only. No visit logs or private message data.
create or replace function fusein_private.beta_metrics() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare cutoff timestamptz:=statement_timestamp()-interval '168 hours';
begin
 if fusein_private.allowed(true) is not true then return null; end if;
 return (
 with members as materialized (
  select u.id,u.created_at,p.id is not null as ready
  from auth.users u join fusein_private.invites i on i.email=lower(u.email)
  left join public.profiles p on p.id=u.id
  where not i.founder and i.revoked_at is null and u.email_confirmed_at is not null
   and not u.is_anonymous and u.deleted_at is null
 ), actions as (
  select owner as actor,created_at as ts from public.entries
  union all select reviewer,created_at from fusein_private.project_reviews
  union all select owner,created_at from fusein_private.cohort_projects
  union all select reviewer,created_at from fusein_private.cohort_reviews
  union all select author,created_at from public.discussion
  union all select member,created_at from public.appreciations
  union all select member,created_at from public.follows
 ), engagement as (
  select actor,count(distinct (ts at time zone 'UTC')::date) as days
  from actions where ts>=cutoff group by actor
 )
 select jsonb_build_object(
  'asof',statement_timestamp(),'registered',count(*),
  'newMembers',count(*) filter(where created_at>=cutoff),
  'profiles',count(*) filter(where ready),
  'active',count(days),'returning',count(*) filter(where days>=2),
  'openHelp',(select count(*) from public.member_requests r join members a on r.owner=a.id where r.status<>'Resolved'),
  'blocked',count(*) filter(where s.outcome='Blocked'),
  'partial',count(*) filter(where s.outcome='Partial'),
  'completed',count(*) filter(where s.outcome='Completed'))
 from members m left join engagement e on e.actor=m.id
 left join fusein_private.study_members s on s.member=m.id
 );
end $$;

commit;
