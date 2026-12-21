begin;
create table fusein_private.editorial(
 id uuid primary key default gen_random_uuid(), seed text unique, story jsonb not null,
 state text not null default 'review' check(state in ('draft','review','approved','rejected','release')),
 release_at timestamptz, revision integer not null default 1, changed timestamptz not null default now(),
 check ((state='release')=(release_at is not null)), check (octet_length(story::text)<12000)
);
create table fusein_private.editorial_events(
 post uuid references fusein_private.editorial on delete cascade,
 member uuid references auth.users on delete cascade,
 kind text check(kind in ('open','save','like','source')),primary key(post,member,kind)
);
alter table fusein_private.editorial enable row level security;
alter table fusein_private.editorial_events enable row level security;
revoke all on fusein_private.editorial,fusein_private.editorial_events from public,anon,authenticated;

create function fusein_private.edition(op text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); key_id uuid:=nullif(p->>'id','')::uuid; answer jsonb; item jsonb:=p->'story'; status text:=p->>'state'; ts timestamptz;
begin
 if actor is null or fusein_private.allowed(false) is not true then raise insufficient_privilege; end if;
 if op='feed' then
  select jsonb_agg(to_jsonb(t) order by featured desc, release_at desc) into answer from (
   select e.id,e.story,e.release_at,(e.story->>'featured')::boolean featured,
   (select jsonb_agg(kind) from fusein_private.editorial_events where post=e.id and member=actor) actions
   from fusein_private.editorial e where state='release' and release_at<=now()
   order by featured desc, release_at desc limit 300) t;
  return coalesce(answer,'[]');
 elsif op='event' then
  if not exists(select from fusein_private.editorial where id=key_id and state='release' and release_at<=now()) then raise insufficient_privilege; end if;
  if p->>'kind' in ('save','like') and p->>'active'='false' then
   delete from fusein_private.editorial_events where member=actor and post=key_id and kind=p->>'kind';
  else
   insert into fusein_private.editorial_events values(key_id,actor,p->>'kind') on conflict do nothing;
  end if;
  return '{"ok":true}';
 end if;
 if fusein_private.allowed(true) is not true then raise insufficient_privilege;end if;
 if op='queue' then
  select jsonb_agg(to_jsonb(e)||jsonb_build_object('metrics',(
   select jsonb_object_agg(kind,n) from (select kind,count(*) n from fusein_private.editorial_events where post=e.id and not exists (select from fusein_private.synthetic_accounts qa where qa.member=editorial_events.member) group by kind) z
  )) order by changed desc,seed) into answer from fusein_private.editorial e;
  return coalesce(answer,'[]');
 elsif op='write' then
  if status='release' then ts:=coalesce((p->>'date')::timestamptz,now());end if;
  if key_id is null then
   insert into fusein_private.editorial(story,state,release_at) values(item,status,ts) returning id into key_id;
  else
   update fusein_private.editorial set story=item,state=status,release_at=ts,changed=now(),revision=revision+1
    where id=key_id and revision=(p->>'revision')::int;
   if not found then return '{"conflict":true}';end if;
  end if;
  return jsonb_build_object('id',key_id);
 end if;
 raise invalid_parameter_value;
end $$;
create function public.sage_edition(op text,p jsonb) returns jsonb language sql security invoker set search_path=''
 as $$ select fusein_private.edition(op,p) $$;
revoke all on function public.sage_edition(text,jsonb),fusein_private.edition(text,jsonb) from public,anon;
grant execute on function public.sage_edition(text,jsonb),fusein_private.edition(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
