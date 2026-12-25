// Cache registry: modules that keep process-wide caches (REST responses, geo data…) register a
// clearer here, so containers such as the dashboard can force a full refresh without importing
// those modules directly. Keeps the "engines depend only on core" rule intact.

/** @type {Set<(match: string) => void>} */
const clearers = new Set();

/**
 * Registers a cache clearer. Returns a function that unregisters it.
 * @param {(match: string) => void} fn Receives the optional key filter passed to clearCaches.
 */
export function registerCacheClearer(fn) {
  clearers.add(fn);
  return () => {
    clearers.delete(fn);
  };
}

/**
 * Clears every registered cache (all entries, or those matching `match` where supported).
 * @param {string} [match]
 */
export function clearCaches(match = "") {
  for (const fn of clearers) fn(match);
}
