// Creates the npm tarball (package/ prefix, like `npm pack`) without npm, using the system `tar`.
// Contents follow package.json "files" plus package.json itself. Output: release/codlook-chart-<version>.tgz

const ROOT = new URL("../", import.meta.url);
const pkg = JSON.parse(await Deno.readTextFile(new URL("package.json", ROOT)));
const outDir = new URL("release/", ROOT);
await Deno.mkdir(outDir, { recursive: true });
const name = `${pkg.name}-${pkg.version}.tgz`;
const staging = await Deno.makeTempDir({ prefix: "codlook-chart-pack-" });
const pkgDir = `${staging}/package`;
await Deno.mkdir(pkgDir);

/** @param {string} from @param {string} to */
async function copy(from, to) {
  const stat = await Deno.stat(from);
  if (stat.isDirectory) {
    await Deno.mkdir(to, { recursive: true });
    for await (const e of Deno.readDir(from)) await copy(`${from}/${e.name}`, `${to}/${e.name}`);
  } else {
    await Deno.copyFile(from, to);
  }
}
const rootPath = decodeURIComponent(new URL(ROOT).pathname).replace(/^\/([A-Za-z]:)/, "$1");
let count = 0;
for (const f of [...pkg.files, "package.json"]) {
  try {
    await copy(`${rootPath}${f}`, `${pkgDir}/${f}`);
    count++;
  } catch (err) {
    if (f === "dist") {
      console.error("dist/ missing: run `deno task build` first");
      Deno.exit(1);
    }
    throw err;
  }
}
// Write the archive inside the staging dir (relative paths: GNU tar on Windows would read "C:" as
// a remote host), then move it into release/. bsdtar and GNU tar both accept these flags.
const tarArgs = ["-czf", name, "package"];
let out = await new Deno.Command("tar", {
  args: tarArgs,
  cwd: staging,
  stdout: "piped",
  stderr: "piped",
}).output();
if (
  !out.success &&
  /force-local|resolve failed|Cannot connect/i.test(new TextDecoder().decode(out.stderr))
) {
  out = await new Deno.Command("tar", {
    args: ["--force-local", ...tarArgs],
    cwd: staging,
    stdout: "piped",
    stderr: "piped",
  }).output();
}
if (!out.success) {
  console.error(new TextDecoder().decode(out.stderr));
  Deno.exit(1);
}
await Deno.copyFile(`${staging}/${name}`, new URL(name, outDir));
await Deno.remove(staging, { recursive: true });
const size = (await Deno.stat(new URL(name, outDir))).size;
console.log(`release/${name}: ${(size / 1024).toFixed(0)} KB, ${count} top-level entries`);
