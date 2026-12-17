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
 update public.profiles set discipline='Verification' where id=auth.uid();
 insert into public.profile_history(category,position,organization,started) values ('Experience','Design engineer','Test firm',2024);
 insert into public.entries(kind,title,details,illustration,alt_text,snippet) values ('Portfolio','Demo','Sample project','data:image/jpeg;base64,/9j/test','Test chart','wire clk;');
 if not public.edit_portfolio((select id from public.entries where owner=auth.uid()),'Demo','Updated description','Design','RTL','Tested','','wire clk;') then raise exception 'owner edit';end if;
 begin
 insert into public.profile_history(category,position,organization,started,ended) values ('Education','BEng','Test school',2024,2022);
 raise exception 'dates';exception when check_violation then null; end;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('peer')::uuid,'session_id',md5('second')::uuid)::text,true);
 insert into public.profiles(name,skills,headline,goal) values('Peer','RTL','Hardware engineer','Design');
 if not exists(select from public.profile_history where member=md5('pilot')::uuid) then raise exception 'history not visible';end if;
 update public.profile_history set position='Changed' where member=md5('pilot')::uuid;
 if found then raise exception 'unauthorized edit';end if;
 delete from public.profile_history where member=md5('pilot')::uuid;
 if found then raise exception 'unauthorized delete';end if;
 begin
  insert into public.profile_history(member,category,position,organization,started) values(md5('pilot')::uuid,'Experience','Fake','Test firm',2024);
  raise exception 'unauthorized insert';
 exception when insufficient_privilege then null;end;
 if public.edit_portfolio((select id from public.entries where owner=md5('pilot')::uuid),'Test','Unauthorized edit','','','','','') then raise exception 'unauthorized project update';end if;
end$$;
reset role;
select not has_table_privilege('anon','public.profile_history','select') as private,not has_function_privilege('anon','public.edit_portfolio(uuid,text,text,text,text,text,text,text)','execute') as protected;
rollback;
