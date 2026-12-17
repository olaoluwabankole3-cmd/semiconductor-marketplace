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
 insert into public.entries(kind,title,details) values('Post','FPGA demo','Sample project');
 insert into public.appreciations(entry) select id from public.entries where owner=auth.uid();
 insert into public.discussion(entry,body) select id,'Great' from public.entries where owner=auth.uid();
 update public.appreciations set reaction='Helpful' where member=auth.uid();
 if not exists(select from public.appreciations where member=auth.uid() and reaction='Helpful') then raise exception 'reaction';end if;
 insert into public.discussion(entry,parent_id,body) select entry,id,'Nested' from public.discussion where author=auth.uid();
 insert into public.entries(kind,title,details,snippet,illustration,alt_text) values ('Post','RTL code','Test fixture','wire clk;','data:image/jpeg;base64,/9j/test','Timing');
 begin
 insert into public.discussion(entry,parent_id,body)
 select e.id,d.id,'Wrong parent' from public.entries e cross join public.discussion d where e.owner=auth.uid() and d.author=auth.uid() and e.id<>d.entry limit 1;
 raise exception 'cross thread'; exception when foreign_key_violation then null; end;
 begin
 insert into public.entries(kind,title,details,repost_of) select 'Post','Test repost','Testing repost',id from public.entries where owner=auth.uid() limit 1;
 raise exception 'self repost'; exception when sqlstate 'PT400' then null;end;
 delete from public.discussion where author=auth.uid() and parent_id is null;
 if not exists(select from public.discussion where author=auth.uid() and parent_id is null and body='Nested') then raise exception 'orphan'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('peer')::uuid,'session_id',md5('second')::uuid)::text,true);
 insert into public.profiles(name,skills,headline,goal) values('Peer','RTL','Hardware engineer','Design');
 insert into public.entries(kind,title,details,repost_of) select 'Post','Test quote','A useful example',id from public.entries where owner=md5('pilot')::uuid and title='FPGA demo';
 if not exists(select from public.entries where owner=auth.uid() and repost_of is not null) then raise exception 'repost missing'; end if;
 update public.appreciations set reaction='Celebrate' where member=md5('pilot')::uuid;
 if found then raise exception 'cross account reaction'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('pilot')::uuid,'session_id',md5('first')::uuid)::text,true);
 delete from public.entries where owner=auth.uid() and title='FPGA demo';
 if exists(select from public.entries where owner=md5('peer')::uuid) then raise exception 'repost remained'; end if;
end$$;
reset role;
select not has_column_privilege('anon','public.entries','illustration','SELECT') as member_only;
rollback;
