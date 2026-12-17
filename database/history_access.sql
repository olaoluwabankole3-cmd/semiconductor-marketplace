-- history_members remains the sole SELECT policy. Keep owner checks on every write.
drop policy history_owner on public.profile_history;
create policy history_insert on public.profile_history for insert to authenticated
 with check (member=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy history_update on public.profile_history for update to authenticated
 using (member=(select auth.uid()) and (select fusein_private.allowed(false)))
 with check (member=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy history_delete on public.profile_history for delete to authenticated
 using (member=(select auth.uid()) and (select fusein_private.allowed(false)));
