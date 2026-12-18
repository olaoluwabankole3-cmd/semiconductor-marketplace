-- Serialized per mailbox across registration, recovery, devices and browser tabs.
create table fusein_private.mail_retry (
  mailbox text primary key, started timestamptz not null,
  next_try timestamptz not null, attempts int not null
);
create table fusein_private.mail_budget (reserved timestamptz not null);
alter table fusein_private.mail_retry enable row level security;
alter table fusein_private.mail_budget enable row level security;
revoke all on fusein_private.mail_retry,fusein_private.mail_budget from public,anon,authenticated;

-- Positive seconds after a new request, negative seconds if already waiting.
create function fusein_private.reserve_retry(k text) returns integer
language plpgsql security invoker set search_path='' as $$
declare r fusein_private.mail_retry; t timestamptz; delay int;
begin
 perform pg_advisory_xact_lock(hashtextextended(k,17));
 t:=clock_timestamp();
 delete from fusein_private.mail_retry where started<=t-interval '1 hour';
 select * into r from fusein_private.mail_retry where mailbox=k for update;
 if found and r.next_try>t then return -ceil(extract(epoch from r.next_try-t))::int; end if;
 r.started:=coalesce(r.started,t);
 r.attempts:=coalesce(r.attempts,0)+1;
 delay:=case r.attempts when 1 then 30 when 2 then 60 when 3 then 120
   else greatest(1,ceil(extract(epoch from r.started+interval '1 hour'-t))::int) end;
 insert into fusein_private.mail_retry values(k,r.started,t+make_interval(secs=>delay),r.attempts)
 on conflict(mailbox) do update set next_try=excluded.next_try,attempts=excluded.attempts;
 return delay;
end $$;
revoke all on function fusein_private.reserve_retry(text) from public,anon,authenticated;

create function fusein_private.request_mail(alias_key text,purpose text,proof text,invited boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare delay int; t timestamptz; oldest timestamptz; total int; issued boolean:=false;
begin
 if fusein_private.server_ok() is not true then raise insufficient_privilege; end if;
 if ($1 ~ '^em_[a-z0-9]{21}$' and $2 in ('register','recover') and $3 ~ '^[a-f0-9]{64}$' and $4 is not null) is not true then raise invalid_parameter_value; end if;
 delay:=fusein_private.reserve_retry($1);
 if delay<0 then return jsonb_build_object('wait',-delay); end if;
 perform pg_advisory_xact_lock(230719,19);
 t:=clock_timestamp();
 delete from fusein_private.mail_budget where reserved<=t-interval '24 hours';
 select count(*),min(reserved) into total,oldest from fusein_private.mail_budget;
 if total>=96 then return jsonb_build_object('wait',greatest(delay,ceil(extract(epoch from oldest+interval '24 hours'-t))::int),'full',true); end if;
 if not invited then issued:=fusein_private.email_code('issue',$1,$2,$3); end if;
 if issued then insert into fusein_private.mail_budget values(t); end if;
 return jsonb_build_object('delay',delay,'issued',issued);
end $$;
create function public.sage_request_mail(alias_key text,purpose text,proof text,invited boolean)
returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.request_mail($1,$2,$3,$4)
$$;
revoke all on function public.sage_request_mail(text,text,text,boolean),fusein_private.request_mail(text,text,text,boolean) from public,authenticated;
grant execute on function public.sage_request_mail(text,text,text,boolean),fusein_private.request_mail(text,text,text,boolean) to anon;
