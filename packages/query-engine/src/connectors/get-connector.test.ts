import { describe, expect, it } from 'vitest';
import type { LoadedDatasource } from '../types';
import { DEMO_POOL_MAX, createGetConnector } from './index';

const demo = {
  id: 'ds-demo-1',
  workspaceId: 'w',
  type: 'demo',
  config: { type: 'demo' },
  configVersion: 1,
  status: 'active',
  secretCiphertext: null,
  secretKeyVersion: null,
} as unknown as LoadedDatasource;

describe('getConnector concurrency', () => {
  it('six parallel cold requests share one connector (one pool)', async () => {
    const pem = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
    const get = createGetConnector({
      env: { NOESIS_DEMO_DATABASE_URL: 'postgres://u:p@localhost:6543/postgres', NOESIS_DEMO_DATABASE_CA_PEM: pem },
    });
    const all = await Promise.all(Array.from({ length: 6 }, () => get(demo)));
    expect(new Set(all).size).toBe(1);
    expect(await get(demo)).toBe(all[0]);
    expect(DEMO_POOL_MAX).toBe(1);
  });
});
