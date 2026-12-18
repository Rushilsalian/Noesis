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
 * Semantic (cosine) thresholds, MiniLM q8. Calibration history (every variant tried is in the P2.1 handoff):
 *   P2:   T_FAQ 0.80, T_MIN 0.35, LAB_PENALTY_SEMANTIC 0.08 -> dev set (eval/heldout.ts) 33/40, original eval 45/46 + 4/4 install.
 *   P2.1: + chunk enrichment, soft FAQ boost, product context, Lab-below-core appearance -> dev 38/40, original 46/46 + 4/4.
 * The dev set was also used to pick the P2.1 values (0.33 / 0.05 sit on a 1-question edge), so treat 38/40 as optimistic
 * and score on a fresh blind set. T_MIN was NOT lowered: 0.30-0.33 flipped no dev question and leaves off-topic
 * queries (best top-1 seen 0.27-0.32) only a 0.03 margin.
 */
/** A FAQ phrasing at or above this cosine answers alone (one card). */
export const T_FAQ = 0.8;
/** Cosine floor for a content chunk to be shown at all. */
export const T_MIN = 0.35;
/** Cosine subtraction for chunks with `lab: true`, unless the query names a Lab product. */
export const LAB_PENALTY_SEMANTIC = 0.08;
/**
 * A FAQ whose best phrasing is at or above this (but under T_FAQ) does not answer alone: its chunk competes with the
 * other chunks, scored max(own cosine, phrasing cosine + FAQ_CHUNK_BOOST). Below it the FAQ is ignored.
 */
export const T_FAQ_SOFT = 0.5;
export const FAQ_CHUNK_BOOST = 0.1;
/**
 * Product context: when the query names no product and the top-5 chunks agree on one (rank-weighted share >= the share
 * below), that product's chunks get a bonus. Only applies when the best chunk is at or above the gate, so
 * off-topic queries never get lifted over T_MIN.
 */
export const PRODUCT_CONTEXT_BONUS = 0.05;
export const PRODUCT_CONTEXT_GATE = 0.33;
export const PRODUCT_CONTEXT_SHARE = 0.6;
/**
 * Lab chunks stay hidden once a core chunk passes T_MIN (unless a Lab product is named), except a Lab chunk that
 * clears this (after the Lab penalty): it is then listed after every core chunk, never above one.
 */
export const LAB_SHOW_MIN = 0.55;

/** The worker stays on BM25 if the model is not ready within this long (spec §6 capability gate). */
export const MODEL_READY_TIMEOUT_MS = 20_000;
/** v2: chunks are embedded as "<Product>: <title>. <text>". Bump when the text that is embedded per chunk or FAQ phrasing changes; part of the index hash. */
export const EMBED_RECIPE = 'v2';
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
