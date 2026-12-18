-- Only the SAGE gateway with a newly issued password session can rotate a member code.
create function fusein_private.replace_recovery(proof text)
returns boolean language plpgsql security definer set search_path='' as $$
declare issued timestamptz;
begin
 if proof is null or proof !~ '^[0-9a-f]{64}$' or fusein_private.allowed(false) is not true then return false; end if;
 select s.created_at into issued from auth.sessions s
 where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=auth.uid()
 and s.created_at>clock_timestamp()-interval '90 seconds';
 if issued is null then return false; end if;
 update fusein_private.handles h set recovery_hash=proof,valid_after=issued
 where h.user_id=auth.uid() and (h.valid_after is null or h.valid_after<issued)
 and h.reset_lock is null and exists(
 select from fusein_private.invites i where i.email=h.handle||'@members.fusein.invalid'
 and i.revoked_at is null and not i.founder);
 return found;
end $$;
create function public.sage_replace_recovery(proof text)
returns boolean language sql security invoker set search_path='' as $$
 select fusein_private.replace_recovery($1)
$$;
revoke all on function fusein_private.replace_recovery(text),public.sage_replace_recovery(text) from public,anon,authenticated;
grant execute on function fusein_private.replace_recovery(text),public.sage_replace_recovery(text) to authenticated;
