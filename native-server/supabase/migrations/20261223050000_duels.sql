BEGIN;
CREATE TABLE cardrive_private.duels(
 a text,b text,started timestamptz,sa int,sb int,
 PRIMARY KEY(a,b),
 FOREIGN KEY(a,b) REFERENCES cardrive_private.community_edges(source,target) ON DELETE CASCADE);
ALTER TABLE cardrive_private.duels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cardrive_private.duels FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.cardrive_duel(operation text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u text:=payload->>'id'; v text; mine int; theirs int; d cardrive_private.duels;
BEGIN
 SELECT account_id INTO v FROM cardrive_private.community_profiles WHERE public_id::text=payload->>'target';
 PERFORM account_id FROM cardrive_private.community_profiles WHERE account_id IN(u,v) ORDER BY account_id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM cardrive_private.community_edges WHERE source=u AND target=v AND state='friend') THEN RAISE EXCEPTION USING ERRCODE='PT403'; END IF;
 SELECT scans INTO mine FROM cardrive_private.community_profiles WHERE account_id=u;
 SELECT scans INTO theirs FROM cardrive_private.community_profiles WHERE account_id=v;
 SELECT * INTO d FROM cardrive_private.duels WHERE (a,b) IN ((u,v),(v,u));
 IF operation='invite' AND d.a IS NULL THEN INSERT INTO cardrive_private.duels(a,b) VALUES(u,v);
 ELSIF operation='accept' AND d.b=u AND d.started IS NULL THEN UPDATE cardrive_private.duels SET started=now(),sa=theirs,sb=mine WHERE a=v AND b=u;
 ELSIF operation='cancel' THEN DELETE FROM cardrive_private.duels WHERE (a,b) IN ((u,v),(v,u));
 ELSIF operation<>'state' THEN RAISE EXCEPTION USING ERRCODE='PT409'; END IF;
 SELECT * INTO d FROM cardrive_private.duels WHERE (a,b) IN ((u,v),(v,u));
 IF d.started IS NULL THEN RETURN jsonb_build_object('state',case when d.a is null then 'none' when d.a=u then 'sent' else 'received' end); END IF;
 RETURN jsonb_build_object('state','active','mine',least(5,mine-case when d.a=u then d.sa else d.sb end),'other',least(5,theirs-case when d.a=u then d.sb else d.sa end));
END $$;
REVOKE ALL ON FUNCTION public.cardrive_duel(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cardrive_duel(text,jsonb) TO service_role;
COMMIT;