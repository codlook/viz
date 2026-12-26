// Captures the screenshots used by README.md and the landing page with headless Chromium, against
// a server started on a free port (mock API included, so the dashboard example has data).
// Usage: deno task shots [--only=charts,dashboard] [--width=1280] [--height=800]
import { serve } from "./serve.js";
import { findBrowser, headlessArgs, parseArgs } from "./chromium.js";

const args = parseArgs(Deno.args);
const width = Number(args.width ?? 1280);
const height = Number(args.height ?? 800);
/** @type {Record<string, { path: string, wait: number, width?: number, height?: number, out?: string }>} */
const SHOTS = {
  "brand-social": {
    path: "/docs/assets/brand/?view=social",
    wait: 1500,
    width: 1280,
    height: 640,
    out: "../docs/assets/brand/social.png",
  },
  "brand-icon": {
    path: "/docs/assets/brand/?view=icon",
    wait: 1500,
    width: 512,
    height: 512,
    out: "../docs/assets/brand/icon-512.png",
  },
  docs: { path: "/docs/#/chart-engine", wait: 4000 },
  charts: { path: "/examples/charts.html", wait: 4000 },
  datagrid: { path: "/examples/datagrid.html", wait: 4000 },
  dashboard: { path: "/examples/dashboard.html", wait: 6000 },
  reports: { path: "/examples/reports.html", wait: 4000 },
  maps: { path: "/examples/maps.html", wait: 6000 },
  designer: { path: "/examples/designer.html", wait: 5000 },
  finance: { path: "/examples/finance.html", wait: 4000 },
  datasource: { path: "/examples/datasource.html", wait: 6000 },
  core: { path: "/examples/core.html", wait: 3000 },
};
const only = args.only ? args.only.split(",") : Object.keys(SHOTS);

const browser = await findBrowser();
if (!browser) {
  console.error("No Chromium-based browser found. Set CODLOOK_VIZ_BROWSER=/path/to/chrome.");
  Deno.exit(2);
}
const server = serve(0);
const outDir = new URL("../docs/assets/screenshots/", import.meta.url);
await Deno.mkdir(outDir, { recursive: true });
let failed = 0;
for (const name of only) {
  const shot = SHOTS[name];
  if (!shot) {
    console.error(`unknown screenshot: ${name}`);
    failed++;
    continue;
  }
  const profile = await Deno.makeTempDir({ prefix: "codlook-viz-shot-" });
  const file = shot.out ? new URL(shot.out, import.meta.url) : new URL(`${name}.png`, outDir);
  const url = `http://127.0.0.1:${server.addr.port}${shot.path}`;
  const run = await new Deno.Command(browser, {
    args: [
      ...headlessArgs({ profile, width: shot.width ?? width, height: shot.height ?? height }),
      `--virtual-time-budget=${shot.wait}`,
      `--screenshot=${file.pathname.replace(/^\/([A-Za-z]:)/, "$1")}`,
      url,
    ],
    stdout: "null",
    stderr: "piped",
  }).output();
  await Deno.remove(profile, { recursive: true }).catch(() => {});
  let bytes = 0;
  try {
    bytes = (await Deno.stat(file)).size;
  } catch {
    // reported below
  }
  if (!run.success || bytes === 0) {
    failed++;
    console.error(`✗ ${name}: ${new TextDecoder().decode(run.stderr).trim().slice(-300)}`);
  } else console.log(`✓ ${name}.png  ${(bytes / 1024).toFixed(0)} KB  (${shot.path})`);
}
await server.shutdown();
Deno.exit(failed ? 1 : 0);
