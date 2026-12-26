BEGIN;
CREATE TABLE cardrive_private.test_orders (
 digest text PRIMARY KEY, owner text REFERENCES cardrive_private.accounts(id) ON DELETE CASCADE,
 sku text NOT NULL, expiry bigint NOT NULL, created timestamptz NOT NULL DEFAULT now());
ALTER TABLE cardrive_private.test_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cardrive_private.test_orders FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.cardrive_play(operation text,payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u text:=payload->>'id'; d text:=payload->>'digest'; product text:=payload->>'sku';
 until_ms bigint:=(payload->>'expiry')::bigint; amount int; prior cardrive_private.test_orders;
BEGIN
 amount:=CASE product WHEN 'scans_20' THEN 20 WHEN 'scans_50' THEN 50 WHEN 'scans_100' THEN 100 WHEN 'pass_month' THEN 0 WHEN 'pass_year' THEN 0 ELSE -1 END;
 IF operation<>'test' OR amount<0 THEN RAISE EXCEPTION USING ERRCODE='PT400'; END IF;
 INSERT INTO cardrive_private.test_orders VALUES(d,u,product,until_ms,now()) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN
 SELECT * INTO prior FROM cardrive_private.test_orders WHERE digest=d FOR UPDATE;
 IF prior.owner<>u OR prior.sku<>product THEN RAISE EXCEPTION USING ERRCODE='PT403'; END IF;
 IF prior.expiry>=until_ms OR amount>0 THEN RETURN 'true'; END IF;
 UPDATE cardrive_private.test_orders SET expiry=until_ms WHERE digest=d;
 END IF;
 UPDATE cardrive_private.accounts SET credits=credits+amount,premium_until=greatest(premium_until,until_ms) WHERE id=u;
 RETURN 'true';
END $$;
REVOKE ALL ON FUNCTION public.cardrive_play(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cardrive_play(text,jsonb) TO service_role;
COMMIT;
