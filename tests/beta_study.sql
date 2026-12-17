begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites(email,founder) select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local request.headers='{"x-fusein-server":"test-only"}';
set local role authenticated;
do $$
declare link text; result jsonb;
begin
 for n in 1..3 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 insert into public.profiles(name,headline,skills) values('Test','Engineer','RTL');
 end loop;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 link:=public.sage_study('rotate','{}')->>'invite';
 if link is null or public.sage_study('join',jsonb_build_object('invite',link,'track','Design','consent','yes')) is not null then raise exception 'founder';end if;
 perform public.sage_study('pause','{}');
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 if public.sage_study('overview','{}') is not null or public.sage_study('resume','{}') is not null or
 public.sage_study('join',jsonb_build_object('invite',link,'track','Design','consent','yes')) is not null then raise exception 'pause';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 perform public.sage_study('resume','{}');
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 if public.sage_study('join',jsonb_build_object('invite',link,'track','Design')) is not null or public.sage_study('join','{"invite":"bad","consent":"yes","track":"Design"}') is not null then raise exception 'consent';end if;
 result:=public.sage_study('join',jsonb_build_object('invite',link,'track','Design','consent','yes'));
 if result->>'track' is distinct from 'Design' then raise exception 'join';end if;
 perform public.sage_study('answer','{"outcome":"Partial","ease":3,"device":"Phone","note":"Synthetic"}');
 perform public.sage_study('answer','{"outcome":"Completed","ease":4,"device":"Phone","note":"Synthetic"}');
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);
 if public.sage_study('state','{}')->>'active' is distinct from 'false' or public.sage_study('answer','{"outcome":"Blocked","ease":1,"device":"Tablet"}') is not null then raise exception 'isolation';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 result:=public.sage_study('overview','{}')->'results';
 if jsonb_array_length(result)<>1 or result->0->>'outcome' is distinct from 'Completed' or result->0 ? 'member' then raise exception 'totals';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 perform public.sage_study('leave','{}');
 if public.sage_study('state','{}')->>'active' is distinct from 'false' then raise exception 'withdrawal';end if;
end$$;
select 'consent, isolation, founder controls, deduplication and withdrawal passed' as result;
rollback;
