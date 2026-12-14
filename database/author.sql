drop policy author on public.entries;
create policy publish on public.entries for insert to authenticated with check (owner=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy manage on public.entries for update to authenticated using (owner=(select auth.uid()) and (select fusein_private.allowed(false)));
create policy remove on public.entries for delete to authenticated using (owner=(select auth.uid()) and (select fusein_private.allowed(false)));
