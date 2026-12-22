begin;
create table fusein_private.feed_interactions(
 id uuid primary key default gen_random_uuid(),
 subject text not null check (length(subject) between 3 and 502),
 actor uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('like','comment','repost')),
 body text not null default '',
 entry uuid references public.entries(id) on delete cascade,
 created_at timestamptz not null default now(),
 check ((kind='repost')=(entry is not null)),
 check (case when kind='comment' then length(trim(body)) between 1 and 600 else body='' end)
);
create unique index feed_one_action on fusein_private.feed_interactions(subject,actor,kind) where kind<>'comment';
create index feed_thread on fusein_private.feed_interactions(subject,kind,created_at desc,id desc);
create index feed_actor on fusein_private.feed_interactions(actor);
create index feed_entry on fusein_private.feed_interactions(entry);
alter table fusein_private.feed_interactions enable row level security;
revoke all on fusein_private.feed_interactions from public,anon,authenticated;

-- Member gateway only. Resolve authors from the session and editions from the release queue.
create function fusein_private.feed_engage(op text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); k text:=p->>'subject'; ed uuid; story jsonb;
 keys jsonb; result jsonb; replies jsonb; msg text:=trim(coalesce(p->>'message',''));
 new_entry uuid; dest text; heading text;
begin
 if uid is null or fusein_private.allowed(false) is not true
    or not exists(select 1 from public.profiles where id=uid) then raise insufficient_privilege; end if;
 keys:=case when op='summary' then p->'subjects' else jsonb_build_array(k) end;
 if keys is null or jsonb_array_length(keys) not between 1 and 60 then raise invalid_parameter_value; end if;
 for k in select jsonb_array_elements_text(keys) loop
  if k is null or length(k)>502 then raise invalid_parameter_value; end if;
  if left(k,2)='e:' then
   ed:=substr(k,3)::uuid;
   select e.story into story from fusein_private.editorial e where e.id=ed and e.state='release' and e.release_at<=now();
   if story is null or k<>'e:'||ed::text then raise insufficient_privilege; end if;
  elsif k !~ '^p:https://((www\.(eetimes|electronicsweekly|semiconductor-digest)\.com|spectrum\.ieee\.org|news\.mit\.edu)/[^[:space:]]+|arxiv\.org/abs/[0-9]{4}\.[0-9]{4,5}(v[0-9]+)?|www\.youtube\.com/watch\?v=[a-zA-Z0-9_-]{11})$' then
   raise invalid_parameter_value;
  end if;
 end loop;
 k:=p->>'subject';
 if op in ('like','unlike') then
  if ed is not null then
   perform fusein_private.edition('event',jsonb_build_object('id',ed,'kind','like','active',op='like'));
  elsif op='like' then
   insert into fusein_private.feed_interactions(subject,actor,kind) values(k,uid,'like') on conflict do nothing;
  else
   delete from fusein_private.feed_interactions where subject=k and actor=uid and kind='like';
  end if;
 elsif op='comment' then
  if length(msg) not between 1 and 600 then raise invalid_parameter_value; end if;
  insert into fusein_private.feed_interactions(subject,actor,kind,body) values(k,uid,'comment',msg);
 elsif op='remove' then
  delete from fusein_private.feed_interactions where id=(p->>'id')::uuid and subject=k and kind='comment'
   and (actor=uid or fusein_private.allowed(true));
  if not found then raise insufficient_privilege; end if;
 elsif op='repost' then
  if length(msg)>600 then raise invalid_parameter_value; end if;
  if ed is not null then
   dest:=(p->>'origin')||'/app/?edition='||ed;
   if (p->>'origin') not in ('https://pulse.sage-private-cohort-fteb.pages.dev','https://cohort.sage-private-cohort-fteb.pages.dev','https://sagenetwork.site','https://www.sagenetwork.site') or dest is null or dest !~ '^https://[a-zA-Z0-9.-]+/app/\?edition=[0-9a-f-]+$' then raise invalid_parameter_value; end if;
   heading:=left('SAGE '||(story->>'channel')||' · '||(story->>'title'),120);
  else
   dest:=substr(k,3); heading:='Shared via SAGE Pulse · '||split_part(dest,'/',3);
  end if;
  insert into public.entries(owner,kind,title,details,link) values
   (uid,'Post',heading,case when length(msg)>=10 then msg else concat_ws(E'\n',nullif(msg,''),'Shared with the SAGE community.') end,dest)
   returning id into new_entry;
  insert into fusein_private.feed_interactions(subject,actor,kind,entry) values(k,uid,'repost',new_entry);
 elsif op not in ('summary','thread') or op is null then raise invalid_parameter_value;
 end if;
 select jsonb_object_agg(s.key,jsonb_build_object(
  'likes',(select count(*) from fusein_private.editorial_events where post=edition and kind='like')+
          (select count(*) from fusein_private.feed_interactions where subject=s.key and kind='like'),
  'liked',exists(select 1 from fusein_private.editorial_events where post=edition and member=uid and kind='like')
       or exists(select 1 from fusein_private.feed_interactions where subject=s.key and actor=uid and kind='like'),
  'comments',(select count(*) from fusein_private.feed_interactions where subject=s.key and kind='comment'),
  'reposts',(select count(*) from fusein_private.feed_interactions where subject=s.key and kind='repost'),
  'shared',exists(select 1 from fusein_private.feed_interactions where subject=s.key and actor=uid and kind='repost')
 )) into result from (select value as key,case when left(value,2)='e:' then substr(value,3)::uuid end edition from jsonb_array_elements_text(keys)) s;
 if op in ('thread','comment','remove') then
  select coalesce(jsonb_agg(t),'[]') into replies from (
   select i.id,i.body,i.created_at,a.name,(i.actor=uid or fusein_private.allowed(true)) as removable
   from fusein_private.feed_interactions i join public.profiles a on a.id=i.actor
   where i.subject=k and i.kind='comment' order by i.created_at desc,i.id desc
   limit 15 offset greatest(0,coalesce((p->>'offset')::int,0))
  ) t;
 end if;
 return jsonb_build_object('counts',result,'comments',replies,'entry',new_entry);
end $$;
create function public.sage_feed_engage(op text,p jsonb) returns jsonb language sql security invoker set search_path=''
 as $$ select fusein_private.feed_engage(op,p) $$;
revoke all on function public.sage_feed_engage(text,jsonb),fusein_private.feed_engage(text,jsonb) from public,anon;
grant execute on function public.sage_feed_engage(text,jsonb),fusein_private.feed_engage(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
