// Shared helpers for the scripts that drive a headless Chromium-based browser
// (browser-test.js, screenshots.js): discovery and the launch flags that make runs repeatable.
// CODLOOK_CHART_BROWSER=/path/to/chrome overrides discovery.

const CANDIDATES = [
  Deno.env.get("CODLOOK_CHART_BROWSER"),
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
].filter((c) => typeof c === "string" && c.length > 0).map((c) => /** @type {string} */ (c));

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

/** @returns {Promise<string | null>} the first runnable browser executable, or null */
export async function findBrowser() {
  for (const c of CANDIDATES) if (await works(c)) return c;
  return null;
}

/**
 * Launch flags for a deterministic headless session.
 * @param {{ profile: string, width?: number, height?: number }} o
 */
export function headlessArgs(o) {
  return [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--no-first-run",
    "--disable-extensions",
    "--hide-scrollbars",
    `--window-size=${o.width ?? 1400},${o.height ?? 1000}`,
    "--font-render-hinting=none",
    `--user-data-dir=${o.profile}`,
  ];
}

/**
 * Parses `--key=value` / `--flag` arguments.
 * @param {string[]} argv
 * @returns {Record<string, string>}
 */
export function parseArgs(argv) {
  return Object.fromEntries(
    argv.filter((a) => a.startsWith("--")).map((a) => {
      const [k, v] = a.slice(2).split("=");
      return [k, v ?? "true"];
    }),
  );
}
