-- Regression check for the isolated staging baseline before participants join.
-- Read only. Run the entire file. It creates no accounts or sessions.
begin read only;
do $$
begin
 if has_table_privilege('anon','fusein_private.synthetic_accounts','SELECT')
 or has_table_privilege('authenticated','fusein_private.synthetic_accounts','SELECT')
 or has_table_privilege('authenticated','fusein_private.synthetic_accounts','INSERT')
 then raise exception 'Test membership is exposed';end if;
 if exists(select from auth.users u where not exists
  (select from fusein_private.synthetic_accounts t where t.member=u.id))
 then raise exception 'Unexpected unclassified account before onboarding';end if;
 if exists(select from fusein_private.cohort_invites where used_at is null and expires_at>now())
 then raise exception 'Outstanding signup codes';end if;
end $$;
select count(*) as classified_accounts from fusein_private.synthetic_accounts;
rollback;
