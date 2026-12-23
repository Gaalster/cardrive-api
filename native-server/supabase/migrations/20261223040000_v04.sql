BEGIN;
CREATE TABLE cardrive_private.snapshots (
 owner text PRIMARY KEY REFERENCES cardrive_private.accounts(id) ON DELETE CASCADE,
 revision uuid NOT NULL DEFAULT gen_random_uuid(), saved timestamptz NOT NULL DEFAULT now(), doc jsonb NOT NULL);
CREATE TABLE cardrive_private.resets (
 owner text PRIMARY KEY REFERENCES cardrive_private.accounts(id) ON DELETE CASCADE,
 digest text UNIQUE NOT NULL, issued timestamptz NOT NULL DEFAULT now());
ALTER TABLE cardrive_private.snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE cardrive_private.resets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cardrive_private.snapshots,cardrive_private.resets FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.cardrive_v04(operation text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid text:=payload->>'id'; snap cardrive_private.snapshots; 
BEGIN
 IF operation='issue' THEN
  INSERT INTO cardrive_private.resets AS r(owner,digest)
  SELECT id,payload->>'digest' FROM cardrive_private.accounts WHERE email=payload->>'email'
  ON CONFLICT(owner) DO UPDATE SET digest=excluded.digest,issued=now()
  WHERE r.issued < now()-interval '1 minute';
  RETURN to_jsonb(FOUND);
 ELSIF operation='reset' THEN
  DELETE FROM cardrive_private.resets WHERE digest=payload->>'digest' AND issued>now()-interval '15 minutes' RETURNING owner INTO uid;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT404'; END IF;
  UPDATE cardrive_private.accounts SET password=payload->>'password' WHERE id=uid;
  DELETE FROM cardrive_private.sessions WHERE account_id=uid;
  RETURN 'true';
 END IF;
 PERFORM 1 FROM cardrive_private.accounts WHERE id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT401'; END IF;
 SELECT * INTO snap FROM cardrive_private.snapshots WHERE owner=uid;
 IF operation='read' THEN IF snap.owner IS NULL THEN RETURN '{}'::jsonb; END IF; RETURN to_jsonb(snap); END IF;
 IF snap.revision::text IS DISTINCT FROM (payload->>'revision') THEN RAISE EXCEPTION USING ERRCODE='PT409'; END IF;
 IF operation='erase' THEN DELETE FROM cardrive_private.snapshots WHERE owner=uid;
 ELSIF operation='save' THEN
  INSERT INTO cardrive_private.snapshots(owner,doc) VALUES(uid,payload->'doc')
  ON CONFLICT(owner) DO UPDATE SET doc=excluded.doc,saved=now(),revision=gen_random_uuid();
 ELSE RAISE EXCEPTION USING ERRCODE='PT400'; END IF;
 RETURN 'true';
END $$;
REVOKE ALL ON FUNCTION public.cardrive_v04(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cardrive_v04(text,jsonb) TO service_role;
COMMIT;
