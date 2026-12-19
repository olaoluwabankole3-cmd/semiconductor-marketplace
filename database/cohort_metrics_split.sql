-- Apply after cohort_access.sql. Classify controlled fixtures by UUID only.
begin;
create table fusein_private.synthetic_accounts(member uuid primary key references auth.users(id) on delete cascade);
alter table fusein_private.synthetic_accounts enable row level security;
revoke all on fusein_private.synthetic_accounts from public,anon,authenticated;
create or replace function fusein_private.beta_metrics() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare cutoff timestamptz:=statement_timestamp()-interval '168 hours';
begin
 if fusein_private.allowed(true) is not true then return null; end if;
 return (
 with members as materialized (
  select exists(select from fusein_private.synthetic_accounts t where t.member=u.id) as synthetic,u.id,u.created_at,p.id is not null as ready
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
 , summaries as (
 select bucket.synthetic, jsonb_build_object(
  'asof',statement_timestamp(),'registered',count(m.id),
  'newMembers',count(*) filter(where created_at>=cutoff),
  'profiles',count(*) filter(where ready),
  'active',count(days),'returning',count(*) filter(where days>=2),
  'openHelp',(select count(*) from public.member_requests r join members a on r.owner=a.id where a.synthetic=bucket.synthetic and r.status<>'Resolved'),
  'blocked',count(*) filter(where s.outcome='Blocked'),
  'partial',count(*) filter(where s.outcome='Partial'),
  'completed',count(*) filter(where s.outcome='Completed'),
  'projects',(select count(*) from fusein_private.cohort_projects p join members a on a.id=p.owner where a.synthetic=bucket.synthetic and not p.archived),
  'reviews',(select count(*) from fusein_private.cohort_reviews r join members a on a.id=r.reviewer where a.synthetic=bucket.synthetic)) as data
 from (values(false),(true)) bucket(synthetic)
 left join members m on m.synthetic=bucket.synthetic left join engagement e on e.actor=m.id
 left join fusein_private.study_members s on s.member=m.id group by bucket.synthetic
 ) select real.data || jsonb_build_object('synthetic',qa.data) from summaries real cross join summaries qa where not real.synthetic and qa.synthetic
 );
end $$;
commit;
