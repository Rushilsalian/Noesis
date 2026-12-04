import { createHash } from 'node:crypto';
import type { AtlasDb } from './atlas-rpc';
import { rpcShapes, rpcSummary, selectHpi } from './atlas-rpc';
import { ATLAS_CITY, HPI_CITY, mapHpi, mapShapes, mapSummary, monthStart } from './mappers';

/** Data loaders shared by the route handlers and the server-rendered map page. */

export async function loadShapes(db: AtlasDb) {
  const data = mapShapes(await rpcShapes(db, ATLAS_CITY));
  // Version alone is not enough: a reload under the same version must not serve stale shapes.
  const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 24);
  return { data, etag: `${String(data.boundaryVersion)}-${hash}` };
}

export async function loadSummary(db: AtlasDb, q: { from: string; to: string; statuses?: string[] | undefined }) {
  const rows = await rpcSummary(db, {
    city: ATLAS_CITY,
    from: monthStart(q.from),
    to: monthStart(q.to),
    statuses: q.statuses ?? null,
  });
  return { data: mapSummary(rows) };
}

export async function loadHpi(db: AtlasDb) {
  const rows = await selectHpi(db, HPI_CITY);
  // Validator over the served series (count, latest quarter, values): changes when any point does.
  const etag = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 24);
  return { data: mapHpi(rows), etag };
}
