// Undo/redo stack over immutable document snapshots. Consecutive edits with the same label
// inside a short window (typing in a text field) collapse into one step.

/**
 * @template T
 */
export class History {
  /**
   * @param {T} initial
   * @param {{ limit?: number, coalesceMs?: number, now?: () => number }} [opts]
   */
  constructor(initial, opts = {}) {
    this.limit = opts.limit ?? 100;
    this.coalesceMs = opts.coalesceMs ?? 800;
    this.now = opts.now ?? (() => Date.now());
    /** @type {{ doc: T, label: string, at: number }[]} */
    this.past = [];
    /** @type {{ doc: T, label: string, at: number }[]} */
    this.future = [];
    /** @type {{ doc: T, label: string, at: number }} */
    this.present = { doc: initial, label: "", at: this.now() };
  }

  get current() {
    return this.present.doc;
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }

  /** Labels of the steps that undo would revert, newest first. */
  get undoLabels() {
    return [this.present, ...this.past.slice().reverse()].slice(0, -1).map((s) => s.label);
  }

  /**   * Records a new state. Same-label edits within `coalesceMs` replace the present instead of
   * adding a step, so a typed word is one undo. `coalesce: false` always adds a step; `true`
   * (the default) allows merging but still requires the same label inside the window.
   * @param {T} doc
   * @param {string} [label]
   * @param {{ coalesce?: boolean }} [opts]
   */
  push(doc, label = "", opts = {}) {
    if (doc === this.present.doc) return;
    const at = this.now();
    const coalesce = opts.coalesce !== false && label !== "" && label === this.present.label &&
      at - this.present.at < this.coalesceMs && this.past.length > 0;
    if (!coalesce) {
      this.past.push(this.present);
      if (this.past.length > this.limit) this.past.shift();
    }
    this.present = { doc, label, at };
    this.future = [];
  }

  /**
   * Replaces the present without creating a step (external sync such as a dashboard layout
   * change already reflected on screen).
   * @param {T} doc
   */
  replace(doc) {
    this.present = { ...this.present, doc };
  }

  /** @returns {T|undefined} */
  undo() {
    const prev = this.past.pop();
    if (!prev) return undefined;
    this.future.push(this.present);
    this.present = prev;
    return prev.doc;
  }

  /** @returns {T|undefined} */
  redo() {
    const next = this.future.pop();
    if (!next) return undefined;
    this.past.push(this.present);
    this.present = next;
    return next.doc;
  }

  /** @param {T} doc */
  reset(doc) {
    this.past = [];
    this.future = [];
    this.present = { doc, label: "", at: this.now() };
  }
}
