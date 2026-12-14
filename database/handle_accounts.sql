-- The alias is an internal Auth identifier only. No claim of verified email.
create table fusein_private.handles (
 user_id uuid primary key references auth.users on delete cascade,
 handle text unique not null check(handle ~ '^[a-z][a-z0-9_]{2,23}$'),
 recovery_hash text not null check(recovery_hash ~ '^[0-9a-f]{64}$'),
 reset_lock uuid, reset_until timestamptz, valid_after timestamptz,
 created_at timestamptz not null default now()
);
alter table fusein_private.handles enable row level security;
revoke all on fusein_private.handles from public,anon,authenticated;
alter table public.profiles add column goal text not null default 'Explore'
 check(goal in ('Explore','Design','Source','Learn','Teach','Hire','Careers','Supply'));
grant insert(goal),update(goal) on public.profiles to authenticated;

create function public.fusein_gateway_ok() returns boolean language sql stable security invoker set search_path='' as $$
 select fusein_private.server_ok()
$$;
revoke all on function public.fusein_gateway_ok() from public,authenticated;
grant execute on function public.fusein_gateway_ok() to anon;

-- Only the account function may bind a server-created user or claim a recovery.
create function fusein_private.handle_op(op text,username text,account_id uuid,digest text,nonce uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 alias_email text:=username||'@members.fusein.invalid';
 found_id uuid;
begin
 if username is null or username !~ '^[a-z][a-z0-9_]{2,23}$' then raise invalid_parameter_value;end if;
 if op='bind' then
   if not exists(select from auth.users where id=account_id and email=alias_email and raw_app_meta_data->>'fusein_kind'='handle') then raise insufficient_privilege; end if;
   insert into fusein_private.handles(user_id,handle,recovery_hash) values(account_id,username,digest);
   insert into fusein_private.invites(email,founder) values(alias_email,false);
   return account_id;
 end if;
 if nonce is null then raise invalid_parameter_value;end if;
 if op='claim' then
   update fusein_private.handles h set reset_lock=nonce,reset_until=clock_timestamp()+interval '90 seconds'
    where h.handle=username and h.recovery_hash=digest and (h.reset_until is null or h.reset_until<clock_timestamp())
      and exists(select from fusein_private.invites i where i.email=alias_email and not i.founder and i.revoked_at is null)
    returning h.user_id into found_id;
 elsif op='finish' then
   update fusein_private.handles h set recovery_hash=digest,reset_lock=null,reset_until=null,valid_after=clock_timestamp()
    where h.handle=username and h.user_id=account_id and h.reset_lock=nonce returning h.user_id into found_id;
 elsif op='release' then
   update fusein_private.handles h set reset_lock=null,reset_until=null
    where h.handle=username and h.user_id=account_id and h.reset_lock=nonce returning h.user_id into found_id;
 else raise invalid_parameter_value;
 end if;
 return found_id;
end $$;
create function public.fusein_handle_op(op text,username text,account_id uuid,digest text,nonce uuid)
 returns uuid language sql security invoker set search_path='' as $$
 select fusein_private.handle_op(op,username,account_id,digest,nonce)
$$;
revoke all on function public.fusein_handle_op(text,text,uuid,text,uuid),fusein_private.handle_op(text,text,uuid,text,uuid) from public,anon,authenticated;
grant usage on schema fusein_private to service_role;
grant execute on function public.fusein_handle_op(text,text,uuid,text,uuid),fusein_private.handle_op(text,text,uuid,text,uuid) to service_role;

create or replace function fusein_private.allowed(admin_only boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select fusein_private.server_ok() and exists(
 select from auth.users u join auth.sessions s on s.user_id=u.id
 join fusein_private.invites i on lower(u.email)=i.email
 left join fusein_private.handles h on h.user_id=u.id
 where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
 and s.id=(auth.jwt()->>'session_id')::uuid and (s.not_after is null or s.not_after>now())
 and i.revoked_at is null and (i.granted_at is null or s.created_at>=i.granted_at)
 and ((h.user_id is null and i.email not like '%@members.fusein.invalid' and (not admin_only or i.founder))
 or (not admin_only and not i.founder and i.email=h.handle||'@members.fusein.invalid'
     and (h.valid_after is null or s.created_at>=h.valid_after))))
$$;
create or replace function fusein_private.eligible(address text) returns boolean
language sql stable security definer set search_path='' as $$
 select fusein_private.server_ok() and lower(address) not like '%@members.fusein.invalid' and exists(
 select from fusein_private.invites where email=lower(address) and revoked_at is null)
$$;
