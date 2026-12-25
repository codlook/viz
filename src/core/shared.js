// Sharing one in-flight promise between callers that each own an AbortSignal: the shared work
// is aborted only when every caller has aborted, and an aborting caller receives its own
// AbortError without disturbing the others.

/**
 * @template T
 * @typedef {Object} SharedWork
 * @property {Promise<T>} promise
 * @property {AbortController} controller
 * @property {number} waiters
 */

/**
 * Starts shared work driven by its own controller.
 * @template T
 * @param {(signal: AbortSignal) => Promise<T>} work
 * @returns {SharedWork<T>}
 */
export function startShared(work) {
  const controller = new AbortController();
  return { controller, waiters: 0, promise: work(controller.signal) };
}

/**
 * Joins shared work with the caller's signal.
 * @template T
 * @param {SharedWork<T>} entry
 * @param {AbortSignal} [signal]
 * @returns {Promise<T>}
 */
export function joinShared(entry, signal) {
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
  }
  entry.waiters++;
  if (!signal) return entry.promise;
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      entry.waiters--;
      if (entry.waiters <= 0) entry.controller.abort(signal.reason);
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    entry.promise.then((v) => {
      signal.removeEventListener("abort", onAbort);
      resolve(v);
    }, (err) => {
      signal.removeEventListener("abort", onAbort);
      reject(err);
    });
  });
}
