alter table public.profiles add column discipline text not null default '' check (length(discipline)<=64);
grant insert(discipline),update(discipline) on public.profiles to authenticated;

create table public.profile_history(
 id uuid primary key default gen_random_uuid(),
 member uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 category text not null check(category in ('Experience','Education')),
 position text not null check(length(trim(position)) between 2 and 100),
 organization text not null check(length(trim(organization)) between 2 and 120),
 started int not null check(started between 1900 and 2100),
 ended int check(ended between started and 2100),
 description text not null default '' check(length(description)<=600),
 evidence text not null default '' check(evidence='' or (length(evidence)<=500 and evidence ~ '^https://[^/ ]+'))
);
create index profile_history_order on public.profile_history(member,started desc,id);
alter table public.profile_history enable row level security;
revoke all on public.profile_history from public,anon,authenticated;
grant select,delete,insert(category,position,organization,started,ended,description,evidence),
 update(position,organization,started,ended,description,evidence) on public.profile_history to authenticated;
create policy history_members on public.profile_history for select to authenticated using ((select fusein_private.allowed(false)));
create policy history_owner on public.profile_history for all to authenticated
 using(member=(select auth.uid()) and (select fusein_private.allowed(false)))
 with check(member=(select auth.uid()) and (select fusein_private.allowed(false)));

alter table public.entries
 add column contribution text not null default '' check(length(contribution)<=140),
 add column tooling text not null default '' check(length(tooling)<=180),
 add column outcome text not null default '' check(length(outcome)<=400),
 drop constraint feed_format,
 add constraint portfolio_format check(
   (kind='Post' or repost_of is null)
   and (kind in ('Post','Portfolio') or (illustration is null and snippet is null))
   and (kind='Portfolio' or (contribution='' and tooling='' and outcome=''))
   and ((illustration is null and alt_text is null) or
     (illustration is not null and octet_length(illustration)<=120000
      and illustration like 'data:image/jpeg;base64,/9j/%' and coalesce(length(trim(alt_text)),0)>0))
   and (repost_of is null or (illustration is null and snippet is null and company is null and repost_of<>id))
 );
grant insert(contribution,tooling,outcome) on public.entries to authenticated;
-- Restrict edits to a member's portfolio without granting updates to other listing types.
create function fusein_private.edit_portfolio(project uuid,heading text,summary text,role_text text,tools_text text,result_text text,resource text,code_text text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 update public.entries set title=heading,details=summary,contribution=role_text,tooling=tools_text,outcome=result_text,link=resource,snippet=code_text
 where id=project and owner=auth.uid() and kind='Portfolio';
 return found;
end $$;
create function public.edit_portfolio(project uuid,heading text,summary text,role_text text,tools_text text,result_text text,resource text,code_text text)
returns boolean language sql security invoker set search_path='' as $$
 select fusein_private.edit_portfolio($1,$2,$3,$4,$5,$6,$7,$8)
$$;
revoke all on function public.edit_portfolio(uuid,text,text,text,text,text,text,text),fusein_private.edit_portfolio(uuid,text,text,text,text,text,text,text) from public,anon;
grant execute on function public.edit_portfolio(uuid,text,text,text,text,text,text,text),fusein_private.edit_portfolio(uuid,text,text,text,text,text,text,text) to authenticated;
notify pgrst,'reload schema';
