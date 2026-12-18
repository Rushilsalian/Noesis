/**
 * Tunable constants for "Ask Noesis" (docs/specs/site-assistant.md §4-§5).
 * No imports: safe for the launcher chunk.
 */

/** BM25 score at or above which a FAQ chunk answers on its own (one card). Calibrated against content/assistant/faq.ts. */
export const B_FAQ = 6;
/** BM25 floor for a content chunk to be shown at all; below it the answer is "no good match". */
export const B_MIN = 3;
/** A chunk must contain at least this share of the query's distinct terms to be shown. */
export const B_MIN_COVERAGE = 0.6;
/** A FAQ answers alone only if its score is at least this fraction of the best chunk score. */
export const B_FAQ_RATIO = 0.6;
/**
 * BM25 Lab penalty, as a multiplier on the score of chunks with `lab: true`
 * (a Lab chunk needs to be ~1.25x better than a core chunk to tie with it).
 * Not applied when the query names a Lab product.
 */
export const LAB_PENALTY = 0.8;

/**
 * Semantic (cosine) thresholds, calibrated against lib/assistant/eval/questions.ts with the pinned model
 * (see the P2 handoff for the scores and how many questions each change flipped).
 */
/** A FAQ phrasing at or above this cosine answers alone (one card). */
export const T_FAQ = 0.8;
/** Cosine floor for a content chunk to be shown at all. */
export const T_MIN = 0.35;
/** Cosine subtraction for chunks with `lab: true`, unless the query names a Lab product. */
export const LAB_PENALTY_SEMANTIC = 0.08;

/** The worker stays on BM25 if the model is not ready within this long (spec §6 capability gate). */
export const MODEL_READY_TIMEOUT_MS = 20_000;
/** Bump when the text that is embedded per chunk or FAQ phrasing changes; part of the index hash. */
export const EMBED_RECIPE = 'v1';
/** Self-hosted model and runtime live under this prefix + `<assetVersion>/{models,ort}/`. */
export const ASSET_ROOT = '/assistant/';

export const MAX_QUERY_CHARS = 300;
export const TOP_K = 3;
export const DEBOUNCE_MS = 150;

export const INDEX_URL = '/assistant/index.json';

export const STORAGE_KEY = 'noesis.assistant.v1';
export const SESSION_KEY = 'noesis.assistant.session';

/** BM25 parameters (spec §4). */
export const BM25_K1 = 1.2;
export const BM25_B = 0.75;
