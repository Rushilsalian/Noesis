/**
 * Message contract between the panel (main thread) and lib/assistant/assistant.worker.ts (spec §4, P2).
 * Types only: no runtime code, so importing it adds nothing to any chunk.
 *
 * Flow: the panel fetches and validates index.json, then posts `init` with the parsed index and a capability
 * verdict. The worker answers with BM25 at once (`status: basic`), loads the model in the background when
 * `semantic` is allowed, and switches to semantic search once ready (`status: semantic`). If the model fails
 * or is not ready within MODEL_READY_TIMEOUT_MS it stays on BM25 and reports `status: basic` with a reason.
 * Query text never leaves the page and the worker: no fetch carries it and nothing logs it.
 */
import type { AnswerResult, AssistantIndex } from './schemas';

export type EngineMode = 'basic' | 'semantic';

/** Why the engine is (still) on BM25. Codes only, never query text. */
export type BasicReason = 'loading-model' | 'capability' | 'model-timeout' | 'model-error' | 'no-vectors';

export type ToWorker =
  | { type: 'init'; index: AssistantIndex; semantic: boolean }
  /** `id` increases per query; the worker drops any query older than the newest it has received. */
  | { type: 'query'; id: number; query: string };

export type FromWorker =
  | { type: 'status'; mode: 'basic'; reason: BasicReason }
  | { type: 'status'; mode: 'semantic' }
  | { type: 'answer'; id: number; mode: EngineMode; result: AnswerResult }
  /** Unrecoverable worker failure; the panel falls back to main-thread BM25. `code` is a fixed string. */
  | { type: 'fatal'; code: string };
