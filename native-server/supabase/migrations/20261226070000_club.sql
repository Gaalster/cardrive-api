BEGIN;
ALTER TABLE cardrive_private.community_profiles
 ADD COLUMN season text, ADD COLUMN monthly integer NOT NULL DEFAULT 0,
 ADD COLUMN emblem text NOT NULL DEFAULT '🏁', ADD COLUMN selection jsonb;
CREATE FUNCTION cardrive_private.track_month() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE m text:=to_char(now() AT TIME ZONE 'Europe/Paris','YYYY-MM');
BEGIN
 NEW.monthly:=CASE WHEN OLD.season=m THEN OLD.monthly ELSE 0 END + greatest(NEW.scans-OLD.scans,0);
 NEW.season:=m;
 RETURN NEW;
END $$;
CREATE TRIGGER count_month BEFORE UPDATE OF scans ON cardrive_private.community_profiles
 FOR EACH ROW EXECUTE FUNCTION cardrive_private.track_month();
CREATE FUNCTION public.cardrive_club(operation text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u text:=payload->>'id'; m text:=to_char(now() AT TIME ZONE 'Europe/Paris','YYYY-MM'); result jsonb;
BEGIN
 IF NOT EXISTS(SELECT FROM cardrive_private.community_profiles WHERE account_id=u) THEN RAISE EXCEPTION USING ERRCODE='PT403'; END IF;
 IF operation='share' THEN
 UPDATE cardrive_private.community_profiles SET selection=payload->'cards' WHERE account_id=u;
 ELSIF operation='hide' THEN
 UPDATE cardrive_private.community_profiles SET selection=NULL WHERE account_id=u;
 ELSIF operation='badge' THEN
 UPDATE cardrive_private.community_profiles SET emblem=payload->>'badge' WHERE account_id=u;
 ELSIF operation='compare' THEN
 SELECT jsonb_build_object('cards',p.selection,'badge',p.emblem) INTO result
 FROM cardrive_private.community_profiles p JOIN cardrive_private.community_edges e ON e.target=p.account_id
 WHERE e.source=u AND e.state='friend' AND p.public_id::text=payload->>'target';
 IF result IS NULL THEN RAISE EXCEPTION USING ERRCODE='PT403'; END IF;
 RETURN result;
 ELSIF operation<>'state' THEN RAISE EXCEPTION USING ERRCODE='PT400'; END IF;
 WITH eligible AS (
 SELECT account_id,public_id,name,emblem,CASE WHEN season=m THEN monthly ELSE 0 END AS n,selection IS NOT NULL AS shared
 FROM cardrive_private.community_profiles p WHERE NOT EXISTS(
 SELECT FROM cardrive_private.community_edges e WHERE state='blocked' AND
 ((source=u AND target=p.account_id) OR (target=u AND source=p.account_id)))),
 ranked AS (SELECT *,rank() over(order by n desc) AS pos FROM eligible)
 SELECT jsonb_build_object('month',m,'shared',shared,'badge',emblem,'score',n,'rank',pos,
 'leaders',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',q.name,'badge',q.emblem,'score',q.n,'rank',q.pos) ORDER BY q.pos,q.public_id),'[]') FROM (SELECT * FROM ranked WHERE n>0 ORDER BY pos,public_id LIMIT 50) q))
 INTO result FROM ranked WHERE account_id=u;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.cardrive_club(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cardrive_club(text,jsonb) TO service_role;
COMMIT;
