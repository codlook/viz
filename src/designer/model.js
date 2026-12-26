// Designer document model: pure, immutable operations over a Codlook VIZ spec tree. Nodes are
// addressed by paths (arrays of keys/indices from the document root), so the UI never holds
// references into the document and every edit yields a new document for undo/redo.

import { cloneJson, isPlainObject, isSafeKey } from "../core/safe.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { TR } from "./messages.js";

/** @import { Translate } from "./messages.js" */
/** @typedef {(string|number)[]} Path */
/** @typedef {Record<string, any>} Node */
/** @typedef {"component"|"widget"|"page"} NodeKind */

/** Keys under which container components keep their children. */
export const CONTAINER_KEYS = Object.freeze({
  report: "components",
  row: "components",
  column: "components",
  dashboard: "widgets",
});

/**
 * Classifies a node: dashboard pages have `widgets` and no type, widgets wrap a `component`,
 * everything else is a component spec.
 * @param {Node|null|undefined} node
 * @returns {NodeKind}
 */
export function nodeKind(node) {
  if (!isPlainObject(node)) return "component";
  if (typeof node.type !== "string" && Array.isArray(node.widgets)) return "page";
  if (typeof node.type !== "string" && isPlainObject(node.component)) return "widget";
  return "component";
}

/**
 * Key of the array holding a node's children, or null for leaves. A dashboard with `pages`
 * exposes the pages; each page exposes its widgets.
 * @param {Node|null|undefined} node
 * @returns {string|null}
 */
export function childrenKey(node) {
  if (!isPlainObject(node)) return null;
  const kind = nodeKind(node);
  if (kind === "page") return "widgets";
  if (kind === "widget") return null;
  if (node.type === "dashboard" && Array.isArray(node.pages)) return "pages";
  const key = /** @type {Record<string, string>} */ (CONTAINER_KEYS)[String(node.type)];
  return key ?? null;
}

/** @param {Node} node */
export function isContainer(node) {
  return childrenKey(node) !== null;
}

/**
 * @param {Node} doc
 * @param {Path} path
 * @returns {Node|undefined}
 */
export function getNode(doc, path) {
  /** @type {any} */
  let cur = doc;
  for (const key of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    if (typeof key === "string" && !isSafeKey(key)) return undefined;
    cur = cur[key];
  }
  return cur;
}

/** @param {Path} path */
export function parentPath(path) {
  return path.slice(0, -1);
}

/** @param {Path} path */
export function pathKey(path) {
  return JSON.stringify(path);
}

/** @param {string} key @returns {Path} */
export function pathFromKey(key) {
  const parsed = JSON.parse(key);
  if (!Array.isArray(parsed)) throw new TypeError("Invalid path key");
  return parsed;
}

/** @param {Path} a @param {Path} b */
export function samePath(a, b) {
  return a.length === b.length && a.every((k, i) => k === b[i]);
}

/** True when `ancestor` is a strict prefix of `path`. */
export function isAncestorPath(/** @type {Path} */ ancestor, /** @type {Path} */ path) {
  return ancestor.length < path.length && ancestor.every((k, i) => k === path[i]);
}

/**
 * Copies the document along `path` and replaces the addressed value with `fn(old)`.
 * Siblings are shared, so unchanged subtrees keep their identity (cheap re-render checks).
 * @param {Node} doc
 * @param {Path} path
 * @param {(old: any) => any} fn
 * @returns {Node}
 */
export function updateAt(doc, path, fn) {
  if (!path.length) return fn(doc);
  const [head, ...rest] = path;
  if (typeof head === "string" && !isSafeKey(head)) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Unsafe path segment "${head}"`);
  }
  const container = Array.isArray(doc) ? [...doc] : { .../** @type {any} */ (doc ?? {}) };
  /** @type {any} */ (container)[head] = updateAt(
    /** @type {any} */ (doc)?.[head] ?? (typeof rest[0] === "number" ? [] : {}),
    rest,
    fn,
  );
  return container;
}

/**
 * @param {Node} doc
 * @param {Path} path
 * @param {unknown} value
 */
export function setNode(doc, path, value) {
  return updateAt(doc, path, () => value);
}

/**
 * Shallow-merges `patch` into the node; `undefined` values delete keys so specs stay minimal.
 * @param {Node} doc
 * @param {Path} path
 * @param {Record<string, unknown>} patch
 */
export function patchNode(doc, path, patch) {
  return updateAt(doc, path, (old) => {
    const next = { ...(isPlainObject(old) ? old : {}) };
    for (const [key, value] of Object.entries(patch)) {
      if (!isSafeKey(key)) continue;
      if (value === undefined) delete next[key];
      else next[key] = value;
    }
    return next;
  });
}

/**
 * Inserts a child into a container; the child is adapted to the container (components are
 * wrapped as widgets inside dashboards, widgets unwrapped inside reports).
 * @param {Node} doc
 * @param {Path} parent
 * @param {number} index
 * @param {Node} child
 * @param {Translate} [t]
 * @returns {{ doc: Node, path: Path }}
 */
export function insertNode(doc, parent, index, child, t = TR) {
  const parentNode = getNode(doc, parent);
  const key = childrenKey(parentNode);
  if (!key) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "Target node cannot hold children", {
      path: `$.${parent.join(".")}`,
    });
  }
  const adapted = adaptChild(/** @type {Node} */ (parentNode), child, doc, t);
  const list = Array.isArray(parentNode?.[key]) ? parentNode[key] : [];
  const at = Math.max(0, Math.min(index, list.length));
  const next = updateAt(doc, [...parent, key], (old) => {
    const arr = Array.isArray(old) ? [...old] : [];
    arr.splice(at, 0, adapted);
    return arr;
  });
  return { doc: next, path: [...parent, key, at] };
}

/**
 * Wraps or unwraps a node so it fits its new parent: dashboards and pages hold widgets,
 * everything else holds component specs.
 * @param {Node} parentNode
 * @param {Node} child
 * @param {Node} doc Used for unique widget ids.
 * @param {Translate} [t]
 * @returns {Node}
 */
export function adaptChild(parentNode, child, doc, t = TR) {
  const key = childrenKey(parentNode);
  const kind = nodeKind(child);
  if (key === "widgets") {
    if (kind === "widget") return child;
    if (kind === "page") {
      throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "Pages cannot nest");
    }
    const size = defaultWidgetSize(child);
    return {
      id: uniqueId(doc, child.type === "chart" ? "grafik" : String(child.type)),
      ...size,
      component: child,
    };
  }
  if (key === "pages") {
    if (kind === "page") return child;
    const widget = kind === "widget" ? child : adaptChild({ widgets: [] }, child, doc, t);
    return { id: uniqueId(doc, "sayfa"), title: t("newPage"), widgets: [widget] };
  }
  if (kind === "widget") return child.component;
  if (kind === "page") {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "Pages only live in dashboards");
  }
  return child;
}

/**
 * Grid footprint for a component dropped on a dashboard.
 * @param {Node} component
 */
export function defaultWidgetSize(component) {
  switch (component.type) {
    case "stat":
      return { w: 3, h: 2 };
    case "text":
    case "html":
      return { w: 12, h: 1 };
    case "table":
    case "pivot":
      return { w: 12, h: 6 };
    case "map":
      return { w: 6, h: 5 };
    default:
      return { w: 6, h: 4 };
  }
}

/**
 * @param {Node} doc
 * @param {Path} path
 * @returns {Node}
 */
export function removeNode(doc, path) {
  const index = path[path.length - 1];
  if (typeof index !== "number") {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "Only array children can be removed");
  }
  return updateAt(doc, parentPath(path), (old) => {
    if (!Array.isArray(old)) return old;
    const arr = [...old];
    arr.splice(index, 1);
    return arr;
  });
}

/**
 * Moves a node to another container (or another position in the same one).
 * @param {Node} doc
 * @param {Path} from
 * @param {Path} toParent
 * @param {number} toIndex
 * @param {Translate} [t]
 * @returns {{ doc: Node, path: Path }}
 */
export function moveNode(doc, from, toParent, toIndex, t = TR) {
  const node = getNode(doc, from);
  if (!node) throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "Nothing to move");
  if (samePath(from, toParent) || isAncestorPath(from, toParent)) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "A node cannot be moved into itself");
  }
  const listPath = parentPath(from);
  const fromIndex = /** @type {number} */ (from[from.length - 1]);
  const without = removeNode(doc, from);
  // Removing the node shifts later siblings up by one; re-address a target inside them.
  let target = toParent;
  const at = toParent[listPath.length];
  if (
    toParent.length > listPath.length && listPath.every((k, i) => k === toParent[i]) &&
    typeof at === "number" && at > fromIndex
  ) {
    target = [...toParent];
    target[listPath.length] = at - 1;
  }
  const sameList = samePath(parentPath(listPath), toParent) &&
    childrenKey(getNode(doc, toParent)) === listPath[listPath.length - 1];
  const index = sameList && fromIndex < toIndex ? toIndex - 1 : toIndex;
  return insertNode(without, target, index, node, t);
}

/**
 * Inserts a deep copy right after the node (ids get a suffix so they stay unique).
 * @param {Node} doc
 * @param {Path} path
 */
export function duplicateNode(doc, path) {
  const node = getNode(doc, path);
  const index = path[path.length - 1];
  if (!node || typeof index !== "number") {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "Only array children can be duplicated");
  }
  const copy = cloneJson(node);
  if (typeof copy.id === "string") copy.id = uniqueId(doc, copy.id.replace(/-\d+$/, ""));
  const listPath = parentPath(path);
  const next = updateAt(doc, listPath, (old) => {
    const arr = [...old];
    arr.splice(index + 1, 0, copy);
    return arr;
  });
  return { doc: next, path: [...listPath, index + 1] };
}

/**
 * Depth-first traversal yielding every addressable node (components, widgets, pages). Widget
 * components are not yielded separately: a widget is edited together with its component.
 * @param {Node} doc
 * @param {Path} [path]
 * @param {number} [depth]
 * @returns {Generator<{ node: Node, path: Path, depth: number, kind: NodeKind }>}
 */
export function* walk(doc, path = [], depth = 0) {
  if (!isPlainObject(doc)) return;
  const kind = nodeKind(doc);
  yield { node: doc, path, depth, kind };
  const key = childrenKey(doc);
  if (!key || !Array.isArray(doc[key])) return;
  for (let i = 0; i < doc[key].length; i++) {
    yield* walk(doc[key][i], [...path, key, i], depth + 1);
  }
}

/** Every `id` used anywhere in the document (widgets, pages, components). */
export function collectIds(/** @type {Node} */ doc) {
  /** @type {Set<string>} */
  const ids = new Set();
  for (const { node } of walk(doc)) {
    if (typeof node.id === "string") ids.add(node.id);
    if (nodeKind(node) === "widget" && typeof node.component?.id === "string") {
      ids.add(node.component.id);
    }
  }
  return ids;
}

/**
 * @param {Node} doc
 * @param {string} prefix
 */
export function uniqueId(doc, prefix) {
  const ids = collectIds(doc);
  const base = prefix.replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "") || "node";
  if (!ids.has(base)) return base;
  let i = 2;
  while (ids.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

/**
 * Human label for the outline and canvas chrome.
 * @param {Node} node
 * @param {Translate} [t]
 */
export function nodeLabel(node, t = TR) {
  const kind = nodeKind(node);
  if (kind === "page") return String(node.title ?? node.id ?? t("typePage"));
  const comp = kind === "widget" ? node.component : node;
  const own = kind === "widget" ? node.title : undefined;
  const title = own ?? comp.title ?? comp.label ?? comp.sectionTitle;
  if (typeof title === "string" && title.trim()) return title.trim();
  if (comp.type === "text" && typeof comp.text === "string" && comp.text.trim()) {
    const t = comp.text.replace(/\s+/g, " ").trim();
    return t.length > 32 ? `${t.slice(0, 32)}…` : t;
  }
  if (comp.type === "chart") return t("chartNamed", { kind: comp.chart ?? "bar" });
  return typeLabel(String(comp.type), t);
}

/** Component type → message key. */
const TYPE_LABELS = /** @type {Record<string, string>} */ ({
  report: "typeReport",
  dashboard: "typeDashboard",
  row: "typeRow",
  column: "typeColumn",
  text: "propText",
  html: "propHtml",
  stat: "typeStat",
  chart: "typeChart",
  table: "typeTable",
  pivot: "typePivot",
  map: "typeMap",
});

/** @param {string} type @param {Translate} [t] */
export function typeLabel(type, t = TR) {
  return TYPE_LABELS[type] ? t(TYPE_LABELS[type]) : type;
}

/**
 * The component spec a node renders: the widget's component, or the node itself.
 * @param {Node} node
 */
export function componentOf(node) {
  return nodeKind(node) === "widget" ? node.component : node;
}

/**
 * Path of the component spec for a node path (widgets append "component").
 * @param {Node} doc
 * @param {Path} path
 * @returns {Path}
 */
export function componentPath(doc, path) {
  return nodeKind(getNode(doc, path)) === "widget" ? [...path, "component"] : path;
}

/**
 * Starting documents for the three design targets.
 * @param {"report"|"dashboard"|"component"} kind
 * @param {Translate} [t]
 * @returns {Node}
 */
export function newDocument(kind, t = TR) {
  if (kind === "dashboard") {
    return { type: "dashboard", title: t("newDashboard"), columns: 12, rowHeight: 64, widgets: [] };
  }
  if (kind === "component") return { type: "text", text: t("newComponent") };
  return {
    type: "report",
    title: t("newReport"),
    page: { size: "A4", orientation: "portrait" },
    components: [],
  };
}

/**
 * Counts nodes by type for status displays.
 * @param {Node} doc
 */
export function summarize(doc) {
  /** @type {Record<string, number>} */
  const counts = {};
  let total = 0;
  for (const { node, kind } of walk(doc)) {
    if (kind === "page") continue;
    const type = String(componentOf(node).type);
    counts[type] = (counts[type] ?? 0) + 1;
    total++;
  }
  return { total, counts };
}
