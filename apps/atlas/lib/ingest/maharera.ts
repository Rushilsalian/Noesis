import 'server-only';
import { createHash } from 'node:crypto';
import { ProjectStatus } from '@noesis/shared';
import { type MaharaCursor } from './cursor';
import { IngestError } from './errors';
import { assertRobotsAllow, MAHARERA_HOSTS, type PoliteFetcher } from './http';

/**
 * MahaRERA module (spec §2 and §4).
 *
 * STATUS: the fetcher is DISABLED. The user is asking MahaRERA whether low-rate automated read
 * access is permitted (docs/specs/atlas-maharera-recon.md, "Decision"). `normalise()` is built
 * and tested against hand-made fixtures only; the raw field names below are an ASSUMPTION about
 * a plausible list/detail shape and must be re-mapped after the post-permission recon.
 *
 * Enabling needs BOTH (1) a reviewed code change flipping MAHARERA_ACCESS_CONFIRMED and
 * (2) the source's `approval_note` (set by a reviewed migration) containing the marker
 * MAHARERA_APPROVAL_MARKER. Neither can be supplied through an environment variable.
 */
export const MAHARERA_ACCESS_CONFIRMED = false as boolean;
export const MAHARERA_APPROVAL_MARKER = 'MahaRERA access confirmed:';

/** Throws unless both enablement conditions hold. Called before every fetch and run start. */
export function assertAccessFlag(): void {
  if (!MAHARERA_ACCESS_CONFIRMED) throw new IngestError('source_access_not_confirmed');
}

export function assertAccessConfirmed(source: { approvalNote: string | null }): void {
  assertAccessFlag();
  if (!source.approvalNote || !source.approvalNote.includes(MAHARERA_APPROVAL_MARKER)) {
    throw new IngestError('source_access_not_confirmed');
  }
}

export interface FetchContext {
  source: { approvalNote: string | null };
  fetcher: PoliteFetcher;
}

export interface FetchedBatch {
  rows: unknown[];
  nextCursor: MaharaCursor;
  done: boolean;
}

/**
 * Run-start check: access gate first (so nothing is requested while disabled), then robots.txt
 * (403/unreadable or disallow => blocked). Paths are checked at the site root until the recon
 * has pinned the list/detail pages.
 */
export async function preflight(ctx: FetchContext): Promise<void> {
  assertAccessConfirmed(ctx.source);
  const host = MAHARERA_HOSTS[0];
  if (!host) throw new IngestError('internal_error');
  await assertRobotsAllow(ctx.fetcher, host, ['/']);
}

/**
 * DISABLED. Always throws today: first `source_access_not_confirmed`; after enablement, until
 * the recon has pinned the list/detail pages, `source_endpoint_unverified` (no endpoint is
 * hard-coded anywhere, spec §2).
 */
export function fetchBatch(_cursor: MaharaCursor, ctx: FetchContext): Promise<FetchedBatch> {
  try {
    assertAccessConfirmed(ctx.source);
  } catch (err) {
    return Promise.reject(err);
  }
  return Promise.reject(new IngestError('source_endpoint_unverified'));
}

// ---------------------------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------------------------

export type PromoterType =
  | 'individual'
  | 'company'
  | 'llp'
  | 'partnership'
  | 'trust'
  | 'society'
  | 'authority'
  | 'other'
  | 'unknown';

export const MMR_DISTRICTS: readonly string[] = ['Mumbai City', 'Mumbai Suburban', 'Thane', 'Palghar', 'Raigad'];

export interface NormalisedProject {
  externalRef: string;
  name: string;
  promoterType: PromoterType;
  /** Null for individual and unknown promoters (spec Q7). */
  developer: string | null;
  district: string;
  taluka: string | null;
  village: string | null;
  locality: string | null;
  pincode: string | null;
  status: string | null;
  totalUnits: number | null;
  registrationDate: string;
  completionDateOriginal: string | null;
  possessionDate: string | null;
  lat: number | null;
  lon: number | null;
  /** sha256 hex of the canonical JSON of every field above. */
  contentHash: string;
  /** Original registration number string, as published. */
  registrationNoOriginal: string;
  /** Status text as published (cleaned, <= 200 chars); sent as raw.status_raw. */
  statusRaw: string | null;
}

export type RejectReason =
  | 'not_an_object'
  | 'bad_registration_no'
  | 'bad_name'
  | 'bad_registration_date'
  | 'out_of_scope_district';

export interface Rejected {
  rejected: true;
  reason: RejectReason;
}

export function isRejected(r: NormalisedProject | Rejected): r is Rejected {
  return 'rejected' in r;
}

const LEN = { name: 200, developer: 200, district: 100, taluka: 120, village: 120, locality: 120, status: 40, regNo: 64 } as const;

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

/** Strip markup and control characters, collapse whitespace, cap length. Null when empty. */
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const s = String(v)
    .replace(/<[^>]*>/g, ' ')
    .replace(CONTROL, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max).trim() : s;
}

/** Accepts YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY. Returns a real calendar date in 1990..2100 or null. */
export function parseDate(v: unknown): string | null {
  const s = cleanText(v, 20);
  if (!s) return null;
  let y: number;
  let m: number;
  let d: number;
  let mt = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s);
  if (mt) {
    y = Number(mt[1]);
    m = Number(mt[2]);
    d = Number(mt[3]);
  } else {
    mt = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
    if (!mt) return null;
    d = Number(mt[1]);
    m = Number(mt[2]);
    y = Number(mt[3]);
  }
  if (y < 1990 || y > 2100) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function classifyPromoter(v: unknown): PromoterType {
  const s = cleanText(v, 80)?.toLowerCase();
  if (!s) return 'unknown';
  if (/\bindividual\b|\bproprietor|\bhuf\b/.test(s)) return 'individual';
  if (/\bllp\b|limited liability partnership/.test(s)) return 'llp';
  if (/\bpartnership\b|\bfirm\b/.test(s)) return 'partnership';
  if (/\b(company|pvt|private|ltd|limited|corporate)\b/.test(s)) return 'company';
  if (/\btrust\b/.test(s)) return 'trust';
  if (/\bsociet(y|ies)\b|co-?operative/.test(s)) return 'society';
  if (/\b(authority|government|govt|corporation|board|mhada|sra|cidco|municipal)\b/.test(s)) return 'authority';
  return 'other';
}

function normaliseRegNo(v: unknown): { norm: string; original: string } | null {
  const original = cleanText(v, LEN.regNo);
  if (!original) return null;
  const norm = original.replace(/\s+/g, '').toUpperCase();
  return /^[A-Z0-9][A-Z0-9/-]{4,63}$/.test(norm) ? { norm, original } : null;
}

function canonicalDistrict(v: unknown): string | null {
  const s = cleanText(v, LEN.district)?.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if (!s) return null;
  switch (s) {
    case 'mumbai city':
    case 'mumbai':
      return 'Mumbai City';
    case 'mumbai suburban':
    case 'mumbai sub urban':
    case 'mumbai suburb':
      return 'Mumbai Suburban';
    case 'thane':
      return 'Thane';
    case 'palghar':
      return 'Palghar';
    case 'raigad':
    case 'raigarh':
      return 'Raigad';
    default:
      return null;
  }
}

function parseUnits(v: unknown): number | null {
  const s = cleanText(v, 12);
  if (!s || !/^\d{1,7}$/.test(s)) return null;
  return Number(s);
}

function parseCoord(v: unknown, min: number, max: number): number | null {
  const s = cleanText(v, 20);
  if (!s || !/^-?\d{1,3}(\.\d{1,10})?$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
}

/** Keys the module reads; everything else on the raw row is ignored (allow-list). */
const FIELD = {
  regNo: 'registrationNo',
  name: 'projectName',
  promoterType: 'promoterType',
  promoterName: 'promoterName',
  district: 'district',
  taluka: 'taluka',
  village: 'village',
  locality: 'locality',
  pincode: 'pincode',
  status: 'status',
  registrationDate: 'registrationDate',
  completionOriginal: 'proposedCompletionOriginal',
  completionRevised: 'proposedCompletionRevised',
  units: 'totalUnits',
  lat: 'latitude',
  lon: 'longitude',
} as const;

export function hashProject(p: Omit<NormalisedProject, 'contentHash'>): string {
  // Fixed key order; this is the canonical form hashed.
  const canonical = JSON.stringify([
    p.externalRef,
    p.name,
    p.promoterType,
    p.developer,
    p.district,
    p.taluka,
    p.village,
    p.locality,
    p.pincode,
    p.status,
    p.totalUnits,
    p.registrationDate,
    p.completionDateOriginal,
    p.possessionDate,
    p.lat,
    p.lon,
  ]);
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Raw scraped row -> allow-listed, length-capped project, or a rejection with a fixed reason.
 * Fields outside the allow-list (contacts, PAN, addresses, documents) are never read.
 * Promoter rule (Q7): individual and unknown promoters have `developer = null`.
 */
export function normalise(row: unknown): NormalisedProject | Rejected {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return { rejected: true, reason: 'not_an_object' };
  const r = row as Record<string, unknown>;

  const reg = normaliseRegNo(r[FIELD.regNo]);
  if (!reg) return { rejected: true, reason: 'bad_registration_no' };
  const name = cleanText(r[FIELD.name], LEN.name);
  if (!name) return { rejected: true, reason: 'bad_name' };
  const registrationDate = parseDate(r[FIELD.registrationDate]);
  if (!registrationDate) return { rejected: true, reason: 'bad_registration_date' };
  const district = canonicalDistrict(r[FIELD.district]);
  if (!district) return { rejected: true, reason: 'out_of_scope_district' };

  const promoterType = classifyPromoter(r[FIELD.promoterType]);
  const developer =
    promoterType === 'individual' || promoterType === 'unknown' ? null : cleanText(r[FIELD.promoterName], LEN.developer);

  const statusText = cleanText(r[FIELD.status], LEN.status);
  const status = statusText !== null && ProjectStatus.safeParse(statusText).success ? statusText : null;

  const pin = cleanText(r[FIELD.pincode], 10);
  const lat = parseCoord(r[FIELD.lat], -90, 90);
  const lon = parseCoord(r[FIELD.lon], -180, 180);
  const hasPoint = lat !== null && lon !== null;

  const base: Omit<NormalisedProject, 'contentHash'> = {
    externalRef: reg.norm,
    name,
    promoterType,
    developer,
    district,
    taluka: cleanText(r[FIELD.taluka], LEN.taluka),
    village: cleanText(r[FIELD.village], LEN.village),
    locality: cleanText(r[FIELD.locality], LEN.locality),
    pincode: pin !== null && /^\d{6}$/.test(pin) ? pin : null,
    status,
    totalUnits: parseUnits(r[FIELD.units]),
    registrationDate,
    completionDateOriginal: parseDate(r[FIELD.completionOriginal]),
    possessionDate: parseDate(r[FIELD.completionRevised]),
    lat: hasPoint ? lat : null,
    lon: hasPoint ? lon : null,
    registrationNoOriginal: reg.original,
    statusRaw: cleanText(r[FIELD.status], 200),
  };
  return { ...base, contentHash: hashProject(base) };
}

/** Row shape accepted by `noesis_atlas_upsert_projects` (scalars only; `raw` is minimal). */
export function toRpcRow(p: NormalisedProject): Record<string, unknown> {
  return {
    external_ref: p.externalRef,
    name: p.name,
    promoter_type: p.promoterType,
    developer: p.developer,
    district: p.district,
    taluka: p.taluka,
    village: p.village,
    locality: p.locality,
    pincode: p.pincode,
    status: p.status,
    total_units: p.totalUnits,
    registration_date: p.registrationDate,
    completion_date_original: p.completionDateOriginal,
    possession_date: p.possessionDate,
    lat: p.lat,
    lon: p.lon,
    // The database keeps only these two scalar strings (allow-list rebuilt server-side).
    raw: { external_ref_original: p.registrationNoOriginal, ...(p.statusRaw ? { status_raw: p.statusRaw } : {}) },
  };
}
