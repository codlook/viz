import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

const sandbox = () => {
  const host = document.getElementById("sandbox") ?? document.body;
  const el = document.createElement("div");
  el.style.width = "800px";
  host.append(el);
  return el;
};

const tick = () => new Promise((r) => setTimeout(r, 0));

function ledger() {
  return [
    { date: "2026-01-05", account: "Acme", debit: 1000, credit: 0, balance: 1000, paid: false },
    { date: "2026-01-07", account: "Acme", debit: 0, credit: 400, balance: 600, paid: true },
    { date: "2026-02-01", account: "Beta", debit: 250.5, credit: 0, balance: -250.5, paid: false },
    { date: "2026-02-03", account: "Ceta", debit: 75, credit: 25, balance: -200.5, paid: false },
  ];
}

/** @param {HTMLElement} el */
const bodyRows = (el) => [...el.querySelectorAll("tbody tr.cv-grid-row")];
/** @param {HTMLElement} el @param {number} r @param {number} c */
const cellText = (el, r, c) => bodyRows(el)[r].querySelectorAll("td.cv-cell")[c].textContent;

test.browser("table renders inferred columns, formats money, totals and sorts on header click", async () => {
  const el = sandbox();
  const handle = render(el, { type: "table", title: "Ekstre", data: ledger(), columnMenu: false });
  await handle.ready;
  const headers = [...el.querySelectorAll("thead th")].map((th) => th.textContent?.trim());
  assert.deepEqual(headers, ["Date", "Account", "Debit", "Credit", "Balance", "Paid"]);
  assert.equal(bodyRows(el).length, 4);
  assert.equal(cellText(el, 0, 2), "₺1.000,00");
  assert.equal(cellText(el, 1, 2), "", "zero debit blank");
  assert.ok(bodyRows(el)[2].querySelectorAll("td.cv-cell")[4].classList.contains("cv-negative"));
  const foot = [...el.querySelectorAll("tfoot td")].map((td) => td.textContent);
  assert.equal(foot[0], "Genel toplam");
  assert.equal(foot[2], "₺1.325,50");
  assert.equal(foot[4], "₺1.149,00");
  /** @type {any[]} */
  const sorts = [];
  handle.on("sort", (e) => sorts.push(e.sort));
  const th = /** @type {HTMLElement} */ (el.querySelectorAll("thead th")[2]);
  th.click();
  assert.equal(cellText(el, 0, 1), "Acme");
  assert.equal(cellText(el, 0, 2), "", "asc: zero first");
  th.click();
  assert.equal(cellText(el, 0, 2), "₺1.000,00", "desc: largest first");
  // Header rows are rebuilt after each sort, so query again.
  const th2 = /** @type {HTMLElement} */ (el.querySelectorAll("thead th")[2]);
  assert.equal(th2.getAttribute("aria-sort"), "descending");
  th2.click();
  assert.deepEqual(sorts[2], []);
  handle.destroy();
});

test.browser("table column filters, search, paging and csv export", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "table",
    data: ledger(),
    filterable: true,
    searchable: true,
    pageSize: 2,
    pageSizes: [2, 4],
  });
  await handle.ready;
  assert.equal(bodyRows(el).length, 2);
  assert.ok(el.querySelector(".cv-grid-pager")?.textContent?.includes("1–2 / 4"));
  const next = /** @type {HTMLElement} */ (el.querySelector(
    ".cv-grid-pager button[aria-label='Sonraki sayfa']",
  ));
  next.click();
  assert.equal(cellText(el, 0, 1), "Beta");
  const grid = /** @type {any} */ (handle.instance);
  const filterInput =
    /** @type {HTMLInputElement} */ (el.querySelectorAll("tr.cv-grid-filters input")[2]);
  filterInput.value = "> 100";
  filterInput.dispatchEvent(new Event("input"));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(bodyRows(el).length, 2);
  assert.deepEqual(grid.getRows().map((/** @type {any} */ r) => r.debit), [1000, 250.5]);
  const search =
    /** @type {HTMLInputElement} */ (el.querySelector(".cv-grid-toolbar input[type=search]"));
  search.value = "beta";
  search.dispatchEvent(new Event("input"));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(bodyRows(el).length, 1);
  assert.equal(cellText(el, 0, 1), "Beta");
  const csv = /** @type {Blob} */ (await handle.export("csv"));
  const text = await csv.text();
  assert.equal(text.split("\r\n")[1], "01.02.2026;Beta;₺250,50;;-₺250,50;Hayır");
  // Blob.text() strips the BOM; check the raw bytes.
  assert.equal(new Uint8Array(await csv.arrayBuffer())[0], 0xef);
  const all = /** @type {Blob} */ (await handle.export("csv", { all: true }));
  assert.equal((await all.text()).split("\r\n").length, 5);
  handle.destroy();
});

test.browser("table groups with collapse, subtotals and grand total", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "table",
    data: ledger(),
    groupBy: [{ field: "account", label: "Cari" }],
    columns: [{ field: "date" }, { field: "account" }, { field: "debit" }, { field: "credit" }],
    columnMenu: false,
  });
  await handle.ready;
  const kinds = [...el.querySelectorAll("tbody tr")].map((tr) => tr.className);
  assert.deepEqual(kinds, [
    "cv-group",
    "cv-grid-row",
    "cv-grid-row",
    "cv-subtotal",
    "cv-group",
    "cv-grid-row",
    "cv-subtotal",
    "cv-group",
    "cv-grid-row",
    "cv-subtotal",
  ]);
  const group = /** @type {HTMLElement} */ (el.querySelector("tbody tr.cv-group td"));
  assert.ok(group.textContent?.includes("Cari: Acme"));
  assert.ok(group.textContent?.includes("(2)"));
  const sub = [...el.querySelectorAll("tbody tr.cv-subtotal")[0].querySelectorAll("td")].map((td) =>
    td.textContent
  );
  assert.equal(sub[0], "Ara toplam – Acme");
  assert.equal(sub[2], "₺1.000,00");
  assert.equal(sub[3], "₺400,00");
  group.click();
  // Acme collapsed: its 2 rows and subtotal disappear, the group header stays.
  assert.equal(el.querySelectorAll("tbody tr").length, 7);
  const grid = /** @type {any} */ (handle.instance);
  grid.collapseAllGroups();
  assert.equal(el.querySelectorAll("tbody tr").length, 3);
  grid.expandAllGroups();
  assert.equal(el.querySelectorAll("tbody tr").length, 10);
  assert.equal(el.querySelectorAll("tfoot td")[2].textContent, "₺1.325,50");
  handle.destroy();
});

test.browser("table selection: click, ctrl, shift, checkbox header and keyboard", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "table",
    data: ledger(),
    selection: "multiple",
    checkbox: true,
    columnMenu: false,
    toolbar: true,
  });
  await handle.ready;
  /** @type {any[]} */
  const events = [];
  handle.on("select", (e) => events.push(e.rows.length));
  const grid = /** @type {any} */ (handle.instance);
  const rows = bodyRows(el);
  /** @type {HTMLElement} */ (rows[0].querySelector("td.cv-cell")).click();
  assert.equal(grid.getSelected().length, 1);
  rows[2].querySelector("td.cv-cell")?.dispatchEvent(
    new MouseEvent("click", { bubbles: true, shiftKey: true }),
  );
  assert.equal(grid.getSelected().length, 3);
  rows[1].querySelector("td.cv-cell")?.dispatchEvent(
    new MouseEvent("click", { bubbles: true, ctrlKey: true }),
  );
  assert.equal(grid.getSelected().length, 2);
  assert.equal(bodyRows(el).filter((r) => r.classList.contains("cv-selected")).length, 2);
  assert.ok(el.querySelector(".cv-grid-count")?.textContent?.includes("2 seçili"));
  const head = /** @type {HTMLInputElement} */ (el.querySelector("thead input[type=checkbox]"));
  assert.equal(head.indeterminate, true);
  head.checked = true;
  head.dispatchEvent(new Event("change"));
  assert.equal(grid.getSelected().length, 4);
  grid.clearSelection();
  assert.equal(grid.getSelected().length, 0);
  const scroller = /** @type {HTMLElement} */ (el.querySelector(".cv-grid-scroll"));
  grid.setFocus(0, 0);
  scroller.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  scroller.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
  assert.equal(grid.getSelected()[0].account, "Acme");
  assert.ok(el.querySelector("td.cv-focus"), "focus painted");
  scroller.dispatchEvent(new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true }));
  assert.equal(grid.getSelected().length, 4);
  assert.deepEqual(events.slice(0, 3), [1, 3, 2]);
  handle.destroy();
});

test.browser("table inline editing, validation, paste and copy", async () => {
  const el = sandbox();
  const data = ledger();
  const handle = render(el, {
    type: "table",
    data,
    editable: true,
    paste: true,
    columns: [
      { field: "account", editable: false },
      { field: "debit", validate: "value >= 0" },
      { field: "credit" },
      { field: "paid" },
    ],
    columnMenu: false,
  });
  await handle.ready;
  /** @type {any[]} */
  const edits = [];
  handle.on("edit", (e) => edits.push(e));
  const grid = /** @type {any} */ (handle.instance);
  assert.equal(grid.startEdit(0, 0), false, "non-editable column");
  assert.equal(grid.startEdit(0, 1), true);
  const input = /** @type {HTMLInputElement} */ (el.querySelector("td.cv-editing input"));
  assert.equal(input.value, "1000");
  input.value = "-5";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  assert.ok(input.classList.contains("cv-invalid"), "validation keeps editor open");
  input.value = "1.500,25";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  assert.equal(data[0].debit, 1500.25);
  assert.equal(edits.length, 1);
  assert.equal(edits[0].oldValue, 1000);
  assert.equal(cellText(el, 0, 1), "₺1.500,25");
  assert.equal(el.querySelectorAll("tfoot td")[1].textContent, "₺1.825,75");
  const cb = /** @type {HTMLInputElement} */ (bodyRows(el)[0].querySelectorAll("td.cv-cell")[3]
    .querySelector("input"));
  cb.checked = true;
  cb.dispatchEvent(new Event("change"));
  assert.equal(data[0].paid, true);
  grid.setFocus(1, 1);
  const changes = grid.pasteText("10\t20\n30\t40");
  assert.equal(changes.length, 4);
  assert.deepEqual([data[1].debit, data[1].credit, data[2].debit, data[2].credit], [
    10,
    20,
    30,
    40,
  ]);
  grid.state.selected = new Set([data[1]]);
  const text = await grid.copySelection();
  assert.equal(text, "Acme\t₺10,00\t₺20,00\tEvet");
  handle.destroy();
});

test.browser("table master-detail mounts a child component per expanded row", async () => {
  const el = sandbox();
  const data = ledger().map((r, i) => ({ ...r, items: [{ sku: `S${i}`, qty: i + 1 }] }));
  const handle = render(el, {
    type: "table",
    data,
    columns: [{ field: "account" }, { field: "debit" }],
    detail: {
      type: "table",
      data: "{{ items }}",
      columns: [{ field: "sku" }, { field: "qty" }],
      columnMenu: false,
    },
    detailHeight: 120,
    columnMenu: false,
  });
  await handle.ready;
  const grid = /** @type {any} */ (handle.instance);
  const btn = /** @type {HTMLElement} */ (el.querySelector("button.cv-expander"));
  btn.click();
  await tick();
  await tick();
  const detail = el.querySelector("tr.cv-detail .cv-detail-host table.cv-grid");
  assert.ok(detail, "nested table rendered");
  assert.equal(detail?.querySelector("tbody td.cv-cell")?.textContent, "S0");
  assert.equal(grid.detailInstances.size, 1);
  /** @type {HTMLElement} */ (el.querySelector("button.cv-expander")).click();
  assert.equal(el.querySelector("tr.cv-detail"), null);
  assert.equal(grid.detailInstances.size, 0);
  handle.destroy();
});

test.browser("table virtualizes 10.000 rows, scrolls, hides and resizes columns", async () => {
  const el = sandbox();
  const data = Array.from(
    { length: 10000 },
    (_, i) => ({ id: i + 1, name: `Row ${i + 1}`, amount: i * 1.5 }),
  );
  const handle = render(el, {
    type: "table",
    data,
    height: 300,
    rowHeight: 30,
    columns: [{ field: "id", pinned: "left", width: 80 }, { field: "name" }, { field: "amount" }],
  });
  await handle.ready;
  const drawn = bodyRows(el).length;
  assert.ok(drawn < 40, `only ${drawn} rows in DOM`);
  const scroller = /** @type {HTMLElement} */ (el.querySelector(".cv-grid-scroll"));
  assert.ok(scroller.scrollHeight > 10000 * 30, "spacer keeps total height");
  scroller.scrollTop = 150000;
  const grid = /** @type {any} */ (handle.instance);
  grid.renderWindow();
  const first = Number(/** @type {HTMLElement} */ (bodyRows(el)[0]).dataset.index);
  assert.ok(first > 4800 && first < 5000, `window starts at ${first}`);
  assert.ok(cellText(el, 0, 1).startsWith("Row "));
  assert.ok(el.querySelector("thead th.cv-pin-left"), "pinned header");
  assert.equal(el.querySelectorAll("tfoot td")[2].textContent, "₺74.992.500,00");
  const menu = /** @type {HTMLElement} */ (el.querySelector(".cv-grid-menu > button"));
  menu.click();
  const boxes = [...el.querySelectorAll(".cv-grid-menu-panel input")];
  assert.equal(boxes.length, 3);
  /** @type {HTMLInputElement} */ (boxes[1]).click();
  assert.equal(el.querySelectorAll("thead th").length, 2);
  grid.setColumnWidth(grid.columns[2], 300);
  assert.equal(
    el.querySelector("colgroup")?.children[1].getAttribute("style")?.includes("300px"),
    true,
  );
  scroller.scrollTop = 0;
  grid.setState({ sort: [{ field: "amount", dir: "desc" }], hidden: [] });
  assert.equal(cellText(el, 0, 0), "10.000");
  handle.destroy();
});

test.browser("table UI strings follow the render locale", async () => {
  const spec = {
    type: "table",
    data: ledger().map((r, i) => ({ id: `R${i}`, invoiceId: `F${i}`, ...r })),
    searchable: true,
    showTotals: true,
    pagination: true,
    pageSize: 2,
  };
  const labels = async (/** @type {{ locale?: string }} */ options) => {
    const el = sandbox();
    const handle = render(el, structuredClone(spec), options);
    await handle.ready;
    const out = {
      headers: [...el.querySelectorAll(".cv-th-label")].slice(0, 2).map((h) => h.textContent),
      count: el.querySelector(".cv-grid-count")?.textContent,
      menu: el.querySelector(".cv-grid-menu button")?.textContent,
      search: el.querySelector("input[type=search]")?.getAttribute("aria-label"),
      total: el.querySelector("tfoot td")?.textContent,
      next: Boolean(el.querySelector('[aria-label="Next page"]')),
    };
    handle.destroy();
    return out;
  };
  assert.deepEqual(await labels({}), {
    headers: ["İd", "İnvoice ıd"],
    count: "4 kayıt",
    menu: "Kolonlar",
    search: "Ara",
    total: "Genel toplam",
    next: false,
  });
  assert.deepEqual(await labels({ locale: "en-US" }), {
    headers: ["Id", "Invoice id"],
    count: "4 records",
    menu: "Columns",
    search: "Search",
    total: "Grand total",
    next: true,
  });
});
