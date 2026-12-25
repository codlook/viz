import { assert, test } from "../harness.js";
import {
  adaptChild,
  childrenKey,
  collectIds,
  duplicateNode,
  getNode,
  insertNode,
  moveNode,
  newDocument,
  nodeKind,
  nodeLabel,
  patchNode,
  removeNode,
  summarize,
  uniqueId,
  updateAt,
  walk,
} from "../../src/designer/model.js";
import { History } from "../../src/designer/history.js";
import { coerceRows, inferFields, pickDefaults, rowsFromText } from "../../src/designer/data.js";

const report = () => ({
  type: "report",
  title: "R",
  components: [
    { type: "text", text: "a" },
    { type: "row", components: [{ type: "stat", field: "x" }, { type: "chart", chart: "bar" }] },
    { type: "table", columns: [{ field: "x" }] },
  ],
});

test("model: kinds, children keys and traversal", () => {
  const doc = report();
  assert.equal(childrenKey(doc), "components");
  assert.equal(childrenKey({ type: "row", components: [] }), "components");
  assert.equal(childrenKey({ type: "dashboard", widgets: [] }), "widgets");
  assert.equal(childrenKey({ type: "dashboard", pages: [] }), "pages");
  assert.equal(childrenKey({ id: "p", widgets: [] }), "widgets");
  assert.equal(childrenKey({ type: "chart" }), null);
  assert.equal(nodeKind({ id: "w", component: { type: "stat" } }), "widget");
  assert.equal(nodeKind({ id: "p", widgets: [] }), "page");
  const paths = [...walk(doc)].map((e) => e.path.join("."));
  assert.deepEqual(paths, [
    "",
    "components.0",
    "components.1",
    "components.1.components.0",
    "components.1.components.1",
    "components.2",
  ]);
  assert.equal(nodeLabel({ type: "text", text: "Merhaba dünya" }), "Merhaba dünya");
  assert.equal(nodeLabel({ id: "w", title: "Kart", component: { type: "stat" } }), "Kart");
  assert.equal(nodeLabel({ type: "chart", chart: "line" }), "Grafik (line)");
  assert.deepEqual(summarize(doc).counts, {
    report: 1,
    text: 1,
    row: 1,
    stat: 1,
    chart: 1,
    table: 1,
  });
});

test("model: immutable updates share untouched subtrees", () => {
  const doc = report();
  const next = patchNode(doc, ["components", 0], { text: "b", title: undefined });
  assert.notEqual(next, doc);
  assert.equal(getNode(next, ["components", 0, "text"]), "b");
  assert.equal(doc.components[0].text, "a", "original untouched");
  assert.equal(next.components[1], doc.components[1], "sibling identity kept");
  const deleted = patchNode(next, ["components", 0], { text: undefined });
  assert.equal("text" in deleted.components[0], false);
  const deep = updateAt(doc, ["page", "size"], () => "A3");
  assert.equal(deep.page.size, "A3");
  assert.throws(() => updateAt(doc, ["__proto__", "x"], () => 1));
});

test("model: insert, remove, move, duplicate", () => {
  const doc = report();
  const ins = insertNode(doc, ["components", 1], 1, { type: "text", text: "mid" });
  assert.deepEqual(ins.path, ["components", 1, "components", 1]);
  assert.equal(ins.doc.components[1].components.length, 3);
  assert.equal(ins.doc.components[1].components[1].text, "mid");
  const clamped = insertNode(doc, [], 99, { type: "text", text: "end" });
  assert.equal(clamped.doc.components[3].text, "end");
  assert.throws(
    () => insertNode(doc, ["components", 0], 0, { type: "text" }),
    /cannot hold children/,
  );
  const removed = removeNode(doc, ["components", 1, "components", 0]);
  assert.equal(removed.components[1].components.length, 1);
  assert.equal(removed.components[1].components[0].type, "chart");
  // move last table before the first text, same parent
  const moved = moveNode(doc, ["components", 2], [], 0);
  assert.deepEqual(moved.path, ["components", 0]);
  assert.deepEqual(moved.doc.components.map((/** @type {any} */ c) => c.type), [
    "table",
    "text",
    "row",
  ]);
  // move within same parent forwards adjusts index
  const fwd = moveNode(doc, ["components", 0], [], 3);
  assert.deepEqual(fwd.doc.components.map((/** @type {any} */ c) => c.type), [
    "row",
    "table",
    "text",
  ]);
  assert.deepEqual(fwd.path, ["components", 2]);
  // move into nested container
  const nested = moveNode(doc, ["components", 0], ["components", 1], 0);
  assert.deepEqual(nested.doc.components[0].components.map((/** @type {any} */ c) => c.type), [
    "text",
    "stat",
    "chart",
  ]);
  assert.throws(() => moveNode(doc, ["components", 1], ["components", 1], 0), /into itself/);
  const dup = duplicateNode(doc, ["components", 0]);
  assert.equal(dup.doc.components.length, 4);
  assert.deepEqual(dup.path, ["components", 1]);
  assert.notEqual(dup.doc.components[1], dup.doc.components[0]);
});

test("model: dashboards wrap components as widgets, reports unwrap", () => {
  const dash = {
    type: "dashboard",
    widgets: [{ id: "a", x: 0, y: 0, w: 3, h: 2, component: { type: "stat" } }],
  };
  const ins = insertNode(dash, [], 1, { type: "chart", chart: "bar" });
  const w = ins.doc.widgets[1];
  assert.equal(nodeKind(w), "widget");
  assert.equal(w.id, "grafik");
  assert.deepEqual([w.w, w.h], [6, 4]);
  assert.equal(w.component.type, "chart");
  const again = insertNode(ins.doc, [], 2, { type: "chart" });
  assert.equal(again.doc.widgets[2].id, "grafik-2", "ids stay unique");
  const rep = insertNode(report(), [], 0, w);
  assert.equal(rep.doc.components[0].type, "chart", "widget unwrapped in report");
  const paged = { type: "dashboard", pages: [{ id: "p1", widgets: [] }] };
  const intoPage = insertNode(paged, ["pages", 0], 0, { type: "text", text: "x" });
  assert.equal(intoPage.doc.pages[0].widgets[0].component.type, "text");
  const newPage = adaptChild(paged, { type: "text" }, paged);
  assert.equal(nodeKind(newPage), "page");
  assert.deepEqual([...collectIds(ins.doc)], ["a", "grafik"]);
  assert.equal(uniqueId(ins.doc, "a"), "a-2");
  assert.equal(newDocument("dashboard").type, "dashboard");
});

test("history: push/undo/redo with coalescing", () => {
  let now = 1000;
  const h = new History({ v: 0 }, { now: () => now, coalesceMs: 500, limit: 3 });
  h.push({ v: 1 }, "typing");
  now += 100;
  h.push({ v: 2 }, "typing");
  assert.equal(h.past.length, 1, "same label within window coalesces");
  now += 1000;
  h.push({ v: 3 }, "typing");
  assert.equal(h.past.length, 2);
  assert.deepEqual(h.undo(), { v: 2 });
  assert.deepEqual(h.undo(), { v: 0 });
  assert.equal(h.undo(), undefined);
  assert.deepEqual(h.redo(), { v: 2 });
  h.push({ v: 9 }, "other");
  assert.equal(h.canRedo, false, "new edit clears redo");
  for (let i = 0; i < 10; i++) {
    now += 1000;
    h.push({ v: 10 + i }, `s${i}`);
  }
  assert.equal(h.past.length, 3, "limit enforced");
  h.replace({ v: 99 });
  assert.deepEqual(h.current, { v: 99 });
  assert.equal(h.past.length, 3);
});

test("data: field inference and text import", () => {
  const fields = inferFields([
    { bolge: "Ege", tutar: 10, tarih: "2026-01-01", aktif: true, kod: "007A" },
    { bolge: "Marmara", tutar: 12.5, tarih: "2026-02-01T10:00:00Z", aktif: false, kod: "12" },
  ]);
  const by = Object.fromEntries(fields.map((f) => [f.name, f]));
  assert.equal(by.bolge.type, "string");
  assert.equal(by.tutar.type, "number");
  assert.equal(by.tutar.measure, true);
  assert.equal(by.tarih.type, "date");
  assert.equal(by.aktif.type, "boolean");
  assert.equal(by.kod.type, "string", "mixed numeric/text column is text");
  assert.deepEqual(pickDefaults(fields), { dimension: "bolge", measure: "tutar", date: "tarih" });
  const csv = rowsFromText("ad;tutar;kod\nAli;10;007\nVeli;12,5;12\n");
  assert.deepEqual(csv, [{ ad: "Ali", tutar: 10, kod: "007" }, {
    ad: "Veli",
    tutar: 12.5,
    kod: "12",
  }]);
  assert.deepEqual(rowsFromText('{"data":{"items":[{"a":1}]}}'), [{ a: 1 }]);
  assert.deepEqual(rowsFromText('[{"a":1},5]'), [{ a: 1 }]);
  assert.throws(() => rowsFromText('{"a":1}'), /satır dizisi/);
  assert.throws(() => rowsFromText("[oops"), /Geçersiz JSON/);
  assert.deepEqual(coerceRows([{ x: "1" }, { x: "" }]), [{ x: 1 }, { x: null }]);
});
