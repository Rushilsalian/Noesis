import { createHash } from 'node:crypto';
import { ATLAS_CITY_META, type AtlasCity } from '@noesis/shared';
import type { AtlasDb } from './atlas-rpc';
import { rpcShapes, rpcSummary, selectHpi } from './atlas-rpc';
import { ATLAS_CITY, mapHpi, mapShapes, mapSummary, monthStart } from './mappers';

/** Data loaders shared by the route handlers and the server-rendered map page. */

export async function loadShapes(db: AtlasDb, city: AtlasCity = ATLAS_CITY) {
  const data = mapShapes(await rpcShapes(db, city));
  // Version alone is not enough: a reload under the same version must not serve stale shapes.
  const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 24);
  const etagPrefix = city === ATLAS_CITY ? '' : `${city}-`;
  return { data, etag: `${etagPrefix}${String(data.boundaryVersion)}-${hash}` };
}

export async function loadSummary(
  db: AtlasDb,
  q: { city?: AtlasCity | undefined; from: string; to: string; statuses?: string[] | undefined },
) {
  const city = q.city ?? ATLAS_CITY;
  const rows = await rpcSummary(db, {
    city,
    from: monthStart(q.from),
    to: monthStart(q.to),
    statuses: q.statuses ?? null,
  });
  return { data: mapSummary(rows) };
}

export async function loadHpi(db: AtlasDb, city: AtlasCity = ATLAS_CITY) {
  const hpiCity = ATLAS_CITY_META[city].hpiCity;
  const rows = await selectHpi(db, hpiCity);
  // Validator over the served series (count, latest quarter, values): changes when any point does.
  const etag = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 24);
  return { data: mapHpi(rows), etag };
}
