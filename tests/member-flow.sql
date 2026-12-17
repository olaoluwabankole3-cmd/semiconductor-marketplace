-- Atomic, disposable database checks only. Never run a partial selection.
begin;
set local statement_timeout='8s';
do $fixture$
declare gateway text:=gen_random_uuid()::text; u uuid; s uuid; address text;
begin
 insert into fusein_private.gateway values(encode(sha256(convert_to(gateway,'UTF8')),'hex'));
 perform set_config('request.headers',json_build_object('x-fusein-server',gateway)::text,true);
 for n in 1..3 loop
  u:=gen_random_uuid();s:=gen_random_uuid();address:=u::text||'@example.invalid';
  insert into auth.users(id,email,email_confirmed_at) values(u,address,now());
  insert into auth.sessions(id,user_id,created_at) values(s,u,now());
  insert into fusein_private.invites(email,founder) values(address,false);
  perform set_config('qa.actor'||n,json_build_object('sub',u,'session_id',s)::text,true);
 end loop;
end $fixture$;
set local role authenticated;
do $checks$
declare buyer text:=current_setting('qa.actor1');engineer text:=current_setting('qa.actor2');other text:=current_setting('qa.actor3');
 brief uuid;bid uuid;second_bid uuid;course_id uuid;job uuid;application uuid;info jsonb;
begin
 for n in 1..3 loop
  perform set_config('request.jwt.claims',current_setting('qa.actor'||n),true);
  if public.member_access(false) is not true or public.member_access(true) is not false then raise exception 'session';end if;
  insert into public.profiles(name,headline,skills) values('QA','Disposable test','RTL');
 end loop;
 perform set_config('request.jwt.claims',buyer,true);
 if public.sage_direct('send',auth.uid(),'Test',0) is not null then raise exception 'self contact';end if;
 if (public.sage_direct('send',(engineer::jsonb->>'sub')::uuid,'Test request',0)->>'waiting')::boolean is not true then raise exception 'introduction';end if;
 if public.sage_direct('send',(engineer::jsonb->>'sub')::uuid,'Repeat',0) is not null then raise exception 'repeat';end if;
 perform set_config('request.jwt.claims',other,true);
 if jsonb_array_length(public.sage_direct('list',null,null,0))<>0 or jsonb_array_length(public.sage_direct('open',(buyer::jsonb->>'sub')::uuid,null,0)->'rows')<>0 then raise exception 'private message exposed';end if;
 perform set_config('request.jwt.claims',engineer,true);
 if (public.sage_center(true)->>'dmUnread')::int is distinct from 1 then raise exception 'dm notification';end if;
 if public.sage_direct('open',(buyer::jsonb->>'sub')::uuid,null,0)->'rows'->0->>'body' is distinct from 'Test request' then raise exception 'read';end if;
 if (public.sage_center(false)->>'dmUnread')::int is distinct from 0 then raise exception 'mark read';end if;
 if jsonb_array_length(public.sage_direct('send',(buyer::jsonb->>'sub')::uuid,'Hello',0)->'rows') is distinct from 2 then raise exception 'reply';end if;
 perform public.sage_direct('block',(buyer::jsonb->>'sub')::uuid,null,0);
 perform set_config('request.jwt.claims',buyer,true);
 if public.sage_direct('send',(engineer::jsonb->>'sub')::uuid,'Blocked',0) is not null then raise exception 'block';end if;
 insert into public.entries(kind,title,details) values('Request','Brief','Test only brief') returning id into brief;
 insert into public.entries(kind,title,details) values('Careers','Role','Test only role') returning id into job;
 insert into public.entries(kind,title,details,lessons) values('Academy','Course','Test only course',array['Test lesson one here','Test lesson two here']) returning id into course_id;
 perform set_config('request.jwt.claims',engineer,true);
 insert into public.proposals(entry,message,amount,currency,days,plan) values(brief,'Sample proposal',100,'USD',5,array['Review','Report']) returning id into bid;
 insert into public.proposals(entry,message,portfolio_url) values(job,'Sample applicant','https://example.invalid/cv') returning id into application;
 if public.sage_project_step(bid,'select',0,'') then raise exception 'self award'; end if;
 if (public.sage_lesson(course_id,-1)->>'done')::int is distinct from 0 then raise exception 'enrollment';end if;
 perform public.sage_lesson(course_id,0);
 if (public.sage_lesson(course_id,0)->>'done')::int is distinct from 1 then raise exception 'duplicate lesson'; end if;
 perform public.sage_lesson(course_id,1);
 perform set_config('request.jwt.claims',other,true);
 if exists(select from public.proposals where id in (bid,application)) or exists(select from public.course_progress where entry=course_id) then raise exception 'private data exposed';end if;
 insert into public.proposals(entry,message,amount,currency,days,plan) values(brief,'Second proposal',50,'USD',4,array['Review']) returning id into second_bid;
 perform set_config('request.jwt.claims',buyer,true);
 info:=public.sage_activity();
 if jsonb_array_length(info->'conversations')<>3 or (info->>'unread')::int<>3 then raise exception 'buyer alerts';end if;
 if public.sage_founder_overview() is not null then raise exception 'founder boundary';end if;
 if (info->'conversations')::text like '%example.invalid%' then raise exception 'CV in notification';end if;
 insert into public.receipts(proposal,seen) select id,activity_at from public.proposals where id=application;
 if (public.sage_activity()->>'unread')::int<>2 then raise exception 'read receipt';end if;
 if (public.sage_lesson(course_id,-1)->>'finished')::int is distinct from 1 then raise exception 'course totals';end if;
 if (select count(*) from public.proposals where entry=brief)<>2 then raise exception 'bid comparison';end if;
 update public.proposals set stage='Shortlisted' where id=application;
 if not found then raise exception 'shortlist';end if;
 if public.sage_project_step(bid,'select',0,'') is not true or public.sage_project_step(second_bid,'select',0,'') then raise exception 'selection';end if;
 for n in 0..2 loop
  perform set_config('request.jwt.claims',engineer,true);
  delete from public.proposals where id=bid;
  if found then raise exception 'withdraw award';end if;
  if public.sage_project_step(bid,'submit',greatest(n-1,0),'Test delivery') is not true then raise exception 'delivery';end if;
  if public.sage_project_step(bid,'approve',greatest(n-1,0),'Self decision') then raise exception 'self approval';end if;
  perform set_config('request.jwt.claims',buyer,true);
  if public.sage_project_step(bid,case when n=0 then 'revise' else 'approve' end,greatest(n-1,0),'Test decision') is not true then raise exception 'review';end if;
 end loop;
 if not exists(select from public.proposals where id=bid and stage='Completed' and checkpoint=2) then raise exception 'completion';end if;
 perform set_config('request.jwt.claims',other,true);
 if jsonb_array_length(public.sage_activity()->'conversations')<>1 then raise exception 'unrelated alerts';end if;
 if exists(select from public.replies where proposal=bid) or not exists(select from public.proposals where id=second_bid and stage='Declined') then raise exception 'losing bidder';end if;
end $checks$;
select '3 actors, direct requests, privacy, blocks, bids, revisions, completion, privacy, course, applicant, alerts, receipts, founder boundary passed' as checks;
rollback;
