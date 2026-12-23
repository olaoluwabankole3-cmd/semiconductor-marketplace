begin;
do $$
declare def text:=pg_get_functiondef('fusein_private.feed_engage(text,jsonb)'::regprocedure);
 needle text:='www\.youtube\.com/watch\?v=[a-zA-Z0-9_-]{11}';
begin
 if strpos(def,needle)=0 then raise exception 'Unexpected feed definition';end if;
 execute replace(def,needle,needle||'|www\.dailymotion\.com/video/x[a-z0-9]{5,11}|bsky\.app/profile/did:plc:[a-z2-7]{24}/post/[a-z2-7]{13}|(tube\.tchncs\.de|peertube\.linuxrocks\.online|video\.blender\.org)/videos/watch/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}');
end $$;
commit;
