/**
 * Ask Noesis search worker (spec §4, §6). Module worker; the panel posts `init` with the parsed index and a
 * capability verdict, then `query` messages (lib/assistant/worker-protocol.ts).
 *
 * BM25 answers from the first message on. When `semantic` is allowed and the index has vectors, the model is
 * loaded in the background from the site's own origin (`/assistant/<assetVersion>/models/`, remote models off,
 * single-threaded WASM so no COOP/COEP is needed); on success answers switch to cosine search. On an error or
 * after MODEL_READY_TIMEOUT_MS the worker stays on BM25 and says why.
 *
 * Privacy: query text is never logged, posted anywhere or kept after the answer; console output carries fixed
 * codes only; the only network requests are the same-origin asset files above.
 */
/// <reference lib="webworker" />
import { faqEntries } from '../../content/assistant/faq';
import { ASSET_ROOT, MODEL_READY_TIMEOUT_MS } from './config';
import { createRetriever, type Retriever } from './retrieve';
import type { AnswerResult, AssistantIndex } from './schemas';
import { createSemanticRetriever, decodeVectors, type Embedder, type SemanticRetriever } from './semantic';
import type { BasicReason, FromWorker, ToWorker } from './worker-protocol';

const post = (message: FromWorker): void => (self as unknown as DedicatedWorkerGlobalScope).postMessage(message);

let basic: Retriever | null = null;
let semantic: SemanticRetriever | null = null;
let newestQuery = -1;
let timer: ReturnType<typeof setTimeout> | null = null;

function stayBasic(reason: BasicReason): void {
  semantic = null;
  if (timer) clearTimeout(timer);
  timer = null;
  post({ type: 'status', mode: 'basic', reason });
}

/** Loads the pinned model from the site's own origin and returns an embedder. Throws on any failure. */
async function loadEmbedder(index: AssistantIndex): Promise<Embedder> {
  const model = index.model;
  if (!model) throw new Error('no-model');
  const { env, LogLevel, pipeline } = await import('@huggingface/transformers');
  const path = `${ASSET_ROOT}${model.assetVersion}/`;
  const base = `${self.location.origin}${path}`;

  env.allowRemoteModels = false; // visitors never contact Hugging Face or a CDN
  env.logLevel = LogLevel.NONE; // the worker reports its own fixed codes; the library's logs add stack traces
  env.allowLocalModels = true;
  // A root-relative path, not a full URL: transformers.js treats a URL base as a remote host and, with remote
  // models off, would then skip the tokenizer files.
  env.localModelPath = `${path}models/`;
  env.cacheKey = `noesis-assistant-${model.assetVersion}`; // one Cache Storage bucket per asset version
  const wasm = env.backends.onnx.wasm;
  if (!wasm) throw new Error('no-wasm-backend');
  wasm.wasmPaths = { mjs: `${base}ort/ort-wasm-simd-threaded.mjs`, wasm: `${base}ort/ort-wasm-simd-threaded.wasm` };
  wasm.numThreads = 1;
  wasm.proxy = false;

  const extractor = await pipeline('feature-extraction', model.id, { dtype: model.dtype, device: 'wasm' });
  const embed: Embedder = async (text) => {
    const out = await extractor(text, { pooling: model.pooling, normalize: model.normalize });
    return Float32Array.from(out.data as Float32Array);
  };
  const probe = await embed('ready'); // first run compiles the session: surface errors now, not on the first question
  if (probe.length !== model.dims) throw new Error('bad-dims');

  // Drop Cache Storage left by older asset versions.
  try {
    for (const key of await caches.keys()) {
      if (key.startsWith('noesis-assistant-') && key !== env.cacheKey) await caches.delete(key);
    }
  } catch {
    /* best effort */
  }
  return embed;
}

function startModel(index: AssistantIndex): void {
  let settled = false;
  timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    console.warn('[assistant] model-timeout');
    stayBasic('model-timeout');
  }, MODEL_READY_TIMEOUT_MS);

  loadEmbedder(index).then(
    (embed) => {
      if (settled) return; // timed out already: stay on BM25
      settled = true;
      if (timer) clearTimeout(timer);
      timer = null;
      semantic = createSemanticRetriever(index, faqEntries, embed);
      post({ type: 'status', mode: 'semantic' });
    },
    () => {
      if (settled) return;
      settled = true;
      console.warn('[assistant] model-error');
      stayBasic('model-error');
    },
  );
}

function init(index: AssistantIndex, allowSemantic: boolean): void {
  basic = createRetriever(index, faqEntries);
  if (!allowSemantic) return post({ type: 'status', mode: 'basic', reason: 'capability' });
  if (!decodeVectors(index)) return post({ type: 'status', mode: 'basic', reason: 'no-vectors' });
  post({ type: 'status', mode: 'basic', reason: 'loading-model' });
  startModel(index);
}

async function answer(id: number, query: string): Promise<void> {
  if (!basic) return;
  let result: AnswerResult | null = null;
  let mode: 'basic' | 'semantic' = 'basic';
  if (semantic) {
    try {
      result = await semantic.answer(query);
      mode = 'semantic';
    } catch {
      console.warn('[assistant] search-error');
      stayBasic('model-error');
    }
  }
  if (id < newestQuery) return; // superseded while embedding
  post({ type: 'answer', id, mode, result: result ?? basic.answer(query) });
}

/** A rejected answer() would otherwise leave the panel waiting forever: hand over to main-thread BM25. */
function answerSafely(id: number, query: string): void {
  answer(id, query).catch(() => post({ type: 'fatal', code: 'worker-failure' }));
}

self.onmessage = (event: MessageEvent<ToWorker>): void => {
  const msg = event.data;
  try {
    if (msg.type === 'init') init(msg.index, msg.semantic);
    else if (msg.type === 'query') {
      newestQuery = Math.max(newestQuery, msg.id);
      answerSafely(msg.id, msg.query);
    }
  } catch {
    post({ type: 'fatal', code: 'worker-failure' });
  }
};
