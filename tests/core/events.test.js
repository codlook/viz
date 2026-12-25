import { assert, test } from "../harness.js";
import { Emitter } from "../../src/core/events.js";

test("Emitter on/off/once/emit", () => {
  const e = new Emitter();
  /** @type {unknown[]} */
  const seen = [];
  const off = e.on("x", (p) => seen.push(p));
  e.once("x", (p) => seen.push(`once:${p}`));
  assert.equal(e.emit("x", 1), true);
  e.emit("x", 2);
  off();
  assert.equal(e.emit("x", 3), false);
  assert.deepEqual(seen, [1, "once:1", 2]);
});

test("Emitter routes listener errors to the error event, otherwise rethrows", () => {
  const e = new Emitter();
  e.on("x", () => {
    throw new Error("boom");
  });
  assert.throws(() => e.emit("x"), "boom");
  /** @type {unknown[]} */
  const errors = [];
  e.on("error", (err) => errors.push(err));
  e.emit("x");
  assert.equal(errors.length, 1);
});
