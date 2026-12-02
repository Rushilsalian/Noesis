import { EmbedError } from './errors';
import { decodeClaims } from './jwt';
import type { TokenExpiringInfo } from './types';

/** Refresh this long before `exp` (spec section 6). */
export const REFRESH_LEAD_MS = 60_000;
/** A token this close to expiry is treated as expired when a request starts. */
const EXPIRY_SKEW_MS = 5_000;

export interface TokenManagerOptions {
  token?: string | undefined;
  getToken?: (() => Promise<string>) | undefined;
  onExpiring?: ((info: TokenExpiringInfo) => void) | undefined;
  onRefreshError?: ((e: EmbedError) => void) | undefined;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

/**
 * Holds the embed token in memory only (never storage, cookies or URLs) and refreshes it through the
 * host callback `getToken` 60 s before expiry.
 */
export class TokenManager {
  private token: string | null = null;
  private expMs: number | null = null;
  private timer: unknown = null;
  private inflight: Promise<string> | null = null;
  private disposed = false;
  private getTokenFn: (() => Promise<string>) | undefined;
  private onExpiring: ((info: TokenExpiringInfo) => void) | undefined;
  private onRefreshError: ((e: EmbedError) => void) | undefined;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (id: unknown) => void;

  constructor(opts: TokenManagerOptions = {}) {
    this.getTokenFn = opts.getToken;
    this.onExpiring = opts.onExpiring;
    this.onRefreshError = opts.onRefreshError;
    this.now = opts.now ?? (() => Date.now());
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
    if (opts.token) this.setToken(opts.token);
  }

  /** Replaces callbacks without touching the current token. */
  configure(opts: Pick<TokenManagerOptions, 'getToken' | 'onExpiring' | 'onRefreshError'>): void {
    this.getTokenFn = opts.getToken;
    this.onExpiring = opts.onExpiring;
    this.onRefreshError = opts.onRefreshError;
  }

  canRefresh(): boolean {
    return this.getTokenFn !== undefined;
  }

  current(): string | null {
    return this.token;
  }

  expiresAtMs(): number | null {
    return this.expMs;
  }

  setToken(token: string): void {
    this.token = token;
    const claims = decodeClaims(token);
    this.expMs = claims ? claims.exp * 1000 : null;
    this.schedule();
  }

  private schedule(): void {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    if (this.disposed || this.expMs === null) return;
    const delay = Math.max(0, this.expMs - REFRESH_LEAD_MS - this.now());
    // setTimeout overflows above 2^31 ms; real tokens live 15 minutes at most.
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.onTimer();
    }, Math.min(delay, 2_147_483_000));
  }

  private async onTimer(): Promise<void> {
    if (this.disposed || this.expMs === null) return;
    this.onExpiring?.({ expiresAt: new Date(this.expMs).toISOString() });
    if (!this.getTokenFn) return;
    try {
      await this.refresh();
    } catch (e) {
      if (e instanceof EmbedError) this.onRefreshError?.(e);
    }
  }

  /** Calls the host callback once even when several callers ask at the same time. */
  refresh(): Promise<string> {
    const getToken = this.getTokenFn;
    if (!getToken) {
      return Promise.reject(
        new EmbedError('expired_token', 'The embed token expired and no getToken callback was provided.'),
      );
    }
    if (this.inflight) return this.inflight;
    const run = async (): Promise<string> => {
      let next: unknown;
      try {
        next = await getToken();
      } catch {
        throw new EmbedError('unauthenticated', 'Could not obtain a new embed token from getToken.');
      }
      if (typeof next !== 'string' || next === '') {
        throw new EmbedError('invalid_token', 'getToken returned an empty token.');
      }
      this.setToken(next);
      return next;
    };
    const p = run().finally(() => {
      if (this.inflight === p) this.inflight = null;
    });
    this.inflight = p;
    return p;
  }

  /** Token for the next request; refreshes first when missing or about to expire. */
  async get(): Promise<string> {
    const stale = this.token === null || (this.expMs !== null && this.expMs - EXPIRY_SKEW_MS <= this.now());
    if (!stale && this.token !== null) return this.token;
    if (this.canRefresh()) return this.refresh();
    if (this.token === null) throw new EmbedError('config_error', 'Provide a token or a getToken callback.');
    throw new EmbedError('expired_token', 'The embed token expired and no getToken callback was provided.');
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    this.token = null;
    this.inflight = null;
  }
}
