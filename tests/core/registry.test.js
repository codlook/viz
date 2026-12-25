import { assert, test } from "../harness.js";
import {
  hasComponent,
  listComponents,
  registerComponent,
  registerLazyComponent,
  resolveComponent,
  resolveDataSource,
} from "../../src/core/registry.js";
import "../../src/core/index.js";

test("core registers built-in components", () => {
  for (const type of ["stat", "text", "html", "row", "column"]) assert.ok(hasComponent(type), type);
  assert.ok(listComponents().includes("stat"));
});

test("lazy components load once and unknown types throw", async () => {
  let loads = 0;
  registerLazyComponent("lazy-test", () => {
    loads++;
    return Promise.resolve({
      default: {
        schema: { type: "object" },
        create: () => /** @type {any} */ ({ mount() {}, update() {}, destroy() {} }),
      },
    });
  });
  const [a, b] = await Promise.all([resolveComponent("lazy-test"), resolveComponent("lazy-test")]);
  assert.equal(a, b);
  assert.equal(loads, 1);
  await assert.rejects(() => resolveComponent("does-not-exist"), "UNKNOWN_COMPONENT");
  assert.throws(() => registerComponent("bad", /** @type {any} */ ({})), "create()");
});

test("static datasource returns spec rows", async () => {
  const ds = await resolveDataSource("static");
  const res = await ds.fetch({ spec: { type: "static", data: [{ a: 1 }] }, scope: {} });
  assert.deepEqual(res, { rows: [{ a: 1 }], total: 1 });
  await assert.rejects(() => resolveDataSource("nope"), "UNKNOWN_DATASOURCE");
});
