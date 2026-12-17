begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
set local request.headers='{"x-fusein-server":"test-only"}';
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
(md5('pilot')::uuid,'testpilot@members.fusein.invalid',now(),'{"fusein_kind":"handle"}');
insert into auth.sessions(id,user_id,created_at) values(md5('first')::uuid,md5('pilot')::uuid,now());
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
(md5('peer')::uuid,'testpeer@members.fusein.invalid',now(),'{"fusein_kind":"handle"}');
insert into auth.sessions(id,user_id,created_at) values(md5('second')::uuid,md5('peer')::uuid,now());
set local role anon;
do $$begin
 if not public.fusein_gateway_ok() then raise exception 'gateway'; end if;
 begin perform public.fusein_handle_op('bind','testpilot',md5('pilot')::uuid,repeat('a',64),null);
 raise exception 'anon binding'; exception when insufficient_privilege then null;end;
end$$;
set local role service_role;
select public.fusein_handle_op('bind','testpilot',md5('pilot')::uuid,repeat('a',64),null);
select public.fusein_handle_op('bind','testpeer',md5('peer')::uuid,repeat('b',64),null);
set local role authenticated;
do $$begin
 perform set_config('request.jwt.claims',json_build_object('sub',md5('pilot')::uuid,'session_id',md5('first')::uuid)::text,true);
 if not public.member_access(false) or public.member_access(true) then raise exception 'membership';end if;
 insert into public.profiles(name,skills,headline,goal) values('Pilot','FPGA','Hardware designer','Design');
 insert into public.entries(kind,title,details,track_type,track_mode,track_note,lessons)
 values('Academy','RTL essentials','Learn basic logic gates','Beginner','Under an hour','No prerequisites',array['Lesson one on logic gates']);
 insert into public.entries(kind,title,details,track_type,track_mode,track_place) values
 ('Careers','RTL intern','Write logic tests','Internship','Remote','Global'),
 ('Industry','Package review','Review bonded samples','Packaging','Prototype','Lagos');
 begin
 insert into public.entries(kind,title,details,track_type) values('Academy','Test invalid','Example class content','Internship');
 raise exception 'invalid type accepted';exception when check_violation then null;end;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('peer')::uuid,'session_id',md5('second')::uuid)::text,true);
 insert into public.profiles(name,skills,headline,goal) values('Peer','RTL','Hardware engineer','Design');
 perform public.sage_lesson((select id from public.entries where owner=md5('pilot')::uuid and kind='Academy'),-1);
 perform public.sage_lesson((select id from public.entries where owner=md5('pilot')::uuid and kind='Academy'),0);
 insert into public.proposals(entry,message) select id,'Private example response' from public.entries where owner=md5('pilot')::uuid and kind in ('Careers','Industry');
 if (select count(*) from public.proposals where sender=auth.uid())<>2 or not exists(select from public.course_progress where done=1) then raise exception 'participation';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('pilot')::uuid,'session_id',md5('first')::uuid)::text,true);
 if exists(select from public.course_progress where member=md5('peer')::uuid) then raise exception 'learner leak';end if;
 if (select count(*) from public.proposals where sender=md5('peer')::uuid)<>2 then raise exception 'missing responses';end if;
end$$;
select 'Course, application, supplier and privacy checks passed' as result;
rollback;
