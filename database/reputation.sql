-- A review applies to one revision and cannot follow a project onto unrelated work.
alter table public.entries add column review_version uuid not null default gen_random_uuid();
create table fusein_private.project_reviews(
 id uuid primary key default gen_random_uuid(),
 project uuid not null references public.entries on delete cascade,
 reviewer uuid not null references public.profiles on delete cascade,
 skill text not null check(skill in ('Digital logic','RTL design','Verification','FPGA','Physical design','Analog design','Embedded systems','Packaging')),
 note text not null check(length(trim(note)) between 30 and 600),
 endorsed boolean not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(project,reviewer)
);
create index project_review_author on fusein_private.project_reviews(reviewer);
create index project_review_skill on fusein_private.project_reviews(skill,project) where endorsed;
alter table fusein_private.project_reviews enable row level security;
revoke all on fusein_private.project_reviews from public,anon,authenticated;

create function fusein_private.reset_reviews() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.kind='Portfolio' and row(new.title,new.details,new.contribution,new.tooling,new.outcome,new.link,new.snippet,new.illustration,new.alt_text)
  is distinct from row(old.title,old.details,old.contribution,old.tooling,old.outcome,old.link,old.snippet,old.illustration,old.alt_text) then
   new.review_version:=gen_random_uuid();
   delete from fusein_private.project_reviews where project=old.id;
 end if;
 return new;
end $$;
revoke all on function fusein_private.reset_reviews() from public,anon,authenticated;
create trigger project_review_version before update on public.entries for each row execute function fusein_private.reset_reviews();

create function fusein_private.reputation(op text,target uuid,version_id uuid,topic text,feedback text,support boolean,skip_rows integer)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.entries%rowtype; result jsonb;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if skip_rows is null or skip_rows not between 0 and 12000 then return null;end if;
 if op='remove' then
  delete from fusein_private.project_reviews where id=target and (reviewer=actor or fusein_private.allowed(true));
  if not found then return null;end if;
  return '{}'::jsonb;
 elsif op='write' or op='project' then
  select * into item from public.entries where id=target and kind='Portfolio' and not closed and not review_hold for share;
  if not found then return null;end if;
  if op='write' then
   if item.owner=actor or version_id is distinct from item.review_version or exists(
    select from fusein_private.dm_blocks b where (b.member=actor and b.target=item.owner) or (b.target=actor and b.member=item.owner)
   ) then return null;end if;
   insert into fusein_private.project_reviews(project,reviewer,skill,note,endorsed) values(target,actor,topic,trim(feedback),support)
    on conflict do nothing;
   if not found then return null;end if;
   return '{}'::jsonb;
  end if;
  return jsonb_build_object('id',item.id,'owner',item.owner,'version',item.review_version,'title',item.title,'details',item.details,
   'snippet',item.snippet,'link',item.link,'contribution',item.contribution,'outcome',item.outcome,'tooling',item.tooling,
   'canReview',item.owner<>actor and not exists(select from fusein_private.project_reviews where project=target and reviewer=actor)
    and not exists(select from fusein_private.dm_blocks b where (b.member=actor and b.target=item.owner) or (b.target=actor and b.member=item.owner)),
   'reviews',coalesce((select jsonb_agg(x) from (
    select r.id,r.reviewer,p.name,r.skill,r.note,r.endorsed,r.created_at from fusein_private.project_reviews r
    join public.profiles p on p.id=r.reviewer where r.project=target order by r.created_at desc,r.id limit 11 offset skip_rows
   ) x),'[]'::jsonb));
 elsif op='history' then
  if not exists(select from public.profiles where id=target) then return null;end if;
  return jsonb_build_object('name',(select name from public.profiles where id=target),
   'skills',coalesce((select jsonb_agg(x) from (
    select r.skill,count(distinct r.reviewer) peers,count(distinct e.id) projects
    from public.entries e join fusein_private.project_reviews r on r.project=e.id
    where e.owner=target and not e.closed and not e.review_hold and r.endorsed group by r.skill order by peers desc,r.skill
   ) x),'[]'::jsonb),
   'events',coalesce((select jsonb_agg(x) from (
    select e.id,e.title,e.created_at,'Project' kind,null::text skill from public.entries e
    where e.owner=target and e.kind='Portfolio' and not e.closed and not e.review_hold
    union all
    select e.id,e.title,r.created_at,case when r.reviewer=target then 'Reviewed' when r.endorsed then 'Endorsed' else 'Feedback' end,r.skill
    from fusein_private.project_reviews r join public.entries e on e.id=r.project
    where (e.owner=target or r.reviewer=target) and not e.closed and not e.review_hold
    order by created_at desc,id limit 11 offset skip_rows
   ) x),'[]'::jsonb));
 elsif op='find' then
  select coalesce(jsonb_agg(x),'[]'::jsonb) into result from (
   select p.id,p.name,p.headline,count(distinct r.reviewer) peers,count(distinct e.id) projects,
    (array_agg(e.id order by r.created_at desc))[1] evidence
   from fusein_private.project_reviews r join public.entries e on e.id=r.project join public.profiles p on p.id=e.owner
   where r.skill=topic and r.endorsed and not e.closed and not e.review_hold and p.id<>actor
    and not exists(select from fusein_private.dm_blocks b where (b.member=actor and b.target=p.id) or (b.target=actor and b.member=p.id))
   group by p.id,p.name,p.headline order by (count(distinct r.reviewer)>=2 and count(distinct e.id)>=2) desc,peers desc,projects desc,p.id limit 11 offset skip_rows
  ) x;
  return jsonb_build_object('people',result);
 end if;
 return null;
end $$;
create function public.sage_reputation(op text,target uuid,version_id uuid,topic text,feedback text,support boolean,skip_rows integer)
 returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.reputation($1,$2,$3,$4,$5,$6,$7)
$$;
revoke all on function public.sage_reputation(text,uuid,uuid,text,text,boolean,integer),fusein_private.reputation(text,uuid,uuid,text,text,boolean,integer) from public,anon;
grant execute on function public.sage_reputation(text,uuid,uuid,text,text,boolean,integer),fusein_private.reputation(text,uuid,uuid,text,text,boolean,integer) to authenticated;

create function fusein_private.review_events() returns table(id uuid,title text,kind text,at_time timestamptz,name text)
 language sql stable security definer set search_path='' as $$
 select e.id,e.title,case when r.endorsed then 'Endorsement' else 'Review' end,r.created_at,p.name
 from public.entries e join fusein_private.project_reviews r on r.project=e.id join public.profiles p on p.id=r.reviewer
 where e.owner=auth.uid() and not e.closed and not e.review_hold and fusein_private.allowed(false)
 order by r.created_at desc limit 25
$$;
revoke all on function fusein_private.review_events() from public,anon;
grant execute on function fusein_private.review_events() to authenticated;
create or replace function public.member_center() returns jsonb language sql stable security invoker set search_path='' as $$
 with events as (
 select e.id,e.title,case when parent.author=auth.uid() then 'Reply' else 'Comment' end as kind,d.created_at as at_time,p.name
 from public.entries e join public.discussion d on e.id=d.entry join public.profiles p on p.id=d.author
 left join public.discussion parent on parent.id=d.parent_id and parent.entry=d.entry
 where (e.owner=auth.uid() or parent.author=auth.uid()) and d.author<>auth.uid()
 union all
 select e.id,e.title,a.reaction,a.created_at,p.name
 from public.entries e join public.appreciations a on e.id=a.entry join public.profiles p on p.id=a.member
 where e.owner=auth.uid() and a.member<>auth.uid()
 union all
 select q.id,e.title,'Repost',q.created_at,p.name
 from public.entries e join public.entries q on q.repost_of=e.id join public.profiles p on p.id=q.owner
 where e.owner=auth.uid() and q.owner<>auth.uid() and not q.closed
 union all select * from fusein_private.review_events()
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
