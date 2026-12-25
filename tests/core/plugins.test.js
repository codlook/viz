// The extension points documented in docs/guides/plugins.md, exercised exactly as the guide
// shows them: custom component, data source, expression function, aggregator and theme.
import { assert, test } from "../harness.js";
import {
  aggregate,
  Component,
  el,
  evalExpression,
  getTheme,
  hasComponent,
  lightTheme,
  registerAggregator,
  registerComponent,
  registerDataSource,
  registerFunction,
  registerTheme,
  render,
  resolveComponent,
  resolveDataSource,
  validate,
} from "../../src/index.js";

registerFunction(
  "kdvli",
  (/** @type {unknown} */ tutar, oran = 20) => (Number(tutar) * (100 + Number(oran))) / 100,
);
registerAggregator("medyan", (values) => {
  const nums = values.map(Number).filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
});
registerTheme("kurumsal", { ...lightTheme, colors: { ...lightTheme.colors, primary: "#0e7490" } });
registerDataSource("memory-plugin", {
  schema: { type: "object", required: ["store"], properties: { store: { type: "string" } } },
  fetch({ spec }) {
    const rows = spec.store === "sales" ? [{ tutar: 10 }, { tutar: 30 }, { tutar: 20 }] : [];
    return Promise.resolve({ rows, total: rows.length });
  },
});

class ProgressComponent extends Component {
  static type = "progress";
  /** @param {import("../../src/core/data/pipeline.js").PipelineResult} result */
  renderContent(result) {
    const field = String(this.spec.field);
    const max = Number(this.spec.max ?? 100);
    const value = result.rows.reduce((acc, r) => acc + Number(r[field] ?? 0), 0);
    const pct = Math.max(0, Math.min(100, (value / max) * 100));
    this.body?.append(
      el("div", {
        class: "lc-progress",
        attrs: { role: "progressbar", "aria-valuenow": String(pct) },
        children: [el("span", { text: `${pct.toFixed(0)} %` })],
      }),
    );
  }
  exportModel() {
    return { kind: /** @type {const} */ ("text"), text: this.body?.textContent ?? "" };
  }
}
registerComponent("progress", {
  schema: {
    type: "object",
    required: ["field"],
    properties: { type: { const: "progress" }, field: { type: "string" }, max: { type: "number" } },
  },
  create: (ctx, spec) => new ProgressComponent(ctx, spec),
  description: "Toplamı hedefe oranlayan ilerleme çubuğu.",
});

test("plugins: expression function and aggregator are usable from specs", () => {
  assert.equal(evalExpression("kdvli(tutar, 10)", { tutar: 100 }), 110);
  assert.equal(evalExpression("kdvli(100)", {}), 120);
  const rows = [{ tutar: 10 }, { tutar: 30 }, { tutar: 20 }, { tutar: 40 }];
  assert.equal(aggregate(rows, [{ field: "tutar", fn: "medyan", as: "m" }]).m, 25);
  assert.equal(aggregate([], [{ field: "tutar", fn: "medyan", as: "m" }]).m, null);
});

test("plugins: theme, data source and component registration are visible to the registry", async () => {
  assert.equal(getTheme("kurumsal")?.colors?.primary, "#0e7490");
  const adapter = await resolveDataSource("memory-plugin");
  const res = await adapter.fetch({ spec: { type: "memory-plugin", store: "sales" }, scope: {} });
  assert.equal(res.rows.length, 3);
  assert.deepEqual(validate(adapter.schema ?? {}, { type: "memory-plugin" }).map((p) => p.path), [
    "$",
  ]);
  assert.ok(hasComponent("progress"));
  const def = await resolveComponent("progress");
  assert.equal(validate(def.schema, { type: "progress", field: "tutar" }).length, 0);
  assert.equal(validate(def.schema, { type: "progress" }).length, 1, "field is required");
});

test.browser("plugins: a custom component renders through render(), with pipeline and export model", async () => {
  const host = document.getElementById("sandbox") ?? document.body;
  const el2 = document.createElement("div");
  host.append(el2);
  const h = render(el2, {
    type: "progress",
    title: "Hedef",
    field: "tutar",
    max: 100,
    theme: "kurumsal",
    datasource: { type: "memory-plugin", store: "sales" },
    filters: { field: "tutar", op: "gte", value: 20 },
  });
  await h.ready;
  const bar = el2.querySelector(".lc-progress");
  assert.ok(bar, "component rendered");
  assert.equal(bar?.getAttribute("aria-valuenow"), "50", "20 + 30 of 100 after the filter");
  assert.equal(
    getComputedStyle(el2.querySelector(".lc-root") ?? el2).getPropertyValue("--lc-color-primary")
      .trim(),
    "#0e7490",
  );
  const model = await h.instance?.exportModel?.();
  assert.deepEqual(model, { kind: "text", text: "50 %" });
  h.destroy();
});
