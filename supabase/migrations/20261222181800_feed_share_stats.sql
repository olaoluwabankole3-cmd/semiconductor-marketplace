begin;
-- Count only reposts already readable under the caller's entry policies.
create function public.sage_share_stats(item public.entries) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('total',count(*),'shared',coalesce(bool_or(e.owner=auth.uid()),false))
 from public.entries e where e.repost_of=item.id and not e.closed
$$;
revoke all on function public.sage_share_stats(public.entries) from public,anon;
grant execute on function public.sage_share_stats(public.entries) to authenticated;

-- Keep the original industry wire and Pulse on the same URL allowlist.
do $$
declare def text:=pg_get_functiondef('fusein_private.feed_engage(text,jsonb)'::regprocedure);
begin
 if strpos(def,'eetimes|electronicsweekly|semiconductor-digest')=0 then raise exception 'Unexpected feed definition';end if;
 execute replace(def,'eetimes|electronicsweekly|semiconductor-digest','eetimes|electronicsweekly|semiconductor-digest|tomshardware');
end $$;
notify pgrst,'reload schema';
commit;
