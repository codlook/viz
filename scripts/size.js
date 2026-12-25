// Reports byte size of every source module and of each vendor package so bundle growth is visible.
// Usage: deno run --allow-read scripts/size.js [--max-core-kb N]

const ROOT = new URL("../", import.meta.url);
// Budget is for unminified, commented source; minified size is reported separately in benchmarks.
const maxCoreKb = Number(Deno.args[Deno.args.indexOf("--max-core-kb") + 1]) || 200;

/**
 * gzip size: what a static host with compression actually sends over the wire.
 * @param {Uint8Array} bytes
 */
async function gzipSize(bytes) {
  const stream = new Blob([bytes.slice()]).stream().pipeThrough(new CompressionStream("gzip"));
  return (await new Response(stream).arrayBuffer()).byteLength;
}

/** @param {URL} dir @returns {Promise<{path: string, bytes: number, gzip: number}[]>} */
async function walk(dir) {
  /** @type {{path: string, bytes: number, gzip: number}[]} */
  const out = [];
  for await (const entry of Deno.readDir(dir)) {
    const url = new URL(entry.name + (entry.isDirectory ? "/" : ""), dir);
    if (entry.isDirectory) out.push(...(await walk(url)));
    else if (/\.(m?js|css)$/.test(entry.name)) {
      const data = await Deno.readFile(url);
      out.push({
        path: url.pathname.slice(ROOT.pathname.length),
        bytes: data.byteLength,
        gzip: await gzipSize(data),
      });
    }
  }
  return out;
}

/** @param {number} n */
const kb = (n) => (n / 1024).toFixed(1).padStart(8) + " KB";

/** @type {Map<string, { bytes: number, gzip: number }>} */
const groups = new Map();
for (const f of await walk(new URL("src/", ROOT))) {
  const g = f.path.split("/")[1];
  const cur = groups.get(g) ?? { bytes: 0, gzip: 0 };
  groups.set(g, { bytes: cur.bytes + f.bytes, gzip: cur.gzip + f.gzip });
}
console.log("src/ (unminified source)            raw        gzip");
let total = 0, totalGz = 0;
for (const [g, b] of [...groups].sort()) {
  console.log(`  ${g.padEnd(14)}${kb(b.bytes)}${kb(b.gzip)}`);
  total += b.bytes;
  totalGz += b.gzip;
}
console.log(`  ${"total".padEnd(14)}${kb(total)}${kb(totalGz)}`);

/** @type {Map<string, { bytes: number, gzip: number }>} */
const vendor = new Map();
try {
  for (const f of await walk(new URL("vendor/", ROOT))) {
    const g = f.path.split("/")[1];
    const cur = vendor.get(g) ?? { bytes: 0, gzip: 0 };
    vendor.set(g, { bytes: cur.bytes + f.bytes, gzip: cur.gzip + f.gzip });
  }
  console.log("\nvendor/ (third-party browser builds)          raw        gzip");
  for (const [g, b] of [...vendor].sort()) {
    console.log(`  ${g.padEnd(24)}${kb(b.bytes)}${kb(b.gzip)}`);
  }
} catch {
  console.log("\nvendor/ not synced yet");
}

const coreKb = (groups.get("core")?.bytes ?? 0) / 1024;
if (coreKb > maxCoreKb) {
  console.error(`\nsrc/core exceeds budget: ${coreKb.toFixed(1)} KB > ${maxCoreKb} KB`);
  Deno.exit(1);
}
