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
});
