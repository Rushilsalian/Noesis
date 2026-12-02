import { assertHostAllowed } from '@noesis/query-engine/net';
import { getConnector, openTestSession } from '@noesis/query-engine/connectors';
import { loadKeyring } from '@noesis/query-engine/secrets';
import { getDb } from '../db';
import { logEvent } from '../http';
import type { DatasourceDeps } from './service';

/** Real dependencies (server-only). Tests build `DatasourceDeps` with fakes instead. */
export function createDatasourceDeps(): DatasourceDeps {
  return {
    db: getDb(),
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
