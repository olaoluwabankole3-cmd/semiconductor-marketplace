-- Isolated staging test of the deployed limiter. No credentials, admissions or
-- sessions are issued. Roll back every counter, including routine cleanup.
begin;
set local statement_timeout='10s';
do $$
declare
 key_signup text:=encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex');
 key_login text:=encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex');
 key_pilot text:=encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex');
 i int;
begin
 for i in 1..7 loop
  if public.fusein_rate_limit(key_signup,'intake',6) is distinct from (i<=6) then raise exception 'signup %',i;end if;
 end loop;
 for i in 1..6 loop
  if public.fusein_rate_limit(key_pilot,'login',16) is not true then raise exception 'member %',i;end if;
 end loop;
 if public.fusein_rate_limit(key_pilot,'login',8) is not true then raise exception 'founder after six';end if;
 for i in 1..8 loop
  if public.fusein_rate_limit(key_login,'login',16) is not true then raise exception 'login %',i;end if;
 end loop;
 if public.fusein_rate_limit(key_login,'login',8) is not false then raise exception 'founder on ninth';end if;
 for i in 10..17 loop
  if public.fusein_rate_limit(key_login,'login',16) is distinct from (i<=16) then raise exception 'mixed %',i;end if;
 end loop;
end $$;
select 'passed' as shared_network_thresholds;
rollback;
