begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
set local request.headers='{"x-fusein-server":"test-only"}';
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
(md5('pilot')::uuid,'testpilot@members.fusein.invalid',now(),'{"fusein_kind":"handle"}');
insert into auth.sessions(id,user_id,created_at) values(md5('first')::uuid,md5('pilot')::uuid,now());
set local role anon;
do $$begin
 if not public.fusein_gateway_ok() then raise exception 'gateway'; end if;
 begin perform public.fusein_handle_op('bind','testpilot',md5('pilot')::uuid,repeat('a',64),null);
 raise exception 'anon binding'; exception when insufficient_privilege then null;end;
end$$;
set local role service_role;
select public.fusein_handle_op('bind','testpilot',md5('pilot')::uuid,repeat('a',64),null);
set local role authenticated;
do $$begin
 perform set_config('request.jwt.claims',json_build_object('sub',md5('pilot')::uuid,'session_id',md5('first')::uuid)::text,true);
 if not public.member_access(false) or public.member_access(true) then raise exception 'membership';end if;
 insert into public.profiles(name,skills,headline,goal) values('Pilot','FPGA','Hardware designer','Design');
 insert into public.entries(kind,title,details) values('Portfolio','FPGA demo','Sample project');
 begin perform public.fusein_handle_op('claim','testpilot',null,repeat('a',64),gen_random_uuid());
 raise exception 'user claim'; exception when insufficient_privilege then null;end;
end$$;
set local role service_role;
do $$declare lock_id uuid:=gen_random_uuid(); u uuid:=md5('pilot')::uuid;
begin
 if public.fusein_handle_op('claim','testpilot',null,repeat('d',64),lock_id) is not null then raise exception 'incorrect code';end if;
 if public.fusein_handle_op('claim','testpilot',null,repeat('a',64),lock_id) is distinct from u then raise exception 'claim';end if;
 if public.fusein_handle_op('claim','testpilot',null,repeat('a',64),gen_random_uuid()) is not null then raise exception 'concurrent';end if;
 if public.fusein_handle_op('finish','testpilot',u,repeat('b',64),lock_id) is distinct from u then raise exception 'finish';end if;
 if public.fusein_handle_op('claim','testpilot',null,repeat('a',64),lock_id) is not null then raise exception 'replay';end if;
end$$;
set local role authenticated;
do $$begin
 if public.member_access(false) then raise exception 'old session';end if;
end$$;
reset role;
insert into auth.sessions(id,user_id,created_at) values(md5('fresh')::uuid,md5('pilot')::uuid,clock_timestamp());
set local role authenticated;
do $$begin
 perform set_config('request.jwt.claims',json_build_object('sub',md5('pilot')::uuid,'session_id',md5('fresh')::uuid)::text,true);
 if not public.member_access(false) or public.member_access(true) then raise exception 'fresh session';end if;
end$$;
select 'passed' as handle_checks;
rollback;
