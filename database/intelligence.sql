-- Personal preferences stay outside the public profile. Only the current member can change them.
create table fusein_private.discovery_focus(
 member uuid primary key references public.profiles on delete cascade,
 focus text not null check(focus in ('Digital logic','RTL design','Verification','FPGA','Physical design','Analog design','Embedded systems','Packaging'))
);
create table fusein_private.discovery_hidden(
 member uuid references public.profiles on delete cascade,
 category text check(category in ('person','listing')),target uuid,
 primary key(member,category,target)
);
alter table fusein_private.discovery_focus enable row level security;
alter table fusein_private.discovery_hidden enable row level security;
revoke all on fusein_private.discovery_focus,fusein_private.discovery_hidden from public,anon,authenticated;
create function fusein_private.focus_action(op text,topic text,ref uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if op='focus' then
  if topic='' then delete from fusein_private.discovery_focus where member=actor;
  else insert into fusein_private.discovery_focus values(actor,topic) on conflict(member) do update set focus=excluded.focus;end if;
 elsif op='restore' then delete from fusein_private.discovery_hidden where member=actor;
 elsif op='hide' then
  if ref is null or ref=actor or not ((topic='person' and exists(select from public.profiles where id=ref))
   or (topic='listing' and exists(select from public.entries where id=ref and not closed and owner<>actor))) then return false;end if;
  insert into fusein_private.discovery_hidden values(actor,topic,ref) on conflict do nothing;
 else return false;end if;
 return true;
end $$;
create function public.sage_focus(op text,topic text,ref uuid) returns boolean language sql security invoker set search_path='' as $$
 select fusein_private.focus_action($1,$2,$3)
$$;
revoke all on function public.sage_focus(text,text,uuid),fusein_private.focus_action(text,text,uuid) from public,anon;
grant execute on function public.sage_focus(text,text,uuid),fusein_private.focus_action(text,text,uuid) to authenticated;

-- Rank lightweight records, then let the regular member API load one page under RLS.
create or replace function fusein_private.discover(skip_rows int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if skip_rows is null or skip_rows not between 0 and 100000 then raise invalid_parameter_value;end if;
 with preference as materialized (
  select focus from fusein_private.discovery_focus where member=actor
 ), evidence as materialized (
  select r.skill,count(distinct r.reviewer) peers from fusein_private.project_reviews r join public.entries e on e.id=r.project
  where r.endorsed and e.owner=actor and not e.closed and not e.review_hold group by r.skill
 ), interests as materialized (
  select focus skill,0 priority from preference union all select skill,1 from evidence
 ), keywords as materialized (
  select word,min(priority) priority from interests cross join lateral unnest(case skill
   when 'Digital logic' then array['Digital logic','Boolean','Logic gates','Combinational']
   when 'RTL design' then array['RTL','Verilog','SystemVerilog','VHDL']
   when 'Verification' then array['Verification','UVM','cocotb','Testbench']
   when 'FPGA' then array['FPGA','Vivado','Quartus']
   when 'Physical design' then array['Physical design','OpenROAD','Floorplanning','Timing closure']
   when 'Analog design' then array['Analog','Mixed signal','SPICE','ADC','DAC']
   when 'Embedded systems' then array['Embedded','Firmware','Microcontroller','RTOS']
   when 'Packaging' then array['Packaging','Chiplet','Chiplets','Interposer'] end) w(word) group by word
 ), hidden as materialized (select category,target from fusein_private.discovery_hidden where member=actor),
 self as materialized (
  select discipline,skills,case goal when 'Learn' then 'Academy' when 'Careers' then 'Careers'
   when 'Source' then 'Service' when 'Supply' then 'Request' when 'Design' then 'Request'
   when 'Hire' then 'Portfolio' when 'Teach' then 'Academy' else 'Post' end preferred
  from public.profiles where id=actor
 ), original_terms as materialized (
  select trim(t) term,ord from self,lateral unnest(string_to_array(replace(skills,';',','),',')) with ordinality u(t,ord)
  where length(trim(t)) between 2 and 48 order by ord limit 12
 ), terms as materialized (
  select term,ord,2 priority from original_terms union all select word,0,priority from keywords
 ), excluded as materialized (
  select target id from fusein_private.dm_blocks where member=actor
  union select member from fusein_private.dm_blocks where target=actor
 ), network as materialized (select target from public.follows where member=actor),
 candidates as materialized (
  select e.id,e.owner,e.kind,e.title,e.created_at, self.preferred=e.kind fit,
   e.owner in (select target from network) followed,
   self.discipline<>'' and self.discipline=p.discipline aligned,
   (select case priority when 0 then 'Focus · ' when 1 then 'Endorsed skill · ' else 'Matches ' end||term from terms where strpos(' '||regexp_replace(lower(concat_ws(' ',e.title,e.details,e.tooling,e.contribution)),'[^[:alnum:]+#-]+',' ','g')||' ',' '||lower(term)||' ')>0 order by priority,ord,term limit 1) matched
  from public.entries e join public.profiles p on p.id=e.owner cross join self
  where not e.closed and not e.review_hold and e.id not in(select target from hidden where category='listing') and e.owner not in(select id from excluded)
 ), ranked as materialized (
  select *,created_at + (case when owner=actor then 24 else
   48*followed::int + case when matched like 'Focus · %' then 84 when matched is not null then 48 else 0 end + 24*aligned::int + 12*fit::int end)*interval '1 hour' priority,
   case when owner=actor then null when followed then 'You follow this member' when matched is not null then matched
   when aligned then 'Same specialization' when fit then 'Matches your goal' end reason
  from candidates
 ), page as (
  select * from ranked order by priority desc,created_at desc,id desc limit 13 offset skip_rows
 ), openings as (
  select * from ranked where skip_rows=0 and owner<>actor and kind not in ('Portfolio','Post')
  order by (matched is not null) desc,fit desc,priority desc,created_at desc,id desc limit 6
 ), peer_pool as (
  select p.id,p.name,p.headline,p.created_at,self.discipline<>'' and p.discipline=self.discipline aligned,
    (select term from terms where lower(term)=any(regexp_split_to_array(lower(trim(p.skills)),'\s*[,;]\s*')) order by priority,ord,term limit 1) shared
  from public.profiles p cross join self
  where skip_rows=0 and p.id<>actor and p.id not in(select target from hidden where category='person') and p.id not in(select id from excluded) and p.id not in(select target from network)
 ), peers as (select * from peer_pool order by (shared is not null) desc,aligned desc,shared nulls last,created_at desc,id limit 5
 )
 select jsonb_build_object(
  'focus',coalesce((select focus from preference),''),
  'keywords',coalesce((select jsonb_agg(word order by priority,word) from keywords),'[]'::jsonb),
  'evidence',coalesce((select jsonb_agg(evidence order by peers desc,skill) from evidence),'[]'::jsonb),
  'hidden',(select count(*) from hidden),
  'page',coalesce((select jsonb_agg(jsonb_build_object('id',id,'reason',reason) order by priority desc,created_at desc,id desc) from page),'[]'::jsonb),
  'picks',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'kind',kind,'reason',reason) order by (matched is not null) desc,fit desc,priority desc,created_at desc,id desc) from openings),'[]'::jsonb),
  'people',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'headline',headline,'reason',case when shared is not null then 'Relevant skill · '||shared when aligned then 'Same specialization' else 'Explore the network' end) order by (shared is not null) desc,aligned desc,shared nulls last,created_at desc,id) from peers),'[]'::jsonb),
  'following',(select count(*) from network)
 ) into result;
 return result;
end $$;
