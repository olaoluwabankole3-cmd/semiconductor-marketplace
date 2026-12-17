-- Only newly created company rooms get a department. Personal rooms stay independent.
alter table fusein_private.design_rooms add column department text
 check(department in ('Design','Verification','Systems','Research'));
create table fusein_private.org_roles(
 company uuid references public.companies on delete cascade,
 person uuid references public.profiles on delete cascade,
 department text not null check(department in ('Design','Verification','Systems','Research')),
 job text not null check(job in ('Engineer','Reviewer')),
 accepted boolean not null default false,
 primary key(company,person),check(company<>person)
);
create index org_member on fusein_private.org_roles(person,accepted);
create table fusein_private.org_decisions(
 room uuid not null,rev int not null,reviewer uuid references public.profiles on delete cascade,
 verdict text not null check(verdict in ('Approved','Changes requested')),
 note text not null check(length(trim(note)) between 10 and 500),
 created timestamptz not null default clock_timestamp(),
 primary key(room,rev,reviewer),
 foreign key(room,rev) references fusein_private.design_versions on delete cascade
);
create index org_reviewer on fusein_private.org_decisions(reviewer);
alter table fusein_private.org_roles enable row level security;
alter table fusein_private.org_decisions enable row level security;
revoke all on fusein_private.org_roles,fusein_private.org_decisions from public,anon,authenticated;

create function fusein_private.org_cleanup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='org_roles' then
  delete from fusein_private.design_people p using fusein_private.design_rooms d
   where p.room=d.id and d.department is not null and d.owner=old.company and p.member=old.person;
  return old;
 elsif tg_table_name='companies' then
  delete from fusein_private.org_roles where company=old.id and not accepted;
 else
  delete from fusein_private.org_roles where (company=new.member and person=new.target) or (company=new.target and person=new.member);
 end if;
 return new;
end $$;
revoke all on function fusein_private.org_cleanup() from public,anon,authenticated;
create trigger org_exit after delete on fusein_private.org_roles for each row execute function fusein_private.org_cleanup();
create trigger org_block after insert on fusein_private.dm_blocks for each row execute function fusein_private.org_cleanup();
create trigger org_changed after update on public.companies for each row when(new.revision is distinct from old.revision) execute function fusein_private.org_cleanup();

create function fusein_private.org_action(op text,target uuid,unit_name text,job_name text,details text,task_key text,ver int)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); rid uuid; d fusein_private.design_rooms%rowtype; active boolean;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if op='hub' then
  return jsonb_build_object(
   'company',(select jsonb_build_object('name',c.name,'reviewed',c.reviewed_at is not null) from public.companies c where c.id=actor),
   'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.person,'name',p.name,'job',m.job,'unit',m.department,'accepted',m.accepted) order by m.department,p.name)
    from fusein_private.org_roles m join public.profiles p on p.id=m.person where m.company=actor),'[]'::jsonb),
   'teams',coalesce((select jsonb_agg(jsonb_build_object('id',m.company,'name',c.name,'job',m.job,'unit',m.department,'accepted',m.accepted,'reviewed',c.reviewed_at is not null) order by m.accepted,c.name)
    from fusein_private.org_roles m join public.companies c on c.id=m.company where m.person=actor),'[]'::jsonb),
   'projects',coalesce((select jsonb_agg(x) from (
    select r.id,r.title,r.department,r.head,r.owner,c.name,p.accepted,
     (select case when bool_or(a.verdict='Changes requested') then 'Changes requested' when count(*)>0 then 'Approved' else 'Awaiting review' end
      from fusein_private.org_decisions a where a.room=r.id and a.rev=r.head) status
    from fusein_private.design_rooms r join public.companies c on c.id=r.owner
    left join fusein_private.design_people p on p.room=r.id and p.member=actor
    where r.department is not null and (r.owner=actor or p.accepted) order by r.updated desc
   ) x),'[]'::jsonb));
 elsif op='leave' or op='remove' then
  delete from fusein_private.org_roles where company=case when op='leave' then target else actor end
    and person=case when op='leave' then actor else target end;
  if not found then return null;end if;
 elsif op in ('invite','accept','create') then
  perform from public.companies where id=case when op='accept' then target else actor end and reviewed_at is not null for update;
  if not found then return null;end if;
  if op='create' then
   if unit_name is null then return null;end if;
   insert into fusein_private.design_rooms(owner,title,task,department) values(actor,trim(details),task_key,unit_name) returning id into rid;
   insert into fusein_private.design_versions(room,rev,gates,author,summary) values(rid,1,'[]',actor,'Created company project');
   return jsonb_build_object('id',rid);
  end if;
  if target is null or target=actor or exists(select from fusein_private.dm_blocks where (member=actor and dm_blocks.target=org_action.target) or (dm_blocks.target=actor and member=org_action.target)) then return null;end if;
  if op='accept' then
   update fusein_private.org_roles set accepted=true where company=target and person=actor and not accepted;
  else
   if not exists(select from public.profiles where id=target) then return null;end if;
   insert into fusein_private.org_roles(company,person,department,job) values(actor,target,unit_name,job_name) on conflict do nothing;
  end if;
  if not found then return null;end if;
 elsif op='decide' then
  select * into d from fusein_private.design_rooms where id=target and department is not null for update;
  if not found or ver is distinct from d.head or d.owner=actor then return null;end if;
  perform from fusein_private.org_roles m join public.companies c on c.id=m.company
   join fusein_private.design_people p on p.member=m.person and p.room=d.id
   join fusein_private.design_versions v on v.room=d.id and v.rev=ver
   where m.company=d.owner and m.person=actor and m.job='Reviewer' and m.accepted and p.accepted and c.reviewed_at is not null
    and v.author is distinct from actor and jsonb_array_length(v.gates)>0 for share of m,p;
  if not found then return null;end if;
  insert into fusein_private.org_decisions(room,rev,reviewer,verdict,note) values(d.id,ver,actor,job_name,trim(details)) on conflict do nothing;
  if not found then return null;end if;
 else return null;
 end if;
 return '{}'::jsonb;
end $$;
create function public.sage_organization(op text,target uuid,unit_name text,job_name text,details text,task_key text,ver int)
 returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.org_action($1,$2,$3,$4,$5,$6,$7)
$$;
revoke all on function public.sage_organization(text,uuid,text,text,text,text,int),fusein_private.org_action(text,uuid,text,text,text,text,int) from public,anon;
grant execute on function public.sage_organization(text,uuid,text,text,text,text,int),fusein_private.org_action(text,uuid,text,text,text,text,int) to authenticated;

-- Keep the existing room logic behind a single authorization boundary.
alter function fusein_private.design_action(text,uuid,uuid,int,text,text,jsonb,int) rename to personal_design;
revoke all on function fusein_private.personal_design(text,uuid,uuid,int,text,text,jsonb,int) from public,anon,authenticated;
create function fusein_private.design_action(op text,rid uuid,peer uuid,revision integer,task_key text,content text,circuit jsonb,skip_rows int)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare d fusein_private.design_rooms%rowtype; actor uuid:=auth.uid(); result jsonb; role_name text; active boolean; n int;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if op in ('create','list') then
  result:=fusein_private.personal_design(op,rid,peer,revision,task_key,content,circuit,skip_rows);
  if op='list' then
   return jsonb_build_object('rooms',coalesce((select jsonb_agg(b.item||jsonb_build_object('department',r.department) order by b.seq)
    from jsonb_array_elements(result->'rooms') with ordinality b(item,seq) join fusein_private.design_rooms r on r.id=(b.item->>'id')::uuid),'[]'::jsonb));
  end if;
  return result;
 end if;
 select * into d from fusein_private.design_rooms where id=rid for update;
 if not found then return null;end if;
 if d.department is not null then
  active:=exists(select from public.companies where id=d.owner and reviewed_at is not null);
  if not active and op not in ('read','remove','delete','leave') then return null;end if;
  if actor=d.owner and op<>'invite' then role_name:='Manager';
  else
   select job into role_name from fusein_private.org_roles where company=d.owner and person=case when op='invite' then peer else actor end and accepted for share;
   if not found then return null;end if;
  end if;
  if op='save' and role_name='Reviewer' then return null;end if;
 end if;
 result:=fusein_private.personal_design(op,rid,peer,revision,task_key,content,circuit,skip_rows);
 if result is null or op<>'read' or d.department is null then return result;end if;
 n:=(result->>'revision')::integer;
 return result||jsonb_build_object('org',jsonb_build_object('department',d.department,'role',role_name,'active',active,
  'canReview',active and role_name='Reviewer' and n=d.head and exists(select from fusein_private.design_versions v where v.room=rid and v.rev=n and v.author is distinct from actor and jsonb_array_length(v.gates)>0)
   and not exists(select from fusein_private.org_decisions a where a.room=rid and a.rev=n and a.reviewer=actor),
  'available',case when actor=d.owner and active then coalesce((select jsonb_agg(jsonb_build_object('id',m.person,'name',p.name,'role',m.job,'unit',m.department) order by p.name)
   from fusein_private.org_roles m join public.profiles p on p.id=m.person where m.company=d.owner and m.accepted and not exists(select from fusein_private.design_people b where b.room=rid and b.member=m.person)),'[]'::jsonb) else '[]'::jsonb end,
  'decisions',coalesce((select jsonb_agg(jsonb_build_object('name',p.name,'verdict',a.verdict,'note',a.note,'created',a.created) order by a.created)
   from fusein_private.org_decisions a join public.profiles p on p.id=a.reviewer where a.room=rid and a.rev=n),'[]'::jsonb)));
end $$;
revoke all on function fusein_private.design_action(text,uuid,uuid,int,text,text,jsonb,int) from public,anon;
grant execute on function fusein_private.design_action(text,uuid,uuid,int,text,text,jsonb,int) to authenticated;
create or replace function public.sage_design(op text,rid uuid,peer uuid,revision integer,task_key text,content text,circuit jsonb,skip_rows int)
 returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.design_action($1,$2,$3,$4,$5,$6,$7,$8)
$$;
create function fusein_private.org_pending() returns int language sql stable security definer set search_path='' as $$
 select count(*)::int from fusein_private.org_roles where person=auth.uid() and not accepted and fusein_private.allowed(false)
$$;
revoke all on function fusein_private.org_pending() from public,anon;
grant execute on function fusein_private.org_pending() to authenticated;
create or replace function public.sage_center(detailed boolean) returns jsonb language sql security invoker set search_path='' as $$
 with data as materialized (select case when detailed then public.sage_activity() else public.member_center() end base,
 fusein_private.direct('counts',null,null,0) dm)
 select base||dm||jsonb_build_object('orgInvites',fusein_private.org_pending(),'designInvites',fusein_private.design_pending(),'unread',(base->>'unread')::int+(dm->>'dmUnread')::int,
 'threads',(base->>'threads')::int+(dm->>'direct')::int) from data
$$;
