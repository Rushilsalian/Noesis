/** Performance marks used by the benchmark: open -> interactive, and click -> click-ready. */
export const MARK_OPEN = 'lineage:open';
export const MARK_INTERACTIVE = 'lineage:interactive';
export const MARK_CLICK_READY = 'lineage:click-ready';

function mark(name: string): void {
  if (typeof performance !== 'undefined' && typeof performance.mark === 'function') performance.mark(name);
}

/**
 * Marks the start of opening a graph. Call it before JSON.parse/validation so the measurement
 * covers parsing, indexing and the first render.
 */
export function markLineageOpen(): void {
  mark(MARK_OPEN);
}

/** Fallback used by the viewer: only marks when the host did not already mark an open. */
export function markLineageOpenIfMissing(): void {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByName !== 'function') return;
  if (performance.getEntriesByName(MARK_OPEN).length === 0) mark(MARK_OPEN);
}

export function markLineageInteractive(): void {
  mark(MARK_INTERACTIVE);
}

/** Marks once a frame has painted after the current update. */
export function markClickReadyAfterPaint(): void {
  if (typeof requestAnimationFrame !== 'function') {
    mark(MARK_CLICK_READY);
    return;
  }
  requestAnimationFrame(() => requestAnimationFrame(() => mark(MARK_CLICK_READY)));
}
