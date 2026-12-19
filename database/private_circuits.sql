-- Additive private circuit storage for the public site. No Auth or public portfolio migration.
begin;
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

create function public.sage_cohort(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); p fusein_private.cohort_projects%rowtype;
 target uuid:=(payload->>'id')::uuid; peer uuid:=(payload->>'peer')::uuid;
 off_rows integer:=coalesce((payload->>'skip')::integer,0); doc jsonb;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege; end if;
 if off_rows not between 0 and 12000 then return null; end if;
 -- Public portfolio reviews retain their existing authorization path.
 if (op in ('write','project') and exists(select from public.entries where id=target and kind='Portfolio'))
 or (op='remove' and exists(select from fusein_private.project_reviews where id=target))
 then return jsonb_build_object('publicRoute',true);end if;
 if op='create' then
  if coalesce(payload->>'snippet','') not like 'SAGE/1 %' then return null;end if;
  if coalesce(length(trim(payload->>'title')),0) not between 4 and 120
   or coalesce(length(trim(payload->>'details')),0) not between 10 and 1600
   or octet_length(payload::text)>150000 then return null; end if;
  insert into fusein_private.cohort_projects(owner,content) values(actor,payload) returning id into target;
  return jsonb_build_object('id',target);
 elsif op='list' then
  return coalesce((select jsonb_agg(x) from (
   select c.id,c.owner,c.created_at,c.version,c.content->>'projectName' as "projectName",'Portfolio' as kind,c.content->>'title' as title,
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
  return jsonb_build_object('id',p.id,'owner',p.owner,'version',p.version,'privateCircuit',true,'projectName',doc->>'projectName','created_at',p.created_at,'title',doc->>'title',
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

-- Prevent older clients from creating a public circuit through the generic editor.
create function fusein_private.guard_public_circuit() returns trigger
 language plpgsql set search_path='' as $$
begin
 if new.kind='Portfolio' and ltrim(new.snippet) like 'SAGE/1 %' then
  if tg_op='INSERT' or old.snippet is distinct from new.snippet then
   raise exception 'Save circuits privately through Missions';
  end if;
 end if;
 return new;
end $$;
revoke all on function fusein_private.guard_public_circuit() from public,anon,authenticated;
create trigger private_circuit_only before insert or update of snippet,kind on public.entries
 for each row execute function fusein_private.guard_public_circuit();
commit;
