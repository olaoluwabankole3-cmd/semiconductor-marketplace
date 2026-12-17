begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites(email,founder) select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local request.headers='{"x-fusein-server":"test-only"}';
set local role authenticated;
do $$
declare post_id uuid; root_id uuid; events jsonb;
begin
 for n in 1..3 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 insert into public.profiles(name,headline,skills) values('Test','Engineer','RTL');
 end loop;

 insert into public.entries(kind,title,details,link) values('Post','Technical news','An example for review','https://example.invalid/test') returning id into post_id;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);

 if public.sage_story_threads(array['https://example.invalid/test'])->0->>'id' is distinct from post_id::text then raise exception 'missing topic';end if;
 insert into public.discussion(entry,body) values(post_id,'What about yield?') returning id into root_id;
 insert into public.appreciations(entry,reaction) values(post_id,'Helpful');
 insert into public.entries(kind,title,details,repost_of) values('Post','Yield study','More information on yields',post_id);
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);

 if public.sage_center(true)->'events'<>'[]'::jsonb then raise exception 'unrelated event';end if;
 insert into public.discussion(entry,parent_id,body) values(post_id,root_id,'Great question');
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);

 events:=public.sage_center(false)->'events';
 if jsonb_array_length(events)<>1 or not events @> '[{"kind":"Reply","fresh":true}]' then raise exception 'reply or self event';end if;
 perform public.see_activity(statement_timestamp());
 if public.sage_center(true)->'events' @> '[{"fresh":true}]' then raise exception 'read cursor';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);

 events:=public.sage_center(true)->'events';
 if jsonb_array_length(events)<>4 or not events @> '[{"kind":"Repost"},{"kind":"Helpful"},{"kind":"Comment"}]' then raise exception 'owner activity';end if;
 update public.entries set closed=true where id=post_id;
 if public.sage_story_threads(array['https://example.invalid/test'])<>'[]'::jsonb then raise exception 'closed post';end if;
end $$;
rollback;
