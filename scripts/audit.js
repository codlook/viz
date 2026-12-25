// Dependency vulnerability audit: queries the OSV database (https://osv.dev) for every vendored
// package in vendor/manifest.json. No project data leaves the machine – only package names and
// versions. Usage: deno run --allow-read --allow-net=api.osv.dev scripts/audit.js
//
// Exit code 1 when a vulnerability is reported, so CI can gate on it.

const manifestUrl = new URL("../vendor/manifest.json", import.meta.url);
/** @type {{ packages: Record<string, { name?: string, npm?: string, version: string, license: string }> } | { name: string, npm?: string, version: string, license: string }[]} */
const manifest = JSON.parse(await Deno.readTextFile(manifestUrl));

/** @type {{ name: string, version: string, license: string }[]} */
const packages = Array.isArray(manifest)
  ? manifest.map((p) => ({ name: p.npm ?? p.name, version: p.version, license: p.license }))
  : Object.entries(manifest.packages).map(([key, p]) => ({
    name: p.npm ?? p.name ?? key,
    version: p.version,
    license: p.license,
  }));

const npmPackages = packages.filter((p) => /^[a-z0-9@._/-]+$/i.test(p.name) && p.version);
const body = {
  queries: npmPackages.map((p) => ({
    package: { name: p.name, ecosystem: "npm" },
    version: p.version,
  })),
};
const res = await fetch("https://api.osv.dev/v1/querybatch", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});
if (!res.ok) {
  console.error(`OSV query failed: HTTP ${res.status}`);
  Deno.exit(2);
}
/** @type {{ results: { vulns?: { id: string, summary?: string, modified?: string }[] }[] }} */
const data = await res.json();
let findings = 0;
console.log(`OSV audit – ${new Date().toISOString()}`);
npmPackages.forEach((p, i) => {
  const vulns = data.results[i]?.vulns ?? [];
  findings += vulns.length;
  const status = vulns.length ? `${vulns.length} vulnerability(ies)` : "clean";
  console.log(`  ${p.name.padEnd(24)} ${p.version.padEnd(10)} ${p.license.padEnd(14)} ${status}`);
  for (const v of vulns) console.log(`      - ${v.id}: ${v.summary ?? "(no summary)"}`);
});
console.log(
  findings ? `\n${findings} finding(s)` : "\nNo known vulnerabilities for the vendored versions.",
);
if (findings) Deno.exit(1);
