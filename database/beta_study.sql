-- One small usability study. No passive activity collection.
create table fusein_private.study_gate(
 singleton boolean primary key default true check(singleton),
 invite uuid not null default gen_random_uuid(),
 accepting boolean not null default true
);
insert into fusein_private.study_gate default values;
create table fusein_private.study_members(
 member uuid primary key references public.profiles(id) on delete cascade,
 track text not null check(track in ('Source','Design','Teach','Supply','Learn','Careers','Hire','Explore')),
 joined_at timestamptz not null default now(),
 answered_at timestamptz,
 outcome text check(outcome in ('Completed','Partial','Blocked')),
 ease smallint check(ease between 1 and 5),
 device text check(device in ('Phone','Tablet','Computer')),
 note text check(length(note)<=600)
);
alter table fusein_private.study_gate enable row level security;
alter table fusein_private.study_members enable row level security;
revoke all on fusein_private.study_gate,fusein_private.study_members from public,anon,authenticated;

create function fusein_private.study(op text,payload jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); gate fusein_private.study_gate; row_data fusein_private.study_members; n int;
begin
 if not fusein_private.allowed(false) then return null; end if;
 if op in ('overview','pause','resume','rotate') then
  if not fusein_private.allowed(true) then return null; end if;
  if op='rotate' then update fusein_private.study_gate set invite=gen_random_uuid() where singleton;
  elsif op in ('pause','resume') then update fusein_private.study_gate set accepting=(op='resume') where singleton; end if;
  select * into gate from fusein_private.study_gate;
  return jsonb_build_object('accepting',gate.accepting,'invite',gate.invite,'capacity',20,
    'results',coalesce((select jsonb_agg(jsonb_build_object('track',track,'outcome',outcome,'ease',ease,'device',device,'note',note) order by answered_at desc nulls last)
      from fusein_private.study_members),'[]'::jsonb));
 end if;
 if op='join' then
  if fusein_private.allowed(true) or not exists(select from public.profiles where id=actor) then return null; end if;
  select * into gate from fusein_private.study_gate where singleton for update;
  if not gate.accepting or gate.invite::text is distinct from payload->>'invite' or payload->>'consent' is distinct from 'yes' then return null;end if;
  select count(*) into n from fusein_private.study_members;
  if n>=20 then return null;end if;
  insert into fusein_private.study_members(member,track) values(actor,payload->>'track') on conflict do nothing;
 elsif op='answer' then
  if payload->>'outcome' is null or payload->>'ease' is null or payload->>'device' is null then return null;end if;
  update fusein_private.study_members set answered_at=now(),outcome=payload->>'outcome',ease=(payload->>'ease')::smallint,
    device=payload->>'device',note=coalesce(payload->>'note','') where member=actor;
  if not found then return null;end if;
 elsif op='leave' then
  delete from fusein_private.study_members where member=actor;
  return jsonb_build_object('active',false);
 elsif op is distinct from 'state' then return null;end if;
 select * into row_data from fusein_private.study_members where member=actor;
 if not found then return jsonb_build_object('active',false);end if;
 return (to_jsonb(row_data)-'member')||jsonb_build_object('active',true);
end $$;
create function public.sage_study(op text,payload jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.study($1,$2)
$$;
revoke all on function public.sage_study(text,jsonb),fusein_private.study(text,jsonb) from public,anon;
grant execute on function public.sage_study(text,jsonb),fusein_private.study(text,jsonb) to authenticated;
