-- Keep report references when a member deletes the original post.
alter table public.member_requests add column reported_entry uuid;
create unique index open_entry_report on public.member_requests(owner,reported_entry)
 where status<>'Resolved' and reported_entry is not null;
create unique index open_general_request on public.member_requests(owner,topic)
 where status<>'Resolved' and reported_entry is null;
drop index public.open_request;
alter table public.entries add column review_hold boolean not null default false,
 add constraint review_requires_closure check(not review_hold or (closed and not assigned));

create function fusein_private.report_entry(target uuid,reason text) returns boolean
 language plpgsql security definer set search_path='' as $$
begin
 if not fusein_private.allowed(false) or not exists(select from public.entries where id=target and owner<>auth.uid()) then return false; end if;
 insert into public.member_requests(owner,topic,message,reported_entry) values(auth.uid(),'Report abuse',reason,target);
 return true;
end $$;
create function public.sage_report_entry(target uuid,reason text) returns boolean
 language sql security invoker set search_path='' as $$select fusein_private.report_entry($1,$2)$$;

-- A moderator can only restore an item closed by moderation.
create function fusein_private.review_entry(ticket uuid,hold boolean) returns boolean
 language plpgsql security definer set search_path='' as $$
begin
 if not fusein_private.allowed(true) or hold is null then return false; end if;
 update public.entries e set review_hold=hold,closed=hold
 from public.member_requests r where r.id=ticket and r.topic='Report abuse' and r.reported_entry=e.id
 and e.review_hold<>hold and not e.assigned and (not e.closed or e.review_hold);
 return found;
end $$;
create function public.sage_review_entry(ticket uuid,hold boolean) returns boolean
 language sql security invoker set search_path='' as $$select fusein_private.review_entry($1,$2)$$;

revoke all on function fusein_private.report_entry(uuid,text),public.sage_report_entry(uuid,text),
 fusein_private.review_entry(uuid,boolean),public.sage_review_entry(uuid,boolean) from public,anon;
grant execute on function fusein_private.report_entry(uuid,text),public.sage_report_entry(uuid,text),
 fusein_private.review_entry(uuid,boolean),public.sage_review_entry(uuid,boolean) to authenticated;
