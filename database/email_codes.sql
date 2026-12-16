-- Optional email enrollment. Install before enabling SAGE_EMAIL_CODES.
-- Only a new, successfully challenged handle can gain mailbox recovery.
create table fusein_private.email_codes(
 alias_key text not null check(alias_key ~ '^em_[a-z0-9]{21}$'),
 purpose text not null check(purpose in ('register','recover')),
 proof text not null check(proof ~ '^[0-9a-f]{64}$'),
 expires timestamptz not null,
 primary key(alias_key,purpose)
);
alter table fusein_private.email_codes enable row level security;
revoke all on fusein_private.email_codes from public,anon,authenticated;
alter table fusein_private.handles add column mailbox_verified_at timestamptz;

create function fusein_private.email_code(operation text,alias_key text,purpose text,proof text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if fusein_private.server_ok() is not true then raise insufficient_privilege; end if;
 if $2 is null or $2 !~ '^em_[a-z0-9]{21}$' or $3 is null or $3 not in ('register','recover')
   or $4 is null or $4 !~ '^[0-9a-f]{64}$' then return false; end if;
 if operation='issue' then
  delete from fusein_private.email_codes where expires<=now();
  if $3='register' and exists(select from fusein_private.handles where handle=$2) then return false; end if;
  if $3='recover' and not exists(select from fusein_private.handles h join fusein_private.invites i
   on i.email=h.handle||'@members.fusein.invalid' where h.handle=$2 and h.mailbox_verified_at is not null
   and not i.founder and i.revoked_at is null) then return false; end if;
  insert into fusein_private.email_codes values($2,$3,$4,now()+interval '10 minutes')
   on conflict on constraint email_codes_pkey do update set proof=excluded.proof,expires=excluded.expires;
  return true;
 elsif operation='consume' and $3='register' then
  delete from fusein_private.email_codes e where e.alias_key=$2 and e.purpose=$3 and e.proof=$4 and e.expires>now();
  return found;
 elsif operation='bind' and $3='register' then
  -- The digest binds enrollment exclusively to the account just created by this request.
  update fusein_private.handles h set mailbox_verified_at=now()
   where h.handle=$2 and h.recovery_hash=$4 and h.created_at>now()-interval '2 minutes'
    and h.mailbox_verified_at is null;
  return found;
 end if;
 return false;
end $$;
create function public.sage_email_code(operation text,alias_key text,purpose text,proof text)
returns boolean language sql security invoker set search_path='' as $$
 select fusein_private.email_code($1,$2,$3,$4)
$$;
revoke all on function public.sage_email_code(text,text,text,text),fusein_private.email_code(text,text,text,text) from public,authenticated;
grant execute on function public.sage_email_code(text,text,text,text),fusein_private.email_code(text,text,text,text) to anon;

-- A one-time email proof enters the same reset lock and session rotation as private codes.
-- Never expose the stored recovery hash to the browser or API.
create function fusein_private.email_claim(username text,digest text,nonce uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare previous text; last_reset timestamptz;
begin
 select h.recovery_hash,h.valid_after into previous,last_reset from fusein_private.handles h
 where h.handle=$1 and h.mailbox_verified_at is not null for update;
 if not found then return null;end if;
 delete from fusein_private.email_codes e where e.alias_key=$1 and e.purpose='recover'
 and e.expires>now() and e.proof=$2
 and (last_reset is null or e.expires-interval '10 minutes'>last_reset);
 if not found then return null;end if;
 return fusein_private.handle_op('claim',$1,null,previous,$3);
end $$;
revoke all on function fusein_private.email_claim(text,text,uuid) from public,anon,authenticated;
grant execute on function fusein_private.email_claim(text,text,uuid) to service_role;

create or replace function public.fusein_handle_op(op text,username text,account_id uuid,digest text,nonce uuid)
 returns uuid language sql security invoker set search_path='' as $$
 select case when $1='claim' and left($2,3)='em_'
 then coalesce(fusein_private.handle_op($1,$2,$3,$4,$5),fusein_private.email_claim($2,$4,$5))
 else fusein_private.handle_op($1,$2,$3,$4,$5) end
$$;
revoke all on function public.fusein_handle_op(text,text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.fusein_handle_op(text,text,uuid,text,uuid) to service_role;
