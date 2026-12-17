-- Enrollment is separate from publication. Scores are derived by replaying circuits.
create table fusein_private.logic_rounds(
 id uuid primary key default gen_random_uuid(),
 sponsor uuid not null unique references public.companies on delete cascade,
 revision uuid not null, task text not null check(task in ('alarm','mux','carry','sum','equal')),
 offer text not null check(offer in ('Portfolio feedback','Mentor conversation')),
 ends timestamptz not null default now()+interval '14 days'
);
create table fusein_private.logic_slots(
 id uuid primary key default gen_random_uuid(),
 board text not null, member uuid not null references public.profiles on delete cascade,
 project uuid not null references public.entries on delete cascade,
 paired uuid unique references fusein_private.logic_slots on delete cascade,
 hosted uuid references fusein_private.logic_rounds on delete cascade,
 unique(board,member)
);
create index logic_slots_project on fusein_private.logic_slots(project);
create index logic_slots_member on fusein_private.logic_slots(member);
create index logic_slots_hosted on fusein_private.logic_slots(hosted);
alter table fusein_private.logic_rounds enable row level security;
alter table fusein_private.logic_slots enable row level security;
revoke all on fusein_private.logic_slots,fusein_private.logic_rounds from public,anon,authenticated;

create function fusein_private.logic_retire() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='companies' then
  delete from fusein_private.logic_rounds where sponsor=old.id;
 else
  delete from fusein_private.logic_slots where project=old.id;
 end if;
 return new;
end $$;
revoke all on function fusein_private.logic_retire() from public,anon,authenticated;
create trigger retire_logic_project after update on public.entries for each row
 when(new.closed or new.snippet is distinct from old.snippet or new.title is distinct from old.title)
 execute function fusein_private.logic_retire();
create trigger retire_logic_company after update on public.companies for each row
 when(new.revision is distinct from old.revision) execute function fusein_private.logic_retire();

create function fusein_private.logic_arena(op text,room text,project_id uuid,partner uuid,task_key text,benefit text,code text)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); company_version uuid; round_id uuid; expected text; teammate uuid;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if op='list' then
  return jsonb_build_object('rounds',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'sponsor',r.sponsor,'name',c.name,'task',r.task,'offer',r.offer,'ends',r.ends) order by r.ends)
   from fusein_private.logic_rounds r join public.companies c on c.id=r.sponsor and c.revision=r.revision
   where c.reviewed_at is not null and r.ends>now()),'[]'::jsonb),
   'eligible',exists(select from public.companies where id=actor and reviewed_at is not null));
 elsif op='host' then
  select revision into company_version from public.companies where id=actor and reviewed_at is not null for update;
  if not found then return null;end if;
  delete from fusein_private.logic_rounds where sponsor=actor and ends<=now();
  insert into fusein_private.logic_rounds(sponsor,revision,task,offer) values(actor,company_version,task_key,benefit)
   on conflict do nothing returning id into round_id;
  if not found then return null;end if;
  return jsonb_build_object('id',round_id);
 elsif op='end' then
  delete from fusein_private.logic_rounds where sponsor=actor and id::text=room;
  if not found then return null;end if;
  return '{}'::jsonb;
 elsif op='leave' then
  delete from fusein_private.logic_slots where board=room and member=actor;
  return '{}'::jsonb;
 end if;
 if room in ('alarm','mux','carry','sum','equal') then expected:=room;
 elsif room='relay' then expected:=case when partner is null then 'sum' else 'carry' end;
 else
  select r.id,r.task into round_id,expected from fusein_private.logic_rounds r join public.companies c on r.sponsor=c.id and r.revision=c.revision
   where r.id::text=room and r.ends>now() and c.reviewed_at is not null and (op='read' or r.sponsor<>actor) for share of r;
  if not found then return null;end if;
 end if;
 if op='enter' then
  if task_key is distinct from expected or (partner is not null and room<>'relay') then return null;end if;
  perform from public.entries e where e.id=project_id and e.owner=actor and e.kind='Portfolio' and not e.closed
    and e.snippet=code and split_part(code,chr(10),1)='SAGE/1 '||expected for share;
  if not found then return null;end if;
  if partner is not null then
   select s.member into teammate from fusein_private.logic_slots s where s.id=partner and s.board='relay'
    and s.member<>actor and s.paired is null for update;
   if not found or exists(select from fusein_private.dm_blocks b where (b.member=actor and b.target=teammate) or (b.member=teammate and b.target=actor)) then return null;end if;
  end if;
  insert into fusein_private.logic_slots(board,member,project,paired,hosted) values(room,actor,project_id,partner,round_id) on conflict do nothing;
  if not found then return null;end if;
  return '{}'::jsonb;
 elsif op='read' then
  return jsonb_build_object('task',expected,'rows',coalesce((select jsonb_agg(jsonb_build_object(
   'slot',s.id,'member',s.member,'name',p.name,'paired',s.paired,'id',e.id,'kind',e.kind,'title',e.title,'snippet',e.snippet))
   from fusein_private.logic_slots s join public.entries e on e.id=s.project and e.owner=s.member join public.profiles p on p.id=s.member
   where s.board=room and not e.closed and not e.review_hold),'[]'::jsonb));
 end if;
 return null;
end $$;
create function public.sage_logic_arena(op text,room text,project_id uuid,partner uuid,task_key text,benefit text,code text)
 returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.logic_arena($1,$2,$3,$4,$5,$6,$7)
$$;
revoke all on function public.sage_logic_arena(text,text,uuid,uuid,text,text,text),fusein_private.logic_arena(text,text,uuid,uuid,text,text,text) from public,anon;
grant execute on function public.sage_logic_arena(text,text,uuid,uuid,text,text,text),fusein_private.logic_arena(text,text,uuid,uuid,text,text,text) to authenticated;
