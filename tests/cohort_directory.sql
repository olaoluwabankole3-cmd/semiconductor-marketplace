-- Isolated QA fixtures only. Never run a partial selection.
begin;
do $$
declare x uuid; y uuid; n integer;
begin
 select id into strict x from public.profiles order by id limit 1;
 select id into strict y from public.profiles where id<>x order by id limit 1;
 select count(*) into n from public.profiles;
 if n<2 or exists(select from auth.users u where not exists(select from fusein_private.synthetic_accounts q where q.member=u.id)) then raise exception 'Unexpected fixtures';end if;
 delete from fusein_private.synthetic_accounts where member=x;
 perform set_config('request.jwt.claim.sub',x::text,true);
 if (select count(*) from fusein_private.cohort_directory)<>1 or fusein_private.same_directory(y) then raise exception 'participant could see test';end if;
 perform set_config('request.jwt.claim.sub',y::text,true);
 if (select count(*) from fusein_private.cohort_directory)<>n-1 or fusein_private.same_directory(x) then raise exception 'test could see participant';end if;
end $$;
rollback;
