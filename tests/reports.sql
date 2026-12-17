begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites(email,founder) select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local request.headers='{"x-fusein-server":"test-only"}';
set local role authenticated;
do $$
declare post_id uuid; ticket uuid;
begin
 for n in 1..3 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 insert into public.profiles(name,headline,skills) values('Test','Engineer','RTL');
 end loop;
 insert into public.entries(kind,title,details) values('Post','System test','An example for review') returning id into post_id;
 if public.sage_report_entry(post_id,'Own content') then raise exception 'self report';end if;
 set local request.jwt.claims='{}';
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 if not public.sage_report_entry(post_id,'Misleading content') then raise exception 'failed report';end if;
 select id into strict ticket from public.member_requests where reported_entry=post_id;
 begin perform public.sage_report_entry(post_id,'Duplicate report');raise exception 'duplicate';exception when unique_violation then null;end;
 if public.sage_review_entry(ticket,true) then raise exception 'unauthorized hold'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 if not public.sage_review_entry(ticket,true) then raise exception 'hold failed';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);
 if exists(select from public.member_requests where id=ticket) then raise exception 'reporter exposed';end if;
 begin update public.entries set closed=false where id=post_id;raise exception 'reopened';exception when check_violation then null;end;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 if not public.sage_review_entry(ticket,false) or public.sage_review_entry(ticket,false) then raise exception 'restoration';end if;
end$$;
select 'report privacy, owner restrictions and reversible review passed' as result;
rollback;
