import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadTestEnv } from './env';

/**
 * Noesis Atlas ingest functions against the dev project (shared/production DB): idempotent upsert,
 * run locking, micro-market assignment, Q7 developer rule, noesis_atlas_norm, boundary geometry.
 *
 * Safety: every run this file starts is finished with status 'error' / error_code 'test_run'
 * (never 'ok'/'partial', which stamp last_ingested_at, and never 'blocked', which pauses the
 * source). Test projects use external_ref TEST-ATL-<run>-* and are deleted in afterAll together
 * with the test run rows. No env values are printed.
 */
const env = loadTestEnv();
const runId = randomUUID().slice(0, 8);
const PREFIX = `TEST-ATL-${runId}-`;
const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } } as const;
const svc: SupabaseClient = createClient(env.url, env.secretKey, NO_SESSION);

const here = dirname(fileURLToPath(import.meta.url));
const ALIAS_CSV = join(here, '../../../data/atlas/micromarkets/locality-aliases.csv');

const runIds: string[] = [];
let sourceId = '';

async function begin(trigger: 'manual' | 'cron' | 'backfill' = 'manual'): Promise<string> {
  const res = await svc.rpc('noesis_atlas_ingest_begin', { p_slug: 'osm', p_trigger: trigger });
  if (res.error || !res.data) {
    throw new Error(`ingest_begin failed: ${res.error?.code} ${res.error?.message}`);
  }
  const id = res.data as string;
  runIds.push(id);
  return id;
}

type Counts = { inserted: number; updated: number; unchanged: number; rejected: number; unmatched: number };

async function upsert(run: string, rows: Record<string, unknown>[]): Promise<Counts> {
  const res = await svc.rpc('noesis_atlas_upsert_projects', { p_run_id: run, p_rows: rows });
  if (res.error) throw new Error(`upsert_projects failed: ${res.error.code} ${res.error.message}`);
  const data = res.data as Counts[] | Counts;
  return Array.isArray(data) ? (data[0] as Counts) : data;
}

/** ALWAYS 'error' + 'test_run' (see header). */
async function finishTest(run: string, c: Partial<Counts> & { seen: number }): Promise<void> {
  const res = await svc.rpc('noesis_atlas_ingest_finish', {
    p_run_id: run,
    p_status: 'error',
    p_rows_seen: c.seen,
    p_rows_inserted: c.inserted ?? 0,
    p_rows_updated: c.updated ?? 0,
    p_rows_unchanged: c.unchanged ?? 0,
    p_rows_rejected: c.rejected ?? 0,
    p_rows_unmatched: c.unmatched ?? 0,
    p_cursor: {},
    p_error_code: 'test_run',
  });
  if (res.error) throw new Error(`ingest_finish failed: ${res.error.code} ${res.error.message}`);
}

type ProjectRow = {
  external_ref: string;
  developer: string | null;
  promoter_type: string;
  micromarket_id: string | null;
  match_method: string;
  updated_at: string;
  raw: Record<string, unknown>;
};

async function projects(): Promise<Map<string, ProjectRow>> {
  const res = await svc
    .from('noesis_atlas_projects')
    .select('external_ref,developer,promoter_type,micromarket_id,match_method,updated_at,raw')
    .like('external_ref', `${PREFIX}%`);
  if (res.error) throw new Error(`select projects: ${res.error.message}`);
  return new Map((res.data as ProjectRow[]).map((r) => [r.external_ref, r]));
}

async function mmId(slug: string): Promise<string> {
  const res = await svc.from('noesis_atlas_micromarkets').select('id').eq('slug', slug).order('boundary_version', { ascending: false }).limit(1);
  const id = (res.data as { id: string }[] | null)?.[0]?.id;
  if (!id) throw new Error(`micromarket ${slug} not loaded`);
  return id;
}

// ---------------------------------------------------------------------------------------------
// Geometry helpers (no turf dependency)
// ---------------------------------------------------------------------------------------------
type Pos = [number, number];
type Ring = Pos[];
type MultiPoly = Ring[][];
type Mm = { slug: string; boundary_version: number; geom: { type: string; crs?: { properties?: { name?: string } }; coordinates: MultiPoly }; geom_display: { type: string; coordinates: MultiPoly } };

function inRing(p: Pos, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as Pos;
    const [xj, yj] = ring[j] as Pos;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inMulti(p: Pos, mp: MultiPoly): boolean {
  return mp.some((poly) => inRing(p, poly[0] as Ring) && !poly.slice(1).some((h) => inRing(p, h)));
}
function distToSeg(p: Pos, a: Pos, b: Pos): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function distToBoundary(p: Pos, mp: MultiPoly): number {
  let d = Infinity;
  for (const poly of mp) {
    for (const ring of poly) {
      for (let i = 1; i < ring.length; i++) d = Math.min(d, distToSeg(p, ring[i - 1] as Pos, ring[i] as Pos));
    }
  }
  return d;
}
function bbox(mp: MultiPoly): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of mp) for (const ring of poly) for (const [x, y] of ring) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}
function ringsWellFormed(mp: MultiPoly): boolean {
  return mp.every((poly) => poly.length > 0 && poly.every((ring) => {
    if (ring.length < 4) return false;
    const a = ring[0] as Pos;
    const b = ring[ring.length - 1] as Pos;
    return a[0] === b[0] && a[1] === b[1] && ring.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  }));
}

let mms: Mm[] = [];

/** A point at least `margin` degrees inside `target` and outside every other micro-market. */
function interiorPoint(target: Mm, margin: number): Pos {
  const [x0, y0, x1, y1] = bbox(target.geom.coordinates);
  const others = mms.filter((m) => m.slug !== target.slug);
  const steps = 60;
  let best: { p: Pos; d: number } | null = null;
  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      const p: Pos = [x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * j) / steps];
      if (!inMulti(p, target.geom.coordinates)) continue;
      if (others.some((o) => inMulti(p, o.geom.coordinates))) continue;
      const d = distToBoundary(p, target.geom.coordinates);
      if (d >= margin && (!best || d > best.d)) best = { p, d };
    }
  }
  if (!best) throw new Error(`no interior point found for ${target.slug}`);
  return best.p;
}

// ---------------------------------------------------------------------------------------------
// Alias fixtures from the committed CSV
// ---------------------------------------------------------------------------------------------
type Alias = { kind: string; district: string; taluka: string; name: string; slug: string };
function parseAliases(): Alias[] {
  const lines = readFileSync(ALIAS_CSV, 'utf8').split(/\r?\n/).filter((l) => l.length > 0);
  return lines.slice(1).map((l) => {
    const [kind, district, taluka, name, slug] = l.split(',');
    return { kind: kind ?? '', district: district ?? '', taluka: taluka ?? '', name: name ?? '', slug: slug ?? '' };
  }).filter((a) => !/["]/.test(a.name));
}
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

beforeAll(async () => {
  const s = await svc.from('noesis_atlas_sources').select('id').eq('slug', 'osm').single();
  if (s.error || !s.data) throw new Error('osm source missing');
  sourceId = (s.data as { id: string }).id;
  const m = await svc.from('noesis_atlas_micromarkets').select('slug,boundary_version,geom,geom_display');
  if (m.error) throw new Error(`select micromarkets: ${m.error.message}`);
  const all = m.data as Mm[];
  const maxV = Math.max(...all.map((x) => x.boundary_version));
  mms = all.filter((x) => x.boundary_version === maxV);
});

afterAll(async () => {
  const errs: string[] = [];
  const p = await svc.from('noesis_atlas_projects').delete().like('external_ref', `${PREFIX}%`);
  if (p.error) errs.push(`projects delete: ${p.error.message}`);
  if (runIds.length > 0) {
    // Close any run still open (error/test_run only), then delete the run rows.
    for (const id of runIds) {
      await svc.rpc('noesis_atlas_ingest_finish', {
        p_run_id: id, p_status: 'error', p_rows_seen: 0, p_rows_inserted: 0, p_rows_updated: 0,
        p_rows_unchanged: 0, p_rows_rejected: 0, p_rows_unmatched: 0, p_cursor: {}, p_error_code: 'test_run',
      });
    }
    const r = await svc.from('noesis_atlas_ingest_runs').delete().in('id', runIds);
    if (r.error) errs.push(`ingest_runs delete (service_role may lack DELETE): ${r.error.code} ${r.error.message}`);
  }
  if (errs.length > 0) throw new Error(errs.join('; '));
});

// ---------------------------------------------------------------------------------------------
describe('atlas ingest: idempotent upsert, assignment and counts', () => {
  const aliases = parseAliases();
  const keyCount = new Map<string, Set<string>>();
  for (const a of aliases) {
    const k = `${a.kind}|${norm(a.district)}|${a.taluka}|${norm(a.name)}`;
    (keyCount.get(k) ?? keyCount.set(k, new Set()).get(k))?.add(a.slug);
  }
  const uniqueLoc = aliases.find((a) => a.kind === 'locality' && a.taluka === '' && keyCount.get(`locality|${norm(a.district)}||${norm(a.name)}`)?.size === 1);
  const uniqueVil = aliases.find((a) => a.kind === 'village' && a.taluka === '' && keyCount.get(`village|${norm(a.district)}||${norm(a.name)}`)?.size === 1);
  const ambig = aliases.find((a) => a.kind === 'locality' && a.taluka === '' && (keyCount.get(`locality|${norm(a.district)}||${norm(a.name)}`)?.size ?? 0) > 1);
  const hasPincodeAlias = aliases.some((a) => a.kind === 'pincode');

  const common = { promoter_type: 'company', developer: 'Test Dev Pvt Ltd', status: 'ongoing' };
  let pointSlug = '';
  let batch: Record<string, unknown>[] = [];

  it('fixtures exist in the alias data (ambiguous case present; pincode tier skipped when absent)', () => {
    expect(uniqueLoc).toBeDefined();
    expect(uniqueVil).toBeDefined();
    expect(ambig, 'no ambiguous locality alias in data: ambiguous case would be skipped').toBeDefined();
    if (!hasPincodeAlias) console.warn('NOTE: no pincode aliases in locality-aliases.csv; pincode tier not tested');
  });

  it('first batch: inserts, assigns by point/locality/village, flags ambiguous and unmatched, rejects bad rows', async () => {
    expect(mms.length).toBeGreaterThan(0);
    const target = mms.find((m) => m.slug === 'colaba-fort-churchgate') ?? (mms[0] as Mm);
    pointSlug = target.slug;
    const [lon, lat] = interiorPoint(target, 1e-4);
    batch = [
      { ...common, external_ref: `${PREFIX}PT`, name: 'Test point', lat: String(lat.toFixed(6)), lon: String(lon.toFixed(6)) },
      { ...common, external_ref: `${PREFIX}LOC`, name: 'Test locality', district: uniqueLoc?.district, locality: uniqueLoc?.name },
      { ...common, external_ref: `${PREFIX}VIL`, name: 'Test village', district: uniqueVil?.district, village: uniqueVil?.name },
      { ...common, external_ref: `${PREFIX}AMB`, name: 'Test ambiguous', district: ambig?.district, locality: ambig?.name },
      { ...common, external_ref: `${PREFIX}NONE`, name: 'Test unmatched', district: 'Thane', locality: 'Zzzz Nowhere Test' },
      { ...common, external_ref: `${PREFIX}BAD`, name: 'Test rejected', pincode: 'not-a-pin' },
    ];
    const run = await begin('manual');
    const c = await upsert(run, batch);
    expect(c).toEqual({ inserted: 5, updated: 0, unchanged: 0, rejected: 1, unmatched: 2 });

    const p = await projects();
    expect(p.size).toBe(5);
    expect(p.has(`${PREFIX}BAD`)).toBe(false);
    expect(p.get(`${PREFIX}PT`)?.micromarket_id).toBe(await mmId(pointSlug));
    expect(p.get(`${PREFIX}PT`)?.match_method).toBe('point');
    expect(p.get(`${PREFIX}LOC`)?.micromarket_id).toBe(await mmId(uniqueLoc?.slug ?? ''));
    expect(p.get(`${PREFIX}LOC`)?.match_method).toBe('locality');
    expect(p.get(`${PREFIX}VIL`)?.micromarket_id).toBe(await mmId(uniqueVil?.slug ?? ''));
    expect(p.get(`${PREFIX}VIL`)?.match_method).toBe('village');
    expect(p.get(`${PREFIX}AMB`)?.micromarket_id).toBeNull();
    expect(p.get(`${PREFIX}AMB`)?.match_method).toBe('ambiguous');
    expect(p.get(`${PREFIX}NONE`)?.micromarket_id).toBeNull();
    expect(p.get(`${PREFIX}NONE`)?.match_method).toBe('unmatched');

    const seen = c.inserted + c.updated + c.unchanged + c.rejected;
    expect(seen).toBe(batch.length);
    await finishTest(run, { seen, ...c });
    const r = await svc.from('noesis_atlas_ingest_runs').select('*').eq('id', run).single();
    const row = r.data as Record<string, unknown>;
    expect(row.status).toBe('error');
    expect(row.error_code).toBe('test_run');
    expect(row.rows_seen).toBe(row.rows_inserted as number + (row.rows_updated as number) + (row.rows_unchanged as number) + (row.rows_rejected as number));
    expect(row.rows_unmatched).toBe(2);
  });

  it.skipIf(hasPincodeAlias)('pincode tier: skipped, locality-aliases.csv has no pincode aliases', () => {});

  it('same batch again: nothing inserted/updated, all unchanged, updated_at stable, rejected re-counted', async () => {
    const before = await projects();
    const run = await begin('manual');
    const c = await upsert(run, batch);
    expect(c).toEqual({ inserted: 0, updated: 0, unchanged: 5, rejected: 1, unmatched: 0 });
    const after = await projects();
    for (const [ref, row] of before) expect(after.get(ref)?.updated_at, ref).toBe(row.updated_at);
    await finishTest(run, { seen: c.inserted + c.updated + c.unchanged + c.rejected, ...c });
  });

  it('a changed row is the only update; a re-run assignment of unchanged rows keeps updated_at', async () => {
    const before = await projects();
    const changed = batch.map((r) => (r.external_ref === `${PREFIX}PT` ? { ...r, name: 'Test point renamed' } : r));
    const run = await begin('manual');
    const c = await upsert(run, changed);
    expect(c).toMatchObject({ inserted: 0, updated: 1, unchanged: 4, rejected: 1 });
    const after = await projects();
    expect(after.get(`${PREFIX}PT`)?.updated_at).not.toBe(before.get(`${PREFIX}PT`)?.updated_at);
    expect(after.get(`${PREFIX}PT`)?.micromarket_id).toBe(before.get(`${PREFIX}PT`)?.micromarket_id);
    for (const ref of [`${PREFIX}LOC`, `${PREFIX}VIL`, `${PREFIX}AMB`, `${PREFIX}NONE`]) {
      expect(after.get(ref)?.updated_at, ref).toBe(before.get(ref)?.updated_at);
    }
    await finishTest(run, { seen: 6, ...c });
  });

  it('assign_micromarkets re-run is a no-op for matched rows (only_unmatched=false)', async () => {
    const before = await projects();
    const res = await svc.rpc('noesis_atlas_assign_micromarkets', { p_source_id: sourceId, p_only_unmatched: false, p_project_ids: null });
    expect(res.error).toBeNull();
    const after = await projects();
    for (const [ref, row] of before) {
      expect(after.get(ref)?.micromarket_id, ref).toBe(row.micromarket_id);
      expect(after.get(ref)?.updated_at, ref).toBe(row.updated_at);
    }
  });
});

describe('atlas ingest: run locking', () => {
  it('concurrent ingest_begin: exactly one wins, the other gets 55006 ingest_already_running', async () => {
    const calls = await Promise.all([1, 2].map(() => svc.rpc('noesis_atlas_ingest_begin', { p_slug: 'osm', p_trigger: 'manual' })));
    const wins = calls.filter((c) => !c.error);
    const losses = calls.filter((c) => c.error);
    for (const w of wins) runIds.push(w.data as string);
    try {
      expect(wins).toHaveLength(1);
      expect(losses).toHaveLength(1);
      expect(losses[0]?.error?.code).toBe('55006');
      expect(losses[0]?.error?.message).toContain('ingest_already_running');
    } finally {
      for (const w of wins) await finishTest(w.data as string, { seen: 0 });
    }
  });

  it('a fresh manual run is not expired by a second begin; a stale cron run (>15 min) is', async () => {
    const fresh = await begin('manual');
    const second = await svc.rpc('noesis_atlas_ingest_begin', { p_slug: 'osm', p_trigger: 'manual' });
    expect(second.error?.code).toBe('55006');
    await finishTest(fresh, { seen: 0 });

    const old = new Date(Date.now() - 20 * 60_000).toISOString();
    const ins = await svc.from('noesis_atlas_ingest_runs').insert({ source_id: sourceId, trigger: 'cron', status: 'running', started_at: old }).select('id').single();
    if (ins.error || !ins.data) {
      console.warn(`NOTE: stale-run expiry not testable (insert denied: ${ins.error?.code}); skipped`);
      return;
    }
    const staleId = (ins.data as { id: string }).id;
    runIds.push(staleId);
    const next = await begin('manual');
    const st = await svc.from('noesis_atlas_ingest_runs').select('status,error_code').eq('id', staleId).single();
    expect(st.data).toEqual({ status: 'error', error_code: 'stale' });
    await finishTest(next, { seen: 0 });
  });
});

describe('atlas ingest: Q7 developer allow-list', () => {
  const rows = [
    { external_ref: `${PREFIX}Q7-IND`, name: 'Q7 individual', promoter_type: 'individual', developer: 'Jane Person' },
    { external_ref: `${PREFIX}Q7-UNK`, name: 'Q7 unknown', promoter_type: 'unknown', developer: 'Jane Person' },
    { external_ref: `${PREFIX}Q7-MISSING`, name: 'Q7 missing type', developer: 'Jane Person' },
    { external_ref: `${PREFIX}Q7-OTHER`, name: 'Q7 other', promoter_type: 'other', developer: 'Jane Person' },
    { external_ref: `${PREFIX}Q7-CO`, name: 'Q7 company', promoter_type: 'company', developer: 'Acme Test Pvt Ltd' },
    { external_ref: `${PREFIX}Q7-RAW`, name: 'Q7 raw', promoter_type: 'company', developer: 'Acme Test Pvt Ltd',
      raw: { status_raw: 'Lapsed', external_ref_original: 'orig-1', personal: 'secret', nested: { a: 1 } } },
  ];
  let ok = false;

  beforeAll(async () => {
    const run = await begin('manual');
    const c = await upsert(run, rows);
    ok = c.inserted === rows.length;
    await finishTest(run, { seen: rows.length, ...c });
  });

  it('batch inserted', () => expect(ok).toBe(true));

  it('individual, unknown and missing promoter_type store developer null', async () => {
    const p = await projects();
    expect(p.get(`${PREFIX}Q7-IND`)?.developer).toBeNull();
    expect(p.get(`${PREFIX}Q7-UNK`)?.developer).toBeNull();
    expect(p.get(`${PREFIX}Q7-MISSING`)?.developer).toBeNull();
    expect(p.get(`${PREFIX}Q7-MISSING`)?.promoter_type).toBe('unknown');
  });

  // Requires migration 20261204000100 (developer becomes an allow-list). Fails before it is applied.
  it('MIGRATION 20261204000100: promoter_type other stores developer null', async () => {
    const p = await projects();
    expect(p.get(`${PREFIX}Q7-OTHER`)?.developer).toBeNull();
  });

  it('company keeps its developer; raw keeps only the two allow-listed scalar keys', async () => {
    const p = await projects();
    expect(p.get(`${PREFIX}Q7-CO`)?.developer).toBe('Acme Test Pvt Ltd');
    expect(p.get(`${PREFIX}Q7-RAW`)?.raw).toEqual({ status_raw: 'Lapsed', external_ref_original: 'orig-1' });
  });
});

describe('noesis_atlas_norm', () => {
  const cases: [string, string][] = [
    ['Andheri (E)', 'andheri east'],
    ['Mira Road (W)', 'mira road west'],
    ['Andheri ( e )', 'andheri east'],
    ['  Kopar-Khairane  ', 'kopar khairane'],
    ['P&T Colony', 'p t colony'],
    ['SECTOR 11', 'sector 11'],
    ['Thane, West.', 'thane west'],
    ['Ghātkopar', 'gh tkopar'],
    ['', ''],
  ];
  it.each(cases)('norm(%j) = %j', async (input, expected) => {
    const res = await svc.rpc('noesis_atlas_norm', { p_text: input });
    expect(res.error).toBeNull();
    expect(res.data).toBe(expected);
  });
  it('null input returns null (strict)', async () => {
    const res = await svc.rpc('noesis_atlas_norm', { p_text: null });
    expect(res.error).toBeNull();
    expect(res.data).toBeNull();
  });
});

describe('loaded micro-market geometry', () => {
  it('52 micro-markets across MMR (39) and BLR (13), all MULTIPOLYGON in SRID 4326, well-formed, display geometry present', () => {
    expect(mms.length).toBe(52);
    expect(mms.length).toBeGreaterThanOrEqual(30);
    for (const m of mms) {
      expect(m.geom.type, m.slug).toBe('MultiPolygon');
      expect(m.geom.crs?.properties?.name, m.slug).toMatch(/4326/);
      expect(ringsWellFormed(m.geom.coordinates), `${m.slug} geom rings`).toBe(true);
      expect(m.geom_display.type, m.slug).toBe('MultiPolygon');
      expect(ringsWellFormed(m.geom_display.coordinates), `${m.slug} geom_display rings`).toBe(true);
    }
  });

  it('shapes RPC returns every micro-market per city with polygonal geometry', async () => {
    const res = await svc.rpc('noesis_atlas_micromarket_shapes', { p_city: 'MMR' });
    expect(res.error).toBeNull();
    const fc = res.data as { features: { geometry: { type: string } }[]; boundaryVersion: number };
    expect(fc.features).toHaveLength(39);
    expect(fc.features.every((f) => f.geometry.type === 'MultiPolygon')).toBe(true);

    const blrRes = await svc.rpc('noesis_atlas_micromarket_shapes', { p_city: 'BLR' });
    expect(blrRes.error).toBeNull();
    const blrFc = blrRes.data as { features: { geometry: { type: string } }[]; boundaryVersion: number };
    expect(blrFc.features).toHaveLength(13);
    expect(blrFc.features.every((f) => f.geometry.type === 'MultiPolygon')).toBe(true);
  });

  // st_isvalid(geom) and st_isvalid(geom_display) are CHECK constraints (noesis_atlas_micromarkets_geom_valid,
  // _geom_display_valid), so every stored row is valid by construction; PostGIS predicates are not callable
  // through PostgREST. This is a JS proxy for the overlap rule: no vertex of one micro-market lies strictly
  // inside another (more than ~1 m from its boundary), which any overlap larger than a sliver would cause.
  it('no micro-market has a vertex strictly inside another (overlap proxy for area < 1e-8)', () => {
    const margin = 1e-5;
    const boxes = mms.map((m) => bbox(m.geom.coordinates));
    const offenders: string[] = [];
    for (let i = 0; i < mms.length; i++) {
      for (let j = 0; j < mms.length; j++) {
        if (i === j) continue;
        const a = boxes[i] as number[], b = boxes[j] as number[];
        if (a[0]! > b[2]! || b[0]! > a[2]! || a[1]! > b[3]! || b[1]! > a[3]!) continue;
        const A = mms[i] as Mm, B = mms[j] as Mm;
        for (const poly of A.geom.coordinates) for (const v of poly[0] as Ring) {
          if (inMulti(v, B.geom.coordinates) && distToBoundary(v, B.geom.coordinates) > margin) {
            offenders.push(`${A.slug} in ${B.slug}`);
            break;
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
