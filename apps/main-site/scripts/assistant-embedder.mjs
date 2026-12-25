/**
 * Node embedder for the build script, the semantic eval and calibration: the same model files and settings the
 * worker uses (q8, mean pooling, normalised), loaded from public/assistant/<v>/models/ with remote models off.
 * Needs `pnpm -F main-site fetch:assistant` first.
 */
import { join } from 'node:path';
import { assetDirFor, readLock, verifyAssets } from './fetch-assistant-model.mjs';

export function modelRefFromLock() {
  const { lock, assetVersion } = readLock();
  return { id: lock.model.id, revision: lock.model.revision, assetVersion };
}

/** True when the fetched model and runtime files are present and match the lock. */
export function assetsReady() {
  return verifyAssets().problems.length === 0;
}

/** Returns `(text) => Promise<Float32Array>` backed by onnxruntime-node. */
export async function createNodeEmbedder() {
  const { problems, assetVersion } = verifyAssets();
  if (problems.length) throw new Error(`assistant model not fetched (${problems[0]}). Run: pnpm -F main-site fetch:assistant`);
  const { lock } = readLock();
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = `${join(assetDirFor(assetVersion), 'models')}/`;
  const extractor = await pipeline('feature-extraction', lock.model.id, { dtype: lock.model.dtype });
  return async (text) => {
    const out = await extractor(text, { pooling: 'mean', normalize: true });
    return Float32Array.from(out.data);
  };
}
