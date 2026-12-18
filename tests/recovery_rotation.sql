begin;
do $fixture$
declare u uuid:=gen_random_uuid();fresh uuid:=gen_random_uuid();old uuid:=gen_random_uuid();
 h text:='qa'||substr(md5(u::text),1,18); k text:=gen_random_uuid()::text;
begin
 insert into fusein_private.gateway values(encode(sha256(convert_to(k,'UTF8')),'hex'));
 perform set_config('request.headers',json_build_object('x-fusein-server',k)::text,true);
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(u,h||'@members.fusein.invalid',now(),'{"fusein_kind":"handle"}');
 perform public.fusein_handle_op('bind',h,u,repeat('a',64),null);
 insert into auth.sessions(id,user_id,created_at) values(old,u,now()-interval '3 minutes'),(fresh,u,clock_timestamp());
 perform set_config('qa.old',json_build_object('sub',u,'session_id',old)::text,true);
 perform set_config('qa.fresh',json_build_object('sub',u,'session_id',fresh)::text,true);
 perform set_config('qa.handle',h,true);
end $fixture$;
set local role authenticated;
do $checks$
begin
 perform set_config('request.jwt.claims',current_setting('qa.old'),true);
 if public.sage_replace_recovery(repeat('b',64)) then raise exception 'old grant'; end if;
 perform set_config('request.jwt.claims',current_setting('qa.fresh'),true);
 if public.sage_replace_recovery('bad') then raise exception 'format'; end if;
 if not public.sage_replace_recovery(repeat('b',64)) then raise exception 'fresh grant'; end if;
 if public.sage_replace_recovery(repeat('c',64)) then raise exception 'replay'; end if;
 if not public.member_access(false) or public.member_access(true) then raise exception 'roles'; end if;
 perform set_config('request.jwt.claims',current_setting('qa.old'),true);
 if public.member_access(false) then raise exception 'old session'; end if;
end $checks$;
set local role service_role;
do $claims$
begin
 if public.fusein_handle_op('claim',current_setting('qa.handle'),null,repeat('a',64),gen_random_uuid()) is not null then raise exception 'old code';end if;
 if public.fusein_handle_op('claim',current_setting('qa.handle'),null,repeat('b',64),gen_random_uuid()) is null then raise exception 'replacement';end if;
end $claims$;
reset role;
select 'passed' as rotation;
rollback;
