-- Curated links have no member author, company, listing or public engagement.
create table public.reading_list(
 member uuid not null default auth.uid() references public.profiles on delete cascade,
 resource text not null check(resource in ('nand','hdl','cocotb','openroad','chips','semi','riscv','arm','synopsys')),
 status text not null check(status in ('Saved','In progress','Done')),
 primary key(member,resource)
);
create table public.activity_cursor(
 member uuid primary key default auth.uid() references public.profiles on delete cascade,
 seen timestamptz not null default now()
);
alter table public.reading_list enable row level security;
alter table public.activity_cursor enable row level security;
revoke all on public.reading_list,public.activity_cursor from public,anon,authenticated;
grant select,insert,update,delete on public.reading_list to authenticated;
grant select,insert,update on public.activity_cursor to authenticated;
create policy own_library on public.reading_list for all to authenticated
 using(member=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy own_cursor on public.activity_cursor for all to authenticated
 using(member=(select auth.uid()) and (select fusein_private.allowed(false)));

create function public.member_center() returns jsonb language sql stable security invoker set search_path='' as $$
 with events as (
 select e.id,e.title,'Comment' as kind,d.created_at as at_time,p.name
 from public.entries e join public.discussion d on e.id=d.entry join public.profiles p on p.id=d.author
 where e.owner=auth.uid() and d.author<>auth.uid()
 union all
 select e.id,e.title,'Like',a.created_at,p.name
 from public.entries e join public.appreciations a on e.id=a.entry join public.profiles p on p.id=a.member
 where e.owner=auth.uid() and a.member<>auth.uid()
 ), recent as (
 select *,at_time>coalesce((select seen from public.activity_cursor),'-infinity'::timestamptz) as fresh
 from events order by at_time desc,id limit 25
 ), base as (select public.workspace_counts() as counts)
 select counts||jsonb_build_object(
 'library',coalesce((select jsonb_object_agg(resource,status) from public.reading_list),'{}'::jsonb),
 'saved',(counts->>'saved')::int+(select count(*) from public.reading_list),
 'events',coalesce((select jsonb_agg(recent order by at_time desc) from recent),'[]'::jsonb),
 'asof',statement_timestamp())
 from base where fusein_private.allowed(false)
$$;
create function public.see_activity(until_at timestamptz) returns void language sql security invoker set search_path='' as $$
 insert into public.activity_cursor(member,seen) values(auth.uid(),least(until_at,statement_timestamp()))
 on conflict(member) do update set seen=greatest(activity_cursor.seen,excluded.seen)
$$;
revoke all on function public.member_center(), public.see_activity(timestamptz) from public,anon;
grant execute on function public.member_center(), public.see_activity(timestamptz) to authenticated;
