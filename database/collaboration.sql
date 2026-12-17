-- Team designs are not entries. No implicit publishing, scoring or endorsements.
create table fusein_private.design_rooms(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.profiles on delete cascade,
 title text not null check(length(trim(title)) between 3 and 80),
 task text not null check(task in ('alarm','mux','carry','sum','equal')),
 head integer not null default 1,
 updated timestamptz not null default now()
);
create index design_owner on fusein_private.design_rooms(owner);
create table fusein_private.design_people(
 room uuid references fusein_private.design_rooms on delete cascade,
 member uuid references public.profiles on delete cascade,
 accepted boolean not null default false,
 primary key(room,member)
);
create index design_member on fusein_private.design_people(member,accepted);
create table fusein_private.design_versions(
 room uuid references fusein_private.design_rooms on delete cascade,
 rev integer not null, gates jsonb not null check(jsonb_typeof(gates)='array' and jsonb_array_length(gates)<=6 and length(gates::text)<=512),
 author uuid references public.profiles on delete set null,
 summary text not null check(length(trim(summary)) between 3 and 200),
 created timestamptz not null default now(),primary key(room,rev)
);
create index design_version_author on fusein_private.design_versions(author);
create table fusein_private.design_notes(
 id uuid primary key default gen_random_uuid(),
 room uuid not null, rev integer not null,
 author uuid not null references public.profiles on delete cascade,
 body text not null check(length(trim(body)) between 1 and 800),
 created timestamptz not null default now(),
 foreign key(room,rev) references fusein_private.design_versions on delete cascade
);
create index design_notes_author on fusein_private.design_notes(author);
create index design_notes_revision on fusein_private.design_notes(room,rev,created desc);
alter table fusein_private.design_rooms enable row level security;
alter table fusein_private.design_people enable row level security;
alter table fusein_private.design_versions enable row level security;
alter table fusein_private.design_notes enable row level security;
revoke all on fusein_private.design_rooms,fusein_private.design_people,fusein_private.design_versions,fusein_private.design_notes from public,anon,authenticated;

create function fusein_private.design_action(op text,rid uuid,peer uuid,revision integer,task_key text,content text,circuit jsonb,skip_rows int)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); d fusein_private.design_rooms%rowtype; mine boolean; n integer; result jsonb;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if skip_rows is null or skip_rows not between 0 and 12000 then return null;end if;
 if op='list' then
  return jsonb_build_object('rooms',coalesce((select jsonb_agg(x) from (
   select a.id,a.title,a.owner,p.name,a.task,a.owner=actor or b.accepted as active,
    case when a.owner=actor or b.accepted then a.head end as head
   from fusein_private.design_rooms a join public.profiles p on p.id=a.owner
   left join fusein_private.design_people b on b.room=a.id and b.member=actor
   where a.owner=actor or b.member=actor
   order by (a.owner=actor or b.accepted),a.updated desc,a.id limit 31 offset skip_rows
  ) x),'[]'::jsonb));
 elsif op='create' then
  insert into fusein_private.design_rooms(owner,title,task) values(actor,trim(content),task_key) returning id into rid;
  insert into fusein_private.design_versions(room,rev,gates,author,summary) values(rid,1,'[]',actor,'Created project');
  return jsonb_build_object('id',rid);
 end if;
 -- Serialize membership changes with revisions and recheck the current head after waiting.
 select * into d from fusein_private.design_rooms where id=rid for update;
 if not found then return null;end if;
 mine:=actor=d.owner;
 if op='delete' and mine then
  delete from fusein_private.design_rooms where id=rid;
 elsif op='remove' and mine then
  delete from fusein_private.design_people where room=rid and member=peer;
  if not found then return null;end if;
 elsif op='leave' then
  delete from fusein_private.design_people where room=rid and member=actor;
  if not found then return null;end if;
 elsif (op='invite' and mine) or op='accept' then
  if op='accept' then peer:=actor;end if;
  if peer is null or peer=d.owner or not exists(select from public.profiles where id=peer) or exists(
   select from fusein_private.dm_blocks b where (b.member=peer and (b.target=d.owner or b.target in(select member from fusein_private.design_people where room=rid and accepted)))
   or (b.target=peer and (b.member=d.owner or b.member in(select member from fusein_private.design_people where room=rid and accepted)))
  ) then return null;end if;
  if op='invite' then
   if (select count(*) from fusein_private.design_people where room=rid)>=12 then return null;end if;
   insert into fusein_private.design_people(room,member) values(rid,peer) on conflict do nothing;
  else
   update fusein_private.design_people set accepted=true where room=rid and member=actor and not accepted;
  end if;
  if not found then return null;end if;
 elsif not mine and not exists(select from fusein_private.design_people where room=rid and member=actor and accepted) then return null;
 elsif op='save' then
  if revision is distinct from d.head then return jsonb_build_object('conflict',d.head);end if;
  if d.task is distinct from task_key or circuit is null or circuit=(select gates from fusein_private.design_versions where room=rid and rev=d.head) then return null;end if;
  insert into fusein_private.design_versions(room,rev,gates,author,summary) values(rid,d.head+1,circuit,actor,trim(content));
  update fusein_private.design_rooms set head=head+1,updated=clock_timestamp() where id=rid;
  return jsonb_build_object('head',d.head+1);
 elsif op='note' then
  if revision is null or revision not between 1 and d.head then return null;end if;
  insert into fusein_private.design_notes(room,rev,author,body) values(rid,revision,actor,trim(content));
  update fusein_private.design_rooms set updated=clock_timestamp() where id=rid;
 elsif op='read' then
  n:=coalesce(revision,d.head);
  if n not between 1 and d.head then return null;end if;
  select jsonb_build_object('id',rid,'owner',d.owner,'title',d.title,'task',d.task,'head',d.head,
   'revision',n,'gates',v.gates,'summary',v.summary,'author',p.name,'created',v.created,
   'people',(select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'accepted',a.id=d.owner or b.accepted) order by (a.id=d.owner) desc,a.name)
    from public.profiles a left join fusein_private.design_people b on b.room=rid and b.member=a.id
    where a.id=d.owner or (b.member is not null and (mine or b.accepted))),
   'notes',coalesce((select jsonb_agg(x) from (
    select a.name,c.body,c.created from fusein_private.design_notes c join public.profiles a on a.id=c.author
    where c.room=rid and c.rev=n order by c.created desc,c.id limit 11 offset skip_rows
   ) x),'[]'::jsonb))
   into result from fusein_private.design_versions v left join public.profiles p on p.id=v.author where v.room=rid and v.rev=n;
  return result;
 else return null;
 end if;
 return '{}'::jsonb;
end $$;
create function public.sage_design(op text,rid uuid,peer uuid,revision integer,task_key text,content text,circuit jsonb,skip_rows int)
 returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.design_action($1,$2,$3,$4,$5,$6,$7,$8)
$$;
revoke all on function public.sage_design(text,uuid,uuid,int,text,text,jsonb,int),fusein_private.design_action(text,uuid,uuid,int,text,text,jsonb,int) from public,anon;
grant execute on function public.sage_design(text,uuid,uuid,int,text,text,jsonb,int),fusein_private.design_action(text,uuid,uuid,int,text,text,jsonb,int) to authenticated;

create function fusein_private.design_pending() returns int language sql stable security definer set search_path='' as $$
 select count(*)::int from fusein_private.design_people where member=auth.uid() and not accepted and fusein_private.allowed(false)
$$;
revoke all on function fusein_private.design_pending() from public,anon;
grant execute on function fusein_private.design_pending() to authenticated;
create or replace function public.sage_center(detailed boolean) returns jsonb language sql security invoker set search_path='' as $$
 with data as materialized (select case when detailed then public.sage_activity() else public.member_center() end base,
 fusein_private.direct('counts',null,null,0) dm)
 select base||dm||jsonb_build_object('designInvites',fusein_private.design_pending(),'unread',(base->>'unread')::int+(dm->>'dmUnread')::int,
 'threads',(base->>'threads')::int+(dm->>'direct')::int) from data
$$;
-- Blocking between owner and contributor ends direct collaboration.
create function fusein_private.design_block() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from fusein_private.design_people m using fusein_private.design_rooms d where d.id=m.room
 and ((d.owner=new.member and m.member=new.target) or (d.owner=new.target and m.member=new.member));
 return new;
end $$;
revoke all on function fusein_private.design_block() from public,anon,authenticated;
create trigger design_block after insert on fusein_private.dm_blocks for each row execute function fusein_private.design_block();
