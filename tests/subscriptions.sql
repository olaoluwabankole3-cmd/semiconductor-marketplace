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
 if public.sage_team_plan('start') is not null then raise exception 'unreviewed';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',c,'session_id',md5('s1')::uuid)::text,true);
 perform public.sage_review_company(id,revision,true) from public.companies where id=a;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'session_id',md5('s3')::uuid)::text,true);
 begin
  perform public.sage_team_plan('metrics');raise exception 'non founder';
 exception when insufficient_privilege then null;end;
 if public.sage_team_plan('interest')->>'interested' is distinct from 'true' then raise exception 'interest';end if;
 x:=public.sage_team_plan('start');
 if x->>'status' is distinct from 'trial' or (x->>'expires')::timestamptz-(x->>'started')::timestamptz<>interval '30 days' then raise exception 'start';end if;
 perform public.sage_organization('create',null,'Design',null,'Example project','alarm',null);
 perform public.sage_design('create',null,null,null,'alarm','Private project',null,0);
 if public.sage_team_plan('report')->'report'->0->>'pending' is distinct from '1' then raise exception 'report';end if;
 perform public.sage_team_plan('cancel');
 if public.sage_team_plan('report') is not null or public.sage_team_plan('start')->>'status' is distinct from 'cancelled' then raise exception 'cancel';end if;
 if public.sage_team_plan('resume')->>'expires' is distinct from x->>'expires' then raise exception 'extension';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',b,'session_id',md5('s2')::uuid)::text,true);
 if public.sage_team_plan('report') is not null or public.sage_team_plan('start') is not null then raise exception 'foreign';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',c,'session_id',md5('s1')::uuid)::text,true);
 if (public.sage_team_plan('metrics')->>'active')::int<1 then raise exception 'metrics';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'session_id',md5('s3')::uuid)::text,true);
 update public.companies set name='Updated team' where id=a;
 if public.sage_team_plan('report') is not null or public.sage_team_plan('state')->>'status' is distinct from 'paused' then raise exception 'pause';end if;
end $$;
reset role;
update fusein_private.team_subscriptions set started=now()-interval '32 days',expires=now()-interval '2 days' where company=md5('3')::uuid;
set local role authenticated;
do $$begin
 if public.sage_team_plan('state')->>'status' is distinct from 'expired' then raise exception 'expiry';end if;
end $$;
rollback;
