begin;
create table fusein_private.milestone_files(
 id uuid primary key default gen_random_uuid(),
 proposal uuid not null references public.proposals(id) on delete cascade,
 step integer not null check(step between 0 and 5),
 revision integer not null check(revision between 1 and 12),
 filename text not null check(filename ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}[.](sv|svh|v|vh|vhd|vhdl|txt|mem|hex|vcd|sdc)$'),
 payload bytea not null check(octet_length(payload) between 1 and 98304),
 decision text not null default 'In review' check(decision in ('In review','Changes requested','Approved')),
 created_at timestamptz not null default now(),
 unique(proposal,step,revision)
);
alter table fusein_private.milestone_files enable row level security;
revoke all on fusein_private.milestone_files from public,anon,authenticated;
-- Keep version status aligned even when the existing project step RPC is used.
create function fusein_private.mark_file_decision() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.pending_review and not new.pending_review and old.chosen then
  update fusein_private.milestone_files set decision=case when new.checkpoint>old.checkpoint then 'Approved' else 'Changes requested' end
  where proposal=old.id and step=old.checkpoint and decision='In review';
 end if;
 return new;
end $$;
revoke all on function fusein_private.mark_file_decision() from public,anon,authenticated;
create trigger milestone_decision after update of pending_review on public.proposals
for each row execute function fusein_private.mark_file_decision();

-- Only this function can read the private payload. Never expose a storage URL.
create function fusein_private.handover(bid uuid,op text,params jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); f fusein_private.milestone_files; data bytea; idx int; rev int;
begin
 if actor is null or fusein_private.allowed(false) is not true then return null;end if;
 if op='submit' then
  if not exists(select from public.proposals p where p.id=bid and p.sender=actor and p.chosen and p.stage='In progress' and not p.pending_review) then return null;end if;
  idx:=(params->>'step')::int;
  if length(params->>'data')>131072 or params->>'name' is null or params->>'data' is null then return null;end if;
  data:=decode(params->>'data','base64');
  if octet_length(data) not between 1 and 98304 or convert_from(data,'UTF8') ~ E'[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]' then return null;end if;
  perform pg_advisory_xact_lock(817348560);
  select count(*)+1 into rev from fusein_private.milestone_files where proposal=bid and step=idx;
  if rev>12 or (select coalesce(sum(octet_length(payload)),0) from fusein_private.milestone_files)+octet_length(data)>25165824 then return null;end if;
  if fusein_private.project_step(bid,'submit',idx,params->>'note') is not true then return null;end if;
  insert into fusein_private.milestone_files(proposal,step,revision,filename,payload)
  values(bid,idx,rev,params->>'name',data);
  return 'true'::jsonb;
 end if;
 if not exists(select from public.proposals p join public.entries e on e.id=p.entry
   where p.id=bid and p.chosen and e.assigned and e.kind='Request' and actor in (e.owner,p.sender)) then return null;end if;
 if op='list' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.filename,'step',m.step,'revision',m.revision,
   'bytes',octet_length(m.payload),'decision',m.decision,'sha256',encode(sha256(m.payload),'hex')) order by m.step desc,m.revision desc),'[]'::jsonb)
   from fusein_private.milestone_files m where m.proposal=bid);
 elsif op='download' then
  select * into f from fusein_private.milestone_files where proposal=bid and id=(params->>'file')::uuid;
  if not found then return null;end if;
  return jsonb_build_object('name',f.filename,'data',encode(f.payload,'base64'),'sha256',encode(sha256(f.payload),'hex'));
 end if;
 return null;
end $$;
create function public.sage_handover(bid uuid,op text,params jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select fusein_private.handover($1,$2,$3) $$;
revoke all on function public.sage_handover(uuid,text,jsonb),fusein_private.handover(uuid,text,jsonb) from public,anon;
grant execute on function public.sage_handover(uuid,text,jsonb),fusein_private.handover(uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
