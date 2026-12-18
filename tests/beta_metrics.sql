-- Atomic, disposable database checks only. Never run a partial selection.
begin;
set local statement_timeout='8s';
do $fixture$
declare gateway text:=gen_random_uuid()::text; u uuid; s uuid; address text;
begin
 insert into fusein_private.gateway values(encode(sha256(convert_to(gateway,'UTF8')),'hex'));
 perform set_config('request.headers',json_build_object('x-fusein-server',gateway)::text,true);
 for n in 1..2 loop
  u:=gen_random_uuid();s:=gen_random_uuid();address:=u::text||'@example.invalid';
  insert into auth.users(id,email,email_confirmed_at) values(u,address,now());
  insert into auth.sessions(id,user_id,created_at) values(s,u,now());
  insert into fusein_private.invites(email,founder) values(address,n=1);
  perform set_config('qa.actor'||n,json_build_object('sub',u,'session_id',s)::text,true);
 end loop;
end $fixture$;
set local role authenticated;
do $checks$
declare baseline jsonb; result jsonb;
begin
 if has_function_privilege('anon','public.sage_beta_metrics()','execute') then raise exception 'anonymous';end if;
 perform set_config('request.jwt.claims',current_setting('qa.actor2'),true);
 if public.sage_beta_metrics() is not null then raise exception 'member';end if;
 perform set_config('request.jwt.claims',current_setting('qa.actor1'),true);
 baseline:=public.sage_beta_metrics();
 if baseline is null then raise exception 'founder';end if;
 perform set_config('qa.before',baseline::text,true);
end $checks$;
reset role;
do $fixture$
declare actor uuid:=(current_setting('qa.actor2')::jsonb->>'sub')::uuid;
begin
 insert into public.profiles(id,name,headline,skills) values(actor,'QA','QA only','RTL');
 insert into public.entries(owner,kind,title,details,created_at)
 select actor,'Post','QA sample','Disposable record',now()-n*interval '24 hours' from generate_series(1,3) n;
 insert into fusein_private.study_members(member,track,outcome) values(actor,'Learn','Blocked');
end $fixture$;
set local role authenticated;
do $checks$
declare baseline jsonb:=current_setting('qa.before')::jsonb; result jsonb:=public.sage_beta_metrics(); k text;
begin
 foreach k in array array['profiles','active','returning','blocked'] loop
 if (result->>k)::int is distinct from (baseline->>k)::int+1 then raise exception 'wrong %',k;end if;
 end loop;
end $checks$;
reset role;
select 'passed' as metrics;
rollback;
