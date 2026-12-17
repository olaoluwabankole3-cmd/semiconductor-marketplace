-- Extend the existing member-only tables. No public bucket or anonymous grants.
alter table public.entries
 add column illustration text,
 add column alt_text text check(length(alt_text)<=180),
 add column snippet text check(length(snippet)<=3000),
 add column repost_of uuid references public.entries(id) on delete cascade,
 add constraint feed_format check (
   (kind='Post' or (illustration is null and snippet is null and repost_of is null))
   and ((illustration is null and alt_text is null) or
     (illustration is not null and octet_length(illustration)<=120000
      and illustration like 'data:image/jpeg;base64,/9j/%' and coalesce(length(trim(alt_text)),0)>0))
   and (repost_of is null or (illustration is null and snippet is null and company is null and repost_of<>id))
 );
create unique index one_repost on public.entries(repost_of,owner) where repost_of is not null;
create index feed_images on public.entries(owner) where illustration is not null;
create function fusein_private.feed_limits() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.illustration is not null then
   perform pg_advisory_xact_lock(67022019);
   if (select count(*) from public.entries where illustration is not null)>=800
    or (select count(*) from public.entries where owner=new.owner and illustration is not null)>=30 then
    raise sqlstate 'PT413' using message='Image allowance reached';
   end if;
 end if;
 if new.repost_of is not null and not exists(
    select from public.entries where id=new.repost_of and kind='Post' and repost_of is null and not closed and owner<>new.owner
 ) then raise sqlstate 'PT400' using message='Original unavailable'; end if;
 return new;
end $$;
revoke execute on function fusein_private.feed_limits() from public,anon,authenticated;
create trigger feed_limits before insert on public.entries for each row execute function fusein_private.feed_limits();
grant insert(illustration,alt_text,snippet,repost_of) on public.entries to authenticated;
alter table public.discussion add column parent_id uuid,
 add constraint discussion_entry_pair unique(entry,id),
 add constraint reply_same_entry foreign key(entry,parent_id) references public.discussion(entry,id) on delete set null(parent_id),
 add constraint no_self_reply check(parent_id<>id);
create index reply_parent on public.discussion(entry,parent_id,created_at desc);
grant insert(parent_id) on public.discussion to authenticated;
alter table public.appreciations add column reaction text not null default 'Like' check(reaction in ('Like','Insightful','Helpful','Celebrate'));
grant insert(reaction),update(reaction) on public.appreciations to authenticated;
create policy own_reaction on public.appreciations for update to authenticated
 using(member=(select auth.uid()) and (select fusein_private.allowed(false)))
 with check(member=(select auth.uid()) and (select fusein_private.allowed(false)));
notify pgrst,'reload schema';
