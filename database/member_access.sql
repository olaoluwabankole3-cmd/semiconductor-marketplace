-- Existing authorizations remain valid. Re-authorizing a revoked account requires a fresh login.
alter table fusein_private.invites add column granted_at timestamptz,
 add column revoked_at timestamptz,
 add constraint founder_protected check(not founder or revoked_at is null);
create index invite_directory on fusein_private.invites(granted_at desc,email) where not founder;

create or replace function fusein_private.allowed(admin_only boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select fusein_private.server_ok() and exists(
 select from auth.users u join auth.sessions s on s.user_id=u.id
 join fusein_private.invites i on lower(u.email)=i.email
 where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
 and s.id=(auth.jwt()->>'session_id')::uuid and (s.not_after is null or s.not_after>now())
 and i.revoked_at is null and (i.granted_at is null or s.created_at>=i.granted_at)
 and (not admin_only or i.founder))
$$;
create or replace function fusein_private.eligible(address text) returns boolean
language sql stable security definer set search_path='' as $$
 select fusein_private.server_ok() and exists(
 select from fusein_private.invites where email=lower(address) and revoked_at is null)
$$;

-- Non-founders must be denied even when calling the RPC directly.
create function fusein_private.manage_members(operation text,address text,skip_rows int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target text:=lower(btrim(address)); changed text;
begin
 if not fusein_private.allowed(true) then raise insufficient_privilege; end if;
 if operation='list' then
   if skip_rows is null or skip_rows not between 0 and 100000 or length(target)>254 then
     raise invalid_parameter_value;
   end if;
   return (select coalesce(jsonb_agg(t),'[]'::jsonb) from (
     select i.email,i.granted_at,i.revoked_at,
       case when i.revoked_at is not null then 'Revoked'
            when p.id is not null then 'Onboarded'
            when u.email_confirmed_at is not null then 'Verified'
            when u.id is not null then 'Awaiting confirmation'
            else 'Invited' end as status
     from fusein_private.invites i
     left join auth.users u on lower(u.email)=i.email and not u.is_anonymous
     left join public.profiles p on p.id=u.id
     where not i.founder and strpos(i.email,coalesce(target,''))>0
     order by i.granted_at desc,i.email limit 21 offset skip_rows
   ) t);
 end if;
 if target is null or length(target)>254 or target !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
   raise invalid_parameter_value;
 end if;
 if operation='invite' then
   insert into fusein_private.invites(email,granted_at) values(target,clock_timestamp())
    on conflict(email) do nothing returning email into changed;
 elsif operation='restore' then
   update fusein_private.invites set revoked_at=null,granted_at=clock_timestamp()
    where not founder and email=target and revoked_at is not null returning email into changed;
 elsif operation='revoke' then
   update fusein_private.invites set revoked_at=clock_timestamp()
    where not founder and email=target and revoked_at is null returning email into changed;
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('changed',changed is not null);
end $$;

create function public.manage_members(operation text,address text,skip_rows int)
returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.manage_members(operation,address,skip_rows)
$$;
revoke all on function public.manage_members(text,text,int),fusein_private.manage_members(text,text,int) from public,anon,authenticated;
grant execute on function public.manage_members(text,text,int),fusein_private.manage_members(text,text,int) to authenticated;
