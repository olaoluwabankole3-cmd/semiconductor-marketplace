begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local role anon;
do $$ begin
 if public.gateway_rate(repeat('a',64),'login',1) then raise exception 'untrusted gateway'; end if;
end $$;
set local request.headers='{"x-fusein-server":"test-only"}';
do $$ begin
 if not public.gateway_rate(repeat('a',64),'login',1) or public.gateway_rate(repeat('a',64),'login',1) then raise exception 'rate'; end if;
 for n in 1..2 loop
 perform public.register_interest('{"name":"Synthetic","email":"test@example.invalid","role":"early_user","focus":"Other","company":"","pillar":"Network","message":""}');
 end loop;
 begin perform * from public.fusein_inquiries; raise exception 'anon read'; exception when insufficient_privilege then null;end;
end $$;
set local role authenticated;
do $$
declare e uuid; thread_id uuid;
begin
 for n in 1..4 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 if public.member_access(false) is distinct from (n<4) or public.member_access(true) is distinct from (n=1) then raise exception 'access %',n;end if;
 if n=4 then
 if exists(select from public.profiles) then raise exception 'outsider';end if;
 exit;
 end if;
 insert into public.profiles(id,name,headline,skills,bio) values(auth.uid(),'Test','Engineer','RTL','') on conflict(id) do update set id=excluded.id,name=excluded.name;
 if n=1 then
 if (select count(*) from public.fusein_inquiries where email='test@example.invalid')<>1 then raise exception 'duplicate';end if;
 update public.fusein_inquiries set status='reviewing' where email='test@example.invalid';
 delete from public.fusein_inquiries where email='test@example.invalid' and status='reviewing';
 if not found then raise exception 'review';end if;
 insert into public.entries(kind,title,details) values('Request','Test','Test details') returning id into e;
 elsif n=2 then
 update public.entries set closed=true where id=e;
 if found then raise exception 'cross write'; end if;
 insert into public.proposals(entry,message) values(e,'A private proposal') returning id into thread_id;
 insert into public.replies(proposal,body) values(thread_id,'When is the review?');
 elsif n=3 then
 if exists(select from public.replies where proposal=thread_id) then raise exception 'reply leak'; end if;
 begin
 insert into public.replies(proposal,body) values(thread_id,'Unauthorized');
 raise exception 'unauthorized reply';
 exception when insufficient_privilege then null; end;
 if exists(select from public.proposals where entry=e) then raise exception 'leak';end if;
 end if;
 end loop;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 if not exists(select from public.proposals where entry=e) then raise exception 'owner';end if;
 insert into public.replies(proposal,body) values(thread_id,'Next week');
 if (select count(*) from public.replies where proposal=thread_id)<>2 then raise exception 'owner conversation';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 if (select count(*) from public.replies where proposal=thread_id)<>2 then raise exception 'sender conversation';end if;
end $$;
select 'passed' as access_checks;
rollback;
