// JSON schema of the "designer" component: a visual editor whose output is a Codlook Chart spec.

export const schema = {
  type: "object",
  properties: {
    type: { const: "designer" },
    document: {
      type: "object",
      description:
        "Spec being edited (report, dashboard or a single component). Default: empty report.",
    },
    kind: {
      type: "string",
      enum: ["report", "dashboard", "component"],
      description: "Starting document kind when `document` is omitted.",
      default: "report",
    },
    mode: { type: "string", enum: ["design", "preview", "json"], default: "design" },
    height: { type: ["number", "string"], default: "calc(100vh - 32px)" },
    storage: {
      type: ["object", "boolean"],
      description: "Autosave the document: { key, mode: 'local'|'session' } or false.",
    },
    library: {
      type: "object",
      description: "Palette filter: { include: [ids], exclude: [ids] } over the built-in library.",
      properties: {
        include: { type: "array", items: { type: "string" } },
        exclude: { type: "array", items: { type: "string" } },
      },
    },
    panels: {
      type: "object",
      description: "Hide side panels: { palette, outline, data, properties } booleans.",
      properties: {
        palette: { type: "boolean", default: true },
        outline: { type: "boolean", default: true },
        data: { type: "boolean", default: true },
        properties: { type: "boolean", default: true },
      },
    },
    sampleLimit: {
      type: "integer",
      default: 500,
      description: "Rows fetched from remote sources for field inference and the design canvas.",
    },
    renderOptions: { type: "object", description: "Options passed to the preview renderer." },
  },
};
