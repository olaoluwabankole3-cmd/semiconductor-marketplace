-- One opaque notification address per profile. No messages or identifiers in broadcasts.
create table fusein_private.inbox_channel(
 member uuid primary key references public.profiles(id) on delete cascade,
 address uuid not null unique default gen_random_uuid()
);
alter table fusein_private.inbox_channel enable row level security;
revoke all on fusein_private.inbox_channel from public,anon,authenticated;
create index dm_recent_incoming on fusein_private.dm(recipient,id desc);
create function fusein_private.inbox_status(peer uuid,subscribe boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); address_id uuid;
begin
 if actor is null or fusein_private.allowed(false) is not true then raise insufficient_privilege; end if;
 if subscribe then
   insert into fusein_private.inbox_channel(member) values(actor) on conflict(member) do nothing;
   select address into address_id from fusein_private.inbox_channel where member=actor;
 end if;
 return jsonb_build_object(
   'address',address_id,
   'dmUnread',(select count(distinct sender) from fusein_private.dm where recipient=actor and unread),
   'incoming',(select id::text from fusein_private.dm where recipient=actor and unread order by id desc limit 1),
   'latest',(select max(id)::text from fusein_private.dm where sender=actor or recipient=actor),
   'thread',(select max(id)::text from fusein_private.dm where (sender=peer and recipient=actor) or (sender=actor and recipient=peer)),
   'pending',exists(select from fusein_private.dm where sender=peer and recipient=actor and unread)
 );
end $$;
create function public.sage_inbox_status(peer uuid,subscribe boolean)
returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.inbox_status($1,$2)
$$;
revoke all on function fusein_private.inbox_status(uuid,boolean), public.sage_inbox_status(uuid,boolean) from public,anon;
grant execute on function fusein_private.inbox_status(uuid,boolean), public.sage_inbox_status(uuid,boolean) to authenticated;
create function fusein_private.wake_inbox() returns trigger language plpgsql security definer set search_path='' as $$
declare dest uuid;
begin
 for dest in select address from fusein_private.inbox_channel where member in (new.recipient,new.sender) loop
   perform realtime.send('{}'::jsonb,'refresh','inbox-'||dest::text,false);
 end loop;
 return new;
exception when others then
 -- A missed refresh is recoverable through reconciliation. A lost message is not.
 return new;
end $$;
revoke all on function fusein_private.wake_inbox() from public,anon,authenticated;
create trigger notify_inbox after insert on fusein_private.dm for each row execute function fusein_private.wake_inbox();
notify pgrst,'reload schema';
alter table fusein_private.dm disable trigger notify_inbox;
