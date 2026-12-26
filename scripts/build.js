// Builds the distributable `dist/` folder:
//   dist/codlook-chart/esm/      minified, code-split ES modules (entry index.js, engines as chunks)
//   dist/codlook-chart/bundle/   single-file minified ES module (codlook-chart.min.js)
//   dist/vendor/             copy of vendored third-party builds + licenses (lazy-loaded at runtime)
//   dist/types/              TypeScript declarations generated from the JSDoc (tsc via npm:typescript)
//                            plus specs.d.ts: per-component spec types generated from the JSON schemas
//   dist/integrity.json      SRI (sha384) + sizes for every file in dist
// The relative depth of the bundles matches src/<engine>/, so `../../vendor/` resolves to dist/vendor.
// Usage: deno task build [--no-types]

const ROOT = new URL("../", import.meta.url);
const DIST = new URL("dist/", ROOT);
const TSC = "npm:typescript@5.9.3/bin/tsc";
const skipTypes = Deno.args.includes("--no-types");

/** @param {string[]} args */
async function deno(args) {
  const out = await new Deno.Command(Deno.execPath(), {
    args,
    cwd: ROOT,
    stdout: "piped",
    stderr: "piped",
  }).output();
  if (!out.success) {
    throw new Error(
      `deno ${args.slice(0, 2).join(" ")} failed:\n${new TextDecoder().decode(out.stderr)}`,
    );
  }
  return new TextDecoder().decode(out.stdout);
}

/** @param {URL} dir @returns {AsyncGenerator<URL>} */
async function* walk(dir) {
  for await (const e of Deno.readDir(dir)) {
    const url = new URL(e.name + (e.isDirectory ? "/" : ""), dir);
    if (e.isDirectory) yield* walk(url);
    else yield url;
  }
}

/** @param {URL} from @param {URL} to */
async function copyDir(from, to) {
  await Deno.mkdir(to, { recursive: true });
  for await (const e of Deno.readDir(from)) {
    const src = new URL(e.name + (e.isDirectory ? "/" : ""), from);
    const dst = new URL(e.name + (e.isDirectory ? "/" : ""), to);
    if (e.isDirectory) await copyDir(src, dst);
    else await Deno.copyFile(src, dst);
  }
}

/** @param {Uint8Array} bytes */
async function sri(bytes) {
  const digest = await crypto.subtle.digest("SHA-384", bytes.slice());
  return "sha384-" + btoa(String.fromCharCode(...new Uint8Array(digest)));
}

/** @param {Uint8Array} bytes */
async function gzipSize(bytes) {
  const stream = new Blob([bytes.slice()]).stream().pipeThrough(new CompressionStream("gzip"));
  return (await new Response(stream).arrayBuffer()).byteLength;
}

const t0 = performance.now();
await Deno.remove(DIST, { recursive: true }).catch(() => {});
await Deno.mkdir(new URL("codlook-chart/", DIST), { recursive: true });

console.log("1/5 esm (code-split, minified)");
await deno([
  "bundle",
  "--platform=browser",
  "--code-splitting",
  "--minify",
  "--outdir=dist/codlook-chart/esm",
  "src/index.js",
]);

console.log("2/5 single-file bundle");
await deno([
  "bundle",
  "--platform=browser",
  "--minify",
  "-o",
  "dist/codlook-chart/bundle/codlook-chart.min.js",
  "src/index.js",
]);

console.log("3/5 vendor copy");
await copyDir(new URL("vendor/", ROOT), new URL("vendor/", DIST));

if (skipTypes) console.log("4/5 types skipped (--no-types)");
else {
  console.log("4/5 types (tsc --emitDeclarationOnly + spec types from schemas)");
  await deno(["run", "-A", TSC, "-p", "scripts/tsconfig.types.json"]);
  await deno([
    "run",
    "--allow-read",
    "--allow-write",
    "scripts/types-from-schema.js",
    "dist/types/specs.d.ts",
  ]);
  const indexDts = new URL("types/index.d.ts", DIST);
  const idx = await Deno.readTextFile(indexDts);
  if (!idx.includes("./specs.js")) {
    await Deno.writeTextFile(indexDts, idx + 'export * from "./specs.js";\n');
  }
  // Probe: the generated types must type-check and accept real specs.
  const probeDir = await Deno.makeTempDir({ prefix: "codlook-chart-types-" });
  const probe = `${probeDir}/probe.ts`;
  await Deno.writeTextFile(
    probe,
    `import type { ChartSpec, CodlookChartSpec, PivotSpec, RestDataSourceSpec } from "${
      new URL("types/index.d.ts", DIST).pathname.replace(/^\/([A-Za-z]:)/, "$1")
    }";
const chart: ChartSpec = { type: "chart", chart: "bar", xField: "ay", yField: "tutar", data: [] };
const pivot: PivotSpec = { type: "pivot", rows: "bolge", values: [{ field: "tutar", fn: "sum" }] };
const ds: RestDataSourceSpec = { type: "rest", url: "/api/sales" };
const all: CodlookChartSpec[] = [chart, pivot];
console.log(all.length, ds.url);
`,
  );
  await deno([
    "run",
    "-A",
    TSC,
    "--noEmit",
    "--strict",
    "--skipLibCheck",
    "--target",
    "ES2022",
    "--module",
    "ESNext",
    "--moduleResolution",
    "Bundler",
    probe,
  ]);
  await Deno.remove(probeDir, { recursive: true }).catch(() => {});
}

console.log("5/5 integrity");
/** @type {Record<string, { bytes: number, gzip: number, integrity: string }>} */
const files = {};
let total = 0, totalGz = 0;
for await (const url of walk(DIST)) {
  const rel = decodeURIComponent(url.href.slice(DIST.href.length));
  if (rel === "integrity.json") continue;
  const bytes = await Deno.readFile(url);
  const gz = /\.(js|mjs|css|json|geojson|d\.ts|md|txt)$/.test(rel) ? await gzipSize(bytes) : 0;
  files[rel] = { bytes: bytes.byteLength, gzip: gz, integrity: await sri(bytes) };
  if (!rel.startsWith("vendor/")) {
    total += bytes.byteLength;
    totalGz += gz;
  }
}
const version = JSON.parse(await Deno.readTextFile(new URL("package.json", ROOT))).version;
await Deno.writeTextFile(
  new URL("integrity.json", DIST),
  JSON.stringify(
    {
      name: "codlook-chart",
      version,
      generatedAt: new Date().toISOString(),
      algorithm: "sha384",
      files,
    },
    null,
    2,
  ) + "\n",
);
const kb = (/** @type {number} */ n) => (n / 1024).toFixed(1);
const esm = Object.entries(files).filter(([k]) => k.startsWith("codlook-chart/esm/"));
const esmBytes = esm.reduce((s, [, v]) => s + v.bytes, 0);
const esmGz = esm.reduce((s, [, v]) => s + v.gzip, 0);
const single = files["codlook-chart/bundle/codlook-chart.min.js"];
const types = Object.keys(files).filter((k) => k.endsWith(".d.ts")).length;
console.log(`
dist/codlook-chart/esm      ${esm.length} files   ${kb(esmBytes)} KB   ${kb(esmGz)} KB gzip
dist/codlook-chart/bundle   codlook-chart.min.js   ${kb(single.bytes)} KB   ${
  kb(single.gzip)
} KB gzip
dist/types              ${types} .d.ts files
dist (vendor hariç)     ${kb(total)} KB   ${kb(totalGz)} KB gzip
done in ${Math.round(performance.now() - t0)} ms`);
