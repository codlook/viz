// "designer": a visual editor for Codlook VIZ specs. Three panes (library/outline/data,
// design canvas, properties) around an immutable document with undo/redo. The canvas renders
// every leaf through the public `render()` so the designer depends on components only via
// the registry; dashboards reuse the dashboard component's own edit mode.

import { Component } from "../core/component.js";
import { clear, download, el, ensureStyles } from "../core/dom.js";
import { translator, uiLang } from "../core/i18n.js";
import { cloneJson, isPlainObject } from "../core/safe.js";
import { CodlookVizError, ErrorCodes, toCodlookVizError } from "../core/errors.js";
import { peekComponent, resolveComponent } from "../core/registry.js";
import { BASE_SCHEMA, prepareSpec, render } from "../core/render.js";
import { listThemes } from "../core/theme.js";
import { validate } from "../core/schema.js";
import { History } from "./history.js";
import {
  childrenKey,
  componentOf,
  componentPath,
  duplicateNode,
  getNode,
  insertNode,
  isAncestorPath,
  moveNode,
  newDocument,
  nodeKind,
  nodeLabel,
  parentPath,
  patchNode,
  pathKey,
  removeNode,
  samePath,
  setNode,
  summarize,
  typeLabel,
  uniqueId,
  updateAt,
  walk,
} from "./model.js";
import { inferFields, rowsFromText } from "./data.js";
import { MESSAGES } from "./messages.js";
import { BandEditor, bandFormFor, defaultBands, isBandPath } from "./bands.js";
import { pageGeometry } from "../core/page.js";
import { CATEGORIES, libraryEntry, libraryFor, templateById, TEMPLATES } from "./library.js";
import {
  coerceInput,
  displayValue,
  FILTER_OPS,
  formForNode,
  fromFilterRows,
  fromSortRows,
  readField,
  toFilterRows,
  toSortRows,
} from "./forms.js";

/** @typedef {import("./model.js").Path} Path */
/** @typedef {import("./model.js").Node} Node */
/** @typedef {import("./forms.js").FieldDescriptor} FieldDescriptor */
/** @typedef {import("./data.js").FieldInfo} FieldInfo */
/** @typedef {import("../core/render.js").Handle} Handle */

const CSS = `
.cv-designer{display:flex;flex-direction:column;background:var(--cv-color-background);color:var(--cv-color-text);font-family:var(--cv-font-family);font-size:13px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-md);overflow:hidden;outline:none}
.cv-designer>.cv-body{display:flex;flex-direction:column;flex:1;min-height:0}
.lcd-toolbar{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--cv-color-border);background:var(--cv-color-surface);flex-wrap:wrap}
.lcd-toolbar .lcd-sep{width:1px;height:20px;background:var(--cv-color-border);margin:0 4px}
.lcd-toolbar .lcd-grow{flex:1}
.lcd-btn{font:inherit;font-size:12px;padding:4px 9px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-background);color:inherit;cursor:pointer;line-height:1.3;white-space:nowrap}
.lcd-btn:hover{border-color:var(--cv-color-primary)}
.lcd-btn:disabled{opacity:.45;cursor:default}
.lcd-btn.lcd-on{background:var(--cv-color-primary);border-color:var(--cv-color-primary);color:#fff}
.lcd-btn.lcd-icon{padding:4px 7px}
.lcd-seg{display:inline-flex;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);overflow:hidden}
.lcd-seg .lcd-btn{border:0;border-radius:0}
.lcd-seg .lcd-btn+.lcd-btn{border-left:1px solid var(--cv-color-border)}
.lcd-menu{position:relative}
.lcd-menu-list{position:absolute;top:100%;left:0;z-index:30;min-width:220px;margin-top:4px;background:var(--cv-color-background);border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-md);box-shadow:var(--cv-shadow-md);padding:4px;display:none}
.lcd-menu.lcd-open .lcd-menu-list{display:block}
.lcd-menu-list button{display:block;width:100%;text-align:left;font:inherit;font-size:12px;padding:6px 8px;border:0;background:none;color:inherit;cursor:pointer;border-radius:var(--cv-radius-sm)}
.lcd-menu-list button:hover{background:var(--cv-color-surface)}
.lcd-menu-list small{display:block;color:var(--cv-color-muted);font-size:11px}
.lcd-main{display:grid;grid-template-columns:250px minmax(0,1fr) 320px;flex:1;min-height:0}
.lcd-main.lcd-no-left{grid-template-columns:minmax(0,1fr) 320px}
.lcd-main.lcd-no-right{grid-template-columns:250px minmax(0,1fr)}
.lcd-main.lcd-no-left.lcd-no-right{grid-template-columns:minmax(0,1fr)}
.lcd-side{display:flex;flex-direction:column;min-height:0;background:var(--cv-color-surface);border-right:1px solid var(--cv-color-border)}
.lcd-side.lcd-right{border-right:0;border-left:1px solid var(--cv-color-border)}
.lcd-tabs{display:flex;border-bottom:1px solid var(--cv-color-border)}
.lcd-tabs button{flex:1;font:inherit;font-size:12px;padding:7px 4px;border:0;background:none;color:var(--cv-color-muted);cursor:pointer;border-bottom:2px solid transparent}
.lcd-tabs button.lcd-on{color:var(--cv-color-primary);border-bottom-color:var(--cv-color-primary)}
.lcd-pane{flex:1;overflow:auto;padding:8px;min-height:0}
.lcd-cat{margin:4px 0 8px}
.lcd-cat h4{margin:4px 2px 6px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--cv-color-muted);font-weight:600}
.lcd-items{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.lcd-item{display:flex;align-items:center;gap:8px;padding:7px 8px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-background);cursor:grab;user-select:none;touch-action:none;font-size:12px}
.lcd-item:hover{border-color:var(--cv-color-primary)}
.lcd-item .lcd-ico{width:22px;height:22px;display:grid;place-items:center;border-radius:4px;background:var(--cv-color-surface);font-size:13px;color:var(--cv-color-primary);flex:none}
.lcd-tree{list-style:none;margin:0;padding:0}
.lcd-tree li{padding:4px 6px;border-radius:var(--cv-radius-sm);cursor:pointer;display:flex;gap:6px;align-items:center;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lcd-tree li:hover{background:var(--cv-color-background)}
.lcd-tree li.lcd-on{background:var(--cv-color-primary);color:#fff}
.lcd-tree li .lcd-type{color:var(--cv-color-muted);font-size:11px;margin-left:auto}
.lcd-tree li.lcd-on .lcd-type{color:rgba(255,255,255,.8)}
.lcd-canvas{position:relative;overflow:auto;padding:16px;background:repeating-linear-gradient(45deg,transparent 0 12px,rgba(100,116,139,.04) 12px 24px),var(--cv-color-surface);min-height:0}
.lcd-canvas.lcd-mode-json,.lcd-canvas.lcd-mode-preview{padding:0;background:var(--cv-color-background)}
.lcd-paper{max-width:900px;margin:0 auto;background:var(--cv-color-background);border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-md);box-shadow:var(--cv-shadow-sm);padding:16px;min-height:200px}
.lcd-paper.lcd-root-selected{outline:2px solid var(--cv-color-primary)}
.lcd-paper-head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:0 4px 10px;border-bottom:2px solid var(--cv-color-text);margin-bottom:10px;cursor:pointer}
.lcd-paper-head h2{margin:0;font-size:18px}
.lcd-paper-head small{color:var(--cv-color-muted)}
.lcd-paper.lcd-has-bands{max-width:none;padding:0;overflow:hidden}
.lcd-flow-title{margin:14px 16px 4px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--cv-color-muted);font-weight:600}
.lcd-paper.lcd-has-bands>.lcd-children{padding:0 16px 16px}
.lcd-bands{outline:none;overflow:auto;background:var(--cv-color-surface);border-radius:var(--cv-radius-md) var(--cv-radius-md) 0 0}
.lcd-bands:focus-visible{box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--cv-color-primary) 40%,transparent)}
.lcd-bands-bar{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid var(--cv-color-border);background:var(--cv-color-background);position:sticky;left:0}
.lcd-bands-bar .lcd-grow{flex:1}
.lcd-bands-title,.lcd-bands-zoom{font-size:11px;color:var(--cv-color-muted);padding:0 4px;min-width:38px;text-align:center}
.lcd-bands-snap{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--cv-color-muted)}
.lcd-bands-paper{padding:0 0 12px}
.lcd-ruler{position:relative;height:16px;border-bottom:1px solid var(--cv-color-border);font-size:9px;color:var(--cv-color-muted);background:var(--cv-color-background)}
.lcd-ruler .lcd-tick{position:absolute;top:0;padding-left:2px;border-left:1px solid var(--cv-color-border);height:100%;line-height:16px}
.lcd-ruler .lcd-margin{position:absolute;top:0;height:100%;background:repeating-linear-gradient(135deg,transparent 0 3px,color-mix(in srgb,var(--cv-color-muted) 25%,transparent) 3px 4px)}
.lcd-band{display:flex;align-items:stretch;position:relative;border-bottom:1px solid var(--cv-color-border)}
.lcd-band-label{display:flex;flex-direction:column;justify-content:center;gap:2px;padding:4px 6px;font-size:11px;color:var(--cv-color-muted);background:var(--cv-color-background);border-right:1px solid var(--cv-color-border);cursor:pointer;position:relative;flex:none}
.lcd-band-label strong{font-weight:600;color:var(--cv-color-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lcd-band-label small{font-size:10px}
.lcd-band-del{position:absolute;right:3px;top:3px;border:0;background:none;color:var(--cv-color-muted);cursor:pointer;font-size:10px;padding:1px 3px;border-radius:3px;opacity:0}
.lcd-band-label:hover .lcd-band-del{opacity:1}
.lcd-band-del:hover{background:var(--cv-color-surface);color:var(--cv-color-negative,#b91c1c)}
.lcd-band-missing .lcd-band-label{justify-content:center;padding:2px 6px}
.lcd-band-add{border:1px dashed var(--cv-color-border);background:none;color:var(--cv-color-muted);font:inherit;font-size:10px;padding:2px 6px;border-radius:4px;cursor:pointer;text-align:left}
.lcd-band-add:hover{border-color:var(--cv-color-primary);color:var(--cv-color-primary)}
.lcd-band.lcd-selected>.lcd-band-label{background:color-mix(in srgb,var(--cv-color-primary) 12%,var(--cv-color-background));border-right-color:var(--cv-color-primary)}
.lcd-band-area{position:relative;box-sizing:border-box;background-color:#fff;background-image:linear-gradient(to right,rgba(148,163,184,.18) 1px,transparent 1px),linear-gradient(to bottom,rgba(148,163,184,.18) 1px,transparent 1px);flex:none;color:#0f172a}
.lcd-band-inner{position:relative;box-sizing:border-box}
.lcd-band-rs{position:absolute;left:0;right:0;bottom:-3px;height:6px;cursor:ns-resize;z-index:2}
.lcd-band-rs:hover{background:color-mix(in srgb,var(--cv-color-primary) 40%,transparent)}
.lcd-bi{position:absolute;box-sizing:border-box;display:flex;overflow:hidden;line-height:1.15;border:1px dashed rgba(100,116,139,.45);cursor:move;user-select:none;padding:1px 2px;font-family:system-ui,sans-serif}
.lcd-bi>span{display:block;width:100%;white-space:pre-wrap;overflow-wrap:anywhere}
.lcd-bi-field>span{color:#1d4ed8}
.lcd-bi-component{background:repeating-linear-gradient(45deg,rgba(29,78,216,.06) 0 6px,transparent 6px 12px);color:#1d4ed8;font-size:11px!important}
.lcd-bi-image{background:rgba(148,163,184,.12);justify-content:center;align-items:center!important}
.lcd-bi-line{border:0;cursor:move}
.lcd-bi-box{border-style:solid;border-color:rgba(100,116,139,.6)}
.lcd-bi:hover{border-color:var(--cv-color-primary)}
.lcd-bi.lcd-selected{border:1px solid var(--cv-color-primary);box-shadow:0 0 0 1px var(--cv-color-primary);z-index:3}
.lcd-bi-overflow{box-shadow:inset 0 0 0 1px var(--cv-color-negative,#b91c1c)}
.lcd-bi-rs{position:absolute;right:-3px;bottom:-3px;width:8px;height:8px;background:var(--cv-color-primary);border-radius:2px;cursor:nwse-resize;opacity:0}
.lcd-bi.lcd-selected .lcd-bi-rs,.lcd-bi:hover .lcd-bi-rs{opacity:1}
.cv-designer.lcd-dragging .lcd-band-area{outline:1px dashed color-mix(in srgb,var(--cv-color-primary) 50%,transparent);outline-offset:-1px}
.cv-designer.lcd-dragging .lcd-band-area.lcd-drop-active{background-color:color-mix(in srgb,var(--cv-color-primary) 10%,#fff)}
.lcd-children{display:flex;flex-direction:column;min-height:28px}
.lcd-children.lcd-dir-row{flex-direction:row;flex-wrap:wrap;align-items:stretch}
.lcd-children.lcd-dir-row>.lcd-block{flex:1 1 220px;min-width:0}
.lcd-block{position:relative;border:1px dashed transparent;border-radius:var(--cv-radius-sm);margin:2px 0;background:var(--cv-color-background)}
.lcd-block:hover{border-color:var(--cv-color-border)}
.lcd-block.lcd-selected{border:1px solid var(--cv-color-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--cv-color-primary) 25%,transparent)}
.lcd-block.lcd-has-error{border-color:var(--cv-color-negative)}
.lcd-block-head{display:flex;align-items:center;gap:6px;padding:2px 6px;font-size:11px;color:var(--cv-color-muted);background:var(--cv-color-surface);border-bottom:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm) var(--cv-radius-sm) 0 0;user-select:none}
.lcd-block.lcd-selected>.lcd-block-head{background:var(--cv-color-primary);color:#fff}
.lcd-grip{cursor:grab;touch-action:none;font-size:13px;padding:0 2px}
.lcd-block-label{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lcd-block-type{opacity:.7}
.lcd-block-actions{margin-left:auto;display:flex;gap:2px}
.lcd-block-actions button{font:inherit;font-size:11px;border:0;background:none;color:inherit;cursor:pointer;padding:0 4px;border-radius:3px;opacity:.75}
.lcd-block-actions button:hover{opacity:1;background:rgba(0,0,0,.08)}
.lcd-block-body{position:relative;padding:6px}
.lcd-block.lcd-container>.lcd-block-body{padding:6px 8px 8px}
.lcd-cover{position:absolute;inset:0;cursor:pointer;z-index:2}
.lcd-leaf{min-height:32px}
.lcd-leaf .cv-root{padding:0}
.lcd-drop{height:8px;margin:0;border-radius:4px;transition:height .1s,background .1s;flex:none}
.lcd-children.lcd-dir-row>.lcd-drop{height:auto;width:8px;align-self:stretch}
.cv-designer.lcd-dragging .lcd-drop{height:18px;background:color-mix(in srgb,var(--cv-color-primary) 12%,transparent);border:1px dashed color-mix(in srgb,var(--cv-color-primary) 40%,transparent)}
.cv-designer.lcd-dragging .lcd-children.lcd-dir-row>.lcd-drop{height:auto;width:18px}
.cv-designer.lcd-dragging .lcd-drop.lcd-drop-active,.cv-designer.lcd-dragging .lcd-canvas.lcd-drop-active .lcd-dash-target{background:color-mix(in srgb,var(--cv-color-primary) 35%,transparent);border-style:solid}
.lcd-empty{padding:28px 12px;text-align:center;color:var(--cv-color-muted);border:1px dashed var(--cv-color-border);border-radius:var(--cv-radius-md);font-size:12px}
.lcd-ghost{position:fixed;z-index:1000;pointer-events:none;padding:6px 10px;border-radius:var(--cv-radius-sm);background:var(--cv-color-primary);color:#fff;font-size:12px;box-shadow:var(--cv-shadow-md);opacity:.9;transform:translate(-50%,-50%)}
.lcd-dash-target{border:2px dashed transparent;border-radius:var(--cv-radius-md);min-height:200px}
.lcd-dash-target .cv-dash-filterbar{pointer-events:none;opacity:.7}
.lcd-props h3{margin:0;font-size:13px;display:flex;align-items:center;gap:6px}
.lcd-props .lcd-crumbs{font-size:11px;color:var(--cv-color-muted);margin:2px 0 8px;display:flex;flex-wrap:wrap;gap:2px}
.lcd-props .lcd-crumbs button{font:inherit;font-size:11px;border:0;background:none;color:var(--cv-color-primary);cursor:pointer;padding:0}
.lcd-props details{border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);margin-bottom:8px;background:var(--cv-color-background)}
.lcd-props summary{padding:6px 8px;font-weight:600;font-size:12px;cursor:pointer;list-style:none;display:flex;align-items:center}
.lcd-props summary::before{content:"▸";margin-right:6px;font-size:10px;color:var(--cv-color-muted)}
.lcd-props details[open]>summary::before{content:"▾"}
.lcd-props .lcd-fields{padding:4px 8px 8px;display:grid;gap:6px}
.lcd-field{display:grid;grid-template-columns:1fr;gap:2px;font-size:12px}
.lcd-field>label{color:var(--cv-color-muted);font-size:11px;display:flex;justify-content:space-between;gap:6px}
.lcd-field>label abbr{text-decoration:none;cursor:help;border-bottom:1px dotted currentColor}
.lcd-field input[type=text],.lcd-field input[type=number],.lcd-field select,.lcd-field textarea{font:inherit;font-size:12px;padding:4px 6px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-background);color:inherit;width:100%;box-sizing:border-box}
.lcd-field textarea{min-height:56px;resize:vertical}
.lcd-field textarea.lcd-code{font-family:var(--cv-font-mono);font-size:11.5px;min-height:80px}
.lcd-field input[type=color]{width:36px;height:24px;padding:0;border:1px solid var(--cv-color-border);border-radius:4px;background:none}
.lcd-field .lcd-inline{display:flex;gap:6px;align-items:center}
.lcd-field .lcd-inline>*{min-width:0}
.lcd-field .lcd-inline>input[type=text]{flex:1}
.lcd-field.lcd-check{grid-template-columns:auto 1fr;align-items:center}
.lcd-field .lcd-err{color:var(--cv-color-negative);font-size:11px}
.lcd-rows{display:grid;gap:4px}
.lcd-row{display:grid;gap:4px;align-items:center}
.lcd-row.lcd-filter-row{grid-template-columns:1fr 1fr 1fr auto}
.lcd-row.lcd-sort-row{grid-template-columns:1fr 1fr auto}
.lcd-row button.lcd-x{font:inherit;font-size:12px;border:0;background:none;color:var(--cv-color-muted);cursor:pointer;padding:2px 4px}
.lcd-row button.lcd-x:hover{color:var(--cv-color-negative)}
.lcd-list-item{border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);padding:6px;display:grid;gap:4px;background:var(--cv-color-surface)}
.lcd-list-item .lcd-list-head{display:flex;align-items:center;gap:4px;font-size:11px;color:var(--cv-color-muted)}
.lcd-list-item .lcd-list-head b{color:var(--cv-color-text);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lcd-list-item .lcd-list-grid{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.lcd-add{font:inherit;font-size:11px;border:1px dashed var(--cv-color-border);background:none;color:var(--cv-color-primary);cursor:pointer;padding:4px;border-radius:var(--cv-radius-sm)}
.lcd-add:hover{border-color:var(--cv-color-primary)}
.lcd-json{display:flex;flex-direction:column;height:100%}
.lcd-json textarea{flex:1;font-family:var(--cv-font-mono);font-size:12px;padding:12px;border:0;resize:none;background:var(--cv-color-background);color:inherit;outline:none;tab-size:2}
.lcd-json .lcd-json-bar{display:flex;gap:6px;align-items:center;padding:6px 10px;border-top:1px solid var(--cv-color-border);background:var(--cv-color-surface)}
.lcd-json .lcd-json-msg{font-size:12px;color:var(--cv-color-muted);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lcd-json .lcd-json-msg.lcd-bad{color:var(--cv-color-negative)}
.lcd-preview{padding:16px;height:100%;box-sizing:border-box;overflow:auto}
.lcd-status{display:flex;gap:12px;align-items:center;padding:4px 10px;border-top:1px solid var(--cv-color-border);background:var(--cv-color-surface);font-size:11px;color:var(--cv-color-muted);min-height:18px}
.lcd-status .lcd-bad{color:var(--cv-color-negative)}
.lcd-status .lcd-good{color:var(--cv-color-positive)}
.lcd-data-box{border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);padding:8px;margin-bottom:8px;background:var(--cv-color-background);font-size:12px}
.lcd-data-box h4{margin:0 0 6px;font-size:12px}
.lcd-data-box .lcd-fieldlist{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}
.lcd-data-box .lcd-chip{font-size:11px;padding:1px 6px;border-radius:10px;background:var(--cv-color-surface);border:1px solid var(--cv-color-border)}
.lcd-data-box .lcd-chip.lcd-measure{border-color:color-mix(in srgb,var(--cv-color-primary) 50%,transparent)}
.lcd-data-box textarea{width:100%;box-sizing:border-box;min-height:70px;font-family:var(--cv-font-mono);font-size:11px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-background);color:inherit;padding:4px}
.lcd-data-box .lcd-ds{display:flex;align-items:center;gap:6px;padding:4px 0;border-top:1px solid var(--cv-color-border)}
.lcd-data-box .lcd-ds:first-of-type{border-top:0}
.lcd-data-box .lcd-ds b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lcd-data-box .lcd-ds small{color:var(--cv-color-muted)}
.lcd-data-box .lcd-form{display:grid;gap:4px;margin-top:6px}
.lcd-data-box .lcd-form input,.lcd-data-box .lcd-form select{font:inherit;font-size:12px;padding:4px 6px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-background);color:inherit;width:100%;box-sizing:border-box}
.lcd-hint{color:var(--cv-color-muted);font-size:11px;margin:4px 0}
@media (max-width:1100px){.lcd-main{grid-template-columns:220px minmax(0,1fr) 280px}}
`;

/** Mode → message key. */
const MODE_LABELS = { design: "design", preview: "preview", json: "json" };

/**
 * @typedef {Object} LeafEntry
 * @property {HTMLElement} el
 * @property {Handle} handle
 * @property {number} epoch
 */

export class DesignerComponent extends Component {
  static type = "designer";
  static needsData = false;

  /**
   * @param {import("../core/context.js").RenderContext} ctx
   * @param {Record<string, any>} spec
   */
  constructor(ctx, spec) {
    super(ctx, spec);
    this.t = translator(MESSAGES, ctx.locale);
    const initial = isPlainObject(spec.document)
      ? ensureIds(cloneJson(spec.document))
      : newDocument(spec.kind ?? "report", this.t);
    /** @type {History<Node>} */
    this.history = new History(initial);
    /** @type {Path|null} */
    this.selected = null;
    /** @type {"design"|"preview"|"json"} */
    this.mode = spec.mode ?? "design";
    /** @type {"palette"|"outline"|"data"} */
    this.leftTab = "palette";
    /** @type {Record<string, unknown>[]|null} Sample rows given to the designer itself. */
    this.sampleRows = Array.isArray(spec.data) ? spec.data : null;
    /** @type {WeakMap<object, LeafEntry>} */
    this.leafCache = new WeakMap();
    this.leafEpoch = 0;
    /** @type {Map<string, { rows: Record<string, unknown>[], fields: FieldInfo[] }>} */
    this.sourceSamples = new Map();
    /** @type {Map<string, Promise<unknown>>} */
    this.sourceLoading = new Map();
    /** @type {Handle|null} */
    this.dashHandle = null;
    /** @type {Handle|null} */
    this.previewHandle = null;
    /** @type {BandEditor|null} */
    this.bandEditor = null;
    /** @type {Map<string, string>} pathKey → last render error */
    this.leafErrors = new Map();
    /** @type {string|null} */
    this.docError = null;
    /** @type {{ kind: "new"|"move", entryId?: string, path?: Path, label: string, ghost: HTMLElement, target: HTMLElement|null, moved: boolean }|null} */
    this.drag = null;
    /** @type {number} */
    this.renderTimer = 0;
    this.suppressCanvas = false;
    /** @type {string|null} */
    this.dashPage = null;
    /** @type {Set<string>} */
    this.openGroups = new Set(["general", "data", "layout"]);
    /** @type {Set<string>} types whose definitions are loading */
    this.loadingTypes = new Set();
    /** @type {(() => void)[]} */
    this.cleanup = [];
    /** @type {Record<string, any>} */
    this.ui = {};
    /** @type {Set<Promise<unknown>>} Leaf/preview renders still mounting. */
    this.pending = new Set();
  }

  /** Resolves once every leaf, dashboard or preview render started so far has settled. */
  async whenIdle() {
    while (this.pending.size) await Promise.allSettled([...this.pending]);
  }

  /** @param {Handle} handle */
  track(handle) {
    const p = handle.ready.then(() => {}, () => {});
    this.pending.add(p);
    p.finally(() => this.pending.delete(p));
  }

  get doc() {
    return this.history.current;
  }

  /** @returns {"report"|"dashboard"|"component"} */
  get kind() {
    const t = this.doc.type;
    return t === "dashboard" ? "dashboard" : t === "report" ? "report" : "component";
  }

  /* ---------------------------------- lifecycle ---------------------------------- */

  /** @param {HTMLElement} el */
  mount(el) {
    ensureStyles("cv-designer", CSS);
    super.mount(el);
    el.tabIndex = 0;
    el.style.height = typeof this.spec.height === "number"
      ? `${this.spec.height}px`
      : String(this.spec.height ?? "calc(100vh - 32px)");
    const onKey = (/** @type {KeyboardEvent} */ e) => this.onKeyDown(e);
    el.addEventListener("keydown", onKey);
    this.cleanup.push(() => el.removeEventListener("keydown", onKey));
    const onDocDown = (/** @type {PointerEvent} */ e) => {
      for (const m of this.el?.querySelectorAll(".lcd-menu.lcd-open") ?? []) {
        if (!m.contains(/** @type {globalThis.Node} */ (e.target))) m.classList.remove("lcd-open");
      }
    };
    document.addEventListener("pointerdown", onDocDown);
    this.cleanup.push(() => document.removeEventListener("pointerdown", onDocDown));
    this.restoreStorage();
    this.ctx.declareSources(/** @type {any} */ (this.doc.datasources));
    this.renderShell();
    this.renderAll();
    this.validateDocument();
  }

  renderHeader() {
    // The toolbar is the header; the base title/subtitle are not shown.
  }

  /** @param {import("../core/data/pipeline.js").PipelineResult} _result */
  renderContent(_result) {}

  /**
   * The designer owns its shell (toolbar, palette, canvas, inspector); the base pipeline path
   * would wipe `this.body` and call the empty `renderContent`. Incoming rows are sample data.
   * @param {Record<string, unknown>[]} rows
   * @param {import("../core/registry.js").DataMeta} [meta]
   */
  setData(rows, meta) {
    if (meta) this.meta = meta;
    this.rows = rows;
    if (rows.length) this.sampleRows = rows;
  }

  /**
   * @param {Record<string, unknown>} spec
   * @param {Record<string, unknown>[]} [_rows]
   */
  update(spec, _rows) {
    this.spec = spec;
    if (isPlainObject(spec.document)) {
      this.setDocument(/** @type {Node} */ (spec.document), { history: "reset" });
    }
    if (Array.isArray(spec.data)) this.sampleRows = spec.data;
    if (typeof spec.mode === "string") this.setMode(/** @type {any} */ (spec.mode));
    this.leafEpoch++;
    this.renderAll();
  }

  destroy() {
    this.destroyCanvas();
    this.previewHandle?.destroy();
    this.previewHandle = null;
    for (const fn of this.cleanup) fn();
    this.cleanup = [];
    clearTimeout(this.renderTimer);
    super.destroy();
  }

  /* ---------------------------------- public API --------------------------------- */

  /** @returns {Node} Deep copy of the current document. */
  getDocument() {
    return cloneJson(this.doc);
  }

  /**
   * Replaces the document (import, template, external edit).
   * @param {Node} doc
   * @param {{ label?: string, history?: "push"|"reset" }} [opts]
   */
  setDocument(doc, opts = {}) {
    const next = ensureIds(cloneJson(doc));
    if (opts.history === "reset") this.history.reset(next);
    else this.history.push(next, opts.label ?? this.t("documentChanged"));
    this.selected = null;
    this.leafEpoch++;
    this.ctx.declareSources(/** @type {any} */ (next.datasources));
    this.afterChange(opts.label ?? "document");
  }

  /** @param {Path|null} path */
  select(path) {
    const next = path && getNode(this.doc, path) ? path : null;
    if (
      (next === null && this.selected === null) ||
      (next && this.selected && samePath(next, this.selected))
    ) return;
    this.selected = next;
    this.renderCanvasSelection();
    this.renderOutline();
    this.renderProps();
    this.renderStatus();
    this.ctx.events.emit("select", {
      id: this.spec.id,
      path: next,
      node: next ? getNode(this.doc, next) : this.doc,
    });
  }

  getSelection() {
    return this.selected ? [...this.selected] : null;
  }

  undo() {
    if (this.history.undo() === undefined) return false;
    this.leafEpoch++;
    this.selected = this.selected && getNode(this.doc, this.selected) ? this.selected : null;
    this.afterChange("undo");
    return true;
  }

  redo() {
    if (this.history.redo() === undefined) return false;
    this.leafEpoch++;
    this.selected = this.selected && getNode(this.doc, this.selected) ? this.selected : null;
    this.afterChange("redo");
    return true;
  }

  /** @param {"design"|"preview"|"json"} mode */
  setMode(mode) {
    if (mode === this.mode) return;
    if (this.mode === "json" && this.ui.jsonArea) {
      const text = /** @type {HTMLTextAreaElement} */ (this.ui.jsonArea).value;
      if (text.trim() && text !== this.jsonText()) {
        if (!this.applyJson(text)) return;
      }
    }
    this.destroyCanvas();
    this.mode = mode;
    this.renderToolbarState();
    this.renderCanvas();
    this.ctx.events.emit("mode", { id: this.spec.id, mode });
  }

  /**
   * Adds a library entry or a raw spec to a container (default: the selected container, its
   * parent, or the root). Returns the new node's path.
   * @param {string|Node} entryOrSpec
   * @param {Path} [parent]
   * @param {number} [index]
   */
  addComponent(entryOrSpec, parent, index) {
    const node = typeof entryOrSpec === "string"
      ? this.buildFromLibrary(entryOrSpec)
      : cloneJson(entryOrSpec);
    const target = parent ?? this.insertionParent();
    const list = /** @type {unknown[]} */ (getNode(this.doc, target)
      ?.[childrenKey(getNode(this.doc, target)) ?? ""] ?? []);
    const { doc, path } = insertNode(this.doc, target, index ?? list.length, node, this.t);
    this.commit(doc, this.t("componentAdded"));
    this.select(path);
    return path;
  }

  /** @param {Path} [path] */
  removeComponent(path = this.selected ?? undefined) {
    if (!path || !path.length) return false;
    const node = getNode(this.doc, path);
    if (!node) return false;
    this.commit(
      removeNode(this.doc, path),
      this.t("nodeRemoved", { label: nodeLabel(node, this.t) }),
    );
    this.select(null);
    return true;
  }

  /** @param {Path} [path] */
  duplicateComponent(path = this.selected ?? undefined) {
    if (!path || !path.length) return null;
    const { doc, path: next } = duplicateNode(this.doc, path);
    this.commit(doc, this.t("duplicated"));
    this.select(next);
    return next;
  }

  /**
   * Moves a node one position up/down among its siblings.
   * @param {Path} path
   * @param {-1|1} delta
   */
  nudge(path, delta) {
    const index = path[path.length - 1];
    if (typeof index !== "number") return;
    const listPath = parentPath(path);
    const list = getNode(this.doc, listPath);
    if (!Array.isArray(list)) return;
    const to = index + delta;
    if (to < 0 || to >= list.length) return;
    const parent = parentPath(listPath);
    const { doc, path: next } = moveNode(this.doc, path, parent, to > index ? to + 1 : to, this.t);
    this.commit(doc, this.t("moved"));
    this.select(next);
  }

  /**
   * @param {string} format "json" → pretty JSON string; "spec" → document object.
   * @param {{ includeData?: boolean }} [opts]
   */
  export(format, opts = {}) {
    const doc = this.getDocument();
    if (opts.includeData === false) delete doc.data;
    if (format === "spec") return Promise.resolve(/** @type {any} */ (doc));
    if (format === "json") return Promise.resolve(JSON.stringify(doc, null, 2));
    return Promise.reject(
      new CodlookVizError(ErrorCodes.EXPORT_FAILED, `Designer cannot export "${format}"`),
    );
  }

  /**
   * Parses JSON text and loads it as the document. Returns false (and shows the error) when
   * the text is not a valid spec.
   * @param {string} text
   */
  importJson(text) {
    return this.applyJson(text, this.t("imported"));
  }

  /**
   * Sets the sample rows used by the canvas and field pickers (stored on the document).
   * @param {Record<string, unknown>[]} rows
   */
  loadSample(rows) {
    this.commit(patchNode(this.doc, [], { data: rows }), this.t("sampleLoaded"));
    this.leafEpoch++;
    this.renderAll();
  }

  /* ---------------------------------- document ----------------------------------- */

  /**
   * Records a new document version and refreshes the UI.
   * @param {Node} doc
   * @param {string} label
   * @param {{ coalesce?: boolean, canvas?: boolean }} [opts]
   */
  commit(doc, label, opts = {}) {
    if (doc === this.doc) return;
    this.history.push(doc, label, opts.coalesce === undefined ? {} : { coalesce: opts.coalesce });
    if (opts.canvas === false) this.suppressCanvas = true;
    this.afterChange(label);
  }

  /** @param {string} label */
  afterChange(label) {
    this.persist();
    this.ctx.events.emit("change", { id: this.spec.id, document: this.doc, label });
    this.scheduleRender();
    this.validateDocument();
  }

  scheduleRender() {
    clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => this.renderAll(), 0);
  }

  /**
   * Writes one (dotted) field of a node.
   * @param {Path} nodePath
   * @param {string} key
   * @param {unknown} value `undefined` deletes.
   * @param {string} label
   * @param {boolean} [coalesce]
   */
  setField(nodePath, key, value, label, coalesce) {
    const parts = key.split(".");
    let doc = this.doc;
    if (parts[0] === "theme" && parts.length > 1 && !nodePath.length) {
      const theme = doc.theme;
      if (typeof theme === "string") doc = setNode(doc, ["theme"], { extends: theme });
      else if (!isPlainObject(theme)) doc = setNode(doc, ["theme"], {});
    }
    const full = [...nodePath, ...parts];
    doc = value === undefined
      ? updateAt(doc, full.slice(0, -1), (old) => {
        if (!isPlainObject(old)) return old;
        const next = { ...old };
        delete next[String(full[full.length - 1])];
        return next;
      })
      : setNode(doc, full, value);
    this.commit(doc, label, coalesce === undefined ? {} : { coalesce });
  }

  /** Path of the container new components go into. */
  insertionParent() {
    if (this.kind === "dashboard") return this.dashboardListParent();
    let path = this.selected ?? [];
    while (path.length) {
      const node = getNode(this.doc, path);
      if (node && isContainerNode(node)) return path;
      path = parentPath(parentPath(path));
    }
    return [];
  }

  /** Dashboard: the current page when pages exist, otherwise the root. @returns {Path} */
  dashboardListParent() {
    const doc = this.doc;
    if (Array.isArray(doc.pages) && doc.pages.length) {
      const idx = Math.max(
        0,
        doc.pages.findIndex((/** @type {any} */ p) => p.id === this.dashPage),
      );
      return ["pages", idx];
    }
    return [];
  }

  /** @param {string} id */
  buildFromLibrary(id) {
    const entry = libraryEntry(id);
    if (!entry) {
      throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Unknown library entry "${id}"`);
    }
    const node = entry.build(this.fieldsFor(null), this.t);
    if (this.kind === "dashboard" && entry.size) {
      return {
        id: uniqueId(this.doc, entry.type === "chart" ? "grafik" : entry.type),
        ...entry.size,
        component: node,
      };
    }
    return node;
  }

  /* ------------------------------------ data -------------------------------------- */

  /** Sample rows for the canvas: the document's `data`, else the designer's sample. */
  rootRows() {
    const data = this.doc.data;
    return Array.isArray(data) ? data : this.sampleRows ?? [];
  }

  /**
   * Fields available to a node: from its datasource (sampled) or the document data.
   * @param {Path|null} path
   * @returns {FieldInfo[]}
   */
  fieldsFor(path) {
    const node = path ? componentOf(getNode(this.doc, path) ?? {}) : null;
    const ds = node?.datasource;
    if (ds) {
      const key = typeof ds === "string" ? ds : JSON.stringify(ds);
      const sample = this.sourceSamples.get(key);
      if (sample) return sample.fields;
      this.loadSourceSample(key, ds);
      return [];
    }
    const own = Array.isArray(node?.data) ? node.data : null;
    return inferFields(own ?? this.rootRows());
  }

  /**
   * Fetches a few rows from a datasource (named or inline) for field inference.
   * @param {string} key
   * @param {unknown} ds
   */
  loadSourceSample(key, ds) {
    if (this.sourceLoading.has(key)) return this.sourceLoading.get(key);
    const spec = typeof ds === "string" ? { datasource: ds } : { datasource: ds };
    const promise = this.ctx.resolveData(spec, undefined, {}).then((res) => {
      const rows = res.rows.slice(0, Number(this.spec.sampleLimit ?? 500));
      this.sourceSamples.set(key, { rows, fields: inferFields(rows) });
      this.renderProps();
      this.renderDataPanel();
    }).catch((err) => {
      this.sourceSamples.set(key, { rows: [], fields: [] });
      this.ctx.reportError(
        toCodlookVizError(err, ErrorCodes.DATASOURCE_FAILED, `datasource ${key}`),
      );
      this.renderDataPanel();
    }).finally(() => this.sourceLoading.delete(key));
    this.sourceLoading.set(key, promise);
    return promise;
  }

  /**
   * Adds or replaces a named datasource on the document.
   * @param {string} name
   * @param {Record<string, unknown>|undefined} spec `undefined` removes.
   */
  setDatasource(name, spec) {
    const sources = { ...(isPlainObject(this.doc.datasources) ? this.doc.datasources : {}) };
    if (spec) sources[name] = spec;
    else delete sources[name];
    const doc = patchNode(this.doc, [], {
      datasources: Object.keys(sources).length ? sources : undefined,
    });
    this.ctx.namedSources.delete(name);
    this.ctx.sourceCache.clear();
    this.ctx.declareSources(/** @type {any} */ (sources));
    this.sourceSamples.delete(name);
    this.leafEpoch++;
    this.commit(doc, this.t(spec ? "dataSourceSaved" : "dataSourceRemoved", { name }));
  }

  /* ---------------------------------- storage ------------------------------------ */

  storageArea() {
    const st = this.spec.storage;
    if (!isPlainObject(st) || typeof st.key !== "string") return null;
    try {
      const area = st.mode === "session" ? globalThis.sessionStorage : globalThis.localStorage;
      return area ? { area, key: `codlook-viz:designer:${st.key}` } : null;
    } catch {
      return null;
    }
  }

  restoreStorage() {
    const st = this.storageArea();
    if (!st) return;
    try {
      const raw = st.area.getItem(st.key);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (isPlainObject(saved?.document)) {
        this.history.reset(ensureIds(saved.document));
        this.restored = true;
      }
    } catch (err) {
      this.ctx.reportError(
        toCodlookVizError(err, ErrorCodes.COMPONENT_FAILED, "designer storage"),
      );
    }
  }

  persist() {
    const st = this.storageArea();
    if (!st) return;
    try {
      st.area.setItem(
        st.key,
        JSON.stringify({ document: this.doc, savedAt: new Date().toISOString() }),
      );
    } catch (err) {
      this.ctx.reportError(
        toCodlookVizError(err, ErrorCodes.COMPONENT_FAILED, "designer storage"),
      );
    }
  }

  clearStorage() {
    const st = this.storageArea();
    if (st) st.area.removeItem(st.key);
  }

  /* --------------------------------- validation ---------------------------------- */

  async validateDocument() {
    const doc = this.doc;
    try {
      await prepareSpec(cloneJson(doc));
      if (this.doc !== doc) return;
      this.docError = null;
    } catch (err) {
      if (this.doc !== doc) return;
      this.docError = toCodlookVizError(err, ErrorCodes.SCHEMA_INVALID).message;
    }
    this.renderStatus();
  }

  /* ----------------------------------- shell ------------------------------------- */

  renderShell() {
    const body = /** @type {HTMLElement} */ (this.body);
    clear(body);
    this.el?.classList.add("cv-designer");
    const toolbar = el("div", { class: "lcd-toolbar" });
    const main = el("div", { class: "lcd-main" });
    const panels = isPlainObject(this.spec.panels) ? this.spec.panels : {};
    const showLeft = panels.palette !== false || panels.outline !== false || panels.data !== false;
    const showRight = panels.properties !== false;
    main.classList.toggle("lcd-no-left", !showLeft);
    main.classList.toggle("lcd-no-right", !showRight);
    const left = el("div", { class: "lcd-side lcd-left" });
    const canvas = el("div", { class: "lcd-canvas" });
    const right = el("div", { class: "lcd-side lcd-right" });
    const status = el("div", { class: "lcd-status" });
    if (showLeft) main.append(left);
    main.append(canvas);
    if (showRight) main.append(right);
    body.append(toolbar, main, status);
    this.ui = { toolbar, main, left, canvas, right, status };
    this.renderToolbar();
    this.renderLeft();
    const props = el("div", { class: "lcd-pane lcd-props" });
    right.append(
      el("div", {
        class: "lcd-tabs",
        children: [el("button", { class: "lcd-on", text: this.t("properties") })],
      }),
      props,
    );
    this.ui.props = props;
  }

  renderAll() {
    if (!this.mounted) return;
    this.renderToolbarState();
    this.renderCanvas();
    this.renderOutline();
    this.renderPalette();
    this.renderDataPanel();
    this.renderProps();
    this.renderStatus();
  }

  /* ---------------------------------- toolbar ------------------------------------ */

  renderToolbar() {
    const tb = this.ui.toolbar;
    clear(tb);
    const btn = (
      /** @type {string} */ text,
      /** @type {() => void} */ fn,
      /** @type {Record<string,string>} */ attrs = {},
    ) => {
      const b = el("button", { class: "lcd-btn", text, attrs: { type: "button", ...attrs } });
      b.addEventListener("click", fn);
      return b;
    };
    // New (templates)
    const newMenu = el("div", { class: "lcd-menu" });
    const newBtn = btn(this.t("newMenu"), () => newMenu.classList.toggle("lcd-open"), {
      "data-action": "new",
    });
    const newList = el("div", { class: "lcd-menu-list" });
    for (const t of TEMPLATES) {
      const b = el("button", { attrs: { type: "button", "data-template": t.id } });
      b.append(this.t(t.label), el("small", { text: this.t(t.description) }));
      b.addEventListener("click", () => {
        newMenu.classList.remove("lcd-open");
        this.applyTemplate(t.id);
      });
      newList.append(b);
    }
    newMenu.append(newBtn, newList);
    // Import
    const file = /** @type {HTMLInputElement} */ (el("input", {
      attrs: { type: "file", accept: ".json,application/json", hidden: "" },
    }));
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      if (f) this.importJson(await f.text());
      file.value = "";
    });
    const importBtn = btn(this.t("importFile"), () => file.click(), { "data-action": "import" });
    // Export
    const exportMenu = el("div", { class: "lcd-menu" });
    const exportBtn = btn(this.t("exportMenu"), () => exportMenu.classList.toggle("lcd-open"), {
      "data-action": "export",
    });
    const exportList = el("div", { class: "lcd-menu-list" });
    const addExport = (
      /** @type {string} */ label,
      /** @type {() => void} */ fn,
      /** @type {string} */ id,
    ) => {
      const b = el("button", { text: label, attrs: { type: "button", "data-export": id } });
      b.addEventListener("click", () => {
        exportMenu.classList.remove("lcd-open");
        fn();
      });
      exportList.append(b);
    };
    addExport(this.t("downloadJson"), () => this.downloadJson(true), "json");
    addExport(this.t("downloadJsonNoData"), () => this.downloadJson(false), "json-nodata");
    addExport(this.t("copyToClipboard"), async () => {
      try {
        await navigator.clipboard?.writeText(
          await /** @type {Promise<string>} */ (this.export("json")),
        );
        this.flash(this.t("jsonCopied"));
      } catch (err) {
        this.ctx.reportError(toCodlookVizError(err, ErrorCodes.EXPORT_FAILED, "clipboard"));
      }
    }, "copy");
    exportMenu.append(exportBtn, exportList);
    // Undo / redo
    const undo = btn(this.t("undo"), () => this.undo(), { "data-action": "undo", title: "Ctrl+Z" });
    const redo = btn(this.t("redo"), () => this.redo(), { "data-action": "redo", title: "Ctrl+Y" });
    // Mode
    const seg = el("div", { class: "lcd-seg" });
    for (const mode of /** @type {const} */ (["design", "preview", "json"])) {
      seg.append(btn(this.t(MODE_LABELS[mode]), () => this.setMode(mode), { "data-mode": mode }));
    }
    // Theme
    const themeSel = /** @type {HTMLSelectElement} */ (el("select", {
      class: "lcd-btn",
      attrs: { "data-action": "theme", title: this.t("theme") },
    }));
    themeSel.addEventListener("change", () => {
      const v = themeSel.value;
      this.setField(
        [],
        "theme",
        v === "" ? undefined : v === "__custom" ? { extends: "light" } : v,
        this.t("theme"),
      );
    });
    const reset = btn(this.t("reset"), () => {
      this.clearStorage();
      this.setDocument(
        isPlainObject(this.spec.document)
          ? /** @type {Node} */ (this.spec.document)
          : newDocument(this.kind, this.t),
        { label: this.t("documentReset") },
      );
    }, { "data-action": "reset", title: this.t("resetTitle") });
    tb.append(
      newMenu,
      importBtn,
      exportMenu,
      el("span", { class: "lcd-sep" }),
      undo,
      redo,
      el("span", { class: "lcd-sep" }),
      seg,
      el("span", { class: "lcd-sep" }),
      themeSel,
    );
    if (this.kind === "report") {
      const bandsBtn = btn(this.t("bands"), () => this.toggleBands(), {
        "data-action": "bands",
        title: this.t("bandsTitle"),
      });
      tb.append(bandsBtn);
      this.ui.bandsBtn = bandsBtn;
    }
    if (this.storageArea()) tb.append(reset);
    tb.append(el("span", { class: "lcd-grow" }), el("span", { class: "lcd-doc-info" }), file);
    this.ui.undo = undo;
    this.ui.redo = redo;
    this.ui.seg = seg;
    this.ui.themeSel = themeSel;
  }

  renderToolbarState() {
    this.ui.bandsBtn?.classList.toggle("lcd-on", isPlainObject(this.doc.bands));
    if (!this.ui.toolbar) return;
    /** @type {HTMLButtonElement} */ (this.ui.undo).disabled = !this.history.canUndo;
    /** @type {HTMLButtonElement} */ (this.ui.redo).disabled = !this.history.canRedo;
    for (const b of this.ui.seg.querySelectorAll("button")) {
      b.classList.toggle("lcd-on", b.dataset.mode === this.mode);
    }
    const sel = /** @type {HTMLSelectElement} */ (this.ui.themeSel);
    clear(sel);
    sel.append(el("option", { text: this.t("themeDefault"), attrs: { value: "" } }));
    for (const name of listThemes()) {
      sel.append(el("option", { text: this.t("themeNamed", { name }), attrs: { value: name } }));
    }
    sel.append(el("option", { text: this.t("themeCustom"), attrs: { value: "__custom" } }));
    const theme = this.doc.theme;
    sel.value = typeof theme === "string" ? theme : isPlainObject(theme) ? "__custom" : "";
    const info = this.ui.toolbar.querySelector(".lcd-doc-info");
    if (info) {
      const s = summarize(this.doc);
      info.textContent = this.t("documentInfo", {
        type: typeLabel(String(this.doc.type), this.t),
        count: s.total,
      });
    }
  }

  /** @param {string} id */
  applyTemplate(id) {
    const t = templateById(id);
    if (!t) return;
    const doc = t.build(inferFields(this.rootRows()), this.t);
    const data = this.doc.data;
    if (Array.isArray(data)) doc.data = data;
    this.setDocument(doc, { label: this.t("templateApplied", { label: this.t(t.label) }) });
  }

  /** @param {boolean} includeData */
  async downloadJson(includeData) {
    const json = /** @type {string} */ (await this.export("json", { includeData }));
    const name = String(this.doc.id ?? this.doc.title ?? this.doc.type).replace(
      /[^\p{L}\p{N}_-]+/gu,
      "-",
    ).toLowerCase();
    download(json, `${name || "codlook-viz"}.json`, "application/json");
  }

  /** @param {string} text */
  flash(text) {
    const st = this.ui.status;
    if (!st) return;
    const span = el("span", { class: "lcd-good", text });
    st.append(span);
    setTimeout(() => span.remove(), 2000);
  }

  /* --------------------------------- left side ----------------------------------- */

  renderLeft() {
    const left = this.ui.left;
    clear(left);
    const panels = isPlainObject(this.spec.panels) ? this.spec.panels : {};
    const tabs = el("div", { class: "lcd-tabs" });
    const defs =
      /** @type {const} */ ([["palette", this.t("components")], ["outline", this.t("outline")], [
        "data",
        this.t("data"),
      ]]);
    const enabled = defs.filter(([id]) => panels[id] !== false);
    if (!enabled.some(([id]) => id === this.leftTab) && enabled.length) {
      this.leftTab = enabled[0][0];
    }
    for (const [id, label] of enabled) {
      const b = el("button", { text: label, attrs: { type: "button", "data-tab": id } });
      b.classList.toggle("lcd-on", id === this.leftTab);
      b.addEventListener("click", () => {
        this.leftTab = id;
        this.renderLeft();
      });
      tabs.append(b);
    }
    const pane = el("div", { class: "lcd-pane" });
    left.append(tabs, pane);
    this.ui.leftPane = pane;
    if (this.leftTab === "palette") this.renderPalette();
    else if (this.leftTab === "outline") this.renderOutline();
    else this.renderDataPanel();
  }

  renderPalette() {
    if (this.leftTab !== "palette" || !this.ui.leftPane) return;
    const pane = this.ui.leftPane;
    clear(pane);
    pane.append(
      el("p", {
        class: "lcd-hint",
        text: this.kind === "dashboard"
          ? this.t("paletteHintDashboard")
          : this.t("paletteHintCanvas"),
      }),
    );
    const entries = libraryFor(this.kind, /** @type {any} */ (this.spec.library));
    for (const cat of CATEGORIES) {
      const items = entries.filter((e) => e.category === cat.id);
      if (!items.length) continue;
      const box = el("div", {
        class: "lcd-cat",
        children: [el("h4", { text: this.t(cat.label) })],
      });
      const grid = el("div", { class: "lcd-items" });
      for (const e of items) {
        const label = this.t(e.label);
        const item = el("div", {
          class: "lcd-item",
          attrs: {
            "data-entry": e.id,
            title: e.description ? this.t(e.description) : label,
            role: "button",
            tabindex: "0",
          },
        });
        item.append(el("span", { class: "lcd-ico", text: e.icon }), el("span", { text: label }));
        item.addEventListener(
          "pointerdown",
          (ev) => this.startDrag(ev, { kind: "new", entryId: e.id, label }),
        );
        item.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            this.addComponent(e.id);
          }
        });
        grid.append(item);
      }
      box.append(grid);
      pane.append(box);
    }
  }

  renderOutline() {
    if (this.leftTab !== "outline" || !this.ui.leftPane) return;
    const pane = this.ui.leftPane;
    clear(pane);
    const ul = el("ul", { class: "lcd-tree" });
    for (const { node, path, depth, kind } of walk(this.doc)) {
      const li = el("li", { attrs: { "data-path": pathKey(path) } });
      li.style.paddingLeft = `${6 + depth * 14}px`;
      const isSel = this.selected ? samePath(path, this.selected) : path.length === 0;
      li.classList.toggle("lcd-on", isSel);
      const type = kind === "page" ? this.t("pageType") : String(componentOf(node).type);
      li.append(
        el("span", { text: nodeLabel(node, this.t) }),
        el("span", { class: "lcd-type", text: type }),
      );
      li.addEventListener("click", () => this.select(path.length ? path : null));
      ul.append(li);
    }
    pane.append(ul);
  }

  renderDataPanel() {
    if (this.leftTab !== "data" || !this.ui.leftPane) return;
    const pane = this.ui.leftPane;
    clear(pane);
    // Sample data
    const rows = this.rootRows();
    const fields = inferFields(rows);
    const box = el("div", { class: "lcd-data-box" });
    box.append(el("h4", { text: this.t("sampleData") }));
    box.append(
      el("div", {
        text: rows.length
          ? this.t(Array.isArray(this.doc.data) ? "sampleSummaryStored" : "sampleSummary", {
            rows: rows.length,
            fields: fields.length,
          })
          : this.t("sampleEmpty"),
      }),
    );
    if (fields.length) {
      const list = el("div", { class: "lcd-fieldlist" });
      for (const f of fields) {
        list.append(
          el("span", {
            class: `lcd-chip${f.measure ? " lcd-measure" : ""}`,
            text: `${f.name}`,
            attrs: { title: f.type },
          }),
        );
      }
      box.append(list);
    }
    const ta = /** @type {HTMLTextAreaElement} */ (el("textarea", {
      attrs: { placeholder: this.t("samplePlaceholder"), "data-role": "sample" },
    }));
    const apply = el("button", {
      class: "lcd-btn",
      text: this.t("loadData"),
      attrs: { type: "button", "data-action": "load-sample" },
    });
    const file = /** @type {HTMLInputElement} */ (el("input", {
      attrs: { type: "file", accept: ".json,.csv,text/csv,application/json", hidden: "" },
    }));
    const upload = el("button", {
      class: "lcd-btn",
      text: this.t("chooseFile"),
      attrs: { type: "button" },
    });
    const clearBtn = el("button", {
      class: "lcd-btn",
      text: this.t("clear"),
      attrs: { type: "button", "data-action": "clear-sample" },
    });
    apply.addEventListener("click", () => this.loadSampleText(ta.value));
    upload.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      if (f) this.loadSampleText(await f.text());
      file.value = "";
    });
    clearBtn.addEventListener("click", () => {
      this.commit(patchNode(this.doc, [], { data: undefined }), this.t("sampleCleared"));
      this.leafEpoch++;
    });
    box.append(
      ta,
      el("div", {
        class: "lcd-inline",
        children: [apply, upload, clearBtn, file],
        style: { display: "flex", gap: "6px", "margin-top": "6px" },
      }),
    );
    pane.append(box);
    // Datasources
    const dsBox = el("div", { class: "lcd-data-box" });
    dsBox.append(el("h4", { text: this.t("dataSources") }));
    const sources = isPlainObject(this.doc.datasources) ? this.doc.datasources : {};
    const names = Object.keys(sources);
    if (!names.length) {
      dsBox.append(
        el("div", {
          class: "lcd-hint",
          text: this.t("dataSourcesEmpty"),
        }),
      );
    }
    for (const name of names) {
      const src = /** @type {Record<string, unknown>} */ (sources[name]);
      const row = el("div", { class: "lcd-ds", attrs: { "data-ds": name } });
      const sample = this.sourceSamples.get(name);
      row.append(
        el("b", { text: name }),
        el("small", {
          text: sample
            ? this.t("sourceRows", { type: String(src.type), count: sample.rows.length })
            : this.sourceLoading.has(name)
            ? this.t("sourceLoading", { type: String(src.type) })
            : String(src.type),
        }),
      );
      const test = el("button", {
        class: "lcd-btn lcd-icon",
        text: this.t("testSource"),
        attrs: { type: "button", title: this.t("testSourceTitle") },
      });
      test.addEventListener("click", () => {
        this.sourceSamples.delete(name);
        this.ctx.sourceCache.clear();
        this.loadSourceSample(name, name);
        this.renderDataPanel();
      });
      const edit = el("button", {
        class: "lcd-btn lcd-icon",
        text: "✎",
        attrs: { type: "button", title: this.t("editAsJson") },
      });
      edit.addEventListener("click", () => this.editDatasource(name, src, dsBox));
      const del = el("button", {
        class: "lcd-btn lcd-icon",
        text: "✕",
        attrs: { type: "button", title: this.t("deleteItem") },
      });
      del.addEventListener("click", () => this.setDatasource(name, undefined));
      row.append(test, edit, del);
      dsBox.append(row);
    }
    // Add form
    const form = el("div", { class: "lcd-form" });
    const nameIn = /** @type {HTMLInputElement} */ (el("input", {
      attrs: { placeholder: this.t("sourceNamePlaceholder"), "data-role": "ds-name" },
    }));
    const typeSel =
      /** @type {HTMLSelectElement} */ (el("select", { attrs: { "data-role": "ds-type" } }));
    for (
      const [v, l] of [["rest", "REST"], ["graphql", "GraphQL"], ["websocket", "WebSocket"], [
        "static",
        this.t("staticSource"),
      ]]
    ) {
      typeSel.append(el("option", { text: l, attrs: { value: v } }));
    }
    const urlIn = /** @type {HTMLInputElement} */ (el("input", {
      attrs: { placeholder: "URL", "data-role": "ds-url" },
    }));
    const queryIn = /** @type {HTMLTextAreaElement} */ (el("textarea", {
      attrs: { placeholder: this.t("sourceBodyPlaceholder"), "data-role": "ds-body" },
      style: { "min-height": "48px" },
    }));
    const mappingIn = /** @type {HTMLInputElement} */ (el("input", {
      attrs: {
        placeholder: this.t("sourceItemsPlaceholder"),
        "data-role": "ds-items",
      },
    }));
    const add = el("button", {
      class: "lcd-btn",
      text: this.t("addSource"),
      attrs: { type: "button", "data-action": "add-ds" },
    });
    add.addEventListener("click", () => {
      const name = nameIn.value.trim();
      if (!name) return this.showPanelError(form, this.t("sourceNameRequired"));
      const type = typeSel.value;
      /** @type {Record<string, unknown>} */
      let spec;
      try {
        if (type === "static") spec = { type: "static", data: rowsFromText(queryIn.value, this.t) };
        else {
          if (!urlIn.value.trim()) return this.showPanelError(form, this.t("urlRequired"));
          spec = { type, url: urlIn.value.trim() };
          if (type === "graphql") spec.query = queryIn.value.trim();
          if (mappingIn.value.trim()) spec.mapping = { items: mappingIn.value.trim() };
        }
      } catch (err) {
        return this.showPanelError(form, /** @type {Error} */ (err).message);
      }
      this.setDatasource(name, spec);
      this.loadSourceSample(name, name);
    });
    form.append(nameIn, typeSel, urlIn, queryIn, mappingIn, add);
    dsBox.append(form);
    pane.append(dsBox);
    pane.append(
      el("p", {
        class: "lcd-hint",
        text: this.t("credentialsHint"),
      }),
    );
  }

  /**
   * @param {string} name
   * @param {Record<string, unknown>} src
   * @param {HTMLElement} box
   */
  editDatasource(name, src, box) {
    box.querySelector(".lcd-ds-edit")?.remove();
    const wrap = el("div", { class: "lcd-ds-edit lcd-form" });
    const ta =
      /** @type {HTMLTextAreaElement} */ (el("textarea", { style: { "min-height": "120px" } }));
    ta.value = JSON.stringify(src, null, 2);
    const save = el("button", {
      class: "lcd-btn",
      text: this.t("save"),
      attrs: { type: "button" },
    });
    save.addEventListener("click", () => {
      try {
        const parsed = JSON.parse(ta.value);
        if (!isPlainObject(parsed) || typeof parsed.type !== "string") {
          throw new Error(this.t("typeRequired"));
        }
        this.setDatasource(name, parsed);
      } catch (err) {
        this.showPanelError(wrap, /** @type {Error} */ (err).message);
      }
    });
    wrap.append(ta, save);
    box.append(wrap);
  }

  /** @param {string} text */
  loadSampleText(text) {
    try {
      const rows = rowsFromText(text, this.t);
      if (!rows.length) throw new Error(this.t("noRowsFound"));
      this.loadSample(rows);
      this.flash(this.t("rowsLoaded", { count: rows.length }));
    } catch (err) {
      this.ctx.reportError(toCodlookVizError(err, ErrorCodes.SCHEMA_INVALID, "sample data"));
      if (this.ui.leftPane) {
        this.showPanelError(this.ui.leftPane, /** @type {Error} */ (err).message);
      }
    }
  }

  /**
   * @param {HTMLElement} host
   * @param {string} message
   */
  showPanelError(host, message) {
    host.querySelector(".lcd-err")?.remove();
    host.append(
      el("div", {
        class: "lcd-err",
        text: message,
        style: { color: "var(--cv-color-negative)", "font-size": "11px" },
      }),
    );
  }

  /* ----------------------------------- canvas ------------------------------------ */

  destroyCanvas() {
    this.bandEditor?.destroy();
    this.bandEditor = null;
    this.dashHandle?.destroy();
    this.dashHandle = null;
    this.previewHandle?.destroy();
    this.previewHandle = null;
    // Leaf handles live in the cache; they are destroyed lazily when evicted (see renderLeaf).
  }

  renderCanvas() {
    const canvas = this.ui.canvas;
    if (!canvas) return;
    canvas.className = `lcd-canvas lcd-mode-${this.mode}${
      this.kind === "dashboard" ? " lcd-dash" : ""
    }`;
    if (this.mode === "json") return this.renderJsonEditor();
    if (this.mode === "preview") return this.renderPreview();
    if (this.kind === "dashboard") return this.renderDashboardCanvas();
    this.renderBlockCanvas();
  }

  renderBlockCanvas() {
    const canvas = this.ui.canvas;
    this.previewHandle?.destroy();
    this.previewHandle = null;
    this.dashHandle?.destroy();
    this.dashHandle = null;
    const doc = this.doc;
    clear(canvas);
    const paper = el("div", { class: "lcd-paper" });
    paper.classList.toggle("lcd-root-selected", this.selected === null);
    if (this.kind === "report" && isPlainObject(doc.bands)) {
      paper.classList.add("lcd-has-bands");
      const prev = this.bandEditor;
      prev?.destroy();
      this.bandEditor = new BandEditor(paper, {
        getDoc: () => this.doc,
        getFields: () => this.fieldsFor(null),
        commit: (next, label, coalesce) =>
          this.commit(next, label, coalesce === undefined ? {} : { coalesce }),
        select: (path) => this.select(path),
        getSelected: () => this.selected,
        t: this.t,
      });
      // The canvas is rebuilt on every commit: keep the user's zoom/snap, and attach the paper
      // before the first render so fit-to-width measures a real width instead of flashing the
      // default zoom until the ResizeObserver catches up.
      if (prev) this.bandEditor.inheritView(prev);
      canvas.append(paper);
      this.bandEditor.render();
      const flow = el("div", {
        class: "lcd-flow-title",
        text: this.t("flowSections"),
      });
      flow.addEventListener("click", () => this.select(null));
      paper.append(flow, this.renderChildrenList(doc, [], "column"));
    } else if (this.kind === "report") {
      const head = el("div", { class: "lcd-paper-head", attrs: { "data-role": "root" } });
      head.append(
        el("h2", { text: String(doc.title ?? this.t("typeReport")) }),
        el("small", { text: String(doc.subtitle ?? "") }),
      );
      head.addEventListener("click", () => this.select(null));
      paper.append(head);
      paper.append(this.renderChildrenList(doc, [], "column"));
    } else {
      paper.append(this.renderBlock(doc, []));
    }
    canvas.append(paper);
    this.renderCanvasSelection();
  }

  /**
   * The children list of a container with drop zones between items.
   * @param {Node} node
   * @param {Path} path
   * @param {"row"|"column"} dir
   */
  renderChildrenList(node, path, dir) {
    const key = childrenKey(node) ?? "components";
    const items = /** @type {Node[]} */ (Array.isArray(node[key]) ? node[key] : []);
    const list = el("div", {
      class: `lcd-children lcd-dir-${dir}`,
      attrs: { "data-parent": pathKey(path) },
    });
    list.append(this.dropZone(path, 0));
    items.forEach((child, i) => {
      list.append(this.renderBlock(child, [...path, key, i]), this.dropZone(path, i + 1));
    });
    if (!items.length) {
      const empty = el("div", {
        class: "lcd-empty",
        text: path.length ? this.t("emptyContainer") : this.t("emptyCanvas"),
      });
      empty.addEventListener("click", () => this.select(path.length ? path : null));
      list.append(empty);
    }
    return list;
  }

  /**
   * @param {Path} parent
   * @param {number} index
   */
  dropZone(parent, index) {
    return el("div", {
      class: "lcd-drop",
      attrs: { "data-parent": pathKey(parent), "data-index": String(index) },
    });
  }

  /**
   * @param {Node} node
   * @param {Path} path
   */
  renderBlock(node, path) {
    const container = isContainerNode(node);
    const block = el("div", {
      class: `lcd-block${container ? " lcd-container" : ""}`,
      attrs: { "data-path": pathKey(path) },
    });
    const head = el("div", { class: "lcd-block-head" });
    const grip = el("span", { class: "lcd-grip", text: "⠿", attrs: { title: this.t("move") } });
    if (path.length) {
      grip.addEventListener(
        "pointerdown",
        (ev) => this.startDrag(ev, { kind: "move", path, label: nodeLabel(node, this.t) }),
      );
    }
    head.append(
      grip,
      el("span", { class: "lcd-block-label", text: nodeLabel(node, this.t) }),
      el("span", { class: "lcd-block-type", text: String(node.type) }),
    );
    const actions = el("span", { class: "lcd-block-actions" });
    const act = (
      /** @type {string} */ text,
      /** @type {string} */ title,
      /** @type {() => void} */ fn,
      /** @type {string} */ id,
    ) => {
      const b = el("button", { text, attrs: { type: "button", title, "data-act": id } });
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        fn();
      });
      actions.append(b);
    };
    if (path.length) {
      act("↑", this.t("moveUp"), () => this.nudge(path, -1), "up");
      act("↓", this.t("moveDown"), () => this.nudge(path, 1), "down");
      act("⧉", this.t("duplicate"), () => this.duplicateComponent(path), "dup");
      act("✕", this.t("remove"), () => this.removeComponent(path), "del");
    }
    head.append(actions);
    head.addEventListener("click", () => this.select(path.length ? path : null));
    block.append(head);
    const body = el("div", { class: "lcd-block-body" });
    if (container) {
      body.append(this.renderChildrenList(node, path, node.type === "row" ? "row" : "column"));
    } else {
      const leaf = el("div", { class: "lcd-leaf" });
      this.renderLeaf(leaf, node, path);
      const cover = el("div", { class: "lcd-cover" });
      cover.addEventListener("click", () => this.select(path));
      cover.addEventListener("dblclick", () => {
        this.select(path);
        /** @type {HTMLElement|null} */ (this.ui.props?.querySelector("input,textarea,select") ??
          null)?.focus();
      });
      body.append(leaf, cover);
    }
    block.append(body);
    const err = this.leafErrors.get(pathKey(path));
    if (err) {
      block.classList.add("lcd-has-error");
      block.title = err;
    }
    return block;
  }

  /**
   * Renders a leaf through `render()`, reusing the previous DOM when the node object is
   * unchanged (structural sharing keeps identities across unrelated edits).
   * @param {HTMLElement} host
   * @param {Node} node
   * @param {Path} path
   */
  renderLeaf(host, node, path) {
    const cached = this.leafCache.get(node);
    if (cached && cached.epoch === this.leafEpoch) {
      host.append(cached.el);
      return;
    }
    if (cached) cached.handle.destroy();
    const target = el("div");
    host.append(target);
    const spec = this.leafSpec(node);
    const key = pathKey(path);
    this.leafErrors.delete(key);
    const handle = render(target, spec, {
      ...(isPlainObject(this.spec.renderOptions) ? this.spec.renderOptions : {}),
      theme: /** @type {any} */ (this.doc.theme ?? this.ctx.options.theme),
      onError: (err) => {
        this.leafErrors.set(key, err.message);
        host.closest(".lcd-block")?.classList.add("lcd-has-error");
        this.renderStatus();
      },
    });
    this.track(handle);
    this.leafCache.set(node, { el: target, handle, epoch: this.leafEpoch });
  }

  /**
   * Spec rendered for a leaf: the node plus the document's data/sources/theme, without report
   * section keys.
   * @param {Node} node
   */
  leafSpec(node) {
    const { pageBreak: _pb, sectionTitle: _st, ...rest } = node;
    /** @type {Record<string, unknown>} */
    const spec = { ...rest };
    if (!Array.isArray(spec.data) && !spec.datasource) spec.data = this.rootRows();
    if (isPlainObject(this.doc.datasources)) spec.datasources = this.doc.datasources;
    if (this.doc.theme !== undefined) spec.theme = this.doc.theme;
    spec.locale ??= this.doc.locale ?? this.ctx.locale;
    return spec;
  }

  renderCanvasSelection() {
    const canvas = this.ui.canvas;
    if (!canvas || this.mode !== "design") return;
    const selKey = this.selected ? pathKey(this.selected) : null;
    for (const b of canvas.querySelectorAll(".lcd-block")) {
      b.classList.toggle("lcd-selected", /** @type {HTMLElement} */ (b).dataset.path === selKey);
    }
    canvas.querySelector(".lcd-paper")?.classList.toggle(
      "lcd-root-selected",
      this.selected === null,
    );
    this.bandEditor?.renderSelection();
    if (this.kind === "dashboard" && this.dashHandle) {
      const node = this.selected ? getNode(this.doc, this.selected) : null;
      const id = node && nodeKind(node) === "widget" ? String(node.id) : null;
      for (const w of canvas.querySelectorAll(".cv-widget")) {
        const match = id !== null && /** @type {HTMLElement} */ (w).dataset.widget === id;
        /** @type {HTMLElement} */ (w).style.outline = match
          ? "2px solid var(--cv-color-primary)"
          : "";
      }
    }
  }

  /* ------------------------------ dashboard canvas -------------------------------- */

  renderDashboardCanvas() {
    const canvas = this.ui.canvas;
    this.previewHandle?.destroy();
    this.previewHandle = null;
    if (this.suppressCanvas && this.dashHandle) {
      this.suppressCanvas = false;
      this.renderCanvasSelection();
      return;
    }
    this.suppressCanvas = false;
    this.dashHandle?.destroy();
    clear(canvas);
    const target = el("div", { class: "lcd-dash-target" });
    canvas.append(target);
    /** @type {Record<string, any>} */
    const spec = {
      ...this.doc,
      editable: true,
      toolbar: false,
      storage: undefined,
      refresh: undefined,
      data: this.rootRows(),
      locale: this.doc.locale ?? this.ctx.locale,
    };
    if (this.dashPage && Array.isArray(spec.pages)) spec.page = this.dashPage;
    const handle = render(target, spec, {
      ...(isPlainObject(this.spec.renderOptions) ? this.spec.renderOptions : {}),
      theme: /** @type {any} */ (this.doc.theme ?? this.ctx.options.theme),
      onError: (err) => {
        this.docError = err.message;
        this.renderStatus();
      },
    });
    this.track(handle);
    handle.on("layout", (e) => this.syncDashboardLayout(e));
    handle.on("page", (e) => {
      this.dashPage = e.page;
      this.select(null);
    });
    target.addEventListener("pointerdown", (ev) => {
      const w = /** @type {HTMLElement} */ (ev.target).closest?.("[data-widget]");
      if (!(w instanceof HTMLElement)) return;
      const path = this.widgetPath(w.dataset.widget ?? "");
      if (path) this.select(path);
    });
    this.dashHandle = handle;
    this.renderCanvasSelection();
  }

  /**
   * Finds the path of a widget by id (current page first).
   * @param {string} id
   * @returns {Path|null}
   */
  widgetPath(id) {
    for (const { node, path, kind } of walk(this.doc)) {
      if (kind === "widget" && node.id === id) return path;
    }
    return null;
  }

  /**
   * Writes positions from the dashboard's own drag/resize back into the document without
   * re-rendering the canvas.
   * @param {{ page?: string, layout: { id: string, x: number, y: number, w: number, h: number }[], reason: string }} e
   */
  syncDashboardLayout(e) {
    const parent = this.pageParent(e.page);
    const parentNode = getNode(this.doc, parent);
    const widgets = /** @type {Node[]} */ (parentNode?.widgets ?? []);
    let changed = false;
    const next = widgets.map((w) => {
      const item = e.layout.find((l) => l.id === w.id);
      if (!item) return w;
      if (w.x === item.x && w.y === item.y && w.w === item.w && w.h === item.h) return w;
      changed = true;
      return { ...w, x: item.x, y: item.y, w: item.w, h: item.h };
    });
    if (!changed) return;
    this.commit(
      setNode(this.doc, [...parent, "widgets"], next),
      e.reason === "resize" ? this.t("resized") : this.t("moved"),
      { canvas: false },
    );
  }

  /** @param {string|undefined} pageId @returns {Path} */
  pageParent(pageId) {
    const pages = this.doc.pages;
    if (!Array.isArray(pages) || !pages.length) return [];
    const idx = pages.findIndex((/** @type {any} */ p) => p.id === pageId);
    return ["pages", idx < 0 ? 0 : idx];
  }

  /* ---------------------------------- preview ------------------------------------ */

  renderPreview() {
    const canvas = this.ui.canvas;
    this.dashHandle?.destroy();
    this.dashHandle = null;
    this.previewHandle?.destroy();
    clear(canvas);
    const host = el("div", { class: "lcd-preview" });
    canvas.append(host);
    /** @type {Record<string, any>} */
    const spec = { ...this.doc, locale: this.doc.locale ?? this.ctx.locale };
    if (!Array.isArray(spec.data)) spec.data = this.rootRows();
    const handle = render(host, spec, {
      ...(isPlainObject(this.spec.renderOptions) ? this.spec.renderOptions : {}),
      theme: /** @type {any} */ (this.doc.theme ?? this.ctx.options.theme),
      onError: (err) => {
        this.docError = err.message;
        this.renderStatus();
      },
    });
    this.track(handle);
    this.previewHandle = handle;
  }

  /* --------------------------------- JSON editor ---------------------------------- */

  jsonText() {
    return JSON.stringify(this.doc, null, 2);
  }

  renderJsonEditor() {
    const canvas = this.ui.canvas;
    this.dashHandle?.destroy();
    this.dashHandle = null;
    this.previewHandle?.destroy();
    this.previewHandle = null;
    const existing = /** @type {HTMLTextAreaElement|undefined} */ (this.ui.jsonArea);
    if (existing && canvas.contains(existing)) {
      if (document.activeElement !== existing) existing.value = this.jsonText();
      return;
    }
    clear(canvas);
    const wrap = el("div", { class: "lcd-json" });
    const ta = /** @type {HTMLTextAreaElement} */ (el("textarea", {
      attrs: { spellcheck: "false", "data-role": "json" },
    }));
    ta.value = this.jsonText();
    const bar = el("div", { class: "lcd-json-bar" });
    const msg = el("span", {
      class: "lcd-json-msg",
      text: this.t("jsonHint"),
    });
    const apply = el("button", {
      class: "lcd-btn",
      text: this.t("apply"),
      attrs: { type: "button", "data-action": "apply-json" },
    });
    const fmt = el("button", {
      class: "lcd-btn",
      text: this.t("formatJson"),
      attrs: { type: "button" },
    });
    apply.addEventListener("click", () => {
      if (this.applyJson(ta.value, this.t("jsonEdited"))) {
        msg.textContent = this.t("applied");
        msg.classList.remove("lcd-bad");
      } else {
        msg.textContent = this.docError ?? this.t("invalidJson");
        msg.classList.add("lcd-bad");
      }
    });
    fmt.addEventListener("click", () => {
      try {
        ta.value = JSON.stringify(JSON.parse(ta.value), null, 2);
        msg.textContent = this.t("formatted");
        msg.classList.remove("lcd-bad");
      } catch (err) {
        msg.textContent = /** @type {Error} */ (err).message;
        msg.classList.add("lcd-bad");
      }
    });
    ta.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        apply.click();
      }
    });
    bar.append(msg, fmt, apply);
    wrap.append(ta, bar);
    canvas.append(wrap);
    this.ui.jsonArea = ta;
    this.ui.jsonMsg = msg;
  }

  /**
   * @param {string} text
   * @param {string} [label]
   */
  applyJson(text, label = this.t("jsonEdited")) {
    try {
      const parsed = JSON.parse(text);
      if (!isPlainObject(parsed) || typeof parsed.type !== "string") {
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          this.t("documentTypeRequired"),
        );
      }
      const problems = validate(BASE_SCHEMA, parsed);
      if (problems.length) {
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          problems.map((p) => `${p.path}: ${p.message}`).join("; "),
        );
      }
      this.setDocument(parsed, { label });
      this.docError = null;
      return true;
    } catch (err) {
      const lc = toCodlookVizError(err, ErrorCodes.SCHEMA_INVALID, "designer json");
      this.docError = lc.message;
      this.ctx.reportError(lc);
      this.renderStatus();
      if (this.ui.jsonMsg) {
        this.ui.jsonMsg.textContent = lc.message;
        this.ui.jsonMsg.classList.add("lcd-bad");
      }
      return false;
    }
  }

  /* ---------------------------------- status ------------------------------------- */

  renderStatus() {
    const st = this.ui.status;
    if (!st) return;
    clear(st);
    const leafErrors = this.leafErrors.size;
    if (this.docError) st.append(el("span", { class: "lcd-bad", text: `⚠ ${this.docError}` }));
    else if (leafErrors) {
      st.append(
        el("span", { class: "lcd-bad", text: this.t("componentErrors", { count: leafErrors }) }),
      );
    } else st.append(el("span", { class: "lcd-good", text: this.t("validSpec") }));
    const sel = this.selected ? getNode(this.doc, this.selected) : null;
    st.append(
      el("span", {
        text: sel
          ? this.t("selectedNode", {
            label: isBandPath(this.selected) && this.selected
              ? bandFormFor(this.selected, sel, this.t).title
              : nodeLabel(sel, this.t),
            path: `$.${this.selected?.join(".")}`,
          })
          : this.t("selectedDocument"),
      }),
    );
    if (this.restored) st.append(el("span", { text: this.t("draftRestored") }));
  }

  /* ----------------------------- properties panel --------------------------------- */

  renderProps() {
    const pane = this.ui.props;
    if (!pane) return;
    const scroll = pane.scrollTop;
    clear(pane);
    const path = this.selected ?? [];
    const node = getNode(this.doc, path);
    if (!node) {
      pane.append(el("p", { class: "lcd-hint", text: this.t("noSelection") }));
      return;
    }
    if (isBandPath(path)) {
      this.renderBandProps(pane, path, node);
      pane.scrollTop = scroll;
      return;
    }
    const kind = nodeKind(node);
    const comp = componentOf(node);
    const type = kind === "page" ? "" : String(comp.type);
    const def = type ? peekComponent(type) : undefined;
    if (type && !def && !this.loadingTypes.has(type)) {
      this.loadingTypes.add(type);
      resolveComponent(type).catch(() => {}).finally(() => {
        this.loadingTypes.delete(type);
        this.renderProps();
      });
    }
    // header
    const h = el("h3");
    h.append(
      el("span", { text: nodeLabel(node, this.t) }),
      el("small", {
        text: kind === "page" ? this.t("pageType") : type,
        style: { color: "var(--cv-color-muted)", "font-weight": "400" },
      }),
    );
    pane.append(h);
    const crumbs = el("div", { class: "lcd-crumbs" });
    const rootBtn = el("button", {
      text: typeLabel(String(this.doc.type), this.t),
      attrs: { type: "button" },
    });
    rootBtn.addEventListener("click", () => this.select(null));
    crumbs.append(rootBtn);
    for (let i = 2; i <= path.length; i += 2) {
      const p = path.slice(0, i);
      const n = getNode(this.doc, p);
      if (!n) continue;
      const b = el("button", { text: nodeLabel(n, this.t), attrs: { type: "button" } });
      b.addEventListener("click", () => this.select(p));
      crumbs.append(el("span", { text: " › " }), b);
    }
    pane.append(crumbs);
    if (path.length) {
      const bar = el("div", { style: { display: "flex", gap: "4px", "margin-bottom": "8px" } });
      const mk = (
        /** @type {string} */ t,
        /** @type {() => void} */ fn,
        /** @type {string} */ id,
      ) => {
        const b = el("button", {
          class: "lcd-btn lcd-icon",
          text: t,
          attrs: { type: "button", "data-action": id },
        });
        b.addEventListener("click", fn);
        bar.append(b);
      };
      mk("↑", () => this.nudge(path, -1), "up");
      mk("↓", () => this.nudge(path, 1), "down");
      mk(this.t("duplicateButton"), () => this.duplicateComponent(path), "dup");
      mk(this.t("removeButton"), () => this.removeComponent(path), "del");
      pane.append(bar);
    }
    if (type && !def) {
      pane.append(el("p", { class: "lcd-hint", text: this.t("schemaLoading") }));
      return;
    }
    const parentNode = path.length ? getNode(this.doc, parentPath(parentPath(path))) : null;
    const groups = formForNode({
      kind,
      node,
      schema: def?.schema,
      parentType: parentNode ? String(parentNode.type) : undefined,
      isRoot: path.length === 0,
    }, this.t);
    const fields = this.fieldsFor(path.length ? path : null);
    const compPath = componentPath(this.doc, path);
    for (const g of groups) {
      const details =
        /** @type {HTMLDetailsElement} */ (el("details", { attrs: { "data-group": g.id } }));
      details.open = this.openGroups.has(g.id);
      details.addEventListener("toggle", () => {
        if (details.open) this.openGroups.add(g.id);
        else this.openGroups.delete(g.id);
      });
      details.append(el("summary", { text: g.label }));
      const box = el("div", { class: "lcd-fields" });
      for (const d of g.fields) {
        const widgetLevel = kind === "widget" && isWidgetKey(d.key);
        const nodePath = widgetLevel ? path : compPath;
        box.append(this.renderField(d, nodePath, fields));
      }
      details.append(box);
      pane.append(details);
    }
    pane.scrollTop = scroll;
  }

  /**
   * Property panel for a band, group or band item.
   * @param {HTMLElement} pane
   * @param {Path} path
   * @param {Node} node
   */
  renderBandProps(pane, path, node) {
    const form = bandFormFor(path, node, this.t);
    const h = el("h3");
    h.append(
      el("span", { text: form.title }),
      el("small", {
        text: form.subtitle,
        style: { color: "var(--cv-color-muted)", "font-weight": "400" },
      }),
    );
    pane.append(h);
    const crumbs = el("div", { class: "lcd-crumbs" });
    const rootBtn = el("button", {
      text: typeLabel(String(this.doc.type), this.t),
      attrs: { type: "button" },
    });
    rootBtn.addEventListener("click", () => this.select(null));
    const bandsBtn = el("button", { text: this.t("bands"), attrs: { type: "button" } });
    bandsBtn.addEventListener("click", () => this.select(["bands"]));
    crumbs.append(rootBtn, el("span", { text: " › " }), bandsBtn);
    const itemsAt = path.indexOf("items");
    if (itemsAt > 0) {
      const bandPath = path.slice(0, itemsAt);
      const b = el("button", {
        text: bandFormFor(bandPath, getNode(this.doc, bandPath) ?? {}, this.t).title,
        attrs: { type: "button" },
      });
      b.addEventListener("click", () => this.select(bandPath));
      crumbs.append(el("span", { text: " › " }), b);
    }
    pane.append(crumbs);
    const editor = this.bandEditor;
    if (editor && itemsAt > 0) {
      const bar = el("div", { style: { display: "flex", gap: "4px", "margin-bottom": "8px" } });
      const mk = (
        /** @type {string} */ t,
        /** @type {() => void} */ fn,
        /** @type {string} */ id,
      ) => {
        const b = el("button", {
          class: "lcd-btn lcd-icon",
          text: t,
          attrs: { type: "button", "data-action": id },
        });
        b.addEventListener("click", fn);
        bar.append(b);
      };
      mk(this.t("duplicateButton"), () => editor.duplicateItem(path), "dup");
      mk(this.t("removeButton"), () => editor.removeItem(path), "del");
      pane.append(bar);
    }
    const fields = this.fieldsFor(null);
    for (const g of form.groups) {
      const details =
        /** @type {HTMLDetailsElement} */ (el("details", { attrs: { "data-group": g.id } }));
      details.open = g.id === "general" || g.id === "data" || g.id === "layout" ||
        this.openGroups.has(g.id);
      details.addEventListener("toggle", () => {
        if (details.open) this.openGroups.add(g.id);
        else this.openGroups.delete(g.id);
      });
      details.append(el("summary", { text: g.label }));
      const box = el("div", { class: "lcd-fields" });
      for (const d of g.fields) box.append(this.renderField(d, path, fields));
      details.append(box);
      pane.append(details);
    }
  }

  /** Adds a starter band layout to a report document, or removes it. */
  toggleBands() {
    if (this.kind !== "report") return;
    if (isPlainObject(this.doc.bands)) {
      const { bands: _b, ...rest } = this.doc;
      this.commit(/** @type {Node} */ (rest), this.t("bandsRemoved"));
      this.select(null);
      return;
    }
    const g = pageGeometry(isPlainObject(this.doc.page) ? this.doc.page : {});
    const bands = defaultBands(this.fieldsFor(null), { contentWidth: g.contentWidth, t: this.t });
    this.commit({ ...this.doc, bands }, this.t("bandsAdded"));
    this.select(["bands"]);
  }

  /**
   * @param {FieldDescriptor} d
   * @param {Path} nodePath
   * @param {FieldInfo[]} fields
   */
  renderField(d, nodePath, fields) {
    const node = getNode(this.doc, nodePath) ?? {};
    const value = readField(node, d.key);
    const wrap = el("div", { class: "lcd-field", attrs: { "data-key": d.key } });
    const label = el("label");
    label.append(el("span", { text: d.label }));
    if (d.help) label.append(el("abbr", { text: "?", attrs: { title: d.help } }));
    const commitValue = (/** @type {unknown} */ raw, /** @type {boolean} */ coalesce) => {
      try {
        const v = coerceInput(d, raw, this.t);
        wrap.querySelector(".lcd-err")?.remove();
        this.setField(nodePath, d.key, v, this.t("fieldChanged", { label: d.label }), coalesce);
      } catch (err) {
        wrap.querySelector(".lcd-err")?.remove();
        wrap.append(el("div", { class: "lcd-err", text: /** @type {Error} */ (err).message }));
      }
    };
    switch (d.control) {
      case "checkbox": {
        const input =
          /** @type {HTMLInputElement} */ (el("input", { attrs: { type: "checkbox" } }));
        input.checked = displayValue(d, value) === true;
        input.addEventListener("change", () => commitValue(input.checked, false));
        wrap.classList.add("lcd-check");
        wrap.append(input, el("label", { text: d.label, attrs: { title: d.help ?? "" } }));
        return wrap;
      }
      case "select":
      case "field": {
        const sel = /** @type {HTMLSelectElement} */ (el("select"));
        sel.append(
          el("option", {
            text: d.control === "field" ? this.t("selectField") : "—",
            attrs: { value: "" },
          }),
        );
        const options = d.control === "field"
          ? fields.map((f) => ({
            value: f.name,
            label: f.measure
              ? this.t("measureField", { name: f.name })
              : f.type === "date"
              ? this.t("dateFieldOption", { name: f.name })
              : f.name,
          }))
          : d.options ?? [];
        for (const o of options) {
          sel.append(el("option", { text: o.label, attrs: { value: String(o.value) } }));
        }
        const current = displayValue(d, value);
        if (current !== "" && !options.some((o) => String(o.value) === String(current))) {
          sel.append(el("option", { text: String(current), attrs: { value: String(current) } }));
        }
        sel.value = String(current);
        sel.addEventListener("change", () => commitValue(sel.value, false));
        wrap.append(label, sel);
        return wrap;
      }
      case "fields": {
        const sel = /** @type {HTMLSelectElement} */ (el("select", {
          attrs: { multiple: "", size: String(Math.min(6, Math.max(3, fields.length))) },
        }));
        const current = Array.isArray(value)
          ? value.map(String)
          : typeof value === "string"
          ? [value]
          : [];
        const names = new Set([...fields.map((f) => f.name), ...current]);
        for (const n of names) {
          const o =
            /** @type {HTMLOptionElement} */ (el("option", { text: n, attrs: { value: n } }));
          o.selected = current.includes(n);
          sel.append(o);
        }
        sel.addEventListener(
          "change",
          () => commitValue([...sel.selectedOptions].map((o) => o.value), false),
        );
        wrap.append(label, sel, el("span", { class: "lcd-hint", text: this.t("multiSelectHint") }));
        return wrap;
      }
      case "textarea":
      case "expr":
      case "json": {
        const ta = /** @type {HTMLTextAreaElement} */ (el("textarea", {
          class: d.control === "textarea" ? "" : "lcd-code",
          attrs: { spellcheck: "false" },
        }));
        ta.value = String(displayValue(d, value));
        if (d.placeholder) ta.placeholder = d.placeholder;
        if (d.control === "json") ta.addEventListener("change", () => commitValue(ta.value, false));
        else ta.addEventListener("input", () => commitValue(ta.value, true));
        wrap.append(label, ta);
        return wrap;
      }
      case "color": {
        const row = el("div", { class: "lcd-inline" });
        const color = /** @type {HTMLInputElement} */ (el("input", { attrs: { type: "color" } }));
        const text = /** @type {HTMLInputElement} */ (el("input", {
          attrs: { type: "text", placeholder: "#2563eb" },
        }));
        const cur = String(displayValue(d, value));
        text.value = cur;
        if (/^#[0-9a-f]{6}$/i.test(cur)) color.value = cur;
        color.addEventListener("input", () => {
          text.value = color.value;
          commitValue(color.value, true);
        });
        text.addEventListener("change", () => commitValue(text.value, false));
        row.append(color, text);
        wrap.append(label, row);
        return wrap;
      }
      case "format": {
        // One shared list per UI language: designers in different locales can share a page.
        const listId = `lcd-format-options-${uiLang(this.ctx.locale)}`;
        if (!document.getElementById(listId)) {
          const dl = el("datalist", { attrs: { id: listId } });
          for (const o of d.options ?? []) {
            dl.append(el("option", { text: o.label, attrs: { value: String(o.value) } }));
          }
          document.body.append(dl);
        }
        const input = /** @type {HTMLInputElement} */ (el("input", {
          attrs: { type: "text", list: listId, placeholder: "number, currency, percent…" },
        }));
        input.value = String(displayValue(d, value));
        input.addEventListener("change", () => commitValue(input.value, false));
        wrap.append(label, input);
        return wrap;
      }
      case "filters":
        wrap.append(label, this.renderFilterBuilder(d, nodePath, fields));
        return wrap;
      case "sort":
        wrap.append(label, this.renderSortBuilder(d, nodePath, fields));
        return wrap;
      case "list":
        wrap.append(label, this.renderListEditor(d, nodePath, fields));
        return wrap;
      case "datasource":
        wrap.append(label, this.renderDatasourcePicker(d, nodePath));
        return wrap;
      case "number": {
        const input = /** @type {HTMLInputElement} */ (el("input", { attrs: { type: "number" } }));
        if (d.min !== undefined) input.min = String(d.min);
        if (d.max !== undefined) input.max = String(d.max);
        if (d.step !== undefined) input.step = String(d.step);
        input.value = String(displayValue(d, value));
        if (d.defaultValue !== undefined) input.placeholder = String(d.defaultValue);
        input.addEventListener("change", () => commitValue(input.value, false));
        wrap.append(label, input);
        return wrap;
      }
      default: {
        const input = /** @type {HTMLInputElement} */ (el("input", { attrs: { type: "text" } }));
        input.value = String(displayValue(d, value));
        if (d.placeholder) input.placeholder = d.placeholder;
        else if (d.defaultValue !== undefined && typeof d.defaultValue !== "object") {
          input.placeholder = String(d.defaultValue);
        }
        input.addEventListener("input", () => commitValue(input.value, true));
        wrap.append(label, input);
        return wrap;
      }
    }
  }

  /**
   * @param {FieldDescriptor} d
   * @param {Path} nodePath
   * @param {FieldInfo[]} fields
   */
  renderFilterBuilder(d, nodePath, fields) {
    const node = getNode(this.doc, nodePath) ?? {};
    const { rows, extra } = toFilterRows(readField(node, d.key));
    const box = el("div", { class: "lcd-rows" });
    const write = () =>
      this.setField(nodePath, d.key, fromFilterRows(rows, extra), this.t("filterChanged"));
    rows.forEach((r, i) => {
      const row = el("div", { class: "lcd-row lcd-filter-row" });
      if (typeof r.expr === "string") {
        const ta = /** @type {HTMLTextAreaElement} */ (el("textarea", {
          class: "lcd-code",
          style: { "grid-column": "1 / span 3", "min-height": "40px" },
        }));
        ta.value = r.expr;
        ta.addEventListener("change", () => {
          r.expr = ta.value;
          write();
        });
        row.append(ta);
      } else {
        const fieldSel = this.fieldSelect(fields, r.field ?? "", (v) => {
          r.field = v;
          write();
        });
        const opSel = /** @type {HTMLSelectElement} */ (el("select"));
        for (const o of FILTER_OPS) {
          opSel.append(el("option", { text: this.t(o.label), attrs: { value: o.value } }));
        }
        opSel.value = r.op ?? "eq";
        const def = FILTER_OPS.find((o) => o.value === opSel.value);
        const valWrap = el("div", { class: "lcd-inline" });
        const v1 = /** @type {HTMLInputElement} */ (el("input", {
          attrs: { type: "text", placeholder: this.t("filterValue") },
        }));
        v1.value = r.value === undefined || r.value === null ? "" : String(r.value);
        v1.addEventListener("change", () => {
          r.value = v1.value;
          write();
        });
        valWrap.append(v1);
        if (def?.arity === 2) {
          const v2 = /** @type {HTMLInputElement} */ (el("input", {
            attrs: { type: "text", placeholder: this.t("filterAnd") },
          }));
          v2.value = r.value2 === undefined || r.value2 === null ? "" : String(r.value2);
          v2.addEventListener("change", () => {
            r.value2 = v2.value;
            write();
          });
          valWrap.append(v2);
        }
        if (def?.arity === 0) valWrap.replaceChildren(el("span", { class: "lcd-hint", text: "—" }));
        opSel.addEventListener("change", () => {
          r.op = opSel.value;
          write();
        });
        row.append(fieldSel, opSel, valWrap);
      }
      const x = el("button", {
        class: "lcd-x",
        text: "✕",
        attrs: { type: "button", title: this.t("remove") },
      });
      x.addEventListener("click", () => {
        rows.splice(i, 1);
        write();
      });
      row.append(x);
      box.append(row);
    });
    if (extra.length) {
      box.append(
        el("div", {
          class: "lcd-hint",
          text: this.t("complexFilters", { count: extra.length }),
        }),
      );
    }
    const addRow = el("div", { class: "lcd-inline" });
    const add = el("button", {
      class: "lcd-add",
      text: this.t("addCondition"),
      attrs: { type: "button", "data-action": "add-filter" },
    });
    add.addEventListener("click", () => {
      rows.push({ field: fields[0]?.name ?? "", op: "eq", value: "" });
      write();
      if (!fields.length) this.renderProps();
    });
    const addExpr = el("button", {
      class: "lcd-add",
      text: this.t("addExpression"),
      attrs: { type: "button" },
    });
    addExpr.addEventListener("click", () => {
      rows.push({ expr: "" });
      this.renderPropsWithRows(d, nodePath, rows, extra);
    });
    addRow.append(add, addExpr);
    box.append(addRow);
    return box;
  }

  /**
   * Re-renders the panel while keeping an empty expression row (which `fromFilterRows` would
   * drop) visible until it has content.
   * @param {FieldDescriptor} d
   * @param {Path} nodePath
   * @param {import("./forms.js").FilterRow[]} rows
   * @param {unknown[]} extra
   */
  renderPropsWithRows(d, nodePath, rows, extra) {
    const value = fromFilterRows(
      rows.map((r) => (typeof r.expr === "string" && !r.expr ? { expr: "true" } : r)),
      extra,
    );
    this.setField(nodePath, d.key, value, this.t("filterAdded"));
  }

  /**
   * @param {FieldInfo[]} fields
   * @param {string} current
   * @param {(v: string) => void} onChange
   */
  fieldSelect(fields, current, onChange) {
    const sel = /** @type {HTMLSelectElement} */ (el("select"));
    sel.append(el("option", { text: this.t("fieldPlaceholder"), attrs: { value: "" } }));
    const names = new Set(fields.map((f) => f.name));
    if (current) names.add(current);
    for (const n of names) sel.append(el("option", { text: n, attrs: { value: n } }));
    sel.value = current;
    sel.addEventListener("change", () => onChange(sel.value));
    return sel;
  }

  /**
   * @param {FieldDescriptor} d
   * @param {Path} nodePath
   * @param {FieldInfo[]} fields
   */
  renderSortBuilder(d, nodePath, fields) {
    const node = getNode(this.doc, nodePath) ?? {};
    const rows = toSortRows(readField(node, d.key));
    const box = el("div", { class: "lcd-rows" });
    const write = () => this.setField(nodePath, d.key, fromSortRows(rows), this.t("sortChanged"));
    rows.forEach((r, i) => {
      const row = el("div", { class: "lcd-row lcd-sort-row" });
      const dir = /** @type {HTMLSelectElement} */ (el("select"));
      dir.append(
        el("option", { text: this.t("ascending"), attrs: { value: "asc" } }),
        el("option", { text: this.t("descending"), attrs: { value: "desc" } }),
      );
      dir.value = r.dir;
      dir.addEventListener("change", () => {
        r.dir = /** @type {"asc"|"desc"} */ (dir.value);
        write();
      });
      const x = el("button", { class: "lcd-x", text: "✕", attrs: { type: "button" } });
      x.addEventListener("click", () => {
        rows.splice(i, 1);
        write();
      });
      row.append(
        this.fieldSelect(fields, r.field, (v) => {
          r.field = v;
          write();
        }),
        dir,
        x,
      );
      box.append(row);
    });
    const add = el("button", {
      class: "lcd-add",
      text: this.t("addSort"),
      attrs: { type: "button", "data-action": "add-sort" },
    });
    add.addEventListener("click", () => {
      rows.push({ field: fields[0]?.name ?? "", dir: "asc" });
      write();
    });
    box.append(add);
    return box;
  }

  /**
   * Generic list editor (columns, series, thresholds, ...).
   * @param {FieldDescriptor} d
   * @param {Path} nodePath
   * @param {FieldInfo[]} fields
   */
  renderListEditor(d, nodePath, fields) {
    const node = getNode(this.doc, nodePath) ?? {};
    const raw = readField(node, d.key);
    /** @type {Record<string, unknown>[]} */
    const items = Array.isArray(raw)
      ? raw.map((it) => (isPlainObject(it) ? { ...it } : { field: String(it) }))
      : [];
    const box = el("div", { class: "lcd-rows" });
    const write = () =>
      this.setField(
        nodePath,
        d.key,
        items.length ? items : undefined,
        this.t("fieldChanged", { label: d.label }),
      );
    items.forEach((item, i) => {
      const card = el("div", { class: "lcd-list-item" });
      const head = el("div", { class: "lcd-list-head" });
      head.append(
        el("span", { text: `${i + 1}.` }),
        el("b", {
          text: String(item.header ?? item.name ?? item.label ?? item.field ?? item.type ?? ""),
        }),
      );
      const mk = (
        /** @type {string} */ t,
        /** @type {() => void} */ fn,
        /** @type {string} */ title,
      ) => {
        const b = el("button", { class: "lcd-x", text: t, attrs: { type: "button", title } });
        b.addEventListener("click", fn);
        head.append(b);
      };
      mk("↑", () => {
        if (i > 0) {
          [items[i - 1], items[i]] = [items[i], items[i - 1]];
          write();
        }
      }, this.t("up"));
      mk("↓", () => {
        if (i < items.length - 1) {
          [items[i + 1], items[i]] = [items[i], items[i + 1]];
          write();
        }
      }, this.t("down"));
      mk("✕", () => {
        items.splice(i, 1);
        write();
      }, this.t("remove"));
      card.append(head);
      const grid = el("div", { class: "lcd-list-grid" });
      for (const f of d.itemFields ?? []) {
        const cell = el("div", { class: "lcd-field" });
        cell.append(el("label", { text: f.label }));
        const cur = displayValue(f, item[f.key]);
        const apply = (/** @type {unknown} */ v) => {
          try {
            const coerced = coerceInput(f, v, this.t);
            if (coerced === undefined) delete item[f.key];
            else item[f.key] = coerced;
            write();
          } catch (err) {
            this.showPanelError(cell, /** @type {Error} */ (err).message);
          }
        };
        if (f.control === "checkbox") {
          const input =
            /** @type {HTMLInputElement} */ (el("input", { attrs: { type: "checkbox" } }));
          input.checked = cur === true;
          input.addEventListener("change", () => apply(input.checked));
          cell.append(input);
        } else if (f.control === "select" || f.control === "field" || f.control === "format") {
          const sel = /** @type {HTMLSelectElement} */ (el("select"));
          sel.append(el("option", { text: "—", attrs: { value: "" } }));
          const opts = f.control === "field"
            ? fields.map((x) => ({ value: x.name, label: x.name }))
            : f.options ?? [];
          for (const o of opts) {
            sel.append(el("option", { text: o.label, attrs: { value: String(o.value) } }));
          }
          if (cur !== "" && !opts.some((o) => String(o.value) === String(cur))) {
            sel.append(el("option", { text: String(cur), attrs: { value: String(cur) } }));
          }
          sel.value = String(cur);
          sel.addEventListener("change", () => apply(sel.value));
          cell.append(sel);
        } else {
          const input = /** @type {HTMLInputElement} */ (el("input", {
            attrs: { type: f.control === "number" ? "number" : "text" },
          }));
          input.value = String(cur);
          input.addEventListener("change", () => apply(input.value));
          cell.append(input);
        }
        grid.append(cell);
      }
      card.append(grid);
      box.append(card);
    });
    const actions = el("div", { class: "lcd-inline" });
    const add = el("button", {
      class: "lcd-add",
      text: this.t("addListItem"),
      attrs: { type: "button", "data-action": "add-item" },
    });
    add.addEventListener("click", () => {
      const first = d.itemFields?.[0];
      const next = /** @type {Record<string, unknown>} */ ({});
      if (first?.control === "field") {
        const unused = fields.find((f) => !items.some((it) => it[first.key] === f.name));
        if (unused) next[first.key] = unused.name;
      }
      items.push(next);
      write();
    });
    actions.append(add);
    if (d.key === "columns" && fields.length) {
      const auto = el("button", {
        class: "lcd-add",
        text: this.t("columnsFromFields"),
        attrs: { type: "button", "data-action": "auto-columns" },
      });
      auto.addEventListener("click", () => {
        items.splice(
          0,
          items.length,
          ...fields.map((f) => ({
            field: f.name,
            header: f.name,
            ...(f.measure ? { type: "number" } : f.type === "date" ? { type: "date" } : {}),
          })),
        );
        write();
      });
      actions.append(auto);
    }
    box.append(actions);
    return box;
  }

  /**
   * @param {FieldDescriptor} d
   * @param {Path} nodePath
   */
  renderDatasourcePicker(d, nodePath) {
    const node = getNode(this.doc, nodePath) ?? {};
    const value = readField(node, d.key);
    const box = el("div", { class: "lcd-rows" });
    const sel = /** @type {HTMLSelectElement} */ (el("select"));
    sel.append(el("option", { text: this.t("documentData"), attrs: { value: "" } }));
    const names = Object.keys(isPlainObject(this.doc.datasources) ? this.doc.datasources : {});
    for (const n of names) sel.append(el("option", { text: n, attrs: { value: n } }));
    sel.append(el("option", { text: this.t("inlineSource"), attrs: { value: "__inline" } }));
    sel.value = typeof value === "string" ? value : isPlainObject(value) ? "__inline" : "";
    const ta = /** @type {HTMLTextAreaElement} */ (el("textarea", { class: "lcd-code" }));
    ta.hidden = sel.value !== "__inline";
    ta.value = isPlainObject(value)
      ? JSON.stringify(value, null, 2)
      : '{\n  "type": "rest",\n  "url": "/api/..."\n}';
    sel.addEventListener("change", () => {
      if (sel.value === "__inline") {
        ta.hidden = false;
        return;
      }
      this.setField(
        nodePath,
        d.key,
        sel.value === "" ? undefined : sel.value,
        this.t("dataSourceChanged"),
      );
    });
    ta.addEventListener("change", () => {
      try {
        const parsed = JSON.parse(ta.value);
        this.setField(nodePath, d.key, parsed, this.t("dataSourceChanged"));
      } catch (err) {
        this.showPanelError(box, /** @type {Error} */ (err).message);
      }
    });
    box.append(sel, ta);
    return box;
  }

  /* --------------------------------- drag & drop ---------------------------------- */

  /**
   * @param {PointerEvent} e
   * @param {{ kind: "new"|"move", entryId?: string, path?: Path, label: string }} info
   */
  startDrag(e, info) {
    if (e.button !== 0 || this.mode !== "design") return;
    e.preventDefault();
    const ghost = el("div", { class: "lcd-ghost", text: info.label });
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    ghost.hidden = true;
    document.body.append(ghost);
    this.drag = { ...info, ghost, target: null, moved: false };
    const startX = e.clientX;
    const startY = e.clientY;
    const move = (/** @type {PointerEvent} */ ev) => {
      const d = this.drag;
      if (!d) return;
      if (!d.moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
      if (!d.moved) {
        d.moved = true;
        ghost.hidden = false;
        this.el?.classList.add("lcd-dragging");
      }
      ghost.style.left = `${ev.clientX}px`;
      ghost.style.top = `${ev.clientY}px`;
      this.updateDropTarget(ev.clientX, ev.clientY);
    };
    const up = (/** @type {PointerEvent} */ ev) => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      const d = this.drag;
      this.drag = null;
      ghost.remove();
      this.el?.classList.remove("lcd-dragging");
      this.clearDropTarget();
      if (!d) return;
      if (!d.moved) {
        // A plain click: palette items add to the current container; grips select.
        if (d.kind === "new" && d.entryId) this.addComponent(d.entryId);
        else if (d.path) this.select(d.path);
        return;
      }
      this.updateDropTarget(ev.clientX, ev.clientY);
      const target = d.target;
      this.clearDropTarget();
      if (target?.classList.contains("lcd-band-area") && d.entryId && this.bandEditor) {
        const entry = libraryEntry(d.entryId);
        if (entry) {
          this.bandEditor.dropComponent(
            target,
            entry.build(this.fieldsFor(null), this.t),
            ev.clientX,
            ev.clientY,
          );
        }
        return;
      }
      if (target) this.drop(d, target);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  updateDropTarget(x, y) {
    const d = this.drag;
    if (!d) return;
    const hit = document.elementFromPoint(x, y);
    /** @type {HTMLElement|null} */
    let target = null;
    if (hit) {
      const zone = /** @type {HTMLElement|null} */ (hit.closest(".lcd-drop"));
      const area = /** @type {HTMLElement|null} */ (hit.closest(".lcd-band-area"));
      if (zone && this.ui.canvas.contains(zone)) target = zone;
      else if (area && d.kind === "new" && this.ui.canvas.contains(area)) target = area;
      else if (this.kind === "dashboard" && this.ui.canvas.contains(hit)) target = this.ui.canvas;
    }
    if (target === d.target) return;
    this.clearDropTarget();
    d.target = target;
    target?.classList.add("lcd-drop-active");
  }

  clearDropTarget() {
    for (const z of this.el?.querySelectorAll(".lcd-drop-active") ?? []) {
      z.classList.remove("lcd-drop-active");
    }
    if (this.drag) this.drag.target = null;
  }

  /**
   * @param {{ kind: "new"|"move", entryId?: string, path?: Path }} d
   * @param {HTMLElement} target
   */
  drop(d, target) {
    /** @type {Path} */
    let parent;
    /** @type {number} */
    let index;
    if (target.classList.contains("lcd-drop")) {
      parent = JSON.parse(target.dataset.parent ?? "[]");
      index = Number(target.dataset.index ?? 0);
    } else {
      parent = this.dashboardListParent();
      const list = getNode(this.doc, parent)?.widgets;
      index = Array.isArray(list) ? list.length : 0;
    }
    if (d.kind === "new" && d.entryId) {
      this.addComponent(d.entryId, parent, index);
      return;
    }
    if (d.kind === "move" && d.path) {
      if (samePath(d.path, parent) || isAncestorPath(d.path, parent)) return;
      try {
        const { doc, path } = moveNode(this.doc, d.path, parent, index, this.t);
        this.commit(doc, this.t("moved"));
        this.select(path);
      } catch (err) {
        this.ctx.reportError(
          toCodlookVizError(err, ErrorCodes.COMPONENT_FAILED, "designer move"),
        );
      }
    }
  }

  /* ---------------------------------- keyboard ----------------------------------- */

  /** @param {KeyboardEvent} e */
  onKeyDown(e) {
    const target = /** @type {HTMLElement} */ (e.target);
    const typing = target &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" ||
        target.isContentEditable);
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
      if (typing && target.tagName === "TEXTAREA" && this.mode === "json") return;
      e.preventDefault();
      this.undo();
    } else if (
      (mod && e.key.toLowerCase() === "y") || (mod && e.shiftKey && e.key.toLowerCase() === "z")
    ) {
      e.preventDefault();
      this.redo();
    } else if (typing) {
      return;
    } else if (isBandPath(this.selected)) {
      return; // the band editor handles its own keys
    } else if ((e.key === "Delete" || e.key === "Backspace") && this.selected) {
      e.preventDefault();
      this.removeComponent();
    } else if (mod && e.key.toLowerCase() === "d" && this.selected) {
      e.preventDefault();
      this.duplicateComponent();
    } else if (e.key === "Escape") {
      this.select(null);
    }
  }
}

/** @param {Node} node */
function isContainerNode(node) {
  return childrenKey(node) !== null && nodeKind(node) !== "widget";
}

/** Keys edited on the widget wrapper rather than its component. @param {string} key */
function isWidgetKey(key) {
  return [
    "title",
    "subtitle",
    "x",
    "y",
    "w",
    "h",
    "minW",
    "minH",
    "maxW",
    "maxH",
    "static",
    "applyFilters",
    "card",
    "visible",
    "id",
  ].includes(key);
}

/**
 * Gives every widget and page an id so the dashboard canvas and the document agree on names.
 * @param {Node} doc
 */
export function ensureIds(doc) {
  let i = 0;
  for (const { node, kind } of walk(doc)) {
    if ((kind === "widget" || kind === "page") && typeof node.id !== "string") {
      node.id = kind === "page" ? `sayfa-${++i}` : `w${i++}`;
    }
  }
  return doc;
}
