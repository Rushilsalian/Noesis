import { loadTestEnv } from './env';

/** Fail fast with a clear message (no network calls) before any test runs. */
export function setup(): void {
  loadTestEnv();
}
