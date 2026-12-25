// Standalone HTML export: a self-contained document (inline CSS, embedded chart images) that
// opens in any browser or mail client and prints with the same page rules as the on-screen
// report. Pure function of the report model.

import { pageGeometry, runningText } from "./model.js";

/** @typedef {import("./component.js").ReportModel} ReportModel */

/** @param {unknown} s */
export function escapeHtml(s) {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      /** @type {Record<string, string>} */ ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

/**
 * @param {ReportModel} model
 * @returns {string}
 */
export function buildHtml(model) {
  const g = pageGeometry(model.page);
  const h = model.header;
  const colors = model.colors;
  const css = `
  @page { size: ${g.size} ${g.orientation}; margin: ${g.margins.top}mm ${g.margins.right}mm ${g.margins.bottom}mm ${g.margins.left}mm; }
  body { margin: 0; padding: 24px; font-family: ${model.fontFamily}; font-size: ${model.fontSize}pt; color: ${colors.text}; background: #fff; }
  .lc-rp-head { display: flex; gap: 16px; align-items: flex-start; border-bottom: 2px solid ${colors.primary}; padding-bottom: 10px; margin-bottom: 16px; }
  .lc-rp-head img { max-height: 56px; max-width: 160px; }
  .lc-rp-head h1 { margin: 0; font-size: 1.7em; } .lc-rp-head h2 { margin: 2px 0 0; font-size: 1.05em; font-weight: 500; color: ${colors.muted}; }
  .lc-rp-company { margin-left: auto; text-align: right; font-size: .9em; color: ${colors.muted}; white-space: pre-line; }
  .lc-rp-meta { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; font-size: .9em; margin-bottom: 16px; }
  .lc-rp-meta dt { color: ${colors.muted}; } .lc-rp-meta dd { margin: 0; }
  section { margin-bottom: 18px; break-inside: avoid; }
  section.lc-rp-break-before { break-before: page; } section.lc-rp-break-after { break-after: page; }
  h3 { font-size: 1.1em; margin: 0 0 6px; } .lc-rp-sub { color: ${colors.muted}; margin: 0 0 6px; font-size: .9em; }
  table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  thead { display: table-header-group; } tr { break-inside: avoid; }
  th, td { padding: 4px 6px; border-bottom: 1px solid ${colors.border}; text-align: left; vertical-align: top; }
  th { background: ${colors.surface}; font-weight: 600; } .r { text-align: right; } .c { text-align: center; }
  tr.g td { background: ${colors.surface}; font-weight: 600; } tr.s td { font-weight: 600; border-top: 1px solid ${colors.border}; }
  tr.t td { font-weight: 700; border-top: 2px solid ${colors.text}; border-bottom: 2px double ${colors.text}; }
  .lc-positive { color: ${colors.positive}; } .lc-negative { color: ${colors.negative}; }
  .lc-rp-stats { display: flex; flex-wrap: wrap; gap: 12px; } .lc-rp-stat { border: 1px solid ${colors.border}; border-radius: 6px; padding: 8px 12px; min-width: 140px; }
  .lc-rp-stat b { display: block; font-size: 1.5em; } .lc-rp-stat span { color: ${colors.muted}; font-size: .9em; }
  .lc-rp-row { display: flex; gap: 16px; flex-wrap: wrap; } .lc-rp-row > * { flex: 1 1 240px; min-width: 0; }
  img.lc-rp-chart { max-width: 100%; height: auto; }
  .lc-rp-foot { margin-top: 24px; display: flex; justify-content: space-between; font-size: .85em; color: ${colors.muted}; border-top: 1px solid ${colors.border}; padding-top: 6px; }
  .lc-rp-wm { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 72pt; color: rgba(0,0,0,.06); transform: rotate(-30deg); pointer-events: none; z-index: 0; }
  @media print { body { padding: 0; } .lc-rp-wm { position: fixed; } }`;
  const company = [
    h.company.name,
    h.company.address,
    h.company.taxOffice && h.company.taxId
      ? `${h.company.taxOffice} V.D. ${h.company.taxId}`
      : h.company.taxId,
    h.company.phone,
    h.company.email,
  ].filter(Boolean).map(escapeHtml).join("\n");
  const parts = [];
  parts.push(`<header class="lc-rp-head">`);
  if (h.logo) parts.push(`<img src="${escapeHtml(h.logo)}" alt="">`);
  parts.push(
    `<div><h1>${escapeHtml(h.title)}</h1>${
      h.subtitle ? `<h2>${escapeHtml(h.subtitle)}</h2>` : ""
    }</div>`,
  );
  if (company) parts.push(`<div class="lc-rp-company">${company}</div>`);
  parts.push(`</header>`);
  if (h.meta.length) {
    parts.push(
      `<dl class="lc-rp-meta">${
        h.meta.map((m) => `<dt>${escapeHtml(m.label)}</dt><dd>${escapeHtml(m.value)}</dd>`).join("")
      }</dl>`,
    );
  }
  for (const s of model.sections) parts.push(renderSection(s));
  const vars = { page: 1, pages: 1, date: model.dateText, title: h.title };
  const foot = [model.footer.left, model.footer.center, model.footer.right].map((t) =>
    runningText(t, vars)
  );
  if (foot.some(Boolean)) {
    parts.push(
      `<footer class="lc-rp-foot">${
        foot.map((t) => `<span>${escapeHtml(t)}</span>`).join("")
      }</footer>`,
    );
  }
  if (model.watermark) parts.push(`<div class="lc-rp-wm">${escapeHtml(model.watermark)}</div>`);
  return `<!doctype html>\n<html lang="${
    escapeHtml(model.locale.slice(0, 2))
  }"><head><meta charset="utf-8"><title>${
    escapeHtml(h.title)
  }</title><style>${css}</style></head><body>${parts.join("\n")}</body></html>`;
}

/**
 * @param {import("../core/registry.js").ExportModel & { pageBreak?: string, sectionTitle?: string }} s
 * @returns {string}
 */
function renderSection(s) {
  const cls = s.pageBreak === "before"
    ? " lc-rp-break-before"
    : s.pageBreak === "after"
    ? " lc-rp-break-after"
    : "";
  const title = s.sectionTitle ? `<h3>${escapeHtml(s.sectionTitle)}</h3>` : "";
  return `<section class="lc-rp-section${cls}">${title}${renderModel(s)}</section>`;
}

/**
 * @param {import("../core/registry.js").ExportModel} m
 * @returns {string}
 */
export function renderModel(m) {
  switch (m.kind) {
    case "text": {
      const tag = /^(h[1-4]|p|span|div|small)$/.test(m.as ?? "") ? m.as : "p";
      return `<${tag} style="text-align:${m.align ?? "left"}">${escapeHtml(m.text)}</${tag}>`;
    }
    case "html":
      return m.html;
    case "stat":
      return `<div class="lc-rp-stats"><div class="lc-rp-stat">${
        m.title ? `<span>${escapeHtml(m.title)}</span>` : ""
      }<b>${escapeHtml(m.text)}</b>${m.label ? `<span>${escapeHtml(m.label)}</span>` : ""}${
        m.delta ? `<span>${escapeHtml(m.delta)}</span>` : ""
      }</div></div>`;
    case "image":
      return `${
        m.title ? `<h3>${escapeHtml(m.title)}</h3>` : ""
      }<img class="lc-rp-chart" src="${m.dataUrl}" width="${m.width}" height="${m.height}" alt="${
        escapeHtml(m.title ?? "")
      }">`;
    case "group":
      return `${m.title ? `<h3>${escapeHtml(m.title)}</h3>` : ""}<div class="${
        m.layout === "row" ? "lc-rp-row" : "lc-rp-col"
      }">${m.items.map((i) => `<div>${renderModel(i)}</div>`).join("")}</div>`;
    case "table":
      return renderTable(m);
    default:
      return "";
  }
}

/** @param {import("../core/registry.js").TableModel} t */
function renderTable(t) {
  const al = (
    /** @type {string|undefined} */ a,
  ) => (a === "right" ? ' class="r"' : a === "center" ? ' class="c"' : "");
  const head = `<thead><tr>${
    t.columns.map((c) => `<th${al(c.align)}>${escapeHtml(c.header)}</th>`).join("")
  }</tr></thead>`;
  const body = t.rows.map((r) => {
    const cls = r.kind === "group"
      ? "g"
      : r.kind === "subtotal"
      ? "s"
      : r.kind === "total"
      ? "t"
      : "";
    if (r.kind === "group") {
      return `<tr class="g"><td colspan="${t.columns.length}" style="padding-left:${
        6 + r.level * 14
      }px">${escapeHtml(r.label ?? "")}</td></tr>`;
    }
    const cells = r.cells.map((c, i) => {
      const classes = [
        c.align === "right" ? "r" : c.align === "center" ? "c" : "",
        ...(c.classes ?? []),
      ].filter(Boolean);
      const indent = i === 0 && r.level ? ` style="padding-left:${6 + r.level * 14}px"` : "";
      return `<td${classes.length ? ` class="${classes.join(" ")}"` : ""}${indent}>${
        escapeHtml(c.text)
      }</td>`;
    }).join("");
    return `<tr${cls ? ` class="${cls}"` : ""}>${cells}</tr>`;
  }).join("");
  return `${t.title ? `<h3>${escapeHtml(t.title)}</h3>` : ""}${
    t.subtitle ? `<p class="lc-rp-sub">${escapeHtml(t.subtitle)}</p>` : ""
  }<table>${head}<tbody>${body}</tbody></table>`;
}
