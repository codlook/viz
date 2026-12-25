// Runs the browser test suite (tests/index.html) in headless Chromium and fails on any failure.
// Starts its own static server on a free port, so nothing else needs to be running.
// Usage: deno task test:browser [--budget=120000] [--url=/tests/] [--keep] [--record-visual]
//   --record-visual runs the suite in recording mode and writes tests/visual/baselines.headless.js
//   LOOKCHART_BROWSER=/path/to/chrome overrides browser discovery.

import { serve } from "./serve.js";

const args = Object.fromEntries(
  Deno.args.filter((a) => a.startsWith("--")).map((a) => {
    const [k, v] = a.slice(2).split("=");
    return [k, v ?? "true"];
  }),
);
const budget = Number(args.budget ?? 120000);
const record = args["record-visual"] === "true";
const base = args.url ?? "/tests/";
const path = `${base}${base.includes("?") ? "&" : "?"}visual-profile=headless${
  record ? "&visual=record" : ""
}`;

const CANDIDATES = [
  Deno.env.get("LOOKCHART_BROWSER"),
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
  "microsoft-edge",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
].filter((c) => typeof c === "string" && c.length > 0);

/** @param {string} cmd */
async function works(cmd) {
  try {
    const out = await new Deno.Command(cmd, {
      args: ["--version"],
      stdout: "piped",
      stderr: "null",
    })
      .output();
    return out.success;
  } catch {
    return false;
  }
}

async function findBrowser() {
  for (const c of CANDIDATES) if (await works(/** @type {string} */ (c))) return c;
  return null;
}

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
  console.error("No Chromium-based browser found. Set LOOKCHART_BROWSER=/path/to/chrome.");
  Deno.exit(2);
}
const server = serve(0);
const url = `http://127.0.0.1:${server.addr.port}${path}${
  path.includes("?") ? "&" : "?"
}r=${Date.now()}`;
const profile = await Deno.makeTempDir({ prefix: "lookchart-browser-" });
console.log(`browser: ${browser}\nurl: ${url}\nvirtual time budget: ${budget} ms`);
const started = performance.now();
const run = await new Deno.Command(browser, {
  args: [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--no-first-run",
    "--disable-extensions",
    "--hide-scrollbars",
    "--window-size=1400,1000",
    "--font-render-hinting=none",
    `--user-data-dir=${profile}`,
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
  const m = html.match(/<pre id="lc-visual-signatures"[^>]*>([\s\S]*?)<\/pre>/);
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
    } ms; page text (first 800 chars):\n${text.trim().slice(0, 800)}`,
  );
  Deno.exit(1);
}
const failed = Number(summary[2]);
const failures = text.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("✗"));
console.log(`${summary[0]} (wall ${Math.round(performance.now() - started)} ms)`);
for (const f of failures) console.log(f.slice(0, 600));
Deno.exit(failed === 0 && failures.length === 0 ? 0 : 1);
