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
  .cv-rp-head { display: flex; gap: 16px; align-items: flex-start; border-bottom: 2px solid ${colors.primary}; padding-bottom: 10px; margin-bottom: 16px; }
  .cv-rp-head img { max-height: 56px; max-width: 160px; }
  .cv-rp-head h1 { margin: 0; font-size: 1.7em; } .cv-rp-head h2 { margin: 2px 0 0; font-size: 1.05em; font-weight: 500; color: ${colors.muted}; }
  .cv-rp-company { margin-left: auto; text-align: right; font-size: .9em; color: ${colors.muted}; white-space: pre-line; }
  .cv-rp-meta { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; font-size: .9em; margin-bottom: 16px; }
  .cv-rp-meta dt { color: ${colors.muted}; } .cv-rp-meta dd { margin: 0; }
  section { margin-bottom: 18px; break-inside: avoid; }
  section.cv-rp-break-before { break-before: page; } section.cv-rp-break-after { break-after: page; }
  h3 { font-size: 1.1em; margin: 0 0 6px; } .cv-rp-sub { color: ${colors.muted}; margin: 0 0 6px; font-size: .9em; }
  table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  thead { display: table-header-group; } tr { break-inside: avoid; }
  th, td { padding: 4px 6px; border-bottom: 1px solid ${colors.border}; text-align: left; vertical-align: top; }
  th { background: ${colors.surface}; font-weight: 600; } .r { text-align: right; } .c { text-align: center; }
  tr.g td { background: ${colors.surface}; font-weight: 600; } tr.s td { font-weight: 600; border-top: 1px solid ${colors.border}; }
  tr.t td { font-weight: 700; border-top: 2px solid ${colors.text}; border-bottom: 2px double ${colors.text}; }
  .cv-positive { color: ${colors.positive}; } .cv-negative { color: ${colors.negative}; }
  .cv-rp-stats { display: flex; flex-wrap: wrap; gap: 12px; } .cv-rp-stat { border: 1px solid ${colors.border}; border-radius: 6px; padding: 8px 12px; min-width: 140px; }
  .cv-rp-stat b { display: block; font-size: 1.5em; } .cv-rp-stat span { color: ${colors.muted}; font-size: .9em; }
  .cv-rp-row { display: flex; gap: 16px; flex-wrap: wrap; } .cv-rp-row > * { flex: 1 1 240px; min-width: 0; }
  img.cv-rp-chart { max-width: 100%; height: auto; }
  .cv-rp-foot { margin-top: 24px; display: flex; justify-content: space-between; font-size: .85em; color: ${colors.muted}; border-top: 1px solid ${colors.border}; padding-top: 6px; }
  .cv-rp-wm { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 72pt; color: rgba(0,0,0,.06); transform: rotate(-30deg); pointer-events: none; z-index: 0; }
  @media print { body { padding: 0; } .cv-rp-wm { position: fixed; } }`;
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
  const banded = Array.isArray(model.pages) && model.pages.length > 0;
  if (banded) {
    parts.push(
      renderPagesHtml(/** @type {import("./bands.js").ResolvedPage[]} */ (model.pages), model),
    );
    const flow = model.sections.filter((s, i) => !(i === 0 && s.kind === "table"));
    if (flow.length) {
      parts.push(
        `<div class="cv-rb-flow" style="padding:${g.margins.top}mm ${g.margins.right}mm ${g.margins.bottom}mm ${g.margins.left}mm">${
          flow.map((s) => renderSection(s)).join("")
        }</div>`,
      );
    }
    return `<!doctype html>\n<html lang="${
      escapeHtml(model.locale.slice(0, 2))
    }"><head><meta charset="utf-8"><title>${escapeHtml(h.title)}</title><style>${css}${
      pagesCss(g)
    }</style></head><body class="cv-rb-doc">${parts.join("\n")}</body></html>`;
  }
  parts.push(`<header class="cv-rp-head">`);
  if (h.logo) parts.push(`<img src="${escapeHtml(h.logo)}" alt="">`);
  parts.push(
    `<div><h1>${escapeHtml(h.title)}</h1>${
      h.subtitle ? `<h2>${escapeHtml(h.subtitle)}</h2>` : ""
    }</div>`,
  );
  if (company) parts.push(`<div class="cv-rp-company">${company}</div>`);
  parts.push(`</header>`);
  if (h.meta.length) {
    parts.push(
      `<dl class="cv-rp-meta">${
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
      `<footer class="cv-rp-foot">${
        foot.map((t) => `<span>${escapeHtml(t)}</span>`).join("")
      }</footer>`,
    );
  }
  if (model.watermark) parts.push(`<div class="cv-rp-wm">${escapeHtml(model.watermark)}</div>`);
  return `<!doctype html>\n<html lang="${
    escapeHtml(model.locale.slice(0, 2))
  }"><head><meta charset="utf-8"><title>${
    escapeHtml(h.title)
  }</title><style>${css}</style></head><body>${parts.join("\n")}</body></html>`;
}

/** @param {import("./model.js").PageGeometry} g */
function pagesCss(g) {
  return `
  @page { size: ${g.width}mm ${g.height}mm; margin: 0; }
  body.cv-rb-doc { padding: 0; background: #e2e8f0; }
  .cv-rb-page { position: relative; width: ${g.width}mm; height: ${g.height}mm; margin: 0 auto 10mm; background: #fff; overflow: hidden; box-sizing: border-box; box-shadow: 0 2px 12px rgba(15,23,42,.2); }
  .cv-rb-band, .cv-rb-item, .cv-rb-line, .cv-rb-box, .cv-rb-image { position: absolute; box-sizing: border-box; }
  .cv-rb-item { overflow: hidden; line-height: 1.2; display: flex; }
  .cv-rb-item > span { display: block; width: 100%; white-space: pre-wrap; overflow-wrap: anywhere; }
  .cv-rb-nowrap > span { white-space: nowrap; }
  .cv-rb-image img { width: 100%; height: 100%; display: block; }
  .cv-rb-wm { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 64pt; font-weight: 700; color: rgba(100,116,139,.09); transform: rotate(-30deg); pointer-events: none; }
  .cv-rb-flow { break-before: page; }
  @media print { body.cv-rb-doc { background: none; } .cv-rb-page { margin: 0; box-shadow: none; break-after: page; } }`;
}

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%]+\)|[a-z]{3,20})$/i;
/** @param {unknown} c */
const color = (c) => (typeof c === "string" && COLOR_RE.test(c.trim()) ? c.trim() : "");
/** @param {number} n */
const mm = (n) => `${Math.round(n * 1000) / 1000}mm`;

/**
 * Banded pages as absolutely positioned HTML (same geometry as the screen and the PDF).
 * @param {import("./bands.js").ResolvedPage[]} pages
 * @param {ReportModel} model
 */
export function renderPagesHtml(pages, model) {
  return pages.map((p) => {
    const parts = [];
    for (const b of p.bandBoxes) {
      const bg = color(b.background);
      if (!bg) continue;
      parts.push(
        `<div class="cv-rb-band" style="left:${mm(b.x)};top:${mm(b.y)};width:${mm(b.w)};height:${
          mm(b.h)
        };background:${bg}"></div>`,
      );
    }
    for (const it of p.items) parts.push(renderItemHtml(it));
    if (model.watermark) parts.push(`<div class="cv-rb-wm">${escapeHtml(model.watermark)}</div>`);
    return `<div class="cv-rb-page" data-page="${p.number}">${parts.join("")}</div>`;
  }).join("\n");
}

/** @param {import("./bands.js").ResolvedItem} it */
function renderItemHtml(it) {
  const s = it.style;
  const pos = `left:${mm(it.x)};top:${mm(it.y)};width:${mm(it.w)};height:${mm(it.h)};`;
  const border = borderCss(s.border);
  const bg = color(s.background);
  const opacity = typeof s.opacity === "number" ? `opacity:${s.opacity};` : "";
  switch (it.kind) {
    case "line": {
      const vertical = it.w === 0 || (it.h > 0 && it.h > it.w);
      const edge = vertical ? "border-left" : "border-top";
      return `<div class="cv-rb-line" style="${pos}${edge}:${s.lineWidth ?? 0.5}pt solid ${
        color(s.color) || "#0f172a"
      };${opacity}"></div>`;
    }
    case "box":
      return `<div class="cv-rb-box" style="${pos}${bg ? `background:${bg};` : ""}${
        border ? `border:${border};` : ""
      }${s.radius ? `border-radius:${mm(s.radius)};` : ""}${opacity}"></div>`;
    case "image":
      return `<div class="cv-rb-image" style="${pos}${border ? `border:${border};` : ""}">${
        it.src && /^(data:image\/(png|jpe?g|gif|webp);base64,|https?:\/\/|\.?\/)/i.test(it.src)
          ? `<img src="${escapeHtml(it.src)}" alt="" style="object-fit:${it.fit ?? "contain"}">`
          : ""
      }</div>`;
    case "text":
      return `<div class="cv-rb-item${
        s.wrap === false ? " cv-rb-nowrap" : ""
      }" style="${pos}font-size:${s.fontSize ?? 9}pt;${s.bold ? "font-weight:700;" : ""}${
        s.italic ? "font-style:italic;" : ""
      }${s.underline ? "text-decoration:underline;" : ""}${
        color(s.color) ? `color:${color(s.color)};` : ""
      }${bg ? `background:${bg};` : ""}${border ? `border:${border};` : ""}padding:${
        mm(s.padding ?? 0.5)
      };text-align:${s.align ?? "left"};align-items:${
        s.valign === "middle" ? "center" : s.valign === "bottom" ? "flex-end" : "flex-start"
      };${opacity}"><span>${escapeHtml(it.text ?? "")}</span></div>`;
    default:
      return "";
  }
}

/** @param {unknown} border */
function borderCss(border) {
  if (!border) return "";
  if (typeof border === "string") {
    const parts = border.trim().split(/\s+/);
    const c = parts.find((p) => color(p)) ?? "#0f172a";
    const w = parts.find((p) => /^[\d.]+(pt|px|mm)?$/.test(p)) ?? "0.3pt";
    return `${/^[\d.]+$/.test(w) ? `${w}pt` : w} solid ${c}`;
  }
  if (typeof border === "object") {
    const b = /** @type {{ width?: number, color?: string }} */ (border);
    return `${typeof b.width === "number" ? b.width : 0.3}pt solid ${color(b.color) || "#0f172a"}`;
  }
  return "";
}

/**
 * @param {import("../core/registry.js").ExportModel & { pageBreak?: string, sectionTitle?: string }} s
 * @returns {string}
 */
function renderSection(s) {
  const cls = s.pageBreak === "before"
    ? " cv-rp-break-before"
    : s.pageBreak === "after"
    ? " cv-rp-break-after"
    : "";
  const title = s.sectionTitle ? `<h3>${escapeHtml(s.sectionTitle)}</h3>` : "";
  return `<section class="cv-rp-section${cls}">${title}${renderModel(s)}</section>`;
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
      return `<div class="cv-rp-stats"><div class="cv-rp-stat">${
        m.title ? `<span>${escapeHtml(m.title)}</span>` : ""
      }<b>${escapeHtml(m.text)}</b>${m.label ? `<span>${escapeHtml(m.label)}</span>` : ""}${
        m.delta ? `<span>${escapeHtml(m.delta)}</span>` : ""
      }</div></div>`;
    case "image":
      return `${
        m.title ? `<h3>${escapeHtml(m.title)}</h3>` : ""
      }<img class="cv-rp-chart" src="${m.dataUrl}" width="${m.width}" height="${m.height}" alt="${
        escapeHtml(m.title ?? "")
      }">`;
    case "group":
      return `${m.title ? `<h3>${escapeHtml(m.title)}</h3>` : ""}<div class="${
        m.layout === "row" ? "cv-rp-row" : "cv-rp-col"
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
    t.subtitle ? `<p class="cv-rp-sub">${escapeHtml(t.subtitle)}</p>` : ""
  }<table>${head}<tbody>${body}</tbody></table>`;
}
