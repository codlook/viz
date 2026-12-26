// Environment-aware test harness. The same test files run under `deno test` and in the
// browser (tests/index.html). In Deno each test registers with Deno.test; in the browser tests
// are collected and executed by the runner, which reports to the DOM and the console.

/** @typedef {{ name: string, fn: () => void|Promise<void>, browserOnly: boolean, file: string }} TestCase */

const isDeno = typeof globalThis.Deno !== "undefined" && typeof globalThis.Deno.test === "function";
const hasDom = typeof document !== "undefined";

/** @type {TestCase[]} */
export const collected = [];
let currentFile = "";

/** @param {string} file */
export function setCurrentFile(file) {
  currentFile = file;
}

/**
 * Registers a test that runs in every environment.
 * @param {string} name
 * @param {() => void|Promise<void>} fn
 */
export function test(name, fn) {
  if (isDeno) {
    globalThis.Deno.test(name, fn);
  } else {
    collected.push({ name, fn, browserOnly: false, file: currentFile });
  }
}

/**
 * Registers a test that needs a real DOM. Skipped (reported) under Deno.
 * @param {string} name
 * @param {() => void|Promise<void>} fn
 */
test.browser = function (name, fn) {
  if (isDeno) {
    globalThis.Deno.test({ name: `[browser] ${name}`, ignore: !hasDom, fn });
  } else {
    collected.push({ name, fn, browserOnly: true, file: currentFile });
  }
};

export class AssertionError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "AssertionError";
  }
}

/** @param {unknown} v */
function show(v) {
  if (v instanceof Date) return `Date(${v.toISOString()})`;
  if (typeof v === "bigint") return `${v}n`;
  try {
    return JSON.stringify(v, (_k, val) => (typeof val === "undefined" ? "__undefined__" : val));
  } catch {
    return String(v);
  }
}

/**
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
export function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) =>
    Object.hasOwn(b, k) &&
    deepEqual(
      /** @type {Record<string, unknown>} */ (a)[k],
      /** @type {Record<string, unknown>} */ (b)[k],
    )
  );
}

export const assert = {
  /** @param {unknown} cond @param {string} [msg] */
  ok(cond, msg) {
    if (!cond) throw new AssertionError(msg ?? `Expected truthy, got ${show(cond)}`);
  },
  /** @param {unknown} actual @param {unknown} expected @param {string} [msg] */
  equal(actual, expected, msg) {
    if (
      !Object.is(actual, expected) &&
      !(actual instanceof Date && expected instanceof Date &&
        actual.getTime() === expected.getTime())
    ) {
      throw new AssertionError(msg ?? `Expected ${show(expected)}, got ${show(actual)}`);
    }
  },
  /** @param {unknown} actual @param {unknown} expected @param {string} [msg] */
  notEqual(actual, expected, msg) {
    if (Object.is(actual, expected)) {
      throw new AssertionError(msg ?? `Expected value to differ from ${show(expected)}`);
    }
  },
  /** @param {unknown} actual @param {unknown} expected @param {string} [msg] */
  deepEqual(actual, expected, msg) {
    if (!deepEqual(actual, expected)) {
      throw new AssertionError(
        msg ??
          `Expected deep equality.\n  expected: ${show(expected)}\n  actual:   ${show(actual)}`,
      );
    }
  },
  /** @param {number} actual @param {number} expected @param {number} [eps] */
  close(actual, expected, eps = 1e-9) {
    if (Math.abs(actual - expected) > eps) {
      throw new AssertionError(`Expected ${expected} ± ${eps}, got ${actual}`);
    }
  },
  /**
   * @param {() => unknown} fn
   * @param {string|RegExp|(new (...args: any[]) => Error)} [expected] message substring, regex or error class
   * @returns {Error}
   */
  throws(fn, expected) {
    try {
      fn();
    } catch (err) {
      check(err, expected);
      return /** @type {Error} */ (err);
    }
    throw new AssertionError("Expected function to throw");
  },
  /**
   * @param {() => Promise<unknown>} fn
   * @param {string|RegExp|(new (...args: any[]) => Error)} [expected]
   */
  async rejects(fn, expected) {
    try {
      await fn();
    } catch (err) {
      check(err, expected);
      return /** @type {Error} */ (err);
    }
    throw new AssertionError("Expected promise to reject");
  },
  /** @param {string} actual @param {string|RegExp} expected */
  match(actual, expected) {
    const ok = typeof expected === "string" ? actual.includes(expected) : expected.test(actual);
    if (!ok) throw new AssertionError(`Expected ${show(actual)} to match ${String(expected)}`);
  },
};

/**
 * @param {unknown} err
 * @param {string|RegExp|(new (...args: any[]) => Error)|undefined} expected
 */
function check(err, expected) {
  if (!expected) return;
  const message = err instanceof Error ? err.message : String(err);
  if (
    typeof expected === "string" && !message.includes(expected) &&
    !(err instanceof Error && "code" in err && err.code === expected)
  ) {
    throw new AssertionError(`Expected error containing ${show(expected)}, got ${show(message)}`);
  }
  if (expected instanceof RegExp && !expected.test(message)) {
    throw new AssertionError(`Expected error matching ${expected}, got ${show(message)}`);
  }
  if (typeof expected === "function" && !(err instanceof expected)) {
    throw new AssertionError(`Expected error of type ${expected.name}`);
  }
}

/**
 * Runs collected tests in the browser and renders a report.
 * @param {HTMLElement} [root]
 */
export async function runInBrowser(root) {
  const results = {
    passed: 0,
    failed: 0,
    total: collected.length,
    failures: /** @type {{name: string, file: string, error: string}[]} */ ([]),
  };
  const list = root ? root.appendChild(document.createElement("ul")) : null;
  // Web fonts swapping in mid-run would shift layout under geometry-sensitive tests.
  if (document.fonts?.ready) await document.fonts.ready;
  const start = performance.now();
  // ?trace=1 appends each test's wall-clock duration; under headless virtual time this exposes
  // tests that leave long timers behind (virtual time fast-forwards to them).
  const trace = new URLSearchParams(location.search).has("trace");
  for (const t of collected) {
    const li = list ? list.appendChild(document.createElement("li")) : null;
    const t0 = Date.now();
    try {
      await t.fn();
      results.passed++;
      if (li) {
        li.className = "pass";
        li.textContent = `✓ ${t.file} › ${t.name}`;
        if (trace) li.textContent += ` [${Date.now() - t0} ms]`;
      }
    } catch (err) {
      results.failed++;
      const message = err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err);
      results.failures.push({ name: t.name, file: t.file, error: message });
      console.error(`✗ ${t.file} › ${t.name}\n`, err);
      if (li) {
        li.className = "fail";
        li.textContent = `✗ ${t.file} › ${t.name}`;
        const pre = document.createElement("pre");
        pre.textContent = message;
        li.append(pre);
      }
    }
  }
  const ms = Math.round(performance.now() - start);
  const summary =
    `${results.passed} passed, ${results.failed} failed, ${results.total} total (${ms} ms)`;
  console.log(`Codlook VIZ tests: ${summary}`);
  if (root) {
    const h = document.createElement("h2");
    h.id = "summary";
    h.className = results.failed ? "fail" : "pass";
    h.textContent = summary;
    root.prepend(h);
  }
  /** @type {any} */ (globalThis).__codlookVizTestResults = results;
  return results;
}
