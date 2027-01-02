-- Keep the live Google, membership, founder and session checks intact.
-- Stop if the installed membership rules have changed since review.
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=to_regprocedure('pulse_internal.dispatch()')
    AND strpos(prosrc,'https://zbzhaotfcqylybblzsib.supabase.co/')>0) THEN
    RAISE EXCEPTION 'Expected the live SAGE database';
 END IF;
 IF pg_get_functiondef('fusein_private.allowed(boolean)'::regprocedure)
    IS DISTINCT FROM $previous$CREATE OR REPLACE FUNCTION fusein_private.allowed(admin_only boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
$previous$ THEN
    RAISE EXCEPTION 'Membership rules changed. Review before applying.';
 END IF;
END
$guard$;

CREATE OR REPLACE FUNCTION fusein_private.allowed(admin_only boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select fusein_private.server_ok() and exists(
 select from auth.users u join auth.sessions s on s.user_id=u.id
 join fusein_private.invites i on lower(u.email)=i.email
 left join fusein_private.handles h on h.user_id=u.id
 where u.id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
 and (not exists (select from auth.mfa_factors f
         where f.user_id=u.id and f.status='verified')
      or (coalesce(auth.jwt()->>'aal','')='aal2' and s.aal='aal2'))
 and s.id=(auth.jwt()->>'session_id')::uuid and (s.not_after is null or s.not_after>now())
 and i.revoked_at is null and (i.granted_at is null or s.created_at>=i.granted_at)
 and (i.google_user is null or (i.google_user=u.id and fusein_private.google_session(u.id,i.email)))
 and ((h.user_id is null and i.email not like '%@members.fusein.invalid' and (not admin_only or i.founder))
 or (not admin_only and not i.founder and i.email=h.handle||'@members.fusein.invalid'
     and (h.valid_after is null or s.created_at>=h.valid_after))))
$function$;
