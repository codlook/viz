// Vendor loading helper. Third-party builds are imported through a computed URL so the type
// checker does not descend into minified code, and so applications can relocate the vendor
// folder with `setVendorBase()` (for example when serving from a CDN).

let base = new URL("../../vendor/", import.meta.url).href;

/** @param {string} url Absolute URL (with trailing slash) of the vendor folder. */
export function setVendorBase(url) {
  base = url.endsWith("/") ? url : url + "/";
}

/** @param {string} rel Path relative to the vendor folder, e.g. "echarts/echarts.esm.min.mjs". */
export function vendorUrl(rel) {
  return new URL(rel, base).href;
}

/**
 * Dynamically imports a vendored module.
 * @param {string} rel
 * @returns {Promise<any>}
 */
export function loadVendor(rel) {
  return import(vendorUrl(rel));
}

/**
 * Loads a classic (non-module) script once, resolving when it has executed.
 * @param {string} rel
 * @returns {Promise<void>}
 */
export function loadVendorScript(rel) {
  const url = vendorUrl(rel);
  const existing = document.querySelector(`script[data-cv-vendor="${url}"]`);
  if (existing) {
    return existing.hasAttribute("data-loaded")
      ? Promise.resolve()
      : new Promise((resolve, reject) => {
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", () => reject(new Error(`Failed to load ${url}`)));
      });
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.dataset.cvVendor = url;
    script.addEventListener("load", () => {
      script.setAttribute("data-loaded", "");
      resolve();
    });
    script.addEventListener("error", () => reject(new Error(`Failed to load ${url}`)));
    document.head.append(script);
  });
}

/**
 * Loads a stylesheet once.
 * @param {string} rel
 */
export function loadVendorStyle(rel) {
  const url = vendorUrl(rel);
  if (document.querySelector(`link[data-cv-vendor="${url}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = url;
  link.dataset.cvVendor = url;
  document.head.append(link);
}
