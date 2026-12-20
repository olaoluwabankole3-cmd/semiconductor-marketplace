begin;
create table fusein_private.onboarding (
 member uuid primary key references auth.users(id) on delete cascade,
 handle text unique check(handle ~ '^[a-z][a-z0-9_]{2,23}$'),
 settings jsonb not null default '{}',
 draft jsonb,
 updated_at timestamptz not null default now(),
 check(octet_length(settings::text)<=6000 and octet_length(draft::text)<=41000)
);
alter table fusein_private.onboarding enable row level security;
revoke all on fusein_private.onboarding from public,anon,authenticated;
create function fusein_private.member_setup(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or fusein_private.allowed(false) is not true then raise insufficient_privilege;end if;
 if op='handle' then
  return (select jsonb_build_object('handle',handle) from fusein_private.onboarding where member=(payload->>'id')::uuid);
 elsif op='read' then
  select jsonb_build_object('handle',handle,'settings',settings,'draft',draft) into result from fusein_private.onboarding where member=actor;
  return coalesce(result,'{}'::jsonb);
 elsif op='discard' then
  update fusein_private.onboarding set draft=null where member=actor;
 elsif op='draft' and jsonb_typeof(payload)='object' then
  insert into fusein_private.onboarding(member,draft) values(actor,payload)
  on conflict(member) do update set draft=excluded.draft,updated_at=now();
 elsif op='finish' and jsonb_typeof(payload->'settings')='object' and payload->>'handle' is not null then
  insert into fusein_private.onboarding(member,handle,settings) values(actor,payload->>'handle',payload->'settings')
  on conflict(member) do update set handle=excluded.handle,settings=excluded.settings,draft=null,updated_at=now();
 else raise invalid_parameter_value;end if;
 return '{"ok":true}'::jsonb;
end $$;
-- The profile update runs with the member's existing grants and row policies.
create function public.sage_member_setup(op text,payload jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb; p jsonb:=payload->'profile';
begin
 result:=fusein_private.member_setup(op,payload);
 if op='finish' then
  insert into public.profiles(id,name,headline,skills,bio,location,website,goal,photo)
  values(auth.uid(),p->>'name',p->>'headline',p->>'skills',p->>'bio',p->>'location',p->>'website',p->>'goal',p->>'photo')
  on conflict(id) do update set name=excluded.name,headline=excluded.headline,skills=excluded.skills,
   bio=excluded.bio,location=excluded.location,website=excluded.website,goal=excluded.goal,photo=excluded.photo;
 end if;
 return result;
end $$;
revoke all on function public.sage_member_setup(text,jsonb),fusein_private.member_setup(text,jsonb) from public,anon;
grant execute on function public.sage_member_setup(text,jsonb),fusein_private.member_setup(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
