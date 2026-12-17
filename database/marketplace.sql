-- Optional fields keep earlier listings readable. Quotes remain participant-only.
alter table public.entries
 add column market_area text not null default '' check(length(market_area)<=64),
 add column deliverables text not null default '' check(length(deliverables)<=600),
 add column license_terms text not null default '' check(length(license_terms)<=240),
 add column guide_price numeric(11,2) check(guide_price>0),
 add column price_unit text check(price_unit in ('USD','NGN','EUR','GBP','INR')),
 add column lead_days int check(lead_days between 1 and 1095),
 add constraint listing_price_pair check((guide_price is null)=(price_unit is null)),
 add constraint listing_scope check(
  (kind in ('Request','Service','IP') or (market_area='' and deliverables='' and guide_price is null and lead_days is null))
  and (kind='IP' or license_terms=''));
grant insert(market_area,deliverables,license_terms,guide_price,price_unit,lead_days) on public.entries to authenticated;
create index market_open_area on public.entries(market_area,created_at desc) where not closed and kind in ('Request','Service','IP');
create index compare_quotes on public.proposals(entry,currency,amount,id) where amount is not null;
alter table public.proposals add column selected_at timestamptz;
create function fusein_private.stamp_selection() returns trigger language plpgsql set search_path='' as $$
begin
 if new.chosen and not old.chosen then new.selected_at:=clock_timestamp(); end if;
 return new;
end $$;
revoke all on function fusein_private.stamp_selection() from public,anon,authenticated;
create trigger stamp_selection before update of chosen on public.proposals
 for each row execute function fusein_private.stamp_selection();
notify pgrst,'reload schema';
