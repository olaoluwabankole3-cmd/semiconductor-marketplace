-- Use existing conversation RLS and receipts. No duplicate copy of private messages.
create function public.sage_activity() returns jsonb language sql stable security invoker set search_path='' as $$
 with latest as (
  select p.id,e.title,e.kind,p.activity_at,p.stage,p.chosen,p.pending_review,
    p.checkpoint,p.sender=auth.uid() as sent,peer.name,
    case when p.activity_at=p.created_at then 'new'
         when last_reply.author is null then 'stage' else 'reply' end as event,
    coalesce(last_reply.author,case when p.activity_at=p.created_at then p.sender else e.owner end)<>auth.uid()
     and (r.seen is null or r.seen<p.activity_at) as fresh
  from public.proposals p join public.entries e on e.id=p.entry
  join public.profiles peer on peer.id=case when p.sender=auth.uid() then e.owner else p.sender end
  left join public.receipts r on r.proposal=p.id and r.member=auth.uid()
  left join lateral (select author from public.replies where proposal=p.id and created_at=p.activity_at order by id desc limit 1) last_reply on true
  where (p.sender=auth.uid() or e.owner=auth.uid())
  order by fresh desc,p.activity_at desc,p.id limit 25
 )
 select public.member_center()||jsonb_build_object('conversations',coalesce(
  (select jsonb_agg(latest order by fresh desc,activity_at desc,id) from latest),'[]'::jsonb))
 where fusein_private.allowed(false)
$$;
revoke all on function public.sage_activity() from public,anon;
grant execute on function public.sage_activity() to authenticated;

-- Founder sees only aggregate counts. No amounts, participant IDs or CV links.
create function fusein_private.adoption() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if fusein_private.allowed(true) is not true then return null;end if;
 return (select jsonb_build_object(
  'Briefs with bids',count(distinct p.entry) filter(where p.amount is not null),
  'Projects selected',count(*) filter(where p.chosen),
  'Projects completed',count(*) filter(where p.chosen and p.stage='Completed'),
  'Applications',count(*) filter(where e.kind='Careers'),
  'Supplier enquiries',count(*) filter(where e.kind='Industry'),
  'Course enrollments',(select count(*) from public.course_progress))
 from public.proposals p join public.entries e on e.id=p.entry);
end $$;
create function public.sage_founder_overview() returns jsonb language sql stable security invoker set search_path='' as $$
 select public.founder_counts() || fusein_private.adoption()
$$;
revoke all on function public.sage_founder_overview(),fusein_private.adoption() from public,anon;
grant execute on function public.sage_founder_overview(),fusein_private.adoption() to authenticated;
