// Every example page must load without a Codlook Chart error and render at least one component.
import { assert, test } from "../harness.js";

const PAGES = [
  "charts",
  "datagrid",
  "finance",
  "reports",
  "maps",
  "datasource",
  "dashboard",
  "designer",
];

/** @param {string} id */
function load(id) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "width:1100px;height:700px;border:0;position:absolute;left:-9999px";
    frame.src = `/examples/${id}.html?r=${Date.now()}`;
    const timer = setTimeout(() => reject(new Error(`${id}: load timeout`)), 20000);
    frame.addEventListener("load", () => {
      clearTimeout(timer);
      resolve(frame);
    });
    frame.addEventListener("error", () => reject(new Error(`${id}: iframe error`)));
    document.body.append(frame);
  });
}

test.browser("examples: every example page renders components without errors", async () => {
  /** @type {string[]} */
  const problems = [];
  for (const id of PAGES) {
    const frame = /** @type {HTMLIFrameElement} */ (await load(id));
    const doc = /** @type {Document} */ (frame.contentDocument);
    const start = performance.now();
    while (performance.now() - start < 8000) {
      const comps = doc.querySelectorAll(".cc-component").length;
      const loading = doc.querySelectorAll(".cc-loading").length;
      if (comps > 0 && loading === 0) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const comps = doc.querySelectorAll(".cc-component").length;
    const errors = [...doc.querySelectorAll(".cc-error")].map((e) => e.textContent?.slice(0, 120));
    if (comps === 0) problems.push(`${id}: no component rendered`);
    if (errors.length) problems.push(`${id}: ${errors.join(" | ")}`);
    frame.remove();
  }
  assert.deepEqual(problems, []);
});
