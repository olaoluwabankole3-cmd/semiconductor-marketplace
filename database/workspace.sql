alter table public.profiles
 add column location text not null default '' check(length(location)<=100),
 add column availability text not null default '' check(length(availability)<=80),
 add column website text not null default '' check(length(website)<=500 and (website='' or website like 'https://%'));
grant insert(location,availability,website),update(location,availability,website) on public.profiles to authenticated;

-- One managed company page per member. Listing attribution requires ownership.
create table public.companies(
 id uuid primary key default auth.uid() references public.profiles on delete cascade,
 name text not null check(length(trim(name)) between 2 and 100),
 specialty text not null check(length(trim(specialty)) between 2 and 140),
 website text not null check(website like 'https://%' and length(website)<=500),
 description text not null check(length(trim(description)) between 10 and 1200),
 created_at timestamptz not null default now()
);
alter table public.companies enable row level security;
revoke all on public.companies from public,anon,authenticated;
grant select,insert(id,name,specialty,website,description),update(id,name,specialty,website,description) on public.companies to authenticated;
create policy directory on public.companies for select to authenticated using ((select fusein_private.allowed(false)));
create policy register on public.companies for insert to authenticated with check(id=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy edit on public.companies for update to authenticated using(id=(select auth.uid()) and (select fusein_private.allowed(false)));
alter table public.entries add column company uuid references public.companies on delete set null check(company=owner);
create index company_listings on public.entries(company,created_at desc);
grant insert(company) on public.entries to authenticated;

create table public.tracking(
 member uuid default auth.uid() references public.profiles on delete cascade,
 entry uuid references public.entries on delete cascade,
 status text not null check(status in ('Saved','Learning','Completed','Applied','Interviewing','Contacted','Evaluating')),
 primary key(member,entry)
);
create index tracking_entry on public.tracking(entry);
alter table public.tracking enable row level security;
revoke all on public.tracking from public,anon,authenticated;
grant select,insert,update,delete on public.tracking to authenticated;
create policy personal on public.tracking for all to authenticated using(member=(select auth.uid()) and (select fusein_private.allowed(false)));

alter table public.proposals add column stage text not null default 'New'
 check(stage in ('New','Shortlisted','In progress','Completed','Declined'));
grant update(stage) on public.proposals to authenticated;
create policy review on public.proposals for update to authenticated using(
 (select fusein_private.allowed(false)) and exists(select from public.entries e where e.id=entry and e.owner=(select auth.uid())));
create function fusein_private.stage_activity() returns trigger language plpgsql set search_path='' as $$
begin
 if new.stage is distinct from old.stage then new.activity_at=now(); end if;
 return new;
end $$;
create trigger stage_activity before update of stage on public.proposals for each row execute function fusein_private.stage_activity();

create table public.receipts(
 member uuid default auth.uid() references public.profiles on delete cascade,
 proposal uuid references public.proposals on delete cascade,
 seen timestamptz not null,
 primary key(member,proposal)
);
create index receipt_proposal on public.receipts(proposal);
alter table public.receipts enable row level security;
revoke all on public.receipts from public,anon,authenticated;
grant select,insert,update on public.receipts to authenticated;
create policy own_receipts on public.receipts for all to authenticated using(member=(select auth.uid()) and exists(select from public.proposals p where p.id=proposal));

create function public.workspace_counts() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'published',(select count(*) from public.entries where owner=auth.uid() and not closed),
 'saved',(select count(*) from public.tracking),
 'threads',(select count(*) from public.proposals),
 'unread',(select count(*) from public.proposals p where not exists(select from public.receipts r where r.proposal=p.id and r.seen>=p.activity_at)
 and coalesce((select author from public.replies where proposal=p.id and created_at=p.activity_at order by id desc limit 1),
 case when p.activity_at=p.created_at then p.sender else (select owner from public.entries where id=p.entry) end)<>auth.uid()))
$$;
create function public.founder_counts() returns jsonb language sql stable security invoker set search_path='' as $$
 select case when fusein_private.allowed(true) then jsonb_build_object(
 'Members',(select count(*) from public.profiles),
 'Companies',(select count(*) from public.companies),
 'Open briefs',(select count(*) from public.entries where kind='Request' and not closed),
 'Live listings',(select count(*) from public.entries where not closed and kind<>'Portfolio'),
 'New inquiries',(select count(*) from public.fusein_inquiries where status='new'),
 'All inquiries',(select count(*) from public.fusein_inquiries)) end
$$;
revoke all on function public.workspace_counts(), public.founder_counts() from public,anon;
grant execute on function public.workspace_counts(), public.founder_counts() to authenticated;
