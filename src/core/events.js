/**
 * Minimal synchronous event emitter. Listener errors are reported through the
 * "error" event (or rethrown when no error listener exists) instead of being swallowed.
 */
export class Emitter {
  constructor() {
    /** @type {Map<string, Set<(payload: any) => void>>} */
    this.listeners = new Map();
  }

  /**
   * @param {string} event
   * @param {(payload: any) => void} fn
   * @returns {() => void} unsubscribe
   */
  on(event, fn) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn);
    return () => this.off(event, fn);
  }

  /**
   * @param {string} event
   * @param {(payload: any) => void} fn
   */
  once(event, fn) {
    const off = this.on(event, (payload) => {
      off();
      fn(payload);
    });
    return off;
  }

  /**
   * @param {string} event
   * @param {(payload: any) => void} fn
   */
  off(event, fn) {
    this.listeners.get(event)?.delete(fn);
  }

  /**
   * @param {string} event
   * @param {unknown} [payload]
   * @returns {boolean} true when at least one listener handled the event
   */
  emit(event, payload) {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return false;
    for (const fn of [...set]) {
      try {
        fn(payload);
      } catch (err) {
        if (event === "error") throw err;
        if (!this.emit("error", err)) throw err;
      }
    }
    return true;
  }

  clear() {
    this.listeners.clear();
  }
}
