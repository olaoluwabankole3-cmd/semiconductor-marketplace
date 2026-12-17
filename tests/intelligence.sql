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
 insert into public.entries(kind,title,details) values('Portfolio','Memory bus','Example design signals') returning id into post_id;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 update public.profiles set skills='UVM, FPGA' where id=auth.uid();
 perform public.sage_reputation('write',post_id,review_version,'FPGA',repeat('x',40),true,0) from public.entries where id=post_id;
 insert into public.entries(kind,title,details) values('Request','UVM testbench','Build a verification plan') returning id into root_id;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);
 perform public.sage_focus('focus','Verification',null);
 events:=public.sage_discover(0);
 if events->>'focus' is distinct from 'Verification' or not events->'evidence' @> '[{"skill":"FPGA","peers":1}]' then raise exception 'focus and evidence';end if;
 if not exists(select from jsonb_array_elements(events->'picks') x where x->>'id'=root_id::text and x->>'reason' like 'Focus · %') then raise exception 'matching';end if;
 perform public.sage_focus('hide','person',md5('2')::uuid);
 perform public.sage_focus('hide','listing',root_id);
 events:=public.sage_discover(0);
 if events->>'hidden'<>'2' or exists(select from jsonb_array_elements(events->'people') x where x->>'id'=md5('2')::uuid::text)
  or exists(select from jsonb_array_elements(events->'picks') x where x->>'id'=root_id::text) then raise exception 'hidden';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 events:=public.sage_discover(0);
 if events->>'focus'<>'' or events->>'hidden'<>'0' then raise exception 'isolation';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);
 perform public.sage_focus('restore',null,null);
 perform public.sage_focus('focus','',null);
 update public.entries set closed=true where id=post_id;
 events:=public.sage_discover(0);
 if events->>'focus'<>'' or events->>'hidden'<>'0' or events->'evidence'<>'[]'::jsonb then raise exception 'reset';end if;
end $$;
rollback;
