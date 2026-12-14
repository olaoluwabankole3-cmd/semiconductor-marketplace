alter table public.proposals add column activity_at timestamptz;
update public.proposals set activity_at=created_at;
alter table public.proposals alter column activity_at set default now(), alter column activity_at set not null;
create index proposals_activity on public.proposals(activity_at desc,id desc);
create table public.replies (
 id uuid primary key default gen_random_uuid(),
 proposal uuid not null references public.proposals on delete cascade,
 author uuid not null default auth.uid() references public.profiles on delete cascade,
 body text not null check(length(btrim(body)) between 1 and 1200),
 created_at timestamptz not null default now()
);
create index replies_thread on public.replies(proposal,created_at desc,id desc);
create index replies_author on public.replies(author);
alter table public.replies enable row level security;
revoke all on public.replies from public,anon,authenticated;
grant select,insert(proposal,body) on public.replies to authenticated;
-- Proposal RLS already restricts visibility to its sender and the listing owner.
create policy participants_read on public.replies for select to authenticated
 using (exists(select from public.proposals p where p.id=proposal));
create policy participants_send on public.replies for insert to authenticated
 with check(author=(select auth.uid()) and exists(select from public.proposals p where p.id=proposal));
create function fusein_private.bump_thread() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.proposals set activity_at=greatest(activity_at,new.created_at) where id=new.proposal;
 return new;
end $$;
revoke all on function fusein_private.bump_thread() from public,anon,authenticated;
create trigger new_reply after insert on public.replies for each row execute function fusein_private.bump_thread();
