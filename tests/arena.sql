begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites(email,founder) select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local request.headers='{"x-fusein-server":"test-only"}';
set local role authenticated;
do $$
declare a uuid; b uuid; slot uuid; league text; x text:=E'SAGE/1 sum\nXOR A B\nXOR C G1'; y text:=E'SAGE/1 carry\nAND A B\nAND B C\nAND A C\nOR G1 G2\nOR G3 G4';
begin
 for n in 1..3 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 insert into public.profiles(name,headline,skills) values('Test','Engineer','RTL');
 end loop;
 insert into public.companies(name,specialty,website,description) values('Test company','Design','https://example.invalid','Private simulation');
 if public.sage_logic_arena('host',null,null,null,'carry','Portfolio feedback',null) is not null then raise exception 'unreviewed';end if;
 insert into public.entries(kind,title,details,snippet) values('Portfolio','Chip DNA · Sum bit','Test sample sum',x) returning id into a;
 if public.sage_logic_arena('enter','relay',a,null,'sum',null,x) is null then raise exception 'open';end if;
 slot:=(public.sage_logic_arena('read','relay',null,null,null,null,null)->'rows'->0->>'slot')::uuid;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 perform public.sage_review_company(id,revision,true) from public.companies where id=md5('3')::uuid;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);
 league:=public.sage_logic_arena('host',null,null,null,'carry','Portfolio feedback',null)->>'id';
 if league is null then raise exception 'reviewed host';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 if public.sage_logic_arena('end',league,null,null,null,null,null) is not null then raise exception 'unauthorized end';end if;
 if public.sage_logic_arena('enter','sum',a,null,'sum',null,x) is not null then raise exception 'wrong owner';end if;
 insert into public.entries(kind,title,details,snippet) values('Portfolio','Chip DNA · Carry detector','Test sample carry',y) returning id into b;
 if public.sage_logic_arena('enter','relay',b,slot,'carry',null,y) is null then raise exception 'pairing';end if;
 if public.sage_logic_arena('enter',league,b,null,'carry',null,y) is null then raise exception 'sponsored';end if;
 if public.sage_logic_arena('enter',league,b,null,'carry',null,y) is not null then raise exception 'duplicate';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);
 update public.entries set closed=true where id=a;
 if public.sage_logic_arena('read','relay',null,null,null,null,null)->'rows'<>'[]'::jsonb then raise exception 'orphan';end if;
 update public.companies set name='Edited company' where id=auth.uid();
 if public.sage_logic_arena('read',league,null,null,null,null,null) is not null then raise exception 'stale sponsor';end if;
end $$;
rollback;
