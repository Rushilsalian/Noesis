import type { EmbedDashboard, QueryResult } from '@noesis/shared';
import { createApiClient, type ApiClient } from './api-client';
import { EmbedError, isAbort, toEmbedError } from './errors';
import { filtersEqual, normalizeFilters } from './filters';
import { TokenManager } from './token-manager';
import type { EmbedErrorInfo, EmbedHandlers, FilterValues } from './types';

export const MAX_CONCURRENT_QUERIES = 6;

export interface ChartSlot {
  status: 'loading' | 'ready' | 'error';
  result: QueryResult | null;
  error: string | null;
}

export type OptionValue = string | number | boolean;

export interface FilterOptionsSlot {
  status: 'loading' | 'ready' | 'error';
  options: OptionValue[];
}

export interface Snapshot {
  status: 'loading' | 'ready' | 'error';
  dashboard: EmbedDashboard | null;
  error: EmbedErrorInfo | null;
  charts: Record<string, ChartSlot>;
  filters: FilterValues;
  filterOptions: Record<string, FilterOptionsSlot>;
}

export interface ControllerOptions {
  baseUrl: string;
  dashboardId: string;
  tokens: TokenManager;
  handlers: () => EmbedHandlers;
  initialFilters?: FilterValues | undefined;
  fetch?: ((input: string, init?: RequestInit) => Promise<Response>) | undefined;
  now?: () => number;
}

export class Limiter {
  private active = 0;
  private readonly waiting: (() => void)[] = [];
  constructor(private readonly max: number) {}

  async run<T>(fn: () => Promise<T>, signal: AbortSignal): Promise<T> {
    if (this.active >= this.max) {
      // The releasing caller hands its slot over, so `active` never changes hands through zero.
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    } else {
      this.active += 1;
    }
    try {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return await fn();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active -= 1;
    }
  }
}

/**
 * Framework-free state machine behind both entries: loads the dashboard, runs chart queries (6 at a
 * time), owns filter state and emits the host events. React and the web component only render it.
 */
export class DashboardController {
  private snap: Snapshot;
  private readonly listeners = new Set<() => void>();
  private readonly client: ApiClient;
  private readonly limiter = new Limiter(MAX_CONCURRENT_QUERIES);
  private readonly now: () => number;
  private generation = 0;
  private queryAbort: AbortController | null = null;
  private loadAbort: AbortController | null = null;
  private disposed = false;
  private loadStarted = 0;
  private loadReported = false;
  private filterAllowed: ReadonlySet<string> | undefined;

  constructor(private readonly opts: ControllerOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.client = createApiClient({
      baseUrl: opts.baseUrl,
      tokens: opts.tokens,
      ...(opts.fetch ? { fetch: opts.fetch } : {}),
    });
    this.snap = {
      status: 'loading',
      dashboard: null,
      error: null,
      charts: {},
      filters: normalizeFilters(opts.initialFilters),
      filterOptions: {},
    };
  }

  // useSyncExternalStore contract
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getSnapshot = (): Snapshot => this.snap;

  getFilters(): FilterValues {
    return { ...this.snap.filters };
  }

  private set(patch: Partial<Snapshot>): void {
    if (this.disposed) return;
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((l) => l());
  }

  private setChart(id: string, slot: ChartSlot): void {
    this.set({ charts: { ...this.snap.charts, [id]: slot } });
  }

  private emitError(e: EmbedError, chartId?: string): void {
    if (this.disposed) return;
    this.opts.handlers().onError?.(e.toInfo(chartId));
  }

  /** (Re)loads the dashboard and every chart. Safe to call repeatedly. */
  load(): void {
    this.generation += 1;
    this.queryAbort?.abort();
    this.loadAbort?.abort();
    const abort = new AbortController();
    this.loadAbort = abort;
    this.loadStarted = this.now();
    this.loadReported = false;
    this.set({ status: 'loading', error: null, charts: {}, filterOptions: {} });
    void this.doLoad(this.generation, abort.signal);
  }

  private async doLoad(gen: number, signal: AbortSignal): Promise<void> {
    let dashboard: EmbedDashboard;
    try {
      dashboard = await this.client.getDashboard(this.opts.dashboardId, signal);
    } catch (e) {
      if (isAbort(e) || gen !== this.generation) return;
      const err = toEmbedError(e);
      this.set({ status: 'error', error: err.toInfo() });
      this.emitError(err);
      return;
    }
    if (gen !== this.generation || this.disposed) return;

    this.filterAllowed = new Set(dashboard.filters.filter((f) => f.fixedValue === undefined).map((f) => f.id));
    const filters = normalizeFilters(this.snap.filters, this.filterAllowed);
    const usePrefetch = Object.keys(filters).length === 0;
    const charts: Record<string, ChartSlot> = {};
    for (const c of dashboard.charts) {
      const hit = usePrefetch ? dashboard.prefetched[c.id] : undefined;
      charts[c.id] = hit
        ? { status: 'ready', result: hit, error: null }
        : { status: 'loading', result: null, error: null };
    }
    const filterOptions: Record<string, FilterOptionsSlot> = {};
    for (const f of dashboard.filters) {
      if (f.fixedValue === undefined && f.control !== 'date_range') {
        filterOptions[f.id] = { status: 'loading', options: [] };
      }
    }
    this.set({ status: 'ready', dashboard, charts, filters, filterOptions });

    const pending = dashboard.charts.filter((c) => charts[c.id]?.status === 'loading').map((c) => c.id);
    const work = [
      ...pending.map((id) => this.runChart(id, gen)),
      ...Object.keys(filterOptions).map((id) => this.runOptions(id, gen)),
    ];
    if (pending.length === 0) this.reportLoad(gen);
    await Promise.all(work);
  }

  private reportLoad(gen: number): void {
    if (this.loadReported || gen !== this.generation || this.disposed) return;
    const d = this.snap.dashboard;
    if (!d) return;
    if (Object.values(this.snap.charts).some((c) => c.status === 'loading')) return;
    this.loadReported = true;
    this.opts.handlers().onLoad?.({
      dashboardId: d.id,
      chartCount: d.charts.length,
      durationMs: Math.max(0, this.now() - this.loadStarted),
    });
  }

  private querySignal(): AbortSignal {
    if (!this.queryAbort || this.queryAbort.signal.aborted) this.queryAbort = new AbortController();
    return this.queryAbort.signal;
  }

  private async runChart(chartId: string, gen: number): Promise<void> {
    const signal = this.querySignal();
    this.setChart(chartId, { status: 'loading', result: this.snap.charts[chartId]?.result ?? null, error: null });
    try {
      const filterValues = normalizeFilters(this.snap.filters, this.filterAllowed);
      const result = await this.limiter.run(
        () =>
          this.client.query(
            {
              kind: 'chart',
              chartId,
              ...(Object.keys(filterValues).length > 0 ? { filterValues } : {}),
            },
            signal,
          ),
        signal,
      );
      if (gen !== this.generation) return;
      this.setChart(chartId, { status: 'ready', result, error: null });
    } catch (e) {
      if (isAbort(e) || gen !== this.generation) return;
      const err = toEmbedError(e);
      this.setChart(chartId, { status: 'error', result: null, error: err.message });
      this.emitError(err, chartId);
    }
    this.reportLoad(gen);
  }

  private async runOptions(filterId: string, gen: number): Promise<void> {
    const signal = this.querySignal();
    try {
      const result = await this.limiter.run(() => this.client.query({ kind: 'filter_options', filterId }, signal), signal);
      if (gen !== this.generation) return;
      const options = result.rows
        .map((r) => r[0])
        .filter((v): v is OptionValue => v !== null && v !== undefined);
      this.set({ filterOptions: { ...this.snap.filterOptions, [filterId]: { status: 'ready', options } } });
    } catch (e) {
      if (isAbort(e) || gen !== this.generation) return;
      const err = toEmbedError(e);
      this.set({ filterOptions: { ...this.snap.filterOptions, [filterId]: { status: 'error', options: [] } } });
      this.emitError(err);
    }
  }

  /**
   * Replaces the filter values. `emit` is true for user and imperative changes and false when a
   * controlled prop is merely being mirrored.
   */
  setFilters(values: FilterValues, emit = true): void {
    const next = normalizeFilters(values, this.filterAllowed);
    if (filtersEqual(next, this.snap.filters)) return;
    this.set({ filters: next });
    if (emit) this.opts.handlers().onFilterChange?.({ ...next });
    const d = this.snap.dashboard;
    if (!d) return; // applied when the dashboard arrives
    this.requeryCharts(d);
  }

  private requeryCharts(d: EmbedDashboard): void {
    // Abort in-flight chart queries; a new generation of results replaces them.
    this.queryAbort?.abort();
    this.queryAbort = null;
    this.generation += 1;
    this.loadReported = true;
    const gen = this.generation;
    for (const c of d.charts) void this.runChart(c.id, gen);
    for (const id of Object.keys(this.snap.filterOptions)) {
      if (this.snap.filterOptions[id]?.status === 'loading') void this.runOptions(id, gen);
    }
  }

  retryChart(chartId: string): void {
    void this.runChart(chartId, this.generation);
  }

  refresh(): void {
    this.load();
  }

  dispose(): void {
    this.disposed = true;
    this.generation += 1;
    this.queryAbort?.abort();
    this.loadAbort?.abort();
    this.listeners.clear();
  }
}
