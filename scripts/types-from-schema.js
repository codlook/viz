// Generates TypeScript spec types from the JSON schemas the runtime validates against, so the
// published `.d.ts` can narrow `render()` specs per component (ChartSpec, TableSpec, ...). The
// schemas are the single source of truth: no hand-written type can drift from validation.
// Usage: deno run --allow-read --allow-write scripts/types-from-schema.js <out.d.ts>

/** @typedef {import("../src/core/schema.js").Schema} Schema */

const INDENT = "  ";

/** @param {string} type */
export function pascal(type) {
  return type.split(/[^a-z0-9]+/i).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");
}

/** @param {string} key */
function propName(key) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

/**
 * @param {string} base
 * @param {Schema} s
 * @param {string} indent
 */
function primitive(base, s, indent) {
  switch (base) {
    case "string":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "array":
      return s.items ? `Array<${tsType(s.items, indent)}>` : "unknown[]";
    case "object":
      return s.properties ? objectType(s, indent) : "Record<string, unknown>";
    default:
      return "unknown";
  }
}

/**
 * @param {Schema} s
 * @param {string} indent
 */
function objectType(s, indent) {
  const inner = indent + INDENT;
  const required = new Set(s.required ?? []);
  const lines = Object.entries(s.properties ?? {}).map(([k, p]) => {
    const doc = docComment(p, inner);
    return `${doc}${inner}${propName(k)}${required.has(k) ? "" : "?"}: ${tsType(p, inner)};`;
  });
  const extra = s.additionalProperties === undefined || s.additionalProperties === true
    ? `${inner}[key: string]: unknown;`
    : s.additionalProperties && typeof s.additionalProperties === "object"
    ? `${inner}[key: string]: ${tsType(s.additionalProperties, inner)};`
    : "";
  return `{\n${[...lines, extra].filter(Boolean).join("\n")}\n${indent}}`;
}

/**
 * @param {Schema} s
 * @param {string} indent
 */
function docComment(s, indent) {
  /** @type {string[]} */
  const parts = [];
  if (s.description) parts.push(String(s.description).replace(/\*\//g, "* /"));
  if (s.default !== undefined) parts.push(`@default ${JSON.stringify(s.default)}`);
  if (s.minimum !== undefined) parts.push(`@minimum ${s.minimum}`);
  if (s.maximum !== undefined) parts.push(`@maximum ${s.maximum}`);
  if (!parts.length) return "";
  return `${indent}/** ${parts.join(" ")} */\n`;
}

/**
 * JSON schema → TypeScript type expression.
 * @param {Schema} s
 * @param {string} [indent]
 * @returns {string}
 */
export function tsType(s, indent = "") {
  if (s.const !== undefined) return JSON.stringify(s.const);
  if (Array.isArray(s.enum)) return s.enum.map((v) => JSON.stringify(v)).join(" | ") || "never";
  const alts = s.oneOf ?? s.anyOf;
  if (alts) return alts.map((a) => tsType(a, indent)).join(" | ");
  if (s.allOf) return s.allOf.map((a) => tsType(a, indent)).join(" & ");
  const types = Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
  if (!types.length) {
    if (s.properties) return objectType(s, indent);
    if (s.items) return `Array<${tsType(s.items, indent)}>`;
    return "unknown";
  }
  return [...new Set(types.map((t) => primitive(t, s, indent)))].join(" | ");
}

/**
 * @param {string} name
 * @param {Schema} schema
 * @param {{ extends?: string, omit?: string[], description?: string }} [o]
 */
export function interfaceFor(name, schema, o = {}) {
  const omit = new Set(o.omit ?? []);
  const required = new Set(schema.required ?? []);
  const lines = Object.entries(schema.properties ?? {}).filter(([k]) => !omit.has(k)).map(
    ([k, p]) =>
      `${docComment(p, INDENT)}${INDENT}${propName(k)}${required.has(k) ? "" : "?"}: ${
        tsType(p, INDENT)
      };`,
  );
  const head = o.description ? `/** ${o.description} */\n` : "";
  const ext = o.extends ? ` extends ${o.extends}` : "";
  return `${head}export interface ${name}${ext} {\n${lines.join("\n")}\n}\n`;
}

/**
 * @param {{ base: Schema, components: Record<string, { schema: Schema, description?: string }>, dataSources: Record<string, Schema> }} input
 * @returns {string}
 */
export function generateSpecTypes(input) {
  /** @type {string[]} */
  const out = [
    "// Generated from the runtime JSON schemas by scripts/types-from-schema.js. Do not edit.",
    "",
    interfaceFor("BaseSpec", input.base, {
      description: "Keys every component accepts (validated by the base schema).",
    }),
  ];
  const names = [];
  for (const type of Object.keys(input.components).sort()) {
    const def = input.components[type];
    const name = `${pascal(type)}Spec`;
    names.push(name);
    const props = { ...(def.schema.properties ?? {}) };
    delete props.type;
    out.push(
      interfaceFor(name, { ...def.schema, properties: props }, {
        extends: "BaseSpec",
        description: def.description,
      }).replace(
        `export interface ${name} extends BaseSpec {\n`,
        `export interface ${name} extends BaseSpec {\n${INDENT}type: ${JSON.stringify(type)};\n`,
      ),
    );
  }
  out.push(
    `/** Any component spec accepted by render(). */\nexport type CodlookVizSpec = ${
      names.join(" | ")
    };\n`,
  );
  const dsNames = [];
  for (const type of Object.keys(input.dataSources).sort()) {
    const name = `${pascal(type)}DataSourceSpec`;
    dsNames.push(name);
    const schema = input.dataSources[type];
    const props = { ...(schema.properties ?? {}) };
    delete props.type;
    out.push(
      interfaceFor(name, { ...schema, properties: props }).replace(
        `export interface ${name} {\n`,
        `export interface ${name} {\n${INDENT}type: ${JSON.stringify(type)};\n`,
      ),
    );
  }
  if (dsNames.length) out.push(`export type DataSourceSpec = ${dsNames.join(" | ")};\n`);
  return out.join("\n");
}

/** Loads every registered component and data source schema from the library. */
export async function collectSchemas() {
  const lib = await import("../src/index.js");
  /** @type {Record<string, { schema: Schema, description?: string }>} */
  const components = {};
  for (const type of lib.listComponents()) {
    const def = await lib.resolveComponent(type);
    components[type] = { schema: def.schema, description: def.description };
  }
  /** @type {Record<string, Schema>} */
  const dataSources = {};
  for (const type of ["rest", "graphql", "websocket", "file", "odata"]) {
    const adapter = await lib.resolveDataSource(type);
    if (adapter.schema) dataSources[type] = adapter.schema;
  }
  return { base: lib.BASE_SCHEMA, components, dataSources };
}

if (import.meta.main) {
  const outPath = Deno.args[0];
  if (!outPath) {
    console.error("usage: types-from-schema.js <out.d.ts>");
    Deno.exit(2);
  }
  const text = generateSpecTypes(await collectSchemas());
  await Deno.writeTextFile(outPath, text);
  console.log(`wrote ${outPath} (${text.split("\n").length} lines)`);
}
