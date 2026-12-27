import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

const SALES = [
  { region: "Ege", channel: "Web", date: "2026-01-10", amount: 100, qty: 2 },
  { region: "Ege", channel: "Bayi", date: "2026-02-10", amount: 200, qty: 1 },
  { region: "Marmara", channel: "Web", date: "2026-02-15", amount: 300, qty: 5 },
  { region: "Marmara", channel: "Mağaza", date: "2026-03-01", amount: 400, qty: 3 },
  { region: "Akdeniz", channel: "Web", date: "2026-03-20", amount: 500, qty: 4 },
];

/** @param {number} [w] */
function host(w = 1212) {
  const el = document.createElement("div");
  el.style.width = `${w}px`;
  document.body.append(el);
  return el;
}
const tick = (/** @type {number} */ ms = 30) => new Promise((r) => setTimeout(r, ms));
/**
 * Polls until `cond` holds (bounded); the fetch → render chain is async and its latency varies
 * with how busy the test page is, so fixed waits would be flaky.
 * @param {() => boolean} cond
 */
async function until(cond, timeout = 3000) {
  const start = performance.now();
  while (!cond()) {
    if (performance.now() - start > timeout) return;
    await tick(20);
  }
}

/** @param {HTMLElement} target */
const widgetsOf = (
  target,
) => /** @type {HTMLElement[]} */ ([...target.querySelectorAll(".cv-widget")]);
/** @param {HTMLElement} w */
const pos = (w) => ({ col: w.style.gridColumn, row: w.style.gridRow });

/**
 * @param {HTMLElement} target
 * @param {string} type
 * @param {number} x
 * @param {number} y
 */
const pointer = (target, type, x, y) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 1 }),
  );

function dashSpec() {
  return {
    type: "dashboard",
    id: "dash",
    columns: 12,
    rowHeight: 60,
    gap: 12,
    data: SALES,
    filters: [
      { field: "region", label: "Bölge" },
      { field: "channel", label: "Kanal", type: "multiselect" },
      { field: "date", label: "Tarih", type: "daterange" },
    ],
    templates: {
      kpi: {
        w: 3,
        h: 2,
        component: { type: "stat", field: "{{ tpl.field }}", label: "{{ tpl.label }}", fn: "sum" },
      },
    },
    widgets: [
      { id: "total", template: "kpi", with: { field: "amount", label: "Ciro" } },
      { id: "qty", template: "kpi", with: { field: "qty", label: "Adet" }, x: 3, y: 0 },
      {
        id: "table",
        title: "Satışlar",
        x: 0,
        y: 2,
        w: 12,
        h: 4,
        component: {
          type: "table",
          columns: [{ field: "region" }, { field: "channel" }, { field: "amount", type: "number" }],
        },
      },
      {
        id: "note",
        x: 6,
        y: 0,
        w: 6,
        h: 2,
        static: true,
        component: { type: "text", text: "Sabit not" },
      },
    ],
  };
}

test.browser("dashboard renders widgets on a CSS grid with templates, filters and chips", async () => {
  const target = host();
  const h = render(target, dashSpec());
  await h.ready;
  await tick(60);
  const grid = /** @type {HTMLElement} */ (target.querySelector(".cv-dash-grid"));
  assert.equal(grid.style.getPropertyValue("--cv-dash-cols"), "12");
  const widgets = widgetsOf(target);
  assert.equal(widgets.length, 4);
  const total = /** @type {HTMLElement} */ (target.querySelector('[data-widget="total"]'));
  assert.deepEqual(pos(total), { col: "1 / span 3", row: "1 / span 2" });
  assert.equal(
    total.querySelector(".cv-stat-value")?.textContent,
    "1.500",
    "template field substituted and summed",
  );
  assert.deepEqual(
    pos(/** @type {HTMLElement} */ (target.querySelector('[data-widget="table"]'))),
    { col: "1 / span 12", row: "3 / span 4" },
  );
  assert.equal(target.querySelectorAll("table.cv-grid tbody tr").length, 5);
  assert.equal(target.querySelectorAll(".cv-dash-filter").length, 3);
  assert.equal(
    target.querySelectorAll(".cv-dash-filter:first-of-type select option").length,
    4,
    "distinct regions + Tümü",
  );
  assert.ok(
    /** @type {HTMLElement|null} */ (target.querySelector(".cv-widget-handle"))?.hidden !== false,
    "handles hidden when not editable",
  );

  const select = /** @type {HTMLSelectElement} */ (target.querySelector(".cv-dash-filter select"));
  select.value = "Ege";
  select.dispatchEvent(new Event("change"));
  await tick();
  assert.equal(h.ctx.filters.region, "Ege");
  assert.equal(
    total.querySelector(".cv-stat-value")?.textContent,
    "300",
    "stat re-ran with the global filter",
  );
  assert.equal(target.querySelectorAll("table.cv-grid tbody tr").length, 2, "table filtered too");
  assert.equal(target.querySelectorAll(".cv-chip").length, 1);
  assert.match(target.querySelector(".cv-chip")?.textContent ?? "", /Bölge: Ege/);

  h.ctx.setFilters({ dateFrom: "2026-02-01", dateTo: "2026-02-28" });
  await tick();
  assert.equal(total.querySelector(".cv-stat-value")?.textContent, "200");
  assert.equal(target.querySelectorAll(".cv-chip").length, 2);
  /** @type {HTMLButtonElement} */ (target.querySelector(".cv-chip button")).click();
  await tick();
  assert.equal(h.ctx.filters.region, null);
  assert.equal(
    total.querySelector(".cv-stat-value")?.textContent,
    "500",
    "only the date range remains",
  );
  const clearAll = [...target.querySelectorAll(".cv-dash-chips > button")].pop();
  /** @type {HTMLButtonElement} */ (clearAll).click();
  await tick();
  assert.equal(target.querySelectorAll(".cv-chip").length, 0);
  assert.equal(total.querySelector(".cv-stat-value")?.textContent, "1.500");

  const model = await h.instance?.exportModel?.();
  assert.equal(model?.kind, "group");
  assert.equal(/** @type {any} */ (model).items.length, 4);
  h.destroy();
  target.remove();
});

test.browser("dashboard edit mode: drag moves, resize grows, static blocks, layout events and storage", async () => {
  localStorage.removeItem("codlook-viz:dashboard:t-dash");
  const target = host();
  const spec = { ...dashSpec(), editable: true, storage: { key: "t-dash" } };
  const h = render(target, spec);
  await h.ready;
  await tick(60);
  const inst = /** @type {any} */ (h.instance);
  /** @type {any[]} */
  const events = [];
  h.on("layout", (e) => events.push(e));
  const grid = /** @type {HTMLElement} */ (target.querySelector(".cv-dash-grid"));
  assert.ok(grid.classList.contains("cv-editing"));
  const qty = /** @type {HTMLElement} */ (target.querySelector('[data-widget="qty"]'));
  const handle = /** @type {HTMLElement} */ (qty.querySelector(".cv-widget-handle"));
  assert.equal(handle.hidden, false);
  // Drag "qty" one column left onto "total": total is pushed down.
  const colW = (grid.clientWidth - 12 * 11) / 12;
  pointer(handle, "pointerdown", 500, 100);
  pointer(handle, "pointermove", 500 - 3 * (colW + 12), 100);
  assert.ok(target.querySelector(".cv-dash-ghost"), "ghost shown while dragging");
  pointer(handle, "pointerup", 500 - 3 * (colW + 12), 100);
  await tick();
  const layout = inst.getLayout();
  const by = Object.fromEntries(layout.map((/** @type {any} */ it) => [it.id, it]));
  assert.deepEqual([by.qty.x, by.qty.y], [0, 0]);
  assert.deepEqual([by.total.x, by.total.y], [0, 2], "total pushed below qty");
  assert.equal(by.table.y, 4);
  assert.equal(events.length, 1);
  assert.equal(events[0].reason, "move");
  assert.ok(!target.querySelector(".cv-dash-ghost"));
  // Resize the table taller and wider than allowed; width clamps to 12.
  const table = /** @type {HTMLElement} */ (target.querySelector('[data-widget="table"]'));
  const rh = /** @type {HTMLElement} */ (table.querySelector(".cv-widget-resize"));
  pointer(rh, "pointerdown", 800, 600);
  pointer(rh, "pointermove", 900, 600 + 2 * 72);
  pointer(rh, "pointerup", 900, 600 + 2 * 72);
  await tick();
  const t2 = inst.getLayout().find((/** @type {any} */ it) => it.id === "table");
  assert.deepEqual([t2.w, t2.h], [12, 6]);
  assert.equal(events[1].reason, "resize");
  // Static widget has no handles and cannot be moved.
  const note = /** @type {HTMLElement} */ (target.querySelector('[data-widget="note"]'));
  assert.equal(/** @type {HTMLElement} */ (note.querySelector(".cv-widget-handle")).hidden, true);
  // Storage: saved automatically; a fresh render restores the edited layout.
  const saved = JSON.parse(localStorage.getItem("codlook-viz:dashboard:t-dash") ?? "{}");
  assert.equal(saved.pages.default.find((/** @type {any} */ it) => it.id === "table").h, 6);
  // Remove via API and add a widget via API.
  inst.removeWidget("note");
  assert.equal(widgetsOf(target).length, 3);
  const newId = inst.addWidget({
    id: "extra",
    w: 6,
    h: 1,
    component: { type: "text", text: "Yeni" },
  });
  await tick(40);
  assert.equal(newId, "extra");
  assert.equal(widgetsOf(target).length, 4);
  assert.throws(
    () => inst.addWidget({ id: "extra", component: { type: "text", text: "x" } }),
    /already exists/,
  );
  h.destroy();

  const target2 = host();
  const h2 = render(target2, spec);
  await h2.ready;
  await tick(40);
  const restored = /** @type {any} */ (h2.instance).getLayout();
  assert.equal(
    restored.find((/** @type {any} */ it) => it.id === "table").h,
    6,
    "layout restored from localStorage",
  );
  assert.equal(restored.find((/** @type {any} */ it) => it.id === "qty").x, 0);
  // Reset drops storage and returns to spec positions.
  /** @type {any} */ (h2.instance).resetLayout();
  await tick(40);
  assert.equal(
    /** @type {any} */ (h2.instance).getLayout().find((/** @type {any} */ it) => it.id === "table")
      .h,
    4,
  );
  assert.equal(localStorage.getItem("codlook-viz:dashboard:t-dash"), null);
  const json = JSON.parse(String(await h2.export("json")));
  assert.equal(json.widgets.length, 4);
  assert.equal(json.widgets.find((/** @type {any} */ w) => w.id === "table").h, 4);
  h2.destroy();
  target.remove();
  target2.remove();
});

test.browser("dashboard responsive columns, pages, cross filter and refresh", async () => {
  const target = host(500);
  /** @type {string[]} */
  const urls = [];
  let n = 0;
  /** @type {typeof fetch} */
  const fakeFetch = (input) => {
    urls.push(String(input));
    n++;
    const u = new URL(String(input));
    const region = u.searchParams.get("region");
    const rows = SALES.filter((s) => !region || s.region === region);
    return Promise.resolve(
      new Response(JSON.stringify({ data: { items: rows, total: rows.length, n } }), {
        headers: { "content-type": "application/json" },
      }),
    );
  };
  const spec = {
    type: "dashboard",
    id: "pages",
    columns: 12,
    rowHeight: 40,
    crossFilter: true,
    refresh: 60,
    filters: [{ field: "region", label: "Bölge", options: ["Ege", "Marmara", "Akdeniz"] }],
    pages: [
      {
        id: "a",
        title: "Özet",
        widgets: [
          {
            id: "chart",
            w: 6,
            h: 4,
            component: {
              type: "chart",
              chart: "bar",
              xField: "region",
              yField: "amount",
              data: SALES,
              animation: false,
            },
          },
          {
            id: "remote",
            w: 6,
            h: 2,
            component: {
              type: "stat",
              field: "amount",
              label: "Uzak",
              datasource: {
                type: "rest",
                url: "https://api.test/sales",
                params: { region: "{{ filters.region }}" },
                mapping: { items: "data.items" },
                cache: false,
              },
            },
          },
        ],
      },
      {
        id: "b",
        title: "Detay",
        widgets: [{ id: "t", w: 12, h: 3, component: { type: "text", text: "Sayfa B" } }],
      },
    ],
  };
  const h = render(target, spec, { fetch: fakeFetch });
  await h.ready;
  await tick(80);
  const inst = /** @type {any} */ (h.instance);
  const grid = /** @type {HTMLElement} */ (target.querySelector(".cv-dash-grid"));
  assert.equal(grid.style.getPropertyValue("--cv-dash-cols"), "1", "500px wide → 1 column");
  const chart = /** @type {HTMLElement} */ (target.querySelector('[data-widget="chart"]'));
  assert.equal(chart.style.gridColumn, "1 / span 1");
  assert.equal(target.querySelectorAll(".cv-dash-tabs button").length, 2);
  const remote = /** @type {HTMLElement} */ (target.querySelector('[data-widget="remote"]'));
  assert.equal(remote.querySelector(".cv-stat-value")?.textContent, "1.500");
  const before = urls.length;
  assert.ok(before >= 1);
  assert.ok(!urls[0].includes("region="), "empty filter sends no param");
  // Cross filter: a chart click on the region field sets the dashboard filter → REST refetch.
  h.ctx.events.emit("click", { id: "chart", field: "region", name: "Ege", value: 300 });
  await until(() => remote.querySelector(".cv-stat-value")?.textContent === "300");
  assert.equal(h.ctx.filters.region, "Ege");
  assert.match(urls[urls.length - 1], /region=Ege/);
  assert.equal(remote.querySelector(".cv-stat-value")?.textContent, "300");
  assert.equal(target.querySelectorAll(".cv-chip").length, 1);
  h.ctx.events.emit("click", { id: "chart", field: "region", name: "Ege" });
  await until(() => h.ctx.filters.region === null);
  assert.equal(h.ctx.filters.region, null, "second click toggles off");
  // Periodic refresh keeps fetching.
  const mark = urls.length;
  await tick(200);
  assert.ok(urls.length > mark, "refresh interval refetched");
  // Wider container → more columns.
  target.style.width = "1212px";
  await tick(120);
  inst.onGridResize(); // ResizeObserver delivers this in the rendering steps; background tabs may defer it.
  assert.equal(grid.style.getPropertyValue("--cv-dash-cols"), "12");
  assert.equal(chart.style.gridColumn, "1 / span 6");
  // Pages.
  /** @type {HTMLButtonElement} */ (target.querySelectorAll(".cv-dash-tabs button")[1]).click();
  await tick(40);
  assert.equal(widgetsOf(target).length, 1);
  assert.equal(target.querySelector(".cv-widget-title")?.textContent, "");
  assert.match(target.textContent ?? "", /Sayfa B/);
  inst.setPage("a");
  await tick(60);
  assert.equal(widgetsOf(target).length, 2);
  h.destroy();
  target.remove();
});

test.browser("dashboard: server-side paged table requeries with page, sort and search", async () => {
  const target = host();
  /** @type {URL[]} */
  const calls = [];
  const all = Array.from(
    { length: 95 },
    (_, i) => ({ id: i + 1, name: `Satır ${i + 1}`, amount: (i * 37) % 100 }),
  );
  /** @type {typeof fetch} */
  const fakeFetch = (input) => {
    const u = new URL(String(input));
    calls.push(u);
    let rows = all;
    const q = u.searchParams.get("q");
    if (q) rows = rows.filter((r) => r.name.includes(q));
    const sort = u.searchParams.get("sort");
    if (sort) {
      const [field, dir] = sort.split(":");
      rows = [...rows].sort((a, b) =>
        (/** @type {any} */ (a)[field] > /** @type {any} */ (b)[field] ? 1 : -1) *
        (dir === "desc" ? -1 : 1)
      );
    }
    const page = Number(u.searchParams.get("page") ?? 1);
    const size = Number(u.searchParams.get("pageSize") ?? 20);
    return Promise.resolve(
      new Response(
        JSON.stringify({ items: rows.slice((page - 1) * size, page * size), total: rows.length }),
        { headers: { "content-type": "application/json" } },
      ),
    );
  };
  const h = render(target, {
    type: "table",
    id: "srv",
    pagination: { pageSize: 20 },
    searchable: true,
    columns: [{ field: "id", type: "number" }, { field: "name" }, {
      field: "amount",
      type: "number",
    }],
    datasource: {
      type: "rest",
      url: "https://api.test/rows",
      pagination: { mode: "server", pageSize: 20, sortParam: "sort", searchParam: "q" },
      mapping: { items: "items", total: "total" },
    },
  }, { fetch: fakeFetch });
  await h.ready;
  await tick(40);
  const inst = /** @type {any} */ (h.instance);
  assert.equal(
    target.querySelectorAll("table.cv-grid tbody tr.cv-row, table.cv-grid tbody tr[data-index]")
      .length || inst.display.length,
    20,
  );
  assert.match(target.querySelector(".cv-grid-pager")?.textContent ?? "", /1–20 \/ 95/);
  assert.equal(calls[0].searchParams.get("page"), "1");
  inst.setPage(3);
  await tick(40);
  assert.equal(calls[calls.length - 1].searchParams.get("page"), "3");
  assert.match(target.querySelector(".cv-grid-pager")?.textContent ?? "", /41–60 \/ 95/);
  assert.equal(inst.display[0].row.id, 41);
  inst.sortBy("amount", false);
  await tick(40);
  const last = calls[calls.length - 1];
  assert.equal(last.searchParams.get("sort"), "amount:asc");
  assert.equal(last.searchParams.get("page"), "3");
  const search =
    /** @type {HTMLInputElement} */ (target.querySelector(".cv-grid-toolbar input[type=search]"));
  search.value = "Satır 9";
  search.dispatchEvent(new Event("input"));
  await tick(400);
  const s = calls[calls.length - 1];
  assert.equal(s.searchParams.get("q"), "Satır 9");
  assert.equal(s.searchParams.get("page"), "1", "search resets to page 1");
  assert.match(target.querySelector(".cv-grid-pager")?.textContent ?? "", /^1–7 \/ 7/);
  h.destroy();
  target.remove();
});

test.browser("dashboard UI strings follow the render locale", async () => {
  const labels = async (/** @type {{ locale?: string }} */ options) => {
    const el = host();
    const handle = render(el, {
      type: "dashboard",
      data: SALES,
      filters: [
        { field: "region", default: "Ege" },
        { field: "date", type: "daterange", presets: ["today", "custom"] },
      ],
      widgets: [],
    }, options);
    await handle.ready;
    await tick();
    const text = (/** @type {string} */ sel) => el.querySelector(sel)?.textContent;
    const edit = /** @type {HTMLElement} */ (el.querySelector("[data-action=edit]"));
    const idle = edit.textContent;
    edit.click();
    const out = [
      text("[data-action=refresh]"),
      idle,
      text("[data-action=edit]"),
      text(".cv-dash-empty"),
      el.querySelector(".cv-chip button")?.getAttribute("aria-label"),
      [...el.querySelectorAll(".cv-dash-range option")].map((o) => o.textContent).join("|"),
      text(".cv-dash-filter select option"),
    ];
    handle.destroy();
    el.remove();
    return out;
  };
  assert.deepEqual(await labels({}), [
    "Yenile",
    "Düzenle",
    "Düzenlemeyi bitir",
    "Bu panoda bileşen yok",
    "region filtresini kaldır",
    "Aralık…|Bugün|custom",
    "Tümü",
  ]);
  assert.deepEqual(await labels({ locale: "en-US" }), [
    "Refresh",
    "Edit",
    "Finish editing",
    "This dashboard has no widgets",
    "Remove region filter",
    "Range…|Today|custom",
    "All",
  ]);
});

test.browser("dashboard widgets: the component body fills the card so charts get its height", async () => {
  const target = host();
  const h = render(target, {
    type: "dashboard",
    columns: 12,
    rowHeight: 60,
    gap: 8,
    data: SALES,
    widgets: [
      {
        id: "chart",
        x: 0,
        y: 0,
        w: 6,
        h: 5,
        title: "Aylık ciro",
        component: {
          type: "chart",
          chart: "line",
          xField: "date",
          yField: "amount",
          animation: false,
        },
      },
      {
        id: "table",
        x: 6,
        y: 0,
        w: 6,
        h: 5,
        component: { type: "table", columns: [{ field: "region" }, { field: "amount" }] },
      },
    ],
  });
  await h.ready;
  await until(() => !!target.querySelector('[data-widget="chart"] canvas'));
  await tick(60);
  const chartBody = /** @type {HTMLElement} */ (target.querySelector(
    '[data-widget="chart"] .cv-widget-body',
  ));
  assert.ok(chartBody.classList.contains("cv-component"), "component mounts on the widget body");
  const cardH = chartBody.getBoundingClientRect().height;
  const bodyH = chartBody.querySelector(".cv-body")?.getBoundingClientRect().height ?? 0;
  const canvasH = chartBody.querySelector(".cv-chart-canvas")?.getBoundingClientRect().height ?? 0;
  assert.ok(cardH > 250, `card body gets the grid height (${cardH}px)`);
  assert.ok(bodyH >= cardH - 24, `.cv-body fills the card: ${bodyH}px of ${cardH}px`);
  assert.ok(canvasH >= bodyH - 8, `chart canvas fills .cv-body: ${canvasH}px of ${bodyH}px`);
  const tableBody = /** @type {HTMLElement} */ (target.querySelector(
    '[data-widget="table"] .cv-widget-body',
  ));
  const tableCardH = tableBody.getBoundingClientRect().height;
  const scroll = tableBody.querySelector(".cv-grid-scroll");
  assert.ok(
    (scroll?.getBoundingClientRect().height ?? 0) <= tableCardH + 1,
    "table scroll area stays inside the card",
  );
  h.destroy();
  target.remove();
});
