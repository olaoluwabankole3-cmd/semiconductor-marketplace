begin;

alter table fusein_private.invites
 add column google_user uuid,
 add column google_alias text unique,
 add constraint google_invitation check (
  (google_user is null and google_alias is null) or
  (google_user is not null and google_alias is not null and not founder and
   google_alias ~ '^em_[a-z0-9]{21}@members[.]fusein[.]invalid$')
 );

-- Serialize Google and password registration of the same member identifier.
create function fusein_private.guard_google_alias() returns trigger
language plpgsql set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.email,71415));
 if exists(select from fusein_private.invites where google_alias=new.email) then
  raise unique_violation using message='The sign-in address already uses Google.';
 end if;
 return new;
end $$;
create trigger sage_guard_google_alias before insert on fusein_private.invites
 for each row when (new.email ~ '^em_[a-z0-9]{21}@members[.]fusein[.]invalid$')
 execute function fusein_private.guard_google_alias();
revoke all on function fusein_private.guard_google_alias() from public,anon,authenticated;

create function fusein_private.google_session(account uuid,address text) returns boolean
language sql stable set search_path='' as $$
 select coalesce(auth.jwt()->'amr' @> '[{"method":"oauth"}]'::jsonb,false)
 and exists(select from auth.identities i where i.user_id=account and i.provider='google'
  and lower(i.identity_data->>'email')=address and i.identity_data->>'email_verified'='true')
$$;
revoke all on function fusein_private.google_session(uuid,text) from public,anon,authenticated;

create or replace function fusein_private.allowed(admin_only boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select fusein_private.server_ok() and exists(
 select from auth.users u join auth.sessions s on s.user_id=u.id
 join fusein_private.invites i on lower(u.email)=i.email
 left join fusein_private.handles h on h.user_id=u.id
 where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
 and s.id=(auth.jwt()->>'session_id')::uuid and (s.not_after is null or s.not_after>now())
 and i.revoked_at is null and (i.granted_at is null or s.created_at>=i.granted_at)
 and (i.google_user is null or (i.google_user=u.id and fusein_private.google_session(u.id,i.email)))
 and ((h.user_id is null and i.email not like '%@members.fusein.invalid' and (not admin_only or i.founder))
 or (not admin_only and not i.founder and i.email=h.handle||'@members.fusein.invalid'
     and (h.valid_after is null or s.created_at>=h.valid_after))))
$$;

create function fusein_private.google_admit(alias_email text) returns text
language plpgsql security definer set search_path='' as $$
declare
 account uuid:=auth.uid();
 address text;
 admission fusein_private.invites%rowtype;
begin
 -- The gateway supplies the same private alias that password signup uses.
 if not fusein_private.server_ok() or alias_email is null or
  alias_email !~ '^em_[a-z0-9]{21}@members[.]fusein[.]invalid$' then
  return 'denied';
 end if;
 select lower(u.email) into address from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=account and u.email_confirmed_at is not null and not u.is_anonymous
  and s.id=(auth.jwt()->>'session_id')::uuid and (s.not_after is null or s.not_after>now());
 if address is null or address like '%@members.fusein.invalid' or
  not fusein_private.google_session(account,address) then return 'denied'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(alias_email,71415));

 select * into admission from fusein_private.invites where email=address;
 if found then
  if admission.revoked_at is not null then return 'denied'; end if;
  if admission.google_user=account then return 'ok'; end if;
  return 'existing';
 end if;
 if exists(select from fusein_private.invites where email=alias_email) then return 'existing'; end if;
 insert into fusein_private.invites(email,founder,google_user,google_alias)
 values(address,false,account,alias_email) on conflict do nothing;
 if found then return 'ok'; end if;
 return 'existing';
end $$;

create function public.sage_google_admit(alias_email text) returns text
language sql security invoker set search_path='' as $$
 select fusein_private.google_admit(alias_email)
$$;
revoke all on function fusein_private.google_admit(text),public.sage_google_admit(text) from public,anon;
grant execute on function fusein_private.google_admit(text),public.sage_google_admit(text) to authenticated;

commit;
