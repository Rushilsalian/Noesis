import { createServiceSupabase } from '@noesis/db/service';
import { assertHostAllowed } from '@noesis/query-engine/net';
import { getConnector, openTestSession } from '@noesis/query-engine/connectors';
import { loadKeyring } from '@noesis/query-engine/secrets';
import type { DatasourceDeps } from './service';
import type { Db } from './store';
import { logEvent } from '../http';

/** Real dependencies (server-only). Tests build `DatasourceDeps` with fakes instead. */
export function createDatasourceDeps(): DatasourceDeps {
  return {
    db: createServiceSupabase() as unknown as Db,
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
    env: process.env,
    keyring: () => loadKeyring(process.env),
    getConnector,
    openTestSession: (ds) => openTestSession(ds),
    assertHostAllowed: (host, user) => assertHostAllowed(host, user ? { user } : {}),
    log: logEvent,
  };
}
