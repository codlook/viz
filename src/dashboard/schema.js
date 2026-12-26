// JSON schema for the "dashboard" component: a grid of widgets (any registered component),
// optional pages, templates, a global filter bar, cross filtering, refresh and layout storage.

export const FILTER_TYPES =
  /** @type {string[]} */ (["select", "multiselect", "text", "number", "date", "daterange"]);

export const widgetSchema = {
  type: "object",
  properties: {
    id: { type: "string" },
    title: { type: ["string", "null"] },
    subtitle: { type: ["string", "null"] },
    x: { type: "integer", minimum: 0 },
    y: { type: "integer", minimum: 0 },
    w: { type: "integer", minimum: 1 },
    h: { type: "integer", minimum: 1 },
    minW: { type: "integer", minimum: 1 },
    minH: { type: "integer", minimum: 1 },
    maxW: { type: "integer", minimum: 1 },
    maxH: { type: "integer", minimum: 1 },
    static: { type: "boolean", description: "Cannot be moved, resized or removed." },
    template: { type: "string", description: "Name of a dashboard template to merge." },
    with: { type: "object", description: "Values for `{{ tpl.* }}` placeholders in the template." },
    component: { type: "object", required: ["type"] },
    applyFilters: {
      type: "boolean",
      description: "Inject dashboard filters into this widget. Default true.",
    },
    card: { type: "boolean" },
    menu: { type: "boolean" },
    visible: { type: ["boolean", "string"] },
  },
};

export const filterSchema = {
  type: "object",
  required: ["field"],
  properties: {
    field: {
      type: "string",
      minLength: 1,
      description: "Filter key in `filters.*` and the row field it applies to.",
    },
    label: { type: "string" },
    type: { type: "string", enum: FILTER_TYPES, default: "select" },
    options: { type: "array" },
    optionsFrom: {
      type: "object",
      properties: {
        datasource: { type: "string" },
        field: { type: "string" },
        label: { type: "string" },
      },
    },
    default: {},
    placeholder: { type: "string" },
    op: {
      type: "string",
      enum: ["eq", "gte", "lte", "gt", "lt", "contains"],
      description: "Comparison for number/text filters.",
    },
    from: {
      type: "string",
      description: "daterange: filter key for the start (default `<field>From`).",
    },
    to: { type: "string", description: "daterange: filter key for the end (default `<field>To`)." },
    presets: { type: ["boolean", "array"] },
    apply: {
      type: ["boolean", "string"],
      description:
        'false: expose in scope only; "auto" (default): inject into widgets whose rows have the field; true: always inject.',
    },
    width: { type: ["number", "string"] },
    allowEmpty: { type: "boolean" },
  },
};

export const pageSchema = {
  type: "object",
  required: ["id", "widgets"],
  properties: {
    id: { type: "string", minLength: 1 },
    title: { type: "string" },
    widgets: { type: "array", items: widgetSchema },
  },
};

export const schema = {
  type: "object",
  properties: {
    type: { const: "dashboard" },
    columns: { type: "integer", minimum: 1, maximum: 48, default: 12 },
    rowHeight: { type: "number", minimum: 8, default: 72 },
    gap: { type: "number", minimum: 0, default: 12 },
    breakpoints: {
      type: "array",
      description: "Column overrides by container width, e.g. [{ maxWidth: 640, columns: 1 }].",
      items: { type: "object", required: ["maxWidth", "columns"] },
      default: [{ maxWidth: 640, columns: 1 }, { maxWidth: 1024, columns: 6 }],
    },
    compact: { type: "boolean", default: true },
    editable: { type: "boolean", default: false },
    widgets: { type: "array", items: widgetSchema },
    pages: { type: "array", items: pageSchema },
    page: { type: "string", description: "Initial page id." },
    templates: { type: "object" },
    filters: { type: "array", items: filterSchema },
    filterBar: {
      type: "object",
      properties: {
        position: { type: "string", enum: ["top", "none"], default: "top" },
        sticky: { type: "boolean", default: false },
        chips: { type: "boolean", default: true },
        clearLabel: { type: "string", description: "Default follows the render locale." },
      },
    },
    crossFilter: {
      type: ["boolean", "object"],
      default: true,
      description: "Chart/map clicks toggle a dashboard filter on the clicked field.",
    },
    refresh: { type: "number", minimum: 0, description: "Refetch every widget every N ms." },
    toolbar: {
      type: ["boolean", "object"],
      properties: {
        edit: { type: "boolean", default: true },
        refresh: { type: "boolean", default: true },
        save: { type: "boolean", default: true },
        reset: { type: "boolean", default: true },
        export: { type: "boolean", default: true },
        fullscreen: { type: "boolean", default: true },
      },
    },
    storage: {
      type: "object",
      properties: {
        key: { type: "string", minLength: 1 },
        mode: { type: "string", enum: ["local", "session", "none"], default: "local" },
      },
    },
    inheritData: { type: "boolean", default: true },
    emptyText: { type: "string", description: "Default follows the render locale." },
    strings: { type: "object" },
  },
};
