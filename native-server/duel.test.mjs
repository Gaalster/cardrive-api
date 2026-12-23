import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("Duel: mutual consent, counters and block", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;",
    );
    await db.exec(
      await readFile(
        new URL("./supabase/001_cardrive.sql", import.meta.url),
        "utf8",
      ),
    );
    const sql = await readFile(
      new URL(
        "./supabase/migrations/20261008135428_community.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.exec(sql);
    await db.exec(sql);
    await db.exec(
      await readFile(
        new URL(
          "./supabase/migrations/20261223050000_duels.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    for (const role of ["anon", "authenticated"]) {
      await db.exec("SET ROLE " + role);
      await assert.rejects(
        db.query("SELECT public.cardrive_community('state','{}')"),
        /permission denied/,
      );
      await db.exec("RESET ROLE");
    }
    await db.exec(
      "INSERT INTO cardrive_private.accounts(id,email,password) VALUES ('a','secret@example.com','hash'),('b','private@example.com','hash'),('c','hidden@example.com','hash')",
    );
    await db.exec("SET ROLE service_role");
    const rpc = async (op, p) =>
      (
        await db.query("SELECT public.cardrive_community($1,$2) result", [
          op,
          JSON.stringify(p),
        ])
      ).rows[0].result;
    assert.equal((await rpc("state", { id: "a" })).me, null);
    await assert.rejects(
      rpc("join", { id: "a", name: "PlayerA", consent: false }),
    );
    let a = await rpc("join", { id: "a", name: "PlayerA", consent: true });
    let b = await rpc("join", { id: "b", name: "PlayerB", consent: true });
    assert.equal(b.leaders.length, 2);
    assert.doesNotMatch(JSON.stringify(b), /email|secret|account_id|password/);
    await rpc("request", { id: "a", target: b.me.id });
    b = await rpc("state", { id: "b" });
    assert.equal(b.requests.length, 1);
    await assert.rejects(rpc("accept", { id: "a", target: b.me.id }));
    b = await rpc("accept", { id: "b", target: a.me.id });
    assert.equal(b.friends.length, 1);

    const duel = async (op, id, target) =>
      (
        await db.query("select public.cardrive_duel($1,$2) d", [
          op,
          JSON.stringify({ id, target }),
        ])
      ).rows[0].d;
    await assert.rejects(duel("invite", "c", a.me.id));
    assert.equal((await duel("invite", "a", b.me.id)).state, "sent");
    await assert.rejects(duel("accept", "a", b.me.id));
    assert.equal((await duel("accept", "b", a.me.id)).mine, 0);
    await db.exec(
      "update cardrive_private.community_profiles set scans=7 where account_id='b'",
    );
    assert.equal((await duel("state", "a", b.me.id)).other, 5);
    await rpc("block", { id: "a", target: b.me.id });
    await assert.rejects(duel("state", "b", a.me.id));
  } finally {
    await db.close();
  }
});
