-- Disposable database only. Founder, lead, engineer and uninvited session.
begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites(email,founder) select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local request.headers='{"x-fusein-server":"test-only"}';
set local role authenticated;
do $$
declare post_id uuid; v uuid; before_count int; after_count int;
 feedback text:='Replayed 00, 01, 10 and 11. Only 10 asserted Y, so mute overrides the sensor. Add a transition test for mute changes while A stays high.';
begin
 for n in 1..3 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 insert into public.profiles(name,headline,skills) values('Test',case n when 2 then 'Design lead' else 'Verification engineer' end,'RTL');
 if n=1 then before_count:=(public.sage_beta_metrics()->>'active')::int; end if;
 end loop;
 insert into public.entries(kind,title,details,contribution,tooling,outcome,snippet)
 values('Portfolio','Chip DNA · Sensor alarm','Invert the mute signal first.','Digital logic design','SAGE Missions, Boolean logic','4/4 input combinations passed in logic simulation.',E'SAGE/1 alarm\nNOT B\nAND A G1') returning id,review_version into post_id,v;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 if not exists(select 1 from public.entries where id=post_id and owner=md5('3')::uuid and snippet like 'SAGE/1 %' and not review_hold and not closed) then raise exception 'passport not visible';end if;
 if public.sage_beta_metrics() is not null then raise exception 'lead saw founder metrics'; end if;
 if public.sage_reputation('write',post_id,v,'Verification',feedback,false,0) is null then raise exception 'review failed'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);
 if public.sage_reputation('project',post_id,null,null,null,null,0)->'reviews'->0->>'note' is distinct from feedback then raise exception 'review missing'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('4')::uuid,'session_id',md5('s4')::uuid)::text,true);
 if exists(select 1 from public.entries where id=post_id) then raise exception 'uninvited session saw project'; end if;
 begin
  perform public.sage_reputation('project',post_id,null,null,null,null,0);
  raise exception 'uninvited session could read reviews';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 after_count:=(public.sage_beta_metrics()->>'active')::int;
 if before_count is null or after_count is distinct from before_count+2 then
  raise exception 'Expected 2 additional active contributors, got %',after_count-before_count;
 end if;
end $$;
rollback;
