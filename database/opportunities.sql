-- Public catalogue attributes only. Personal activity stays in existing RLS tables.
alter table public.entries
 add column track_type text not null default '',
 add column track_mode text not null default '',
 add column track_place text not null default '' check(length(track_place)<=100),
 add column track_note text not null default '' check(length(track_note)<=240),
 add constraint opportunity_fields check(
  (track_type='' and track_mode='' and track_place='' and track_note='') or
  (kind='Academy' and track_place='' and track_type in ('','Beginner','Intermediate','Advanced')
    and track_mode in ('','Under an hour','1–4 hours','5–10 hours','Over 10 hours')) or
  (kind='Careers' and track_type in ('','Full-time','Part-time','Internship','Contract','Fellowship')
    and track_mode in ('','Remote','Hybrid','On-site')) or
  (kind='Industry' and track_type in ('','Fabrication','Packaging','Testing','Design','Equipment','Materials')
    and track_mode in ('','Prototype','Pilot production','Volume production','All scales')));
grant insert(track_type,track_mode,track_place,track_note) on public.entries to authenticated;
create index opportunities_catalogue on public.entries(kind,track_type,track_mode,created_at desc)
 where not closed and kind in ('Academy','Careers','Industry');
