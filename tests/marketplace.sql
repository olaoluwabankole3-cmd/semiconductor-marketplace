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
 insert into public.entries(kind,title,details,market_area,deliverables,price_unit,guide_price,lead_days)
 values('Request','SAGE test design','Write a UART verification plan.','Verification','Coverage report','USD',900,10);
 begin
 insert into public.entries(kind,title,details,guide_price) values('IP','Invalid currency','Example project',900);
 raise exception 'unpaired price';exception when check_violation then null;end;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('peer')::uuid,'session_id',md5('second')::uuid)::text,true);
 insert into public.profiles(name,skills,headline,goal) values('Peer','RTL','Hardware engineer','Design');
 insert into public.proposals(entry,message,amount,currency,days,plan)
 select id,'Project test proposal',850,'USD',8,array['Coverage report'] from public.entries where owner=md5('pilot')::uuid;
 if public.sage_project_step((select id from public.proposals where sender=auth.uid()),'select',0,'') then raise exception 'self award'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('pilot')::uuid,'session_id',md5('first')::uuid)::text,true);
 if not public.sage_project_step((select id from public.proposals where sender=md5('peer')::uuid),'select',0,'') then raise exception 'award';end if;
 if not exists(select from public.proposals where sender=md5('peer')::uuid and chosen and selected_at is not null) then raise exception 'missing timestamp';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('peer')::uuid,'session_id',md5('second')::uuid)::text,true);
 if not public.sage_project_step((select id from public.proposals where sender=auth.uid()),'submit',0,'Coverage report ready') then raise exception 'delivery';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('pilot')::uuid,'session_id',md5('first')::uuid)::text,true);
 if not public.sage_project_step((select id from public.proposals where sender=md5('peer')::uuid),'approve',0,'Coverage meets requirements') then raise exception 'approval';end if;
end$$;
reset role;
select stage,checkpoint,selected_at is not null as stamped,not has_column_privilege('authenticated','public.proposals','selected_at','UPDATE') as protected from public.proposals where sender=md5('peer')::uuid;
rollback;
