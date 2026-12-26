// Release consistency check: versions agree, CHANGELOG has the section, package exports and files
// exist, no TODO/FIXME in src, dist (if built) matches integrity.json. Exit 1 on any problem.

const ROOT = new URL("../", import.meta.url);
/** @type {string[]} */
const problems = [];
/** @param {boolean} ok @param {string} msg */
const check = (ok, msg) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) problems.push(msg);
};
/** @param {string} rel */
const exists = async (rel) => {
  try {
    await Deno.stat(new URL(rel, ROOT));
    return true;
  } catch {
    return false;
  }
};

const pkg = JSON.parse(await Deno.readTextFile(new URL("package.json", ROOT)));
const denoJson = JSON.parse(await Deno.readTextFile(new URL("deno.json", ROOT)));
const core = await Deno.readTextFile(new URL("src/core/index.js", ROOT));
const codeVersion = core.match(/export const VERSION = "([^"]+)"/)?.[1];
check(
  /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(pkg.version),
  `package.json version is semver (${pkg.version})`,
);
check(pkg.version === denoJson.version, `deno.json version matches (${denoJson.version})`);
check(pkg.version === codeVersion, `src/core/index.js VERSION matches (${codeVersion})`);

const changelog = await Deno.readTextFile(new URL("CHANGELOG.md", ROOT));
check(changelog.includes(`## [${pkg.version}]`), `CHANGELOG.md has a [${pkg.version}] section`);
check(await exists("RELEASE-NOTES.md"), "RELEASE-NOTES.md exists");
check(await exists("LICENSE"), "LICENSE exists");

for (const [key, value] of Object.entries(pkg.exports)) {
  const targets = typeof value === "string" ? [value] : Object.values(value);
  for (const t of targets) {
    if (t.includes("*")) continue;
    if (t.startsWith("./dist/")) continue; // checked below when dist exists
    check(await exists(t), `export "${key}" → ${t}`);
  }
}
for (const f of pkg.files) {
  if (f === "dist") continue;
  check(await exists(f), `files: ${f}`);
}
for await (const e of Deno.readDir(new URL("src/", ROOT))) {
  if (!e.isDirectory) continue;
  const expected = e.name === "datasource" ? "./datasource" : `./${e.name}`;
  check(expected in pkg.exports, `src/${e.name} is exported as "${expected}"`);
}

/** @param {URL} dir @returns {AsyncGenerator<URL>} */
async function* walk(dir) {
  for await (const e of Deno.readDir(dir)) {
    const url = new URL(e.name + (e.isDirectory ? "/" : ""), dir);
    if (e.isDirectory) yield* walk(url);
    else yield url;
  }
}
let todos = 0;
for await (const url of walk(new URL("src/", ROOT))) {
  if (!url.pathname.endsWith(".js")) continue;
  const text = await Deno.readTextFile(url);
  todos += (text.match(/\b(TODO|FIXME|XXX)\b/g) ?? []).length;
}
check(todos === 0, `no TODO/FIXME in src (${todos})`);

if (await exists("dist/integrity.json")) {
  const integrity = JSON.parse(await Deno.readTextFile(new URL("dist/integrity.json", ROOT)));
  check(
    integrity.version === pkg.version,
    `dist/integrity.json version matches (${integrity.version})`,
  );
  let mismatched = 0, missing = 0;
  for (const [rel, info] of Object.entries(integrity.files)) {
    try {
      const bytes = await Deno.readFile(new URL("dist/" + rel, ROOT));
      const digest = await crypto.subtle.digest("SHA-384", bytes);
      const got = "sha384-" + btoa(String.fromCharCode(...new Uint8Array(digest)));
      if (got !== info.integrity) mismatched++;
    } catch {
      missing++;
    }
  }
  check(
    mismatched === 0 && missing === 0,
    `dist files match integrity.json (${
      Object.keys(integrity.files).length
    } files, ${mismatched} mismatched, ${missing} missing)`,
  );
  for (const [key, value] of Object.entries(pkg.exports)) {
    if (typeof value === "string") continue;
    const t = /** @type {any} */ (value).types;
    if (t) check(await exists(t), `types for "${key}" → ${t}`);
  }
  check(await exists("dist/types/specs.d.ts"), "spec types generated from the JSON schemas");
  check(await exists("dist/codlook-chart/esm/index.js"), "dist/codlook-chart/esm/index.js built");
  check(
    await exists("dist/codlook-chart/bundle/codlook-chart.min.js"),
    "dist/codlook-chart/bundle/codlook-chart.min.js built",
  );
} else {
  console.log("note dist/ not built; run `deno task build` to check the distributable too");
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s)`);
  Deno.exit(1);
}
console.log(`\nrelease check passed for ${pkg.name}@${pkg.version}`);
