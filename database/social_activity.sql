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

-- Match only member-visible posts. Publisher URLs are compared locally, never requested.
create index if not exists sage_story_lookup on public.entries(link,created_at desc)
 where kind='Post' and not closed and link<>'';
create function public.sage_story_threads(links text[]) returns jsonb language sql stable security invoker set search_path='' as $$
 with matches as (
  select distinct on (e.link) e.link,e.id
  from public.entries e
  where e.kind='Post' and not e.closed and e.link<>'' and e.link=any(links)
    and cardinality(links)<=28 and fusein_private.allowed(false)
  order by e.link,e.created_at desc,e.id
 )
 select coalesce(jsonb_agg(matches),'[]'::jsonb) from matches
$$;
revoke all on function public.sage_story_threads(text[]) from public,anon;
grant execute on function public.sage_story_threads(text[]) to authenticated;
