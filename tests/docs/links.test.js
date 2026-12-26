// Every relative link in the portal pages, the root markdown files and the HTML entry pages must
// point at a file that exists. Links in markdown are resolved the way the portal resolves them:
// relative to the source file (docs/guides/examples.md → ../../examples/charts.html).
import { assert, test } from "../harness.js";
import { PAGES, sourceFor } from "../../docs/assets/pages.js";

const ROOT = new URL("../../", import.meta.url);
const DOCS = new URL("docs/", ROOT);
const EXTRA = [
  "README.md",
  "README.tr.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "SECURITY.md",
  "ARCHITECTURE.md",
  "ROADMAP.md",
  "RELEASE-NOTES.md",
  "CHANGELOG.md",
  "LICENSE-AUDIT.md",
  "reports/COMPARISON.md",
  "index.html",
  "examples/index.html",
  "examples/core.html",
  "benchmarks/index.html",
  "tests/index.html",
  "docs/index.html",
];

/** @param {string} text */
function hrefsIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) out.add(m[1]);
  for (const m of text.matchAll(/"href":\s*"([^"]+)"/g)) out.add(m[1]);
  for (const m of text.matchAll(/\b(?:href|src)="([^"]+)"/g)) out.add(m[1]);
  return [...out];
}

/** @param {URL} url */
async function exists(url) {
  try {
    const st = await Deno.stat(url);
    if (st.isFile) return true;
    if (st.isDirectory) return (await Deno.stat(new URL("index.html", url + "/"))).isFile;
  } catch {
    // fall through
  }
  return false;
}

test("docs: every relative link in pages, root markdown and entry pages resolves to a file", async () => {
  if (typeof Deno === "undefined") return;
  const ids = new Set(PAGES.map((p) => p.id));
  /** @type {URL[]} */
  const files = [];
  for (const p of PAGES) {
    files.push(new URL(p.source, DOCS));
    if (p.source.startsWith("guides/")) files.push(new URL(sourceFor(p, "en"), DOCS));
  }
  for (const f of EXTRA) files.push(new URL(f, ROOT));
  /** @type {string[]} */
  const broken = [];
  let checked = 0;
  for (const file of files) {
    let text;
    try {
      text = await Deno.readTextFile(file);
    } catch {
      broken.push(`missing source ${file.pathname}`);
      continue;
    }
    for (const href of hrefsIn(text)) {
      checked++;
      if (/^(https?:|mailto:|data:)/.test(href)) continue;
      if (href.startsWith("#/")) {
        if (!ids.has(href.slice(2).split("/")[0])) broken.push(`${href} ← ${file.pathname}`);
        continue;
      }
      if (href.startsWith("#")) continue;
      const path = href.split("#")[0].split("?")[0];
      if (!path) continue;
      // dist/ is build output (deno task build), absent in a fresh checkout; pages hide those links at runtime.
      if (/^(\.\/)?dist\//.test(path)) continue;
      const target = path.startsWith("/") ? new URL(path.slice(1), ROOT) : new URL(path, file);
      if (!(await exists(target))) broken.push(`${href} ← ${file.pathname}`);
    }
  }
  assert.ok(checked > 50, `checked ${checked} links`);
  assert.deepEqual(broken, [], `broken links:\n${broken.join("\n")}`);
});
