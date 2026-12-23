import test from "node:test";
import assert from "node:assert/strict";
import { dailyReward } from "../src/series.mjs";
test("daily series: time change, cap, duplicate, break and restored history", () => {
  const day = (n) => new Date(2026, 2, 26 + n).getTime();
  const items = [];
  for (let i = 0; i < 9; i++) {
    const r = dailyReward(items, day(i));
    assert.equal(r.points, Math.min(25 + 5 * i, 55));
    items.push({ challengeId: "firstScan", periodStart: day(i) });
    assert.equal(dailyReward(items, day(i)), null);
  }
  assert.deepEqual(dailyReward(JSON.parse(JSON.stringify(items)), day(10)), {
    count: 1,
    points: 25,
  });
});
