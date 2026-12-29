import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error untyped .mjs script
import { assetDirFor, lockFile, readLock, verifyAssets } from '../../scripts/fetch-assistant-model.mjs';

interface Lock {
  model: { id: string; revision: string; dtype: string; dims: number };
  runtime: { package: string; version: string };
  files: Record<string, string>;
}

describe('model.lock.json', () => {
  const { lock, assetVersion } = (readLock as () => { lock: Lock; assetVersion: string })();

  it('pins a commit sha, q8 and 384 dims', () => {
    expect(lock.model.revision).toMatch(/^[a-f0-9]{40}$/);
    expect(lock.model.dtype).toBe('q8');
    expect(lock.model.dims).toBe(384);
  });

  it('lists only model and runtime files, each with a sha256', () => {
    const paths = Object.keys(lock.files);
    expect(paths.length).toBeGreaterThan(0);
    for (const [path, hash] of Object.entries(lock.files)) {
      expect(path.startsWith(`models/${lock.model.id}/`) || path.startsWith('ort/'), path).toBe(true);
      expect(hash, path).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(paths).toContain(`models/${lock.model.id}/onnx/model_quantized.onnx`);
    expect(paths.some((p) => p.endsWith('.wasm') && !p.includes('jsep') && !p.includes('asyncify') && !p.includes('jspi'))).toBe(true);
  });

  it('derives the asset version from the hash of the lock file itself', () => {
    const hash = createHash('sha256').update(readFileSync(lockFile as string)).digest('hex');
    expect(assetVersion).toBe(hash.slice(0, 8));
  });

  it('matches the committed index model info', () => {
    const index = JSON.parse(readFileSync(join(__dirname, '../../public/assistant/index.json'), 'utf8')) as { model: Record<string, unknown> | null };
    expect(index.model).toMatchObject({ id: lock.model.id, revision: lock.model.revision, assetVersion });
  });

  it.skipIf(!existsSync((assetDirFor as (v: string) => string)(assetVersion)))('fetched files match the lock', () => {
    expect((verifyAssets as () => { problems: string[] })().problems).toEqual([]);
  });
});
