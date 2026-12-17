-- Private text messages. No table privileges or client-selected sender IDs.
create table fusein_private.dm (
 id bigint generated always as identity primary key,
 sender uuid not null references public.profiles on delete cascade,
 recipient uuid not null references public.profiles on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1200),
 created_at timestamptz not null default clock_timestamp(),
 unread boolean not null default true,
 check(sender<>recipient)
);
create index dm_sender on fusein_private.dm(sender,id desc);
create index dm_recipient on fusein_private.dm(recipient,sender,id desc);
create index dm_unread on fusein_private.dm(recipient,sender) where unread;
create table fusein_private.dm_blocks (
 member uuid references public.profiles on delete cascade,
 target uuid references public.profiles on delete cascade,
 primary key(member,target),check(member<>target)
);
create index dm_block_target on fusein_private.dm_blocks(target);
alter table fusein_private.dm enable row level security;
alter table fusein_private.dm_blocks enable row level security;
revoke all on fusein_private.dm,fusein_private.dm_blocks from public,anon,authenticated;

create function fusein_private.direct(mode text,peer uuid,content text,skip_rows int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); mine boolean; theirs boolean; blocked boolean; disabled boolean; result jsonb;
begin
 if actor is null or fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if skip_rows is null or skip_rows not between 0 and 100000 then raise invalid_parameter_value;end if;
 if mode='counts' then
  return (select jsonb_build_object('direct',count(distinct partner),'dmUnread',count(distinct partner) filter(where unread and recipient=actor))
    from (select case when sender=actor then recipient else sender end partner,unread,recipient
     from fusein_private.dm where sender=actor or recipient=actor) m);
 end if;
 if mode='list' then
  with paired as (
   select id,case when sender=actor then recipient else sender end partner,
    unread and recipient=actor as fresh from fusein_private.dm where sender=actor or recipient=actor
  ), summary as (
   select partner,max(id) last_id,bool_or(fresh) fresh from paired group by partner order by last_id desc limit 13 offset skip_rows
  ), items as (
   select p.id,p.name,m.created_at,m.body,m.sender=actor sent,s.fresh from summary s
   join public.profiles p on p.id=s.partner join fusein_private.dm m on m.id=s.last_id order by s.last_id desc
  )
  select coalesce(jsonb_agg(items order by created_at desc),'[]'::jsonb) into result from items;
  return result;
 end if;
 if actor=peer or not exists(select from public.profiles where id=peer) or not exists(select from public.profiles where id=actor) then return null;end if;
 -- Serialize first contact, message limits and blocks, including reciprocal writes.
 perform pg_advisory_xact_lock(hashtext('sage.dm'),hashtext(least(actor,peer)::text));
 perform pg_advisory_xact_lock(hashtext('sage.dm'),hashtext(greatest(actor,peer)::text));
 if mode='block' then insert into fusein_private.dm_blocks values(actor,peer) on conflict do nothing;
 elsif mode='unblock' then delete from fusein_private.dm_blocks where member=actor and target=peer;
 elsif mode not in ('open','send') or mode is null then raise invalid_parameter_value;end if;
 blocked:=exists(select from fusein_private.dm_blocks where member=actor and target=peer);
 disabled:=blocked or exists(select from fusein_private.dm_blocks where member=peer and target=actor);
 mine:=exists(select from fusein_private.dm where sender=actor and recipient=peer);
 theirs:=exists(select from fusein_private.dm where sender=peer and recipient=actor);
 if mode='send' then
  if disabled or (mine and not theirs) then return null;end if;
  if (select count(*) from fusein_private.dm where sender=actor and created_at>now()-interval '1 minute')>=20
    or (not mine and not theirs and (select count(distinct recipient) from fusein_private.dm where sender=actor and created_at>now()-interval '24 hours')>=10)
  then return jsonb_build_object('limited',true);end if;
  insert into fusein_private.dm(sender,recipient,body) values(actor,peer,trim(content));
  mine:=true;
 end if;
 if skip_rows=0 then
  update fusein_private.dm set unread=false where sender=peer and recipient=actor and unread;
 end if;
 select jsonb_build_object('name',(select name from public.profiles where id=peer),'blocked',blocked,'disabled',disabled,
  'waiting',mine and not theirs,'intro',not mine and not theirs,'request',theirs and not mine,
  'rows',coalesce(jsonb_agg(m order by m.id desc),'[]'::jsonb)) into result
 from (select id,body,created_at,sender=actor sent from fusein_private.dm
 where (sender=actor and recipient=peer) or (sender=peer and recipient=actor)
 order by id desc limit 31 offset skip_rows) m;
 return result;
end $$;
create function public.sage_direct(mode text,peer uuid,content text,skip_rows int)
returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.direct($1,$2,$3,$4)
$$;
create function public.sage_center(detailed boolean) returns jsonb language sql security invoker set search_path='' as $$
 with data as materialized (select case when detailed then public.sage_activity() else public.member_center() end base,
 fusein_private.direct('counts',null,null,0) dm)
 select base||dm||jsonb_build_object('unread',(base->>'unread')::int+(dm->>'dmUnread')::int,
 'threads',(base->>'threads')::int+(dm->>'direct')::int) from data
$$;
revoke all on function public.sage_center(boolean), public.sage_direct(text,uuid,text,int), fusein_private.direct(text,uuid,text,int) from public,anon;
grant execute on function public.sage_center(boolean), public.sage_direct(text,uuid,text,int), fusein_private.direct(text,uuid,text,int) to authenticated;
