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
declare e uuid; thread_id uuid; ticket uuid;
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
 if public.founder_counts() is null then raise exception 'founder counts';end if;
 insert into public.companies(id,name,specialty,website,description) values(auth.uid(),'Test Co','RTL','https://example.invalid','Test profile') on conflict(id) do update set name=excluded.name;
 insert into public.entries(kind,title,details,company) values('Request','Test','Test details',auth.uid()) returning id into e;
 elsif n=2 then
 insert into public.reading_list(resource,status) values('hdl','Saved');
 insert into public.discussion(entry,body) values(e,'Would a model help?');
 insert into public.appreciations(entry) values(e);
 if public.member_center()->'library'->>'hdl' is distinct from 'Saved' then raise exception 'resource save';end if;
 insert into public.member_requests(topic,message) values('Feedback','Please help') returning id into ticket;
 update public.member_requests set status='Resolved' where id=ticket;
 if found then raise exception 'self response';end if;
 if public.founder_counts() is not null then raise exception 'analytics leak';end if;
 update public.companies set name='Unauthorized' where id=md5('1')::uuid;
 if found then raise exception 'company edit'; end if;
 begin
 insert into public.entries(kind,title,details,company) values('Request','Test','Test details',md5('1')::uuid);
 raise exception 'false attribution';
 exception when check_violation then null;end;
 insert into public.tracking(member,entry,status) values(auth.uid(),e,'Saved') on conflict(member,entry) do update set status=excluded.status;
 if (public.workspace_counts()->>'saved')::int<>1 then raise exception 'saved';end if;
 update public.entries set closed=true where id=e;
 if found then raise exception 'cross write'; end if;
 insert into public.proposals(entry,message,amount,currency,days,plan) values(e,'A private proposal',500,'USD',7,array['Review labs']) returning id into thread_id;
 insert into public.replies(proposal,body) values(thread_id,'When is the review?');
 update public.proposals set stage='Completed' where id=thread_id;
 if found then raise exception 'self review'; end if;
 elsif n=3 then
 if exists(select from public.reading_list) or public.member_center()->'events' is distinct from '[]'::jsonb then raise exception 'activity leak';end if;
 insert into public.entries(kind,title,details) values('Academy','RTL course','An introduction to RTL');
 insert into public.entries(kind,title,details) values('Portfolio','UART verification','Coverage and test cases');
 if exists(select from public.member_requests where id=ticket) then raise exception 'ticket leak'; end if;
 if exists(select from public.tracking where entry=e) then raise exception 'private saves'; end if;
 if exists(select from public.replies where proposal=thread_id) then raise exception 'reply leak'; end if;
 begin
 insert into public.replies(proposal,body) values(thread_id,'Unauthorized');
 raise exception 'unauthorized reply';
 exception when insufficient_privilege then null; end;
 if exists(select from public.proposals where entry=e) then raise exception 'leak';end if;
 end if;
 end loop;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 if jsonb_array_length(public.member_center()->'events')<>2 then raise exception 'activity missing';end if;
 perform public.see_activity((public.member_center()->>'asof')::timestamptz);
 if (public.member_center()->'events'->0->>'fresh')::boolean then raise exception 'mark seen';end if;
 if not exists(select from public.proposals where entry=e) then raise exception 'owner';end if;
 update public.member_requests set status='Reviewing',response='Review in progress' where id=ticket;
 if not found then raise exception 'founder support';end if;
 if (select public.case_member(m) from public.member_requests m where m.id=ticket) is distinct from 'Test' then raise exception 'case owner';end if;
 if (public.workspace_counts()->>'unread')::int<>1 then raise exception 'unread';end if;
 insert into public.receipts(member,proposal,seen) values(auth.uid(),thread_id,now()) on conflict(member,proposal) do update set seen=excluded.seen;
 if (public.workspace_counts()->>'unread')::int<>0 then raise exception 'mark read';end if;
 update public.proposals set stage='Shortlisted' where id=thread_id;
 if not found then raise exception 'owner review'; end if;
 insert into public.replies(proposal,body) values(thread_id,'Next week');
 if (select count(*) from public.replies where proposal=thread_id)<>2 then raise exception 'owner conversation';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 if (select count(*) from public.replies where proposal=thread_id)<>2 then raise exception 'sender conversation';end if;
 if not exists(select from public.member_requests where id=ticket and response='Review in progress') then raise exception 'reply';end if;
end $$;
select 'passed' as access_checks;
rollback;
