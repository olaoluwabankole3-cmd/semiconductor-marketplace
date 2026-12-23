begin;
-- Keep the interaction allowlist aligned with the verified PeerTube hosts.
do $$
declare def text:=pg_get_functiondef('fusein_private.feed_engage(text,jsonb)'::regprocedure);
begin
 execute replace(def,'tube\.tchncs\.de|','');
end $$;
commit;
