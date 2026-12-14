begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('invites-test','UTF8')),'hex'));
set local request.headers='{"x-fusein-server":"invites-test"}';
insert into auth.users(id,email,email_confirmed_at)
 select md5('user'||n)::uuid,'member'||n||'@example.invalid',now() from generate_series(1,2)n;
insert into auth.sessions(id,user_id,created_at)
 select md5('session'||n)::uuid,md5('user'||n)::uuid,now() from generate_series(1,2)n;
insert into fusein_private.invites(email,founder) values('member1@example.invalid',true),('member2@example.invalid',false);
set local role anon;
do $$ begin
 begin perform public.manage_members('list','',0); raise exception 'anonymous list leak';
 exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
do $$
declare
 founder_claim text:=json_build_object('sub',md5('user1')::uuid,'session_id',md5('session1')::uuid)::text;
 member_claim text:=json_build_object('sub',md5('user2')::uuid,'session_id',md5('session2')::uuid)::text;
 m text:='member2@example.invalid'; invite text:='pilot@example.invalid';
begin
 perform set_config('request.jwt.claims',member_claim,true);
 if not public.member_access(false) then raise exception 'fixture';end if;
 begin perform public.manage_members('list','',0);raise exception 'member list leak';
 exception when insufficient_privilege then null; end;
 begin perform public.manage_members('invite',invite,0);raise exception 'member escalation';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',founder_claim,true);
 if public.manage_members('revoke','member1@example.invalid',0) != '{"changed":false}'::jsonb then raise exception 'founder revoked';end if;
 if public.manage_members('invite',upper(invite),0) != '{"changed":true}'::jsonb then raise exception 'invite';end if;
 if public.manage_members('invite',invite,0) != '{"changed":false}'::jsonb then raise exception 'duplicate';end if;
 if public.manage_members('list',invite,0)->0->>'status' is distinct from 'Invited' then raise exception 'search';end if;
 perform public.manage_members('revoke',m,0);
 if public.manage_members('invite',m,0) != '{"changed":false}'::jsonb then raise exception 'silent restore';end if;
 perform set_config('request.jwt.claims',member_claim,true);
 if public.member_access(false) then raise exception 'revoked session'; end if;
 perform set_config('request.jwt.claims',founder_claim,true);
 if public.manage_members('restore',m,0) != '{"changed":true}'::jsonb then raise exception 'restore';end if;
 perform set_config('request.jwt.claims',member_claim,true);
 if public.member_access(false) then raise exception 'stale session';end if;
end $$;
reset role;
insert into auth.sessions(id,user_id,created_at) values(md5('fresh')::uuid,md5('user2')::uuid,clock_timestamp());
set local role authenticated;
do $$begin
 perform set_config('request.jwt.claims',json_build_object('sub',md5('user2')::uuid,'session_id',md5('fresh')::uuid)::text,true);
 if not public.member_access(false) or public.member_access(true) then raise exception 'fresh session';end if;
end $$;
select 'passed' as membership_checks;
rollback;
