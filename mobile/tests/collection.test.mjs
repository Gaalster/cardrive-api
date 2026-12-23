import { test } from "node:test";
import assert from "node:assert/strict";
import { add, key, stats, event } from "../src/collection.mjs";
test("model families, photos, repeats, monthly event", () => {
  const car = { make: "Mazda", model: "MX-5", imageUri: "local", scannedAt: 0 };
  const garage = add([car], {
    make: "MAZDA",
    model: "Mx 5",
    scannedAt: Date.UTC(2026, 9, 15),
  });
  assert.equal(garage.length, 1);
  assert.equal(garage[0].count, 2);
  assert.equal(garage[0].imageUri, "local");
  assert.equal(stats(garage)[0].pct, 17);
  assert.equal(event(garage, new Date("2026-10-25")).count, 1);
  assert.equal(event(garage, new Date("2027-10-25")).count, 0);
  assert.notEqual(key(car), key({ ...car, model: "MX-30" }));
});
