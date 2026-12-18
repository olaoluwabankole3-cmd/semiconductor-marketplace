-- Aggregate existing records only. No visit logs or private message data.
create function fusein_private.beta_metrics() returns jsonb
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
create function public.sage_beta_metrics() returns jsonb language sql stable security invoker set search_path='' as $$
 select fusein_private.beta_metrics()
$$;
revoke all on function public.sage_beta_metrics(),fusein_private.beta_metrics() from public,anon;
grant execute on function public.sage_beta_metrics(),fusein_private.beta_metrics() to authenticated;
