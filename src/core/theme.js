// Theme engine: a theme is a JSON object converted to `--lc-*` CSS custom properties applied on
// the component root. Base light/dark tokens live here; richer presets live in src/themes/.

import { ensureStyles } from "./dom.js";
import { isSafeKey } from "./safe.js";

/**
 * @typedef {Object} ThemeSpec
 * @property {string} [name]
 * @property {"light"|"dark"} [mode]
 * @property {Record<string, string>} [colors] e.g. { primary, background, surface, text, muted, border, positive, negative, warning }
 * @property {Record<string, string|number>} [typography] e.g. { fontFamily, fontSize, headingWeight }
 * @property {Record<string, string|number>} [spacing] e.g. { unit, cell, card }
 * @property {Record<string, string|number>} [radius] e.g. { sm, md, lg }
 * @property {Record<string, string>} [shadows] e.g. { sm, md }
 * @property {{ palette?: string[], background?: string, textColor?: string, axisColor?: string, splitLineColor?: string }} [chart]
 * @property {Record<string, string>} [table]
 * @property {Record<string, string>} [report]
 * @property {string} [extends] Name of a registered theme to inherit from.
 */

/** @type {Map<string, ThemeSpec>} */
const themes = new Map();

/** @type {ThemeSpec} */
export const lightTheme = {
  name: "light",
  mode: "light",
  colors: {
    primary: "#2563eb",
    background: "#ffffff",
    surface: "#f8fafc",
    text: "#0f172a",
    muted: "#64748b",
    border: "#e2e8f0",
    positive: "#15803d",
    negative: "#b91c1c",
    warning: "#b45309",
    accent: "#7c3aed",
  },
  typography: {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    monoFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: "14px",
    headingWeight: 600,
    lineHeight: 1.5,
  },
  spacing: { unit: "4px", cell: "8px 12px", card: "16px" },
  radius: { sm: "4px", md: "8px", lg: "12px" },
  shadows: { sm: "0 1px 2px rgba(15,23,42,.08)", md: "0 4px 12px rgba(15,23,42,.10)" },
  chart: {
    palette: [
      "#2563eb",
      "#16a34a",
      "#f59e0b",
      "#dc2626",
      "#7c3aed",
      "#0891b2",
      "#db2777",
      "#65a30d",
      "#ea580c",
      "#475569",
    ],
    background: "transparent",
    textColor: "#0f172a",
    axisColor: "#94a3b8",
    splitLineColor: "#e2e8f0",
  },
  table: { headerBackground: "#f1f5f9", stripe: "#f8fafc", hover: "#eff6ff", selected: "#dbeafe" },
  report: { pageBackground: "#ffffff", headerBorder: "#0f172a" },
};

/** @type {ThemeSpec} */
export const darkTheme = {
  name: "dark",
  mode: "dark",
  colors: {
    primary: "#60a5fa",
    background: "#0b1220",
    surface: "#111a2e",
    text: "#e5e7eb",
    muted: "#94a3b8",
    border: "#1f2a44",
    positive: "#4ade80",
    negative: "#f87171",
    warning: "#fbbf24",
    accent: "#a78bfa",
  },
  typography: lightTheme.typography,
  spacing: lightTheme.spacing,
  radius: lightTheme.radius,
  shadows: { sm: "0 1px 2px rgba(0,0,0,.4)", md: "0 4px 12px rgba(0,0,0,.5)" },
  chart: {
    palette: [
      "#60a5fa",
      "#4ade80",
      "#fbbf24",
      "#f87171",
      "#a78bfa",
      "#22d3ee",
      "#f472b6",
      "#a3e635",
      "#fb923c",
      "#94a3b8",
    ],
    background: "transparent",
    textColor: "#e5e7eb",
    axisColor: "#64748b",
    splitLineColor: "#1f2a44",
  },
  table: { headerBackground: "#111a2e", stripe: "#0e1628", hover: "#172554", selected: "#1e3a8a" },
  report: { pageBackground: "#0b1220", headerBorder: "#e5e7eb" },
};

registerTheme("light", lightTheme);
registerTheme("dark", darkTheme);

/**
 * @param {string} name
 * @param {ThemeSpec} theme
 */
export function registerTheme(name, theme) {
  themes.set(name, { ...theme, name });
}

/**
 * @param {string} name
 * @returns {ThemeSpec|undefined}
 */
export function getTheme(name) {
  return themes.get(name);
}

/** @returns {string[]} */
export function listThemes() {
  return [...themes.keys()];
}

/**
 * Resolves a theme name or inline object, merging over the light base so partial themes work.
 * @param {string|ThemeSpec|undefined|null} theme
 * @returns {ThemeSpec}
 */
export function resolveTheme(theme) {
  if (!theme) return lightTheme;
  const spec = typeof theme === "string" ? themes.get(theme) : theme;
  if (!spec) throw new TypeError(`Unknown theme "${String(theme)}"`);
  const base = spec.mode === "dark" ? darkTheme : lightTheme;
  const extended = typeof spec.extends === "string" ? themes.get(spec.extends) : undefined;
  return mergeTheme(mergeTheme(base, extended ?? {}), spec);
}

/**
 * @param {ThemeSpec} a
 * @param {ThemeSpec & { extends?: string }} b
 * @returns {ThemeSpec}
 */
function mergeTheme(a, b) {
  /** @type {Record<string, unknown>} */
  const out = { ...a };
  for (const key of Object.keys(b)) {
    if (!isSafeKey(key) || key === "extends") continue;
    const av = /** @type {Record<string, unknown>} */ (a)[key];
    const bv = /** @type {Record<string, unknown>} */ (b)[key];
    out[key] = av && bv && typeof av === "object" && typeof bv === "object" && !Array.isArray(bv)
      ? { ...av, ...bv }
      : bv;
  }
  return /** @type {ThemeSpec} */ (out);
}

/**
 * Converts a theme into CSS custom property declarations.
 * @param {ThemeSpec} theme
 * @returns {Record<string, string>}
 */
export function themeToCssVars(theme) {
  /** @type {Record<string, string>} */
  const vars = {};
  /** @param {string} prefix @param {Record<string, unknown>|undefined} obj */
  const add = (prefix, obj) => {
    if (!obj) return;
    for (const [k, v] of Object.entries(obj)) {
      if (Array.isArray(v)) {
        v.forEach((item, i) => (vars[`--lc-${prefix}-${kebab(k)}-${i}`] = String(item)));
      } else if (v !== undefined && v !== null) {
        vars[`--lc-${prefix}-${kebab(k)}`] = String(v);
      }
    }
  };
  add("color", theme.colors);
  add("font", theme.typography);
  add("space", theme.spacing);
  add("radius", theme.radius);
  add("shadow", theme.shadows);
  add("chart", /** @type {Record<string, unknown>} */ (theme.chart));
  add("table", theme.table);
  add("report", theme.report);
  return vars;
}

/** @param {string} s */
const kebab = (s) => s.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());

/**
 * Applies a theme to an element as inline CSS variables and a data attribute.
 * @param {HTMLElement} el
 * @param {string|ThemeSpec|undefined|null} theme
 * @returns {ThemeSpec}
 */
export function applyTheme(el, theme) {
  const resolved = resolveTheme(theme);
  ensureStyles("lc-base", BASE_CSS);
  for (const [k, v] of Object.entries(themeToCssVars(resolved))) el.style.setProperty(k, v);
  el.dataset.lcTheme = resolved.name ?? "custom";
  el.dataset.lcMode = resolved.mode ?? "light";
  el.classList.add("lc-root");
  return resolved;
}

export const BASE_CSS = `
.lc-root{font-family:var(--lc-font-font-family);font-size:var(--lc-font-font-size);line-height:var(--lc-font-line-height);color:var(--lc-color-text);background:var(--lc-color-background);box-sizing:border-box}
.lc-root *,.lc-root *::before,.lc-root *::after{box-sizing:inherit}
.lc-component{position:relative;min-width:0}
.lc-title{font-weight:var(--lc-font-heading-weight);font-size:1.05em;margin:0 0 8px}
.lc-subtitle{color:var(--lc-color-muted);font-size:.9em;margin:-4px 0 8px}
.lc-negative{color:var(--lc-color-negative)}
.lc-positive{color:var(--lc-color-positive)}
.lc-zero{color:var(--lc-color-muted)}
.lc-error{border:1px solid var(--lc-color-negative);background:color-mix(in srgb,var(--lc-color-negative) 8%,transparent);color:var(--lc-color-negative);padding:8px 12px;border-radius:var(--lc-radius-md);font-family:var(--lc-font-mono-family);font-size:.85em;white-space:pre-wrap;word-break:break-word}
.lc-error-title{font-weight:600;margin-bottom:4px}
.lc-loading{color:var(--lc-color-muted);padding:12px;text-align:center}
.lc-empty{color:var(--lc-color-muted);padding:16px;text-align:center;border:1px dashed var(--lc-color-border);border-radius:var(--lc-radius-md)}
.lc-card{background:var(--lc-color-surface);border:1px solid var(--lc-color-border);border-radius:var(--lc-radius-md);padding:var(--lc-space-card)}
.lc-row{display:flex;flex-wrap:wrap;gap:var(--lc-row-gap,16px)}
.lc-row>.lc-col{flex:1 1 0;min-width:var(--lc-col-min,240px)}
.lc-column{display:flex;flex-direction:column;gap:var(--lc-row-gap,16px)}
@media print{.lc-root{background:#fff;color:#000}}
`;
