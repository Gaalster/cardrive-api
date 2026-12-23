import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { backup } from "./v04.mjs";
test("private snapshots, conflicts, reset expiry, revocation, cascade", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;",
    );
    for (const p of [
      "001_cardrive.sql",
      "migrations/20261008135428_community.sql",
      "migrations/20261223040000_v04.sql",
    ])
      await db.exec(
        await readFile(new URL("./supabase/" + p, import.meta.url), "utf8"),
      );
    const rpc = async (op, p) =>
      (
        await db.query("select public.cardrive_v04($1,$2) x", [
          op,
          JSON.stringify(p),
        ])
      ).rows[0].x;
    await db.exec(
      "insert into cardrive_private.accounts(id,email,password) values('a','aa','old'),('b','bb','old');insert into cardrive_private.sessions values('s','a',123);set role anon",
    );
    await assert.rejects(rpc("read", { id: "a" }), /permission denied/);
    await db.exec("reset role;set role service_role");
    const doc = {
      schema: 1,
      name: "A",
      avatar: "A",
      garage: [],
      completions: [],
    };
    assert.throws(() =>
      backup({ rpc }, "a", { action: "save", owner: "b", doc }),
    );
    await backup({ rpc }, "a", { action: "save", owner: "a", doc });
    assert.deepEqual(await rpc("read", { id: "b" }), {});
    await assert.rejects(rpc("save", { id: "a", doc }));
    assert.deepEqual((await rpc("read", { id: "a" })).doc, doc);
    assert.equal(await rpc("issue", { email: "aa", digest: "x" }), true);
    await db.exec(
      "reset role;update cardrive_private.resets set issued=now()-interval '16 minutes'",
    );
    await assert.rejects(rpc("reset", { digest: "x", password: "new" }));
    await rpc("issue", { email: "aa", digest: "y" });
    await rpc("reset", { digest: "y", password: "new" });
    await assert.rejects(rpc("reset", { digest: "y", password: "other" }));
    assert.equal(
      (await db.query("select * from cardrive_private.sessions")).rows.length,
      0,
    );
    await db.exec("delete from cardrive_private.accounts where id='a'");
    assert.deepEqual(await rpc("read", { id: "b" }), {});
    assert.equal(
      (await db.query("select * from cardrive_private.snapshots")).rows.length,
      0,
    );
  } finally {
    await db.close();
  }
});
