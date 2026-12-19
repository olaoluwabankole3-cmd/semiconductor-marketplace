-- Staging only. Apply once after cohort_metrics_split.sql.
begin;
create function fusein_private.same_directory(candidate uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and candidate is not null and
  exists(select from fusein_private.synthetic_accounts where member=auth.uid()) =
  exists(select from fusein_private.synthetic_accounts where member=candidate)
$$;
revoke all on function fusein_private.same_directory(uuid) from public,anon;
grant execute on function fusein_private.same_directory(uuid) to authenticated;
create policy cohort_directory on public.profiles as restrictive for select to authenticated
 using (fusein_private.same_directory(id));

-- Definer RPCs bypass profile RLS. Restrict their profile sources before ranking,
-- pagination and eligibility checks. Leave founder administration untouched.
create view fusein_private.cohort_directory with (security_barrier=true) as
 select * from public.profiles where fusein_private.same_directory(id);
revoke all on fusein_private.cohort_directory from public,anon,authenticated;
do $migration$
declare r record; src text; changed int:=0;
begin
 for r in select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','fusein_private') and p.prosecdef
   and p.proname in ('direct','logic_arena','reputation','personal_design','org_action',
                     'design_action','focus_action','discover','sage_cohort')
   and p.prosrc like '%public.profiles%'
 loop
  src:=pg_get_functiondef(r.oid);
  src:=replace(replace(src,'from public.profiles','from fusein_private.cohort_directory'),
   'join public.profiles','join fusein_private.cohort_directory');
  if src like '%public.profiles%' then raise exception 'Unexpected profile reference in %',r.proname;end if;
  if r.proname='sage_cohort' then
   src:=replace(src,'select c.id,c.owner,c.created_at,',
     'select c.id,c.owner,c.created_at,c.version,c.content->>''projectName'' as "projectName",');
   src:=replace(src,'''version'',p.version,''title''',
    '''version'',p.version,''projectName'',doc->>''projectName'',''created_at'',p.created_at,''title''');
   src:=replace(src,'if not found then return null; end if;
 if op in', 'if not found or not fusein_private.same_directory(p.owner) then return null; end if;
 if op in');
   if src not like '%same_directory(p.owner)%' or src not like '%"projectName"%' or src not like '%doc->>''projectName''%' then raise exception 'Unexpected cohort function';end if;
  end if;
  execute src;
  changed:=changed+1;
 end loop;
 if changed<>9 then raise exception 'Unexpected RPC count %',changed;end if;
end $migration$;
commit;
