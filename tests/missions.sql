begin;
insert into fusein_private.gateway values(encode(sha256(convert_to('test-only','UTF8')),'hex'));
insert into auth.users(id,email,email_confirmed_at) select md5(n::text)::uuid,n||'@example.invalid',now() from generate_series(1,4) n;
insert into auth.sessions(id,user_id) select md5('s'||n)::uuid,md5(n::text)::uuid from generate_series(1,4) n;
insert into fusein_private.invites(email,founder) select n||'@example.invalid',n=1 from generate_series(1,3) n;
set local request.headers='{"x-fusein-server":"test-only"}';
set local role authenticated;
do $$
declare post_id uuid; root_id uuid; events jsonb;
begin
 for n in 1..3 loop
 perform set_config('request.jwt.claims',json_build_object('sub',md5(n::text)::uuid,'session_id',md5('s'||n)::uuid)::text,true);
 insert into public.profiles(name,headline,skills) values('Test','Engineer','RTL');
 end loop;
 insert into public.entries(kind,title,details,contribution,tooling,outcome,snippet)
 values('Portfolio','Chip DNA · Sensor alarm','Invert the mute signal first.','Digital logic design','SAGE Missions, Boolean logic','4/4 input combinations passed in logic simulation.',E'SAGE/1 alarm\nNOT B\nAND A G1') returning id into post_id;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('2')::uuid,'session_id',md5('s2')::uuid)::text,true);
 if not exists(select 1 from public.entries where id=post_id and owner=md5('3')::uuid and snippet like 'SAGE/1 %' and not review_hold and not closed) then raise exception 'passport not visible';end if;
 delete from public.entries where id=post_id;
 if found then raise exception 'wrong member could remove project';end if;
 perform set_config('request.jwt.claims',json_build_object('sub',md5('3')::uuid,'session_id',md5('s3')::uuid)::text,true);
 delete from public.entries where id=post_id;
 if not found then raise exception 'could not withdraw design';end if;
end $$;
rollback;
