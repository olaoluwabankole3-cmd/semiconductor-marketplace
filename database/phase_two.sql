-- Private quotes and one selection per design brief. The original participant
-- policies on proposals, replies and receipts still control all read access.
alter table public.entries
 add column assigned boolean not null default false,
 add column lessons text[] not null default '{}',
 add column lesson_count int generated always as (cardinality(lessons)) stored,
 add constraint course_size check(cardinality(lessons)=0 or
   (kind='Academy' and array_ndims(lessons)=1 and cardinality(lessons)<=10 and
    length(array_to_string(lessons,''))<=16000 and array_position(lessons,null) is null)),
 add constraint assigned_closed check(not assigned or (closed and kind='Request'));
grant insert(lessons) on public.entries to authenticated;
alter table public.proposals
 add column amount numeric(12,2) check(amount>0 and amount<=999999999.99),
 add column currency text check(currency in ('USD','NGN','EUR','GBP','INR')),
 add column days int check(days between 1 and 1095),
 add column plan text[] not null default '{}',
 add column portfolio_url text not null default '' check(portfolio_url='' or (portfolio_url like 'https://%' and length(portfolio_url)<=500)),
 add column chosen boolean not null default false,
 add column checkpoint int not null default 0,
 add column pending_review boolean not null default false,
 add constraint proposal_terms check((amount is null and currency is null and days is null and cardinality(plan)=0) or
 (amount is not null and currency is not null and days is not null and array_ndims(plan)=1
 and cardinality(plan) between 1 and 6 and array_position(plan,null) is null and length(array_to_string(plan,''))<=720)),
 add constraint step_bounds check(checkpoint between 0 and cardinality(plan));
create unique index one_selection on public.proposals(entry) where chosen;
grant insert(amount,currency,days,plan,portfolio_url) on public.proposals to authenticated;
create policy protect_assignment on public.entries as restrictive for delete to authenticated using(not assigned);
create policy protect_thread on public.proposals as restrictive for delete to authenticated using(not chosen);
create policy protect_stage on public.proposals as restrictive for update to authenticated
 using(not chosen and exists(select from public.entries e where e.id=entry and not e.assigned))
 with check(not chosen and exists(select from public.entries e where e.id=entry and not e.assigned
  and (e.kind<>'Request' or stage in ('New','Shortlisted','Declined'))));

-- Serialize responses with awards, even when two requests arrive simultaneously.
create function fusein_private.validate_response() returns trigger language plpgsql security definer set search_path='' as $$
declare listing public.entries;
begin
 if fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 select * into listing from public.entries where id=new.entry for update;
 if not found or listing.closed or listing.owner=new.sender then raise insufficient_privilege; end if;
 if (listing.kind='Request')<>(new.amount is not null) or
    (new.portfolio_url<>'' and listing.kind<>'Careers') or
    exists(select from unnest(new.plan) v where length(trim(v)) not between 3 and 120)
 then raise invalid_parameter_value; end if;
 return new;
end $$;
revoke all on function fusein_private.validate_response() from public,anon,authenticated;
create trigger check_response before insert on public.proposals for each row execute function fusein_private.validate_response();

create function fusein_private.project_step(bid uuid,operation text,expected int,note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare p public.proposals; e public.entries; actor uuid:=auth.uid(); event text;
begin
 if actor is null or fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 select * into e from public.entries where id=(select entry from public.proposals where id=bid and
   (sender=actor or exists(select from public.entries x where x.id=entry and x.owner=actor))) for update;
 if not found or e.kind<>'Request' then return false;end if;
 select * into p from public.proposals where id=bid and entry=e.id for update;
 if not found or p.amount is null or expected is distinct from p.checkpoint then return false;end if;
 if operation='select' and actor=e.owner and not e.assigned and not e.closed and p.stage in ('New','Shortlisted') then
  update public.entries set closed=true,assigned=true where id=e.id;
  update public.proposals set chosen=(id=bid),stage=case when id=bid then 'In progress' else 'Declined' end where entry=e.id;
  event:='Proposal selected. Work can begin.';
 elsif p.chosen and p.stage='In progress' and p.checkpoint<cardinality(p.plan) then
  if operation='submit' and actor=p.sender and not p.pending_review then
   update public.proposals set pending_review=true where id=bid;
   event:='Submitted for review';
  elsif operation='revise' and actor=e.owner and p.pending_review then
   update public.proposals set pending_review=false where id=bid;
   event:='Changes requested';
  elsif operation='approve' and actor=e.owner and p.pending_review then
   update public.proposals set pending_review=false,checkpoint=checkpoint+1,
    stage=case when checkpoint+1=cardinality(plan) then 'Completed' else 'In progress' end where id=bid;
   event:='Approved';
  else return false;end if;
  if note is null or length(trim(note)) not between 3 and 800 then raise invalid_parameter_value;end if;
  event:=event||' · '||p.plan[p.checkpoint+1]||chr(10)||trim(note);
 else return false;end if;
 insert into public.replies(proposal,author,body) values(bid,actor,event);
 return true;
end $$;
create function public.sage_project_step(bid uuid,operation text,expected int,note text)
returns boolean language sql security invoker set search_path='' as $$
 select fusein_private.project_step($1,$2,$3,$4)
$$;
revoke all on function public.sage_project_step(uuid,text,int,text),fusein_private.project_step(uuid,text,int,text) from public,anon;
grant execute on function public.sage_project_step(uuid,text,int,text),fusein_private.project_step(uuid,text,int,text) to authenticated;

-- Lesson progress is private. Instructors see aggregate totals only.
create table public.course_progress(
 member uuid not null references public.profiles on delete cascade,
 entry uuid not null references public.entries on delete cascade,
 done int not null default 0 check(done between 0 and 10),
 primary key(member,entry)
);
create index course_roster on public.course_progress(entry);
alter table public.course_progress enable row level security;
revoke all on public.course_progress from public,anon,authenticated;
grant select on public.course_progress to authenticated;
create policy own_learning on public.course_progress for select to authenticated
 using(member=(select auth.uid()) and (select fusein_private.allowed(false)));
create function fusein_private.lesson(course uuid,step int) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.entries; actor uuid:=auth.uid(); n int;
begin
 if actor is null or fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 select * into e from public.entries where id=course and kind='Academy' and lesson_count>0 for share;
 if not found then return null;end if;
 if e.owner=actor then
  return jsonb_build_object('lessons',e.lessons,'enrolled',(select count(*) from public.course_progress where entry=course),
    'finished',(select count(*) from public.course_progress where entry=course and done=e.lesson_count));
 end if;
 if step=-1 and not e.closed then
  insert into public.course_progress(member,entry) values(actor,course) on conflict do nothing;
 elsif step>=0 and step<e.lesson_count then
  update public.course_progress set done=done+1 where member=actor and entry=course and done=step;
 end if;
 select done into n from public.course_progress where member=actor and entry=course for update;
 if not found then return null;end if;
 insert into public.tracking(member,entry,status) values(actor,course,case when n=e.lesson_count then 'Completed' else 'Learning' end)
 on conflict(member,entry) do update set status=excluded.status;
 return jsonb_build_object('lessons',e.lessons,'done',n);
end $$;
create function public.sage_lesson(course uuid,step int) returns jsonb language sql security invoker set search_path='' as $$
 select fusein_private.lesson($1,$2)
$$;
revoke all on function public.sage_lesson(uuid,int),fusein_private.lesson(uuid,int) from public,anon;
grant execute on function public.sage_lesson(uuid,int),fusein_private.lesson(uuid,int) to authenticated;

-- Review applies only to the specific version the founder inspected.
alter table public.companies add column revision uuid not null default gen_random_uuid(),
 add column reviewed_at timestamptz;
create function fusein_private.expire_review() returns trigger language plpgsql set search_path='' as $$
begin
 new.revision=gen_random_uuid();
 new.reviewed_at=null;
 return new;
end $$;
revoke all on function fusein_private.expire_review() from public,anon,authenticated;
create trigger company_changes before update of name,website,specialty,description,id on public.companies
 for each row execute function fusein_private.expire_review();
create function fusein_private.review_company(company_id uuid,version_id uuid,approve boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if fusein_private.allowed(true) is not true or company_id=auth.uid() then raise insufficient_privilege;end if;
 update public.companies set reviewed_at=case when approve then now() else null end,revision=gen_random_uuid()
 where id=company_id and revision=version_id;
 return found;
end $$;
create function public.sage_review_company(company_id uuid,version_id uuid,approve boolean)
returns boolean language sql security invoker set search_path='' as $$
 select fusein_private.review_company($1,$2,$3)
$$;
revoke all on function public.sage_review_company(uuid,uuid,boolean),fusein_private.review_company(uuid,uuid,boolean) from public,anon;
grant execute on function public.sage_review_company(uuid,uuid,boolean),fusein_private.review_company(uuid,uuid,boolean) to authenticated;
