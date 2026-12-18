-- Signed-in enrollment only. No email addresses, passwords or plain codes here.
create table fusein_private.member_mail_proofs(
 member_id uuid primary key references fusein_private.handles(user_id) on delete cascade,
 digest text not null check(digest ~ '^[a-f0-9]{64}$'),
 issued_at timestamptz not null
);
alter table fusein_private.member_mail_proofs enable row level security;
revoke all on fusein_private.member_mail_proofs from public,anon,authenticated;

create function fusein_private.member_mail(op text,alias_key text,proof text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare h fusein_private.handles; delay int; t timestamptz; oldest timestamptz; total int;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege; end if;
 select * into h from fusein_private.handles where user_id=auth.uid() for update;
 if not found or h.handle !~ '^em_[a-z0-9]{21}$' or not exists(
  select from fusein_private.invites i where i.email=h.handle||'@members.fusein.invalid'
   and not i.founder and i.revoked_at is null
 ) then return '{"status":"unavailable"}'; end if;
 if h.mailbox_verified_at is not null then return '{"status":"verified"}'; end if;
 if op='status' then return '{"status":"unverified"}'; end if;
 if alias_key is distinct from h.handle or proof is null or proof !~ '^[a-f0-9]{64}$'
    or h.reset_lock is not null or fusein_private.allowed(false) is not true
 then return '{"status":"unavailable"}'; end if;
 if op='confirm' then
  delete from fusein_private.member_mail_proofs p where p.member_id=h.user_id and p.digest=proof
    and p.issued_at>clock_timestamp()-interval '10 minutes'
    and (h.valid_after is null or p.issued_at>h.valid_after);
  if not found then return '{"status":"invalid"}'; end if;
  update fusein_private.handles set mailbox_verified_at=clock_timestamp() where user_id=h.user_id;
  return '{"status":"enabled"}';
 end if;
 if op is distinct from 'issue' or not exists(
  select from auth.sessions s where s.id=(auth.jwt()->>'session_id')::uuid
    and s.user_id=h.user_id and s.created_at>clock_timestamp()-interval '90 seconds'
 ) then return '{"status":"unavailable"}'; end if;
 delay:=fusein_private.reserve_retry(h.handle);
 if delay<0 then return jsonb_build_object('wait',-delay); end if;
 -- Same transaction lock and rolling free allowance as signup and reset.
 perform pg_advisory_xact_lock(230719,19);
 t:=clock_timestamp();
 delete from fusein_private.mail_budget where reserved<=t-interval '24 hours';
 select count(*),min(reserved) into total,oldest from fusein_private.mail_budget;
 if total>=96 then return jsonb_build_object('wait',greatest(delay,ceil(extract(epoch from oldest+interval '24 hours'-t))::int),'full',true); end if;
 delete from fusein_private.member_mail_proofs where issued_at<=t-interval '10 minutes';
 insert into fusein_private.member_mail_proofs values(h.user_id,proof,t)
 on conflict(member_id) do update set digest=excluded.digest,issued_at=excluded.issued_at;
 insert into fusein_private.mail_budget values(t);
 return jsonb_build_object('delay',delay,'issued',true);
end $$;
create function public.sage_member_mail(op text,alias_key text,proof text)
returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.member_mail($1,$2,$3)
$$;
revoke all on function public.sage_member_mail(text,text,text),fusein_private.member_mail(text,text,text) from public,anon,authenticated;
grant execute on function public.sage_member_mail(text,text,text),fusein_private.member_mail(text,text,text) to authenticated;
