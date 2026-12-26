import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { play } from "./play.mjs";
test("Play test: disabled, owner, production rejection, replay, pass", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls",
    );
    for (const path of [
      "001_cardrive.sql",
      "migrations/20261226080000_play.sql",
    ])
      await db.exec(
        await readFile(new URL("./supabase/" + path, import.meta.url), "utf8"),
      );
    await db.exec(
      "insert into cardrive_private.accounts(id,email,password) values('a','a','h'),('b','b','h');set role service_role",
    );
    const store = {
      rpc: (op, p) =>
        db.query("select public.cardrive_play($1,$2)", [op, JSON.stringify(p)]),
    };
    process.env.PLAY_TEST_ENABLED = "false";
    await assert.rejects(play(store, "a", { action: "catalog" }));
    process.env.PLAY_TEST_ENABLED = "true";
    process.env.PLAY_TEST_ACCESS_TOKEN = "fake";
    const { account } = await play(store, "a", { action: "catalog" });
    const p = {
      purchaseStateContext: { purchaseState: "PURCHASED" },
      obfuscatedExternalAccountId: account,
      productLineItem: [{ productId: "scans_20" }],
    };
    const run = (id = "a", sku = "scans_20") =>
      play(store, id, { sku, token: sku }, async () => ({
        ok: true,
        json: async () => p,
      }));
    await assert.rejects(run());
    p.testPurchaseContext = {};
    await assert.rejects(run("b"));
    await run();
    await run();
    Object.assign(p, {
      testPurchase: {},
      externalAccountIdentifiers: { obfuscatedExternalAccountId: account },
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      lineItems: [
        {
          productId: "pass_month",
          expiryTime: new Date(Date.now() + 60000).toISOString(),
        },
      ],
    });
    await run("a", "pass_month");
    await db.exec("reset role");
    const a = (
      await db.query("select * from cardrive_private.accounts where id='a'")
    ).rows[0];
    assert.equal(a.credits, 20);
    assert.ok(a.premium_until > Date.now());
  } finally {
    await db.close();
  }
});
