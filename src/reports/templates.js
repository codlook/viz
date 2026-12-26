// Ready-made report specs for common Turkish business reports. Each template is a pure function
// from parameters to a JSON spec; it uses only core features (pipeline, expressions, formats),
// so the output can be stored, edited in the designer and rendered later. Rows that need exact
// money arithmetic (running balances, aging) are expected to be prepared with the finance module.

/**
 * @typedef {Object} ReportBase
 * @property {string} [title]
 * @property {string} [subtitle]
 * @property {string} [logo]
 * @property {Record<string, string>} [company]
 * @property {{ from?: string, to?: string, label?: string }} [period]
 * @property {string} [currency]
 * @property {Record<string, unknown>} [page]
 * @property {string} [watermark]
 * @property {boolean} [showToolbar]
 * @property {unknown} [date] Report date (`false` hides it).
 * @property {Record<string, unknown>} [theme]
 */

/**
 * @param {ReportBase} p
 * @param {string} title
 * @param {Record<string, unknown>[]} components
 * @param {Record<string, unknown>[]} [data] Rows shared by every section that has no data of its own.
 */
function base(p, title, components, data) {
  /** @type {Record<string, unknown>} */
  const spec = {
    type: "report",
    title: p.title ?? title,
    subtitle: p.subtitle,
    logo: p.logo,
    company: p.company,
    period: p.period,
    currency: p.currency ?? "TRY",
    page: p.page ?? { size: "A4", orientation: "portrait" },
    watermark: p.watermark,
    showToolbar: p.showToolbar,
    theme: p.theme,
    data,
    components,
  };
  for (const k of Object.keys(spec)) if (spec[k] === undefined) delete spec[k];
  return /** @type {{ type: string, title: string, components: Record<string, unknown>[] } & Record<string, unknown>} */ (spec);
}

/**
 * Cari hesap ekstresi: dated movements with debit/credit and (precomputed) running balance.
 * @param {ReportBase & { account: string, rows: Record<string, unknown>[], opening?: unknown, balanceField?: string }} p
 */
export function ledgerStatement(p) {
  const balanceField = p.balanceField ?? "balance";
  return base(p, `Cari Hesap Ekstresi – ${p.account}`, [
    {
      type: "row",
      components: [
        { type: "stat", title: "Devir", value: p.opening ?? 0, format: "currency" },
        { type: "stat", title: "Toplam borç", field: "debit", fn: "sum", format: "currency" },
        { type: "stat", title: "Toplam alacak", field: "credit", fn: "sum", format: "currency" },
        {
          type: "stat",
          title: "Bakiye",
          expr: `last(rows, '${balanceField}')`,
          format: "currency",
          colorBySign: true,
        },
      ],
    },
    {
      type: "table",
      showTotals: true,
      columns: [
        { field: "date", header: "Tarih", type: "date" },
        { field: "doc", header: "Belge" },
        { field: "description", header: "Açıklama" },
        { field: "debit", header: "Borç", type: "debit" },
        { field: "credit", header: "Alacak", type: "credit" },
        { field: balanceField, header: "Bakiye", type: "balance", aggregate: "last" },
      ],
    },
  ], p.rows);
}

/**
 * Müşteri/tedarikçi bakiye raporu: one row per account with debit, credit and balance.
 * @param {ReportBase & { rows: Record<string, unknown>[], chart?: boolean }} p
 */
export function balanceReport(p) {
  const table = {
    type: "table",
    showTotals: true,
    sort: { field: "balance", dir: "desc" },
    columns: [
      { field: "account", header: "Cari" },
      { field: "debit", header: "Borç", type: "debit" },
      { field: "credit", header: "Alacak", type: "credit" },
      { field: "balance", header: "Bakiye", type: "balance" },
    ],
  };
  const chart = {
    type: "chart",
    chart: "bar",
    title: "Bakiye dağılımı",
    xField: "account",
    yField: "balance",
    sort: { field: "balance", dir: "desc" },
    height: 260,
  };
  return base(p, "Cari Bakiye Raporu", p.chart === false ? [table] : [chart, table], p.rows);
}

/**
 * Yaşlandırma raporu: open items bucketed by days overdue as of `asOf`.
 * @param {ReportBase & { rows: Record<string, unknown>[], asOf: string, bounds?: number[] }} p
 */
export function agingReport(p) {
  const bounds = p.bounds ?? [30, 60, 90, 120];
  let expr = `if(overdue <= 0, '0 Vadesi gelmemiş'`;
  let lo = 1;
  bounds.forEach((b, i) => {
    expr += `, if(overdue <= ${b}, '${i + 1} ${lo}-${b} gün'`;
    lo = b + 1;
  });
  expr += `, '${bounds.length + 1} ${lo}+ gün'` + ")".repeat(bounds.length + 1);
  return base({ ...p, subtitle: p.subtitle ?? `${p.asOf} itibarıyla` }, "Yaşlandırma Raporu", [
    {
      type: "row",
      components: [
        { type: "stat", title: "Toplam açık", field: "amount", fn: "sum", format: "currency" },
        {
          type: "stat",
          title: "Vadesi geçmiş",
          expr: "sum(filterBy(rows, 'overdueFlag', 1), 'amount')",
          format: "currency",
          colorBySign: false,
        },
        { type: "stat", title: "Açık belge", field: "amount", fn: "count", format: "integer" },
      ],
    },
    {
      type: "table",
      computed: [
        { field: "overdue", expr: `daysBetween(dueDate, '${p.asOf}')` },
        { field: "overdueFlag", expr: "if(overdue > 0, 1, 0)" },
        { field: "bucket", expr },
      ],
      groupBy: [{ field: "bucket" }],
      sort: [{ field: "dueDate", dir: "asc" }],
      subtotals: true,
      showTotals: true,
      columns: [
        { field: "account", header: "Cari" },
        { field: "doc", header: "Belge" },
        { field: "dueDate", header: "Vade", type: "date" },
        {
          field: "overdue",
          header: "Gecikme (gün)",
          type: "integer",
          styles: [{ when: "overdue > 0", color: "#b91c1c" }],
        },
        { field: "amount", header: "Tutar", type: "currency" },
      ],
    },
  ], p.rows);
}

/**
 * KDV raporu: documents grouped by VAT rate with net/VAT subtotals.
 * @param {ReportBase & { rows: Record<string, unknown>[] }} p
 */
export function vatReport(p) {
  return base(p, "KDV Raporu", [
    {
      type: "table",
      sectionTitle: "Oran bazında özet",
      groupBy: [{ field: "vatRate" }],
      groupsCollapsed: true,
      subtotals: true,
      showTotals: true,
      columns: [
        { field: "doc", header: "Belge" },
        { field: "net", header: "Matrah", type: "currency" },
        { field: "vat", header: "KDV", type: "currency" },
        { field: "total", header: "Toplam", type: "currency" },
      ],
    },
    {
      type: "table",
      sectionTitle: "Belge dökümü",
      pageBreak: "before",
      sort: [{ field: "date", dir: "asc" }],
      showTotals: true,
      columns: [
        { field: "date", header: "Tarih", type: "date" },
        { field: "doc", header: "Belge" },
        { field: "account", header: "Cari" },
        { field: "vatRate", header: "KDV %", type: "integer" },
        { field: "net", header: "Matrah", type: "currency" },
        { field: "vat", header: "KDV", type: "currency" },
        { field: "total", header: "Toplam", type: "currency" },
      ],
    },
  ], p.rows);
}

/**
 * Satış raporu: grouped sales with totals, KPI row and a chart by group.
 * @param {ReportBase & { rows: Record<string, unknown>[], groupBy?: string, amountField?: string, chart?: "bar"|"pie"|false }} p
 */
export function salesReport(p) {
  const g = p.groupBy ?? "customer";
  const amount = p.amountField ?? "amount";
  /** @type {Record<string, unknown>[]} */
  const comps = [
    {
      type: "row",
      components: [
        { type: "stat", title: "Toplam satış", field: amount, fn: "sum", format: "currency" },
        { type: "stat", title: "Belge sayısı", field: amount, fn: "count", format: "integer" },
        { type: "stat", title: "Ortalama belge", field: amount, fn: "avg", format: "currency" },
      ],
    },
  ];
  if (p.chart !== false) {
    comps.push({
      type: "chart",
      chart: p.chart ?? "bar",
      title: `${humanize(g)} bazında satış`,
      xField: g,
      yField: amount,
      aggregate: "sum",
      height: 260,
    });
  }
  comps.push({
    type: "table",
    groupBy: [{ field: g }],
    sort: [{ field: "date", dir: "asc" }],
    subtotals: true,
    showTotals: true,
    columns: [
      { field: "date", header: "Tarih", type: "date" },
      { field: "doc", header: "Belge" },
      { field: g, header: humanize(g) },
      { field: "product", header: "Ürün" },
      { field: "quantity", header: "Miktar", type: "number", aggregate: "sum" },
      { field: amount, header: "Tutar", type: "currency" },
    ],
  });
  return base(p, "Satış Raporu", comps, p.rows);
}

/**
 * Kâr-zarar raporu from income and expense rows ({ group, description, amount }).
 * @param {ReportBase & { income: Record<string, unknown>[], expenses: Record<string, unknown>[] }} p
 */
export function profitLossReport(p) {
  const all = [
    ...p.income.map((r) => ({ ...r, kind: "income" })),
    ...p.expenses.map((r) => ({ ...r, kind: "expense" })),
  ];
  const table = (/** @type {string} */ kind, /** @type {string} */ title) => ({
    type: "table",
    sectionTitle: title,
    filters: [{ field: "kind", op: "eq", value: kind }],
    groupBy: [{ field: "group" }],
    subtotals: true,
    showTotals: true,
    totalsLabel: `Toplam ${title.toLowerCase()}`,
    columns: [
      { field: "group", header: "Grup" },
      { field: "description", header: "Açıklama" },
      { field: "amount", header: "Tutar", type: "currency" },
    ],
  });
  return base(p, "Kâr-Zarar Raporu", [
    {
      type: "row",
      components: [
        {
          type: "stat",
          title: "Gelirler",
          expr: "sum(filterBy(rows, 'kind', 'income'), 'amount')",
          format: "currency",
        },
        {
          type: "stat",
          title: "Giderler",
          expr: "sum(filterBy(rows, 'kind', 'expense'), 'amount')",
          format: "currency",
        },
        {
          type: "stat",
          title: "Net kâr / zarar",
          expr:
            "sum(filterBy(rows, 'kind', 'income'), 'amount') - sum(filterBy(rows, 'kind', 'expense'), 'amount')",
          format: "currency",
          colorBySign: true,
        },
        {
          type: "stat",
          title: "Kâr marjı",
          expr:
            "(sum(filterBy(rows, 'kind', 'income'), 'amount') - sum(filterBy(rows, 'kind', 'expense'), 'amount')) / coalesce(sum(filterBy(rows, 'kind', 'income'), 'amount'), 1)",
          format: { type: "percent", precision: 1 },
          colorBySign: true,
        },
      ],
    },
    table("income", "Gelirler"),
    table("expense", "Giderler"),
  ], all);
}

/**
 * Kasa / banka raporu: inflows, outflows and (precomputed) running balance.
 * @param {ReportBase & { rows: Record<string, unknown>[], name: string, opening?: unknown, kind?: "cash"|"bank" }} p
 */
export function cashBookReport(p) {
  const title = p.kind === "bank" ? `Banka Raporu – ${p.name}` : `Kasa Raporu – ${p.name}`;
  return base(p, title, [
    {
      type: "row",
      components: [
        { type: "stat", title: "Devir", value: p.opening ?? 0, format: "currency" },
        { type: "stat", title: "Giriş", field: "inflow", fn: "sum", format: "currency" },
        { type: "stat", title: "Çıkış", field: "outflow", fn: "sum", format: "currency" },
        {
          type: "stat",
          title: "Kalan",
          expr: "last(rows, 'balance')",
          format: "currency",
          colorBySign: true,
        },
      ],
    },
    {
      type: "table",
      showTotals: true,
      columns: [
        { field: "date", header: "Tarih", type: "date" },
        { field: "doc", header: "Belge" },
        { field: "description", header: "Açıklama" },
        { field: "inflow", header: "Giriş", type: "debit" },
        { field: "outflow", header: "Çıkış", type: "credit" },
        { field: "balance", header: "Kalan", type: "balance", aggregate: "last" },
      ],
    },
  ], p.rows);
}

/**
 * Stok raporu: quantities and values grouped by warehouse.
 * @param {ReportBase & { rows: Record<string, unknown>[] }} p
 */
export function stockReport(p) {
  return base(p, "Stok Raporu", [
    {
      type: "table",
      computed: [{ field: "value", expr: "quantity * unitCost" }],
      groupBy: [{ field: "warehouse" }],
      subtotals: true,
      showTotals: true,
      columns: [
        { field: "sku", header: "Stok kodu" },
        { field: "product", header: "Ürün" },
        { field: "warehouse", header: "Depo" },
        { field: "quantity", header: "Miktar", type: "number", aggregate: "sum" },
        { field: "unitCost", header: "Birim maliyet", type: "currency", aggregate: false },
        { field: "value", header: "Stok değeri", type: "currency" },
      ],
    },
  ], p.rows);
}

/**
 * Tahsilat / ödeme raporu: movements grouped by account.
 * @param {ReportBase & { rows: Record<string, unknown>[], kind: "collection"|"payment" }} p
 */
export function movementReport(p) {
  const title = p.kind === "payment" ? "Ödeme Raporu" : "Tahsilat Raporu";
  return base(p, title, [
    {
      type: "row",
      components: [
        {
          type: "stat",
          title: `Toplam ${p.kind === "payment" ? "ödeme" : "tahsilat"}`,
          field: "amount",
          fn: "sum",
          format: "currency",
        },
        { type: "stat", title: "İşlem sayısı", field: "amount", fn: "count", format: "integer" },
      ],
    },
    {
      type: "table",
      groupBy: [{ field: "account" }],
      sort: [{ field: "date", dir: "asc" }],
      subtotals: true,
      showTotals: true,
      columns: [
        { field: "date", header: "Tarih", type: "date" },
        { field: "doc", header: "Belge" },
        { field: "account", header: "Cari" },
        { field: "method", header: "Yöntem" },
        { field: "amount", header: "Tutar", type: "currency" },
      ],
    },
  ], p.rows);
}

/**
 * Yönetici özeti: KPI row, charts row and optional tables.
 * @param {ReportBase & { stats: Record<string, unknown>[], charts?: Record<string, unknown>[], tables?: Record<string, unknown>[], data?: Record<string, unknown>[] }} p
 */
export function executiveSummary(p) {
  /** @type {Record<string, unknown>[]} */
  const comps = [{
    type: "row",
    components: p.stats.map((s) => ({ type: "stat", ...s })),
  }];
  if (p.charts?.length) {
    comps.push({
      type: "row",
      components: p.charts.map((c) => ({ type: "chart", ...c })),
    });
  }
  for (const t of p.tables ?? []) comps.push({ type: "table", ...t });
  return base(p, "Yönetici Özeti", comps, p.data);
}

/** @param {string} field */
function humanize(field) {
  const map = /** @type {Record<string, string>} */ ({
    customer: "Müşteri",
    product: "Ürün",
    region: "Bölge",
    seller: "Satıcı",
    account: "Cari",
    category: "Kategori",
    month: "Ay",
  });
  return map[field] ?? field.charAt(0).toUpperCase() + field.slice(1);
}

export const templates = Object.freeze({
  ledgerStatement,
  balanceReport,
  agingReport,
  vatReport,
  salesReport,
  profitLossReport,
  cashBookReport,
  stockReport,
  movementReport,
  executiveSummary,
  bandedListReport,
  invoiceReport,
});

// ---------------------------------------------------------------------------- banded templates

/**
 * Column plan for banded templates: `{ field, header, w, format?, align? }` laid out left to
 * right from x = 0.
 * @typedef {{ field: string, header: string, w: number, format?: unknown, align?: "left"|"center"|"right" }} BandColumn
 */

/** Formats rendered right-aligned (numbers); dates and text stay left. @param {unknown} f */
const isNumericFormat = (f) =>
  typeof f === "string"
    ? /^(number|integer|currency|percent|decimal|compact)/.test(f)
    : typeof f === "object" && f !== null &&
      /number|currency|percent/.test(String(/** @type {any} */ (f).type ?? ""));

/**
 * Builds pageHeader/detail/footer items from a column plan.
 * @param {BandColumn[]} columns
 * @param {{ totals?: string[], label?: string }} [opts] Fields summed in footers.
 */
export function bandColumns(columns, opts = {}) {
  let x = 0;
  const placed = columns.map((c) => {
    const item = { ...c, x };
    x += c.w;
    return item;
  });
  const header = placed.map((c) => ({
    kind: "label",
    x: c.x,
    y: 1,
    w: c.w,
    h: 6,
    text: c.header,
    style: { bold: true, align: c.align ?? (isNumericFormat(c.format) ? "right" : "left") },
  }));
  const detail = placed.map((c) => ({
    kind: "field",
    x: c.x,
    y: 0,
    w: c.w,
    h: 6,
    field: c.field,
    format: c.format,
    header: c.header,
    ...(c.align ? { style: { align: c.align } } : {}),
  }));
  const totals = opts.totals ?? [];
  /** @param {string} scopeRows */
  const footer = (scopeRows) => [
    {
      kind: "label",
      x: 0,
      y: 1,
      w: placed[0]?.w ?? 40,
      h: 6,
      text: opts.label ?? "Toplam",
      style: { bold: true },
    },
    ...placed.filter((c) => totals.includes(c.field)).map((c) => ({
      kind: "field",
      x: c.x,
      y: 1,
      w: c.w,
      h: 6,
      expr: `sum(${scopeRows}, '${c.field}')`,
      format: c.format ?? "number",
      style: { bold: true, align: c.align ?? "right" },
    })),
  ];
  return { width: x, header, detail, footer };
}

/**
 * Banded list report: title band, column headers on every page, optional group with subtotals,
 * detail per row, page numbers and a grand-total band.
 * @param {ReportBase & { rows?: Record<string, unknown>[], columns: BandColumn[], groupBy?: string, totals?: string[], parameters?: Record<string, unknown>[] }} p
 */
export function bandedListReport(p) {
  const cols = bandColumns(p.columns, { totals: p.totals });
  const title = p.title ?? "Liste";
  /** @type {Record<string, unknown>} */
  const bands = {
    reportHeader: {
      height: 22,
      items: [
        {
          kind: "label",
          x: 0,
          y: 0,
          w: cols.width,
          h: 9,
          text: "{{ title }}",
          style: { fontSize: 16, bold: true },
        },
        ...(p.subtitle
          ? [{
            kind: "label",
            x: 0,
            y: 9,
            w: cols.width,
            h: 6,
            text: p.subtitle,
            style: { color: "#64748b" },
          }]
          : []),
        ...(p.company?.name
          ? [{
            kind: "label",
            x: cols.width - 70,
            y: 0,
            w: 70,
            h: 6,
            text: p.company.name,
            style: { align: "right", bold: true },
          }]
          : []),
        {
          kind: "line",
          x: 0,
          y: 19,
          w: cols.width,
          h: 0,
          style: { lineWidth: 1, color: "#2563eb" },
        },
      ],
    },
    pageHeader: {
      height: 8,
      background: "#f1f5f9",
      items: [...cols.header, {
        kind: "line",
        x: 0,
        y: 7.6,
        w: cols.width,
        h: 0,
        style: { lineWidth: 0.4 },
      }],
    },
    detail: { height: 6, items: cols.detail },
    pageFooter: {
      height: 8,
      items: [
        { kind: "label", x: 0, y: 1, w: 80, h: 6, text: "{{ date }}", style: { color: "#64748b" } },
        {
          kind: "label",
          x: cols.width - 50,
          y: 1,
          w: 50,
          h: 6,
          text: "Sayfa {{ page }} / {{ pages }}",
          style: { align: "right", color: "#64748b" },
        },
      ],
    },
    reportFooter: {
      height: 10,
      items: [
        { kind: "line", x: 0, y: 0.5, w: cols.width, h: 0, style: { lineWidth: 0.8 } },
        ...cols.footer("rows").map((i) => ({ ...i, y: 2 })),
      ],
    },
    alternateBackground: "#f8fafc",
  };
  if (p.groupBy) {
    bands.groups = [{
      field: p.groupBy,
      repeatHeader: true,
      header: {
        height: 7,
        items: [{
          kind: "field",
          x: 0,
          y: 0.5,
          w: cols.width,
          h: 6,
          field: "group.keyText",
          style: { bold: true, background: "#e2e8f0", padding: 1 },
        }],
      },
      footer: {
        height: 7,
        items: bandColumns(p.columns, { totals: p.totals, label: "Ara toplam" }).footer(
          "group.rows",
        ).map((i) => ({ ...i, y: 0.5 })),
      },
    }];
  }
  const spec = base(p, title, [], p.rows);
  spec.bands = bands;
  if (p.parameters) spec.parameters = p.parameters;
  return spec;
}

/**
 * Invoice-style document: one page per invoice (group by invoice number), seller/buyer blocks in
 * the group header, line items in the detail band, totals with VAT in the group footer.
 * @param {ReportBase & { rows?: Record<string, unknown>[], invoiceField?: string, customerField?: string, dateField?: string, qtyField?: string, priceField?: string, vatRateField?: string, lineTotalField?: string, descriptionField?: string, logo?: string }} p
 */
export function invoiceReport(p) {
  const inv = p.invoiceField ?? "invoice";
  const cust = p.customerField ?? "customer";
  const date = p.dateField ?? "date";
  const desc = p.descriptionField ?? "description";
  const qty = p.qtyField ?? "qty";
  const price = p.priceField ?? "price";
  const vat = p.vatRateField ?? "vatRate";
  const total = p.lineTotalField ?? "total";
  const muted = { color: "#64748b" };
  const spec = base(p, p.title ?? "Fatura", [], p.rows);
  spec.page = p.page ?? { size: "A4", orientation: "portrait", margins: 15 };
  spec.date = p.date ?? true;
  spec.bands = {
    pageHeader: {
      height: 6,
      items: [{
        kind: "label",
        x: 130,
        y: 0,
        w: 50,
        h: 5,
        text: "Sayfa {{ page }} / {{ pages }}",
        style: { align: "right", fontSize: 8, ...muted },
      }],
    },
    groups: [{
      field: inv,
      pageBreak: "after",
      header: {
        height: 63,
        items: [
          ...(p.logo ? [{ kind: "image", x: 0, y: 0, w: 40, h: 16, src: p.logo }] : []),
          {
            kind: "label",
            x: 0,
            y: p.logo ? 18 : 0,
            w: 90,
            h: 6,
            text: p.company?.name ?? "",
            style: { bold: true, fontSize: 11 },
          },
          {
            kind: "label",
            x: 0,
            y: p.logo ? 24 : 6,
            w: 90,
            h: 12,
            text: [
              p.company?.address,
              p.company?.taxOffice && p.company?.taxId
                ? `${p.company.taxOffice} V.D. ${p.company.taxId}`
                : p.company?.taxId,
              p.company?.phone,
            ].filter(Boolean).join("\n"),
            style: { fontSize: 8, ...muted },
          },
          {
            kind: "label",
            x: 120,
            y: 0,
            w: 60,
            h: 10,
            text: "FATURA",
            style: { fontSize: 20, bold: true, align: "right", color: "#2563eb" },
          },
          {
            kind: "label",
            x: 120,
            y: 11,
            w: 30,
            h: 5,
            text: "Fatura No",
            style: { fontSize: 8, ...muted },
          },
          {
            kind: "field",
            x: 150,
            y: 11,
            w: 30,
            h: 5,
            field: "group.keyText",
            style: { align: "right", bold: true },
          },
          {
            kind: "label",
            x: 120,
            y: 16,
            w: 30,
            h: 5,
            text: "Tarih",
            style: { fontSize: 8, ...muted },
          },
          {
            kind: "field",
            x: 150,
            y: 16,
            w: 30,
            h: 5,
            field: `row.${date}`,
            format: "date",
            style: { align: "right" },
          },
          { kind: "box", x: 0, y: 40, w: 180, h: 0.1, style: { border: "0.6pt #0f172a" } },
          {
            kind: "label",
            x: 0,
            y: 42,
            w: 20,
            h: 5,
            text: "Sayın",
            style: { fontSize: 8, ...muted },
          },
          {
            kind: "field",
            x: 0,
            y: 47,
            w: 110,
            h: 6,
            field: `row.${cust}`,
            style: { bold: true, fontSize: 11 },
          },
          { kind: "box", x: 0, y: 55, w: 180, h: 7, style: { background: "#f1f5f9" } },
          { kind: "label", x: 1, y: 56, w: 79, h: 5, text: "Açıklama", style: { bold: true } },
          {
            kind: "label",
            x: 80,
            y: 56,
            w: 20,
            h: 5,
            text: "Miktar",
            style: { bold: true, align: "right" },
          },
          {
            kind: "label",
            x: 100,
            y: 56,
            w: 30,
            h: 5,
            text: "Birim fiyat",
            style: { bold: true, align: "right" },
          },
          {
            kind: "label",
            x: 130,
            y: 56,
            w: 20,
            h: 5,
            text: "KDV %",
            style: { bold: true, align: "right" },
          },
          {
            kind: "label",
            x: 150,
            y: 56,
            w: 30,
            h: 5,
            text: "Tutar",
            style: { bold: true, align: "right" },
          },
        ],
      },
      footer: {
        height: 36,
        items: [
          { kind: "line", x: 0, y: 1, w: 180, h: 0, style: { lineWidth: 0.6 } },
          {
            kind: "label",
            x: 110,
            y: 4,
            w: 40,
            h: 5,
            text: "Ara toplam",
            style: { align: "right", ...muted },
          },
          {
            kind: "field",
            x: 150,
            y: 4,
            w: 30,
            h: 5,
            expr: `sum(group.rows, '${total}')`,
            format: "currency",
          },
          {
            kind: "label",
            x: 110,
            y: 10,
            w: 40,
            h: 5,
            text: "KDV",
            style: { align: "right", ...muted },
          },
          {
            kind: "field",
            x: 150,
            y: 10,
            w: 30,
            h: 5,
            expr: `sum(pluck(group.rows, '${total}')) * 0 + sum(group.rows, '_vat')`,
            format: "currency",
            when: "false",
          },
          {
            kind: "field",
            x: 150,
            y: 10,
            w: 30,
            h: 5,
            expr: `sum(group.rows, '${total}') * (first(group.rows, '${vat}') / 100)`,
            format: "currency",
          },
          { kind: "box", x: 108, y: 17, w: 72, h: 8, style: { background: "#2563eb", radius: 1 } },
          {
            kind: "label",
            x: 110,
            y: 18.5,
            w: 40,
            h: 5,
            text: "Genel toplam",
            style: { align: "right", bold: true, color: "#ffffff" },
          },
          {
            kind: "field",
            x: 150,
            y: 18.5,
            w: 28,
            h: 5,
            expr: `sum(group.rows, '${total}') * (1 + first(group.rows, '${vat}') / 100)`,
            format: "currency",
            style: { bold: true, color: "#ffffff" },
          },
          {
            kind: "label",
            x: 0,
            y: 28,
            w: 120,
            h: 6,
            text: p.watermark ? "" : "Teşekkür ederiz.",
            style: { fontSize: 8, ...muted },
          },
        ],
      },
    }],
    detail: {
      height: 7,
      items: [
        { kind: "field", x: 1, y: 1, w: 79, h: 5, field: desc, header: "Açıklama" },
        { kind: "field", x: 80, y: 1, w: 20, h: 5, field: qty, format: "number", header: "Miktar" },
        {
          kind: "field",
          x: 100,
          y: 1,
          w: 30,
          h: 5,
          field: price,
          format: "currency",
          header: "Birim fiyat",
        },
        { kind: "field", x: 130, y: 1, w: 20, h: 5, field: vat, format: "number", header: "KDV %" },
        {
          kind: "field",
          x: 150,
          y: 1,
          w: 30,
          h: 5,
          field: total,
          format: "currency",
          header: "Tutar",
        },
        { kind: "line", x: 0, y: 6.8, w: 180, h: 0, style: { lineWidth: 0.2, color: "#e2e8f0" } },
      ],
    },
    pageFooter: {
      height: 6,
      items: [{
        kind: "label",
        x: 0,
        y: 0,
        w: 180,
        h: 5,
        text: "{{ date }}",
        style: { fontSize: 8, align: "center", ...muted },
      }],
    },
  };
  return spec;
}
