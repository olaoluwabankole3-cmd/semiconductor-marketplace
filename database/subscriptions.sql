-- One account per managed company. Never accept plan, dates, price or identity from the browser.
create table fusein_private.team_subscriptions(
 company uuid primary key references public.companies on delete cascade,
 started timestamptz, expires timestamptz, cancelled timestamptz,
 interested boolean not null default false,
 check ((started is null and expires is null and cancelled is null) or
   (started is not null and expires is not null and expires>started and (cancelled is null or cancelled>=started)))
);
alter table fusein_private.team_subscriptions enable row level security;
revoke all on fusein_private.team_subscriptions from public,anon,authenticated;

create function fusein_private.team_plan(op text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); company_name text; reviewed boolean; sub fusein_private.team_subscriptions%rowtype;
 status text; instant timestamptz:=statement_timestamp(); report jsonb;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if op='metrics' then
  if fusein_private.allowed(true) is not true then raise insufficient_privilege;end if;
  return (select jsonb_build_object(
   'eligible',count(*) filter(where c.reviewed_at is not null),
   'started',count(s.started),
   'active',count(*) filter(where c.reviewed_at is not null and s.expires>instant and s.cancelled is null),
   'paused',count(*) filter(where c.reviewed_at is null and s.expires>instant and s.cancelled is null),
   'cancelled',count(*) filter(where s.cancelled is not null and s.expires>instant),
   'expired',count(*) filter(where s.expires<=instant),
   'interested',count(*) filter(where s.interested)
  ) from public.companies c left join fusein_private.team_subscriptions s on s.company=c.id);
 end if;
 if op not in ('state','start','cancel','resume','interest','withdraw','report') or op is null then return null;end if;
 select c.name,c.reviewed_at is not null into company_name,reviewed from public.companies c where c.id=actor for update;
 if not found then
  if op='state' then return jsonb_build_object('status','free','reviewed',false);end if;
  return null;
 end if;
 if op in ('start','interest','resume','report') and not reviewed then return null;end if;
 if op='start' then
  insert into fusein_private.team_subscriptions(company,started,expires) values(actor,instant,instant+interval '30 days')
   on conflict(company) do update set started=excluded.started,expires=excluded.expires
   where team_subscriptions.started is null;
 elsif op='cancel' then
  update fusein_private.team_subscriptions set cancelled=instant where company=actor and expires>instant and cancelled is null;
 elsif op='resume' then
  update fusein_private.team_subscriptions set cancelled=null where company=actor and expires>instant and cancelled is not null;
 elsif op='interest' then
  insert into fusein_private.team_subscriptions(company,interested) values(actor,true)
   on conflict(company) do update set interested=true;
 elsif op='withdraw' then
  update fusein_private.team_subscriptions set interested=false where company=actor;
 end if;
 select * into sub from fusein_private.team_subscriptions where company=actor;
 status:=case when sub.started is null then 'free' when sub.expires<=instant then 'expired'
  when sub.cancelled is not null then 'cancelled' when not reviewed then 'paused' else 'trial' end;
 if op='report' then
  if status<>'trial' then return null;end if;
  -- Count one row per current revision. Changes requested take precedence, as in the team hub.
  with projects as (
   select d.department,d.id,d.head,d.updated,count(r.reviewer) decisions,
    coalesce(bool_or(r.verdict='Changes requested'),false) changes
   from fusein_private.design_rooms d left join fusein_private.org_decisions r on r.room=d.id and r.rev=d.head
   where d.owner=actor and d.department is not null group by d.id
  ), roster as (
   select department,count(*) filter(where accepted and job='Engineer') engineers,
    count(*) filter(where accepted and job='Reviewer') reviewers
   from fusein_private.org_roles where company=actor group by department
  ), summary as (
   select unit,coalesce(max(t.engineers),0) engineers,coalesce(max(t.reviewers),0) reviewers,
    count(p.id) projects,coalesce(sum(p.head),0) revisions,
    count(p.id) filter(where p.decisions=0) pending,
    count(p.id) filter(where p.changes) changes,
    count(p.id) filter(where p.decisions>0 and not p.changes) approved
   from unnest(array['Design','Verification','Systems','Research']) a(unit)
   left join roster t on t.department=unit left join projects p on p.department=unit group by unit
  )
  select jsonb_agg(summary order by unit) into report from summary;
 end if;
 return jsonb_build_object('company',company_name,'reviewed',reviewed,'status',status,'started',sub.started,
   'expires',sub.expires,'interested',coalesce(sub.interested,false),'report',report,'asof',instant);
end $$;
create function public.sage_team_plan(op text) returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.team_plan($1)
$$;
revoke all on function public.sage_team_plan(text),fusein_private.team_plan(text) from public,anon;
grant execute on function public.sage_team_plan(text),fusein_private.team_plan(text) to authenticated;
