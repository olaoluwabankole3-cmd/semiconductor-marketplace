begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites(email,founder) select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local request.headers='{"x-fusein-server":"test-only"}';
set local role authenticated;
do $$
declare room uuid; a uuid:=md5('3')::uuid; b uuid:=md5('2')::uuid; gates jsonb:='[["NOT","B"]]';
begin
 for n in 1..3 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 insert into public.profiles(name,headline,skills) values('Test','Engineer','RTL');
 end loop;
 room:=(public.sage_design('create',null,null,null,'alarm','Test circuit',null,0)->>'id')::uuid;
 if public.sage_design('invite',room,b,null,null,null,null,0) is null then raise exception 'invite';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',b,'session_id',md5('s2')::uuid)::text,true);
 if (public.sage_center(false)->>'designInvites')::integer<>1 then raise exception 'count';end if;
 if public.sage_design('list',null,null,null,null,null,null,0)->'rooms'->0->>'head' is not null then raise exception 'pending disclosure';end if;
 if public.sage_design('read',room,null,null,null,null,null,0) is not null then raise exception 'access before consent';end if;
 if public.sage_design('accept',room,null,null,null,null,null,0) is null then raise exception 'accept';end if;
 if public.sage_design('save',room,null,1,'alarm','Invert mute',gates,0)->>'head' is distinct from '2' then raise exception 'save';end if;
 if public.sage_design('delete',room,null,null,null,null,null,0) is not null then raise exception 'delete';end if;
 if public.sage_design('invite',room,md5('1')::uuid,null,null,null,null,0) is not null then raise exception 'invite permissions';end if;
 perform public.sage_design('note',room,null,2,null,'Use AND next',null,0);
 perform set_config('request.jwt.claims',json_build_object('sub',md5('1')::uuid,'session_id',md5('s1')::uuid)::text,true);
 if public.sage_design('read',room,null,null,null,null,null,0) is not null then raise exception 'outside read';end if;
 if public.sage_design('accept',room,null,null,null,null,null,0) is not null then raise exception 'outside accept';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'session_id',md5('s3')::uuid)::text,true);
 if public.sage_design('save',room,null,1,'alarm','Old version','[]',0)->>'conflict' is distinct from '2' then raise exception 'stale';end if;
 if public.sage_design('read',room,null,null,null,null,null,0)->'notes'->0->>'body' is distinct from 'Use AND next' then raise exception 'note missing';end if;
 if public.sage_design('read',room,null,1,null,null,null,0)->'notes'<>'[]'::jsonb then raise exception 'wrong revision';end if;
 perform public.sage_design('remove',room,b,null,null,null,null,0);
 perform set_config('request.jwt.claims',json_build_object('sub',b,'session_id',md5('s2')::uuid)::text,true);
 if public.sage_design('read',room,null,null,null,null,null,0) is not null then raise exception 'revoked';end if;
end $$;
rollback;
