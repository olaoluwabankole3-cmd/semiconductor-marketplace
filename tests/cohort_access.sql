-- Disposable database only, after cohort_access.sql. All test data rolls back.
begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
set constraints all immediate;
set local request.headers='{"x-fusein-server":"test-only"}';
do $$
begin
 begin
  insert into auth.users(id,email) values(gen_random_uuid(),'noinvite@example.invalid');
  raise exception 'unexpected admission';
 exception when raise_exception then
  if sqlerrm<>'A valid invitation is required' then raise; end if;
 end;
 insert into fusein_private.cohort_invites(digest,expires_at) values(repeat('e',64),now()-interval '1 day');
 if public.sage_invite_available(repeat('e',64)) then raise exception 'expired code accepted'; end if;
 -- Model the hosted Auth service writing app metadata later in the same transaction.
 set constraints all deferred;
 for n in 1..4 loop
  insert into fusein_private.cohort_invites(digest) values(repeat(n::text,64));
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
   values(md5(n::text)::uuid,n||'@example.invalid',now(),'{}');
  update auth.users set raw_app_meta_data=jsonb_build_object('sage_invite',repeat(n::text,64)) where id=md5(n::text)::uuid;
  insert into auth.sessions(id,user_id) values(md5('s'||n)::uuid,md5(n::text)::uuid);
  insert into fusein_private.invites(email,founder) values(n||'@example.invalid',n=4);
  perform set_config('qa.actor'||n,json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 end loop;
 set constraints all immediate;
 begin
  insert into auth.users(id,email,raw_app_meta_data) values(gen_random_uuid(),'again@example.invalid',jsonb_build_object('sage_invite',repeat('1',64)));
  raise exception 'duplicate signup';
 exception when raise_exception then
  if sqlerrm<>'A valid invitation is required' then raise; end if;
 end;
 if public.sage_invite_available(repeat('1',64)) then raise exception 'reuse'; end if;
end $$;
set local role authenticated;
do $$
declare project uuid; doc jsonb; feedback jsonb; share jsonb;
begin
 for n in 1..4 loop
  perform set_config('request.jwt.claims',current_setting('qa.actor'||n),true);
  insert into public.profiles(name,headline,skills) values('Tester','Engineer','RTL');
 end loop;
 perform set_config('request.jwt.claims',current_setting('qa.actor1'),true);
 project:=(public.sage_cohort('create','{"title":"QA logic","details":"Sensor with mute","snippet":"SAGE/1 alarm"}')->>'id')::uuid;
 doc:=jsonb_build_object('id',project);
 share:=doc||jsonb_build_object('peer',md5('2')::uuid);
 feedback:=doc||jsonb_build_object('version',public.sage_cohort('project',doc)->>'version','skill','Verification',
  'note','Checked all inputs. Add a mute transition test.','endorsed',false);
 if public.sage_cohort('write',feedback) is not null then raise exception 'self-review';end if;
 perform set_config('request.jwt.claims',current_setting('qa.actor2'),true);
 if public.sage_cohort('project',doc) is not null or public.sage_cohort('add',share) is not null then raise exception 'default visibility';end if;
 perform set_config('request.jwt.claims',current_setting('qa.actor1'),true);
 perform public.sage_cohort('add',share);
 perform set_config('request.jwt.claims',current_setting('qa.actor2'),true);
 if public.sage_cohort('write',feedback) is null then raise exception 'selected review';end if;
 for n in 3..4 loop
  perform set_config('request.jwt.claims',current_setting('qa.actor'||n),true);
  if public.sage_cohort('project',doc) is not null or public.sage_cohort('write',feedback) is not null
    or public.sage_cohort('list','{}') <> '[]'::jsonb or exists(select from public.entries where id=project)
    then raise exception 'leak'; end if;
 end loop;
 if (public.sage_beta_metrics()->>'active')::int<>2 then raise exception 'metrics';end if;
 perform set_config('request.jwt.claims',current_setting('qa.actor1'),true);
 perform public.sage_cohort('revoke',share);
 if public.sage_cohort('project',doc)->'reviews'->0->>'note' is distinct from feedback->>'note' then raise exception 'owner lost feedback';end if;
 perform set_config('request.jwt.claims',current_setting('qa.actor2'),true);
 if public.sage_cohort('project',doc) is not null then raise exception 'revocation failed';end if;
end $$;
rollback;
