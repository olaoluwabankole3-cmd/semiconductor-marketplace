begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites(email,founder) select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local request.headers='{"x-fusein-server":"test-only"}';
set local role authenticated;
do $$
declare a uuid:=md5('3')::uuid; b uuid:=md5('2')::uuid; c uuid:=md5('1')::uuid; r uuid; x jsonb; gates jsonb:='[["NOT","B"],["AND","G1","A"]]';
begin
 for n in 1..3 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 insert into public.profiles(name,headline,skills) values('Test','Engineer','RTL');
 end loop;
 insert into public.companies(name,specialty,website,description) values('Test team','Logic','https://example.invalid','Test team only');
 if public.sage_organization('invite',b,'Design','Engineer',null,null,null) is not null then raise exception 'unreviewed';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',c,'session_id',md5('s1')::uuid)::text,true);
 perform public.sage_review_company(id,revision,true) from public.companies where id=a;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'session_id',md5('s3')::uuid)::text,true);
 perform public.sage_organization('invite',b,'Design','Engineer',null,null,null);
 perform public.sage_organization('invite',c,'Verification','Reviewer',null,null,null);
 r:=(public.sage_organization('create',null,'Design',null,'Example project','alarm',null)->>'id')::uuid;
 if r is null or public.sage_design('invite',r,b,null,null,null,null,0) is not null then raise exception 'pending';end if;
 for i in 1..2 loop
  perform set_config('request.jwt.claims',json_build_object('sub',md5(i::text)::uuid,'session_id',md5('s'||i)::uuid)::text,true);
  if public.sage_center(false)->>'orgInvites' is distinct from '1' then raise exception 'alert';end if;
  if public.sage_organization('accept',a,null,null,null,null,null) is null then raise exception 'join';end if;
  if public.sage_design('read',r,null,null,null,null,null,0) is not null then raise exception 'unassigned access';end if;
 end loop;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'session_id',md5('s3')::uuid)::text,true);
 if jsonb_array_length(public.sage_design('read',r,null,null,null,null,null,0)->'org'->'available')<>2 then raise exception 'roster';end if;
 perform public.sage_design('invite',r,b,null,null,null,null,0);
 perform public.sage_design('invite',r,c,null,null,null,null,0);
 for i in 1..2 loop
  perform set_config('request.jwt.claims',json_build_object('sub',md5(i::text)::uuid,'session_id',md5('s'||i)::uuid)::text,true);
  if public.sage_design('accept',r,null,null,null,null,null,0) is null then raise exception 'assignment';end if;
 end loop;
 if public.sage_design('save',r,null,1,'alarm','Design circuit',gates,0) is null then raise exception 'engineer';end if;
 if public.sage_organization('decide',r,null,'Approved','Self approval',null,2) is not null then raise exception 'self approval';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',c,'session_id',md5('s1')::uuid)::text,true);
 if public.sage_design('save',r,null,2,'alarm','Invalid edit','[]',0) is not null then raise exception 'reviewer write';end if;
 if public.sage_organization('decide',r,null,'Approved','Reviewed outputs',null,1) is not null then raise exception 'stale';end if;
 if public.sage_organization('decide',r,null,'Approved','Reviewed outputs',null,2) is null then raise exception 'review';end if;
 if public.sage_organization('decide',r,null,'Approved','Reviewed outputs',null,2) is not null then raise exception 'duplicate';end if;
 if public.sage_organization('hub',null,null,null,null,null,null)->'projects'->0->>'status' is distinct from 'Approved' then raise exception 'approval';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'session_id',md5('s3')::uuid)::text,true);
 perform public.sage_design('save',r,null,2,'alarm','New design','[["NOT","B"]]',0);
 if public.sage_organization('hub',null,null,null,null,null,null)->'projects'->0->>'status' is distinct from 'Awaiting review' then raise exception 'stale approval';end if;
 perform public.sage_organization('remove',b,null,null,null,null,null);
 perform set_config('request.jwt.claims',json_build_object('sub',b,'session_id',md5('s2')::uuid)::text,true);
 if public.sage_design('read',r,null,null,null,null,null,0) is not null then raise exception 'removed';end if;
end $$;
rollback;
