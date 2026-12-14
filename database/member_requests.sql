create table public.member_requests(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users on delete cascade,
 topic text not null check(topic in ('Account help','Data access','Delete my account','Report abuse','Feedback')),
 message text not null check(length(trim(message)) between 5 and 1000),
 created_at timestamptz not null default now(),
 status text not null default 'Open' check(status in ('Open','Reviewing','Resolved')),
 response text not null default '' check(length(response)<=1000)
);
create index requests_owner on public.member_requests(owner,created_at desc);
create unique index open_request on public.member_requests(owner,topic) where status<>'Resolved';
alter table public.member_requests enable row level security;
revoke all on public.member_requests from public,anon,authenticated;
grant select,insert(topic,message),update(status,response) on public.member_requests to authenticated;
create policy view_requests on public.member_requests for select to authenticated using(
 (select fusein_private.allowed(true)) or (owner=(select auth.uid()) and (select fusein_private.allowed(false))));
create policy create_request on public.member_requests for insert to authenticated with check(
 owner=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy resolve_request on public.member_requests for update to authenticated using((select fusein_private.allowed(true)));

-- Clean up only internal handle grants when Auth removes a username account.
create function fusein_private.drop_handle_grant() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from fusein_private.invites where email=old.handle||'@members.fusein.invalid' and not founder;
 return old;
end $$;
revoke all on function fusein_private.drop_handle_grant() from public,anon,authenticated;
create trigger unregister after delete on fusein_private.handles for each row execute function fusein_private.drop_handle_grant();

create function fusein_private.case_handle(ticket uuid) returns text language sql stable security definer set search_path='' as $$
 select coalesce('@'||h.handle, p.name,'Email member')
 from public.member_requests m left join fusein_private.handles h on h.user_id=m.owner
 left join public.profiles p on p.id=m.owner where m.id=ticket and fusein_private.allowed(true)
$$;
create function public.case_member(public.member_requests) returns text language sql stable security invoker set search_path='' as $$
 select fusein_private.case_handle($1.id)
$$;
revoke all on function fusein_private.case_handle(uuid),public.case_member(public.member_requests) from public,anon;
grant execute on function fusein_private.case_handle(uuid),public.case_member(public.member_requests) to authenticated;
