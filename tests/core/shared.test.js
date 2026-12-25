import { assert, test } from "../harness.js";
import { RenderContext } from "../../src/core/context.js";
import { joinShared, startShared } from "../../src/core/shared.js";
import { registerDataSource } from "../../src/core/registry.js";
import rest from "../../src/datasource/rest.js";

registerDataSource("rest", rest);

test("shared: one caller's abort never fails the others and the work stops only when all leave", async () => {
  /** @type {AbortSignal|undefined} */
  let seen;
  const entry = startShared((signal) => {
    seen = signal;
    return new Promise((resolve) => setTimeout(() => resolve("done"), 30));
  });
  const a = new AbortController();
  const b = new AbortController();
  const pa = joinShared(entry, a.signal);
  const pb = joinShared(entry, b.signal);
  a.abort();
  await assert.rejects(() => pa, "aborted");
  assert.equal(seen?.aborted, false, "work keeps running for b");
  assert.equal(await pb, "done");
  const c = new AbortController();
  const entry2 = startShared((signal) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)))
  );
  const pc = joinShared(entry2, c.signal);
  c.abort(new DOMException("gone", "AbortError"));
  await assert.rejects(() => pc, "gone");
  assert.equal(entry2.controller.signal.aborted, true, "last waiter aborts the shared work");
});

test("shared: a named datasource is fetched once for several components and survives a re-fetch", async () => {
  let calls = 0;
  const ctx = new RenderContext(/** @type {any} */ (null), {
    fetch: () => {
      calls++;
      return new Promise((resolve) =>
        setTimeout(
          () =>
            resolve(
              new Response(JSON.stringify([{ a: 1 }, { a: 2 }]), {
                headers: { "Content-Type": "application/json" },
              }),
            ),
          20,
        )
      );
    },
  }, /** @type {any} */ ({}));
  ctx.declareSources({ sales: { type: "rest", url: "https://api.test/sales", cache: false } });
  const first = new AbortController();
  const second = new AbortController();
  const p1 = ctx.resolveData({ datasource: "sales" }, first.signal);
  const p2 = ctx.resolveData({ datasource: "sales" }, second.signal);
  first.abort(); // component 1 re-fetches (e.g. its own query state changed)
  const p3 = ctx.resolveData({ datasource: "sales" });
  await assert.rejects(() => p1, "aborted");
  assert.equal((await p2).rows.length, 2, "component 2 still gets the rows");
  assert.equal((await p3).rows.length, 2);
  assert.equal(calls, 1, "one request for all three callers");
  ctx.destroy();
});

test("shared: an aborted cache entry is replaced instead of handed to the next caller", async () => {
  let calls = 0;
  const ctx = new RenderContext(/** @type {any} */ (null), {
    fetch: () => {
      calls++;
      return new Promise((resolve) =>
        setTimeout(
          () =>
            resolve(
              new Response(JSON.stringify([{ a: 1 }]), {
                headers: { "Content-Type": "application/json" },
              }),
            ),
          15,
        )
      );
    },
  }, /** @type {any} */ ({}));
  ctx.declareSources({ sales: { type: "rest", url: "https://api.test/sales", cache: false } });
  const first = new AbortController();
  const p1 = ctx.resolveData({ datasource: "sales" }, first.signal);
  first.abort(); // the only waiter leaves: shared work is aborted
  await assert.rejects(() => p1, "aborted");
  const p2 = ctx.resolveData({ datasource: "sales" }); // synchronously after the abort
  assert.equal((await p2).rows.length, 1, "fresh request instead of the aborted one");
  assert.ok(calls >= 1 && calls <= 2, `fetch calls ${calls}`); // the aborted one may stop before fetch
  await ctx.settle();
  ctx.destroy();
});
