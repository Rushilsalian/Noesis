import { describe, expect, it } from 'vitest';
import type { LoadedDatasource } from '../types';
import { encryptSecret, generateKey, loadKeyring } from '../secrets/crypto';
import { DEMO_POOL_MAX, createGetConnector, poolKeys } from './index';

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

describe('getConnector config changes', () => {
  it('drops the old id:configVersion pool when the config version moves on', async () => {
    const keyring = loadKeyring({ NOESIS_ENCRYPTION_KEY: generateKey(1) });
    const id = '77777777-7777-4777-8777-777777777777';
    const ws = '22222222-2222-4222-8222-222222222222';
    const ds = (configVersion: number): LoadedDatasource =>
      ({
        id,
        workspaceId: ws,
        type: 'postgres',
        config: {
          type: 'postgres',
          host: 'db.example.com',
          port: 5432,
          database: 'app',
          user: 'ro',
          ssl: { mode: 'require' },
        },
        configVersion,
        status: 'active',
        secretCiphertext: encryptSecret('pw', { datasourceId: id, workspaceId: ws }, keyring),
        secretKeyVersion: 1,
      }) as unknown as LoadedDatasource;
    const get = createGetConnector({
      env: {},
      keyring: () => keyring,
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    });
    await get(ds(1));
    expect(poolKeys()).toContain(`${id}:1`);
    await get(ds(2));
    expect(poolKeys()).toContain(`${id}:2`);
    expect(poolKeys()).not.toContain(`${id}:1`);
  });
});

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
