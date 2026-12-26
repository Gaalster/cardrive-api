import { fail, tokenHash } from "./store.mjs";
const packs = ["scans_20", "scans_50", "scans_100"],
  passes = ["pass_month", "pass_year"];
export async function play(store, id, body, get = fetch) {
  const auth = process.env.PLAY_TEST_ACCESS_TOKEN;
  if (!auth || process.env.PLAY_TEST_ENABLED !== "true" || !store.rpc)
    throw fail(503, "Tests Play désactivés.");
  const account = tokenHash("play:" + id);
  if (body.action === "catalog") return { account, packs, passes };
  const { sku, token } = body;
  const sub = passes.includes(sku);
  if (
    (!sub && !packs.includes(sku)) ||
    typeof token !== "string" ||
    !token ||
    token.length > 4096
  )
    throw fail(400, "Achat invalide");
  const base =
    "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.gaalster.cardrivetcg/purchases/";
  const url =
    base +
    (sub ? "subscriptionsv2/tokens/" : "productsv2/tokens/") +
    encodeURIComponent(token);
  const r = await get(url, {
    headers: { Authorization: "Bearer " + auth },
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw fail(503, "Validation Play indisponible");
  const p = await r.json();
  const line = (sub ? p.lineItems : p.productLineItem)?.find(
    (x) => x.productId === sku,
  );
  const expiry = sub ? Date.parse(line?.expiryTime) : 0;
  const valid = sub
    ? p.testPurchase &&
      p.externalAccountIdentifiers?.obfuscatedExternalAccountId === account &&
      p.subscriptionState === "SUBSCRIPTION_STATE_ACTIVE" &&
      expiry > Date.now()
    : p.testPurchaseContext &&
      p.obfuscatedExternalAccountId === account &&
      p.purchaseStateContext?.purchaseState === "PURCHASED" &&
      (line?.productOfferDetails?.quantity ?? 1) === 1;
  if (!line || !valid)
    throw fail(
      403,
      "Seuls les achats de test validés pour ce compte sont acceptés.",
    );
  return store.rpc(
    "test",
    { id, sku, expiry, digest: tokenHash(token) },
    "cardrive_play",
  );
}
