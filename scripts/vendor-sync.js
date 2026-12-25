// Downloads pinned third-party browser builds listed in vendor/manifest.json
// and records SHA-256 hashes in vendor/MANIFEST.lock.json.
// Usage:
//   deno run --allow-net=cdn.jsdelivr.net --allow-read --allow-write scripts/vendor-sync.js
//   deno run --allow-read scripts/vendor-sync.js --verify

const ROOT = new URL("../", import.meta.url);
const MANIFEST_URL = new URL("vendor/manifest.json", ROOT);
const LOCK_URL = new URL("vendor/MANIFEST.lock.json", ROOT);

/**
 * @typedef {{ from: string, to: string }} VendorFile
 * @typedef {{ name: string, version: string, license: string, homepage?: string, cdn?: string, files: VendorFile[] }} VendorPackage
 * @typedef {{ cdn: string, packages: VendorPackage[] }} Manifest
 * @typedef {{ generatedAt: string, files: Record<string, { package: string, version: string, license: string, source: string, bytes: number, sha256: string }> }} Lock
 */

/** @param {ArrayBuffer} buf */
async function sha256(buf) {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** @returns {Promise<Manifest>} */
async function readManifest() {
  return JSON.parse(await Deno.readTextFile(MANIFEST_URL));
}

/** @returns {Promise<Lock|null>} */
async function readLock() {
  try {
    return JSON.parse(await Deno.readTextFile(LOCK_URL));
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return null;
    throw err;
  }
}

async function sync() {
  const manifest = await readManifest();
  /** @type {Lock} */
  const lock = { generatedAt: new Date().toISOString(), files: {} };
  let total = 0;
  for (const pkg of manifest.packages) {
    for (const file of pkg.files) {
      const source = `${pkg.cdn ?? manifest.cdn}${pkg.name}@${pkg.version}/${file.from}`;
      const res = await fetch(source);
      if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${source}`);
      const buf = await res.arrayBuffer();
      const dest = new URL(`vendor/${file.to}`, ROOT);
      await Deno.mkdir(new URL("./", dest), { recursive: true });
      await Deno.writeFile(dest, new Uint8Array(buf));
      const hash = await sha256(buf);
      lock.files[file.to] = {
        package: pkg.name,
        version: pkg.version,
        license: pkg.license,
        source,
        bytes: buf.byteLength,
        sha256: hash,
      };
      total += buf.byteLength;
      console.log(
        `${file.to.padEnd(52)} ${String(buf.byteLength).padStart(9)} B  ${hash.slice(0, 12)}`,
      );
    }
  }
  await Deno.writeTextFile(LOCK_URL, JSON.stringify(lock, null, 2) + "\n");
  console.log(
    `\n${Object.keys(lock.files).length} files, ${
      (total / 1024 / 1024).toFixed(2)
    } MB -> vendor/MANIFEST.lock.json`,
  );
}

async function verify() {
  const manifest = await readManifest();
  const lock = await readLock();
  if (!lock) {
    throw new Error("vendor/MANIFEST.lock.json not found. Run `deno task vendor:sync` first.");
  }
  let failures = 0;
  for (const pkg of manifest.packages) {
    for (const file of pkg.files) {
      const entry = lock.files[file.to];
      if (!entry) {
        console.error(`MISSING IN LOCK  ${file.to}`);
        failures++;
        continue;
      }
      let buf;
      try {
        buf = await Deno.readFile(new URL(`vendor/${file.to}`, ROOT));
      } catch {
        console.error(`MISSING ON DISK  ${file.to}`);
        failures++;
        continue;
      }
      const hash = await sha256(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
      if (hash !== entry.sha256 || entry.version !== pkg.version) {
        console.error(`MISMATCH         ${file.to}`);
        failures++;
      } else {
        console.log(`ok               ${file.to}`);
      }
    }
  }
  if (failures) {
    console.error(`\n${failures} vendor file(s) failed verification.`);
    Deno.exit(1);
  }
  console.log("\nAll vendor files verified.");
}

if (Deno.args.includes("--verify")) {
  await verify();
} else {
  await sync();
}
