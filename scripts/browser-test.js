// Runs the browser test suite (tests/index.html) in headless Chromium and fails on any failure.
// Starts its own static server on a free port, so nothing else needs to be running.
// Usage: deno task test:browser [--budget=1800000] [--url=/tests/] [--keep] [--record-visual]
//        deno task test:browser "--url=/tests/?trace=1"  → prints the tests that use most time
//                               [--visual-soft]
//   --record-visual runs the suite in recording mode and writes tests/visual/baselines.headless.js
//   --visual-soft   reports visual-regression mismatches as warnings instead of failures (for a
//                   machine whose fonts/rasterizer differ from the recorded baselines, e.g. CI)
//   CODLOOK_VIZ_BROWSER=/path/to/chrome overrides browser discovery.

import { serve } from "./serve.js";
import { findBrowser, headlessArgs, parseArgs } from "./chromium.js";

const args = parseArgs(Deno.args);
// Virtual-time budget: the suite consumes ~380 s of virtual time (`--url=/tests/?trace=1` lists the
// consumers; the image and barcode rasterisation tests vary between runs), so 600 s stopped the run
// early now and then with "No summary found". A hung page still exits quickly: with nothing
// scheduled, virtual time jumps straight to the end of the budget, so headroom costs no wall time.
const budget = Number(args.budget ?? 1800000);
const record = args["record-visual"] === "true";
const soft = args["visual-soft"] === "true";
const base = args.url ?? "/tests/";
const path = `${base}${base.includes("?") ? "&" : "?"}visual-profile=headless${
  record ? "&visual=record" : soft ? "&visual=soft" : ""
}`;

/**
 * @param {Record<string, any>} sig
 * @param {string} env
 */
function baselinesModule(sig, env) {
  const lines = [];
  for (const [k, v] of Object.entries(sig)) {
    if (v.kind === "image") {
      const rows = [];
      for (let i = 0; i < v.pixels.length; i += 32) {
        rows.push("      " + v.pixels.slice(i, i + 32).join(", ") + ",");
      }
      lines.push(
        `  "${k}": {\n    kind: "image",\n    // deno-fmt-ignore\n    pixels: [\n${
          rows.join("\n")
        }\n    ],\n  },`,
      );
    } else lines.push(`  "${k}": { kind: "dom", hash: "${v.hash}", nodes: ${v.nodes} },`);
  }
  return `// Visual regression baselines for ${env}. Generated on ${
    new Date().toISOString().slice(0, 10)
  }.
// Regenerate with: deno task test:browser --record-visual
/** @type {Record<string, { kind: "image", pixels: number[] } | { kind: "dom", hash: string, nodes: number }>} */
export const BASELINES = {
${lines.join("\n")}
};
`;
}

/** @param {string} html */
function textOf(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/(li|p|h[1-6]|div|pre)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

const browser = await findBrowser();
if (!browser) {
  console.error("No Chromium-based browser found. Set CODLOOK_VIZ_BROWSER=/path/to/chrome.");
  Deno.exit(2);
}
const server = serve(0);
const url = `http://127.0.0.1:${server.addr.port}${path}${
  path.includes("?") ? "&" : "?"
}r=${Date.now()}`;
const profile = await Deno.makeTempDir({ prefix: "codlook-viz-browser-" });
console.log(`browser: ${browser}\nurl: ${url}\nvirtual time budget: ${budget} ms`);
const started = performance.now();
const run = await new Deno.Command(browser, {
  args: [
    ...headlessArgs({ profile }),
    `--virtual-time-budget=${budget}`,
    "--dump-dom",
    url,
  ],
  stdout: "piped",
  stderr: "piped",
}).output();
await server.shutdown();
if (!args.keep) await Deno.remove(profile, { recursive: true }).catch(() => {});
const html = new TextDecoder().decode(run.stdout);
if (record) {
  const warn = html.match(/<pre id="cv-visual-warnings"[^>]*>([\s\S]*?)<\/pre>/);
  if (warn) {
    const list = JSON.parse(textOf(warn[1]));
    for (const w of list) console.log(`⚠ visual (soft): ${w}`);
  }
  const m = html.match(/<pre id="cv-visual-signatures"[^>]*>([\s\S]*?)<\/pre>/);
  if (!m) {
    console.error("recording requested but no signatures found in the page");
    Deno.exit(1);
  }
  const { signatures } = JSON.parse(textOf(m[1]));
  await Deno.writeTextFile(
    new URL("../tests/visual/baselines.headless.js", import.meta.url),
    baselinesModule(signatures, "headless Chromium (deno task test:browser --record-visual)"),
  );
  console.log(
    `wrote tests/visual/baselines.headless.js (${Object.keys(signatures).length} baselines)`,
  );
}
const text = textOf(html);
const summary = text.match(/(\d+) passed, (\d+) failed, (\d+) total/);
if (!summary) {
  console.error(
    new TextDecoder().decode(run.stderr).split("\n").filter((l) => /ERROR|error/.test(l)).slice(-5)
      .join("\n"),
  );
  console.error(
    `No summary found after ${
      Math.round(performance.now() - started)
    } ms; page text (first 400 chars):\n${
      text.trim().slice(0, 400)
    }\n…\nlast 1200 chars (the test in progress is the one after the last ✓/✗):\n${
      text.trim().slice(-1200)
    }`,
  );
  Deno.exit(1);
}
// With ?trace=1 in --url the harness appends "[N ms]" per test: list the biggest consumers of
// (virtual) time, which is what exhausts --virtual-time-budget.
const traced = [...text.matchAll(/[✓✗] ([^\n]*?) \[(\d+) ms\]/g)]
  .map((m) => ({ name: m[1], ms: Number(m[2]) })).sort((a, b) => b.ms - a.ms);
if (traced.length) {
  const total = traced.reduce((s, t) => s + t.ms, 0);
  console.log(`trace: ${traced.length} tests, ${total} ms virtual time in total; slowest:`);
  for (const t of traced.slice(0, 12)) console.log(`  ${String(t.ms).padStart(7)} ms  ${t.name}`);
}
const failed = Number(summary[2]);
const failures = text.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("✗"));
console.log(`${summary[0]} (wall ${Math.round(performance.now() - started)} ms)`);
for (const f of failures) console.log(f.slice(0, 600));
Deno.exit(failed === 0 && failures.length === 0 ? 0 : 1);
