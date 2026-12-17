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

 perform set_config('request.jwt.claims',json_build_object('sub',md5('peer')::uuid,'session_id',md5('second')::uuid)::text,true);
 insert into public.profiles(name,skills,headline,goal) values('Peer','RTL','Hardware engineer','Design');

 perform public.sage_direct('send',md5('pilot')::uuid,'Private test introduction',0);
 if public.sage_direct('send',md5('pilot')::uuid,'Second introduction',0) is not null then raise exception 'intro'; end if;
 if public.sage_inbox_status(null,false)->>'dmUnread'<>'0' then raise exception 'sender unread';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('pilot')::uuid,'session_id',md5('first')::uuid)::text,true);
 if public.sage_inbox_status(md5('peer')::uuid,false)->>'pending'<>'true' then raise exception 'missing message';end if;
 if public.sage_inbox_status(null,false)->>'dmUnread'<>'1' then raise exception 'unread';end if;
 perform public.sage_direct('open',md5('peer')::uuid,null,0);
 if public.sage_inbox_status(null,false)->>'dmUnread'<>'0' then raise exception 'read';end if;
 perform public.sage_direct('send',md5('peer')::uuid,'Private test response',0);
 perform public.sage_direct('block',md5('peer')::uuid,null,0);
 if public.sage_direct('send',md5('peer')::uuid,'After block',0) is not null then raise exception 'block';end if;
end$$;
reset role;
select not has_function_privilege('anon','public.sage_inbox_status(uuid,boolean)','EXECUTE') as protected;
rollback;
