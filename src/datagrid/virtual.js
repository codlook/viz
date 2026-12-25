// Virtual window arithmetic. Pure; the component feeds scrollTop/viewport height and renders
// only the rows inside the window.

/**
 * Prefix sums of row heights so variable-height rows (detail panels) can be positioned.
 * @param {number} count
 * @param {(index: number) => number} heightAt
 * @returns {Float64Array} offsets[i] = top of row i; offsets[count] = total height.
 */
export function buildOffsets(count, heightAt) {
  const offsets = new Float64Array(count + 1);
  let y = 0;
  for (let i = 0; i < count; i++) {
    offsets[i] = y;
    y += heightAt(i);
  }
  offsets[count] = y;
  return offsets;
}

/**
 * Index of the row containing `y` (binary search over offsets).
 * @param {Float64Array} offsets
 * @param {number} y
 */
export function indexAt(offsets, y) {
  const count = offsets.length - 1;
  if (count <= 0 || y <= 0) return 0;
  if (y >= offsets[count]) return Math.max(0, count - 1);
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid] <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * @param {Float64Array} offsets
 * @param {number} scrollTop
 * @param {number} viewportHeight
 * @param {number} [overscan]
 * @returns {{ start: number, end: number, topPad: number, bottomPad: number, total: number }}
 *   `end` is exclusive.
 */
export function computeWindow(offsets, scrollTop, viewportHeight, overscan = 6) {
  const count = offsets.length - 1;
  const total = count > 0 ? offsets[count] : 0;
  if (count === 0) return { start: 0, end: 0, topPad: 0, bottomPad: 0, total };
  const first = indexAt(offsets, scrollTop);
  const last = indexAt(offsets, scrollTop + Math.max(viewportHeight, 1));
  const start = Math.max(0, first - overscan);
  const end = Math.min(count, last + 1 + overscan);
  return { start, end, topPad: offsets[start], bottomPad: total - offsets[end], total };
}
