-- Rank lightweight records, then let the regular member API load one page under RLS.
create function fusein_private.discover(skip_rows int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if skip_rows is null or skip_rows not between 0 and 100000 then raise invalid_parameter_value;end if;
 with self as materialized (
  select discipline,skills,case goal when 'Learn' then 'Academy' when 'Careers' then 'Careers'
   when 'Source' then 'Service' when 'Supply' then 'Request' when 'Design' then 'Request'
   when 'Hire' then 'Portfolio' when 'Teach' then 'Academy' else 'Post' end preferred
  from public.profiles where id=actor
 ), terms as materialized (
  select trim(t) term,ord from self,lateral unnest(string_to_array(replace(skills,';',','),',')) with ordinality u(t,ord)
  where length(trim(t)) between 2 and 48 order by ord limit 12
 ), excluded as materialized (
  select target id from fusein_private.dm_blocks where member=actor
  union select member from fusein_private.dm_blocks where target=actor
 ), network as materialized (select target from public.follows where member=actor),
 candidates as materialized (
  select e.id,e.owner,e.kind,e.title,e.created_at, self.preferred=e.kind fit,
   e.owner in (select target from network) followed,
   self.discipline<>'' and self.discipline=p.discipline aligned,
   (select term from terms where strpos(' '||regexp_replace(lower(concat_ws(' ',e.title,e.details,e.tooling,e.contribution)),'[^[:alnum:]+#-]+',' ','g')||' ',' '||lower(term)||' ')>0 order by ord limit 1) matched
  from public.entries e join public.profiles p on p.id=e.owner cross join self
  where not e.closed and e.owner not in(select id from excluded)
 ), ranked as materialized (
  select *,created_at + (case when owner=actor then 24 else
   48*followed::int + 48*(matched is not null)::int + 24*aligned::int + 12*fit::int end)*interval '1 hour' priority,
   case when owner=actor then null when followed then 'You follow this member' when matched is not null then 'Matches '||matched
   when aligned then 'Same specialization' when fit then 'Matches your goal' end reason
  from candidates
 ), page as (
  select * from ranked order by priority desc,created_at desc,id desc limit 13 offset skip_rows
 ), openings as (
  select * from ranked where skip_rows=0 and owner<>actor and kind not in ('Portfolio','Post')
  order by priority desc,created_at desc,id desc limit 6
 ), peers as (
  select p.id,p.name,p.headline,p.created_at,self.discipline<>'' and p.discipline=self.discipline aligned,
    (select term from terms where lower(term)=any(regexp_split_to_array(lower(trim(p.skills)),'\s*[,;]\s*')) order by ord limit 1) shared
  from public.profiles p cross join self
  where skip_rows=0 and p.id<>actor and p.id not in(select id from excluded) and p.id not in(select target from network)
  order by aligned desc,shared nulls last,p.created_at desc,p.id limit 5
 )
 select jsonb_build_object(
  'page',coalesce((select jsonb_agg(jsonb_build_object('id',id,'reason',reason) order by priority desc,created_at desc,id desc) from page),'[]'::jsonb),
  'picks',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'kind',kind,'reason',reason) order by priority desc,created_at desc,id desc) from openings),'[]'::jsonb),
  'people',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'headline',headline,'reason',case when shared is not null then 'Shared skill · '||shared when aligned then 'Same specialization' else 'Explore the network' end) order by aligned desc,shared nulls last,created_at desc,id) from peers),'[]'::jsonb),
  'following',(select count(*) from network)
 ) into result;
 return result;
end $$;
create function public.sage_discover(skip_rows int) returns jsonb language sql stable security invoker set search_path='' as $$
 select fusein_private.discover($1)
$$;
revoke all on function public.sage_discover(int),fusein_private.discover(int) from public,anon;
grant execute on function public.sage_discover(int),fusein_private.discover(int) to authenticated;
notify pgrst,'reload schema';
