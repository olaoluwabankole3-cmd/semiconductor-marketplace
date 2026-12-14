alter table public.entries drop constraint entries_kind_check,
 add constraint entries_kind_check check(kind in ('Portfolio','Request','IP','Service','Academy','Careers','Industry','Post'));
alter table public.profiles add column photo text not null default '' check(length(photo)<=32768),
 add column cover text not null default 'wafer' check(cover in ('wafer','die','engineering','fabrication','city'));
grant insert(photo,cover),update(photo,cover) on public.profiles to authenticated;

create table public.follows (
 member uuid default auth.uid() references public.profiles on delete cascade,
 target uuid references public.profiles on delete cascade,
 created_at timestamptz not null default now(), primary key(member,target),check(member<>target)
);
create index follow_target on public.follows(target);
create table public.appreciations (
 member uuid default auth.uid() references public.profiles on delete cascade,
 entry uuid references public.entries on delete cascade,
 created_at timestamptz not null default now(),primary key(member,entry)
);
create index likes_entry on public.appreciations(entry);
create table public.discussion (
 id uuid primary key default gen_random_uuid(),
 author uuid not null default auth.uid() references public.profiles on delete cascade,
 entry uuid not null references public.entries on delete cascade,
 body text not null check(length(trim(body)) between 1 and 600),
 created_at timestamptz not null default now()
);
create index discussion_post on public.discussion(entry,created_at desc);
create index discussion_author on public.discussion(author);
alter table public.follows enable row level security;
alter table public.appreciations enable row level security;
alter table public.discussion enable row level security;
revoke all on public.follows,public.appreciations,public.discussion from public,anon,authenticated;
grant select,delete on public.follows,public.appreciations,public.discussion to authenticated;
grant insert(target) on public.follows to authenticated;
grant insert(entry) on public.appreciations to authenticated;
grant insert(entry,body) on public.discussion to authenticated;
create policy my_follows on public.follows for all to authenticated using(member=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy see_likes on public.appreciations for select to authenticated using((select fusein_private.allowed(false)));
create policy like_post on public.appreciations for insert to authenticated with check(member=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy unlike_post on public.appreciations for delete to authenticated using(member=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy read_comments on public.discussion for select to authenticated using((select fusein_private.allowed(false)));
create policy comment_post on public.discussion for insert to authenticated with check(author=(select auth.uid()) and (select fusein_private.allowed(false)) and exists(select from public.entries e where e.id=entry and not e.closed));
create policy moderate_post on public.discussion for delete to authenticated using((select fusein_private.allowed(false)) and (author=(select auth.uid()) or exists(select from public.entries e where e.id=entry and e.owner=(select auth.uid())) or (select fusein_private.allowed(true))));

create function public.member_spotlight() returns jsonb language sql stable security invoker set search_path='' as $$
 with self as (select * from public.profiles where id=auth.uid()),
 topics as (select lower(trim(t)) term from self, lateral unnest(string_to_array(skills,',')) t where length(trim(t))>=2 limit 12),
 people as (select id,name,headline from public.profiles p where p.id<>auth.uid() and not exists(select from public.follows f where f.target=p.id)
 order by (select count(*) from topics where strpos(lower(p.skills||' '||p.headline),term)>0) desc,created_at desc limit 3),
 firms as (select id,name,specialty from public.companies c where c.id<>auth.uid() order by (select count(*) from topics where strpos(lower(c.specialty),term)>0) desc,created_at desc limit 2),
 picks as (select id,title,kind from public.entries e where not closed and owner<>auth.uid() and kind not in ('Portfolio','Post')
 order by (select count(*) from topics where strpos(lower(e.title||' '||e.details),term)>0) desc,
 (kind=case (select goal from self) when 'Learn' then 'Academy' when 'Careers' then 'Careers' when 'Design' then 'Request' when 'Source' then 'Service' else 'Industry' end) desc,created_at desc limit 3)
 select jsonb_build_object('people',(select jsonb_agg(people) from people),'firms',(select jsonb_agg(firms) from firms),'picks',(select jsonb_agg(picks) from picks),'following',(select count(*) from public.follows))
$$;
revoke all on function public.member_spotlight() from public,anon;
grant execute on function public.member_spotlight() to authenticated;
create or replace function public.founder_counts() returns jsonb language sql stable security invoker set search_path='' as $$
 select case when fusein_private.allowed(true) then jsonb_build_object(
 'New profiles · 7 days',(select count(*) from public.profiles where created_at>=now()-interval '7 days'),
 'New profiles · prior 7 days',(select count(*) from public.profiles where created_at>=now()-interval '14 days' and created_at<now()-interval '7 days'),
 'Authors · 7 days',(select count(distinct owner) from public.entries where created_at>=now()-interval '7 days'),
 'Likes · 7 days',(select count(*) from public.appreciations where created_at>=now()-interval '7 days'),
 'Comments · 7 days',(select count(*) from public.discussion where created_at>=now()-interval '7 days'),
 'Members',(select count(*) from public.profiles),
 'Companies',(select count(*) from public.companies),
 'Open briefs',(select count(*) from public.entries where kind='Request' and not closed),
 'Live listings',(select count(*) from public.entries where not closed and kind not in ('Portfolio','Post')),
 'New inquiries',(select count(*) from public.fusein_inquiries where status='new'),
 'All inquiries',(select count(*) from public.fusein_inquiries)) end
$$;
