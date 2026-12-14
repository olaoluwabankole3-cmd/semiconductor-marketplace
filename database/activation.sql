create function fusein_private.eligible(address text) returns boolean language sql stable security definer set search_path='' as $$
 select fusein_private.server_ok() and exists(select from fusein_private.invites where email=lower(address))
$$;
create function public.activation_allowed(address text) returns boolean language sql stable security invoker set search_path='' as $$
 select fusein_private.eligible(address)
$$;
revoke all on function fusein_private.eligible(text), public.activation_allowed(text) from public,authenticated;
grant execute on function fusein_private.eligible(text), public.activation_allowed(text) to anon;
-- Ignore duplicates without granting access to email or role for SELECT.
revoke insert(name,email,role,focus,company,pillar,message,consent_version,consented_at) on public.fusein_inquiries from anon;
drop policy intake on public.fusein_inquiries;
create function fusein_private.register(payload jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if not fusein_private.server_ok() then raise insufficient_privilege; end if;
 insert into public.fusein_inquiries(name,email,role,focus,company,pillar,message,consent_version,consented_at)
 values(payload->>'name',payload->>'email',payload->>'role',payload->>'focus',payload->>'company',payload->>'pillar',payload->>'message','v1',now())
 on conflict(email,role) do nothing;
end $$;
create function public.register_interest(payload jsonb) returns void language sql security invoker set search_path='' as $$
 select fusein_private.register(payload)
$$;
revoke all on function fusein_private.register(jsonb),public.register_interest(jsonb) from public,authenticated;
grant execute on function fusein_private.register(jsonb),public.register_interest(jsonb) to anon;
