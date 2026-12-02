import { describe, expect, it } from 'vitest';
import type { LoadedDatasource } from '../../src/types';
import { openTestSession } from '../../src/connectors';
import { checkReadOnly } from '../../src/readonly';

/**
 * Opt-in live check of the read-only verification against the shared demo database.
 *   NOESIS_LIVE=1 node --env-file=apps/web/.env.local ./node_modules/vitest/vitest.mjs run packages/query-engine/test/perf/demo-readonly-live.test.ts
 * Needs NOESIS_DEMO_DATABASE_URL and NOESIS_DEMO_DATABASE_CA_PEM. Prints only ok/finding codes.
 */
const enabled =
  process.env.NOESIS_LIVE === '1' &&
  Boolean(process.env.NOESIS_DEMO_DATABASE_URL) &&
  Boolean(process.env.NOESIS_DEMO_DATABASE_CA_PEM);

const demo = {
  id: '22222222-2222-4222-8222-222222222222',
  workspaceId: '11111111-1111-4111-8111-111111111111',
  type: 'demo',
  config: { type: 'demo' },
  configVersion: 1,
  status: 'active',
  secretCiphertext: null,
  secretKeyVersion: null,
} as unknown as LoadedDatasource;

describe.skipIf(!enabled)('demo datasource read-only verification (live)', () => {
  it('passes with no findings', async () => {
    const session = await openTestSession(demo);
    try {
      const t0 = Date.now();
      const findings = await checkReadOnly(session);
      console.log(JSON.stringify({ ok: findings.length === 0, findings: findings.map((f) => f.code), ms: Date.now() - t0 }));
      expect(findings).toEqual([]);
    } finally {
      await session.close();
    }
  }, 30_000);
});
