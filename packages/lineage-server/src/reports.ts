import { randomUUID } from 'node:crypto';
import { createServiceSupabase } from '@noesis/db/service';
import type { Database } from '@noesis/db/types';
import {
  CreateReportResponse,
  GetReportResponse,
  type ListReportsResponse,
  LineageGraph,
  REPORT_MAX_BYTES,
  ReportSummary,
  type CreateReportRequest,
  type PatchReportRequest,
  type ReportVisibility,
} from '@noesis/shared';
import { generateSlug, sha256Hex } from './generators';
import { BUCKET, sweepOwnerFolder } from './orphans';
import { failResult, okResult, type Result } from './result';

export { BUCKET };
export const MAX_REPORTS_PER_USER = 50;
export const SIGNED_DOWNLOAD_SECONDS = 300;
/** Supabase signed upload URLs are valid for 2 hours. */
const UPLOAD_TTL_MS = 2 * 60 * 60 * 1000;

/** Always list columns: anon select=* on this table fails by design. */
const SUMMARY_COLUMNS = 'id, title, visibility, share_slug, object_count, schema_version, created_at';
const OWNER_COLUMNS = `${SUMMARY_COLUMNS}, owner_id, storage_path, status, size_bytes, sha256`;

type ReportRow = Database['public']['Tables']['noesis_lineage_reports']['Row'];
type SummaryRow = Pick<
  ReportRow,
  'id' | 'title' | 'visibility' | 'share_slug' | 'object_count' | 'schema_version' | 'created_at'
>;
type OwnerRow = SummaryRow &
  Pick<ReportRow, 'owner_id' | 'storage_path' | 'status' | 'size_bytes' | 'sha256'>;

export function rowToSummary(row: SummaryRow): ReportSummary {
  return ReportSummary.parse({
    id: row.id,
    title: row.title,
    visibility: row.visibility,
    slug: row.share_slug,
    objectCount: row.object_count ?? 0,
    schemaVersion: row.schema_version,
    createdAt: new Date(row.created_at).toISOString(),
  });
}

export function reportStoragePath(ownerId: string, reportId: string): string {
  return `reports/${ownerId}/${reportId}.json`;
}

const notFound = () => failResult(404, 'not_found', 'Report not found.');
const internal = () => failResult(500, 'internal', 'Something went wrong.');

export async function createReport(
  userId: string,
  input: CreateReportRequest,
): Promise<Result<CreateReportResponse>> {
  const service = createServiceSupabase();

  // Caps (50 reports, 10 creates/hour from an append-only event log) are enforced atomically
  // inside the database function; this is the only write path for new reports.
  let id = '';
  let slug = '';
  let reserved = false;
  for (let attempt = 0; attempt < 3 && !reserved; attempt++) {
    id = randomUUID();
    slug = generateSlug();
    const { error } = await service.rpc('noesis_lineage_reserve_report', {
      p_owner: userId,
      p_id: id,
      p_slug: slug,
      p_title: input.title,
      p_visibility: input.visibility,
      p_size: input.sizeBytes,
      p_sha256: input.sha256,
      p_object_count: input.objectCount,
    });
    if (!error) {
      reserved = true;
    } else if (error.code === 'NL001') {
      return failResult(429, 'report_limit', 'Report limit reached. Delete a report to share another.');
    } else if (error.code === 'NL002') {
      return failResult(429, 'rate_limited', 'Too many reports created. Try again later.');
    } else if (error.code !== '23505') {
      return internal();
    }
  }
  if (!reserved) return internal();
  const path = reportStoragePath(userId, id);

  const signed = await service.storage.from(BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    await service.from('noesis_lineage_reports').delete().eq('id', id).eq('owner_id', userId);
    return internal();
  }

  return okResult(
    CreateReportResponse.parse({
      id,
      slug,
      uploadUrl: signed.data.signedUrl,
      uploadToken: signed.data.token,
      expiresAt: new Date(Date.now() + UPLOAD_TTL_MS).toISOString(),
    }),
    201,
  );
}

async function loadOwned(service: ReturnType<typeof createServiceSupabase>, id: string, userId: string) {
  const { data, error } = await service
    .from('noesis_lineage_reports')
    .select(OWNER_COLUMNS)
    .eq('id', id)
    .eq('owner_id', userId)
    .maybeSingle();
  return { row: data as OwnerRow | null, error };
}

async function discard(
  service: ReturnType<typeof createServiceSupabase>,
  row: Pick<OwnerRow, 'id' | 'storage_path' | 'owner_id'>,
): Promise<void> {
  await service.storage.from(BUCKET).remove([row.storage_path]);
  await service.from('noesis_lineage_reports').delete().eq('id', row.id).eq('owner_id', row.owner_id);
}

/** Verifies the uploaded object (size, sha256, graph schema); on failure deletes object and row. */
export async function completeReport(
  userId: string,
  id: string,
): Promise<Result<ReportSummary>> {
  const service = createServiceSupabase();
  const { row, error } = await loadOwned(service, id, userId);
  if (error) return internal();
  if (!row) return notFound();
  if (row.status === 'ready') return okResult(rowToSummary(row));

  const download = await service.storage.from(BUCKET).download(row.storage_path);
  if (download.error || !download.data) {
    return failResult(400, 'validation_failed', 'Upload not found. Upload the file first.');
  }
  const blob = download.data;

  if (blob.size > REPORT_MAX_BYTES) {
    await discard(service, row);
    return failResult(413, 'payload_too_large', 'Uploaded file is too large.');
  }
  if (blob.size !== row.size_bytes) {
    await discard(service, row);
    return failResult(400, 'invalid_graph', 'Uploaded file size does not match.');
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (sha256Hex(bytes) !== row.sha256) {
    await discard(service, row);
    return failResult(400, 'invalid_graph', 'Uploaded file checksum does not match.');
  }

  let graph: unknown;
  try {
    graph = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    await discard(service, row);
    return failResult(400, 'invalid_graph', 'Uploaded file is not valid JSON.');
  }
  const validated = LineageGraph.safeParse(graph);
  if (!validated.success) {
    await discard(service, row);
    return failResult(400, 'invalid_graph', 'Uploaded file is not a valid lineage graph.');
  }

  const { data: updated, error: updateError } = await service
    .from('noesis_lineage_reports')
    .update({
      status: 'ready',
      // Derived from the verified file, never from client-supplied metadata.
      object_count: validated.data.nodes.length,
      schema_version: validated.data.schemaVersion,
    })
    .eq('id', id)
    .eq('owner_id', userId)
    .select(SUMMARY_COLUMNS)
    .maybeSingle();
  if (updateError || !updated) return internal();
  return okResult(rowToSummary(updated));
}

export async function listReports(userId: string): Promise<Result<ListReportsResponse>> {
  const service = createServiceSupabase();
  const { data, error } = await service
    .from('noesis_lineage_reports')
    .select(SUMMARY_COLUMNS)
    .eq('owner_id', userId)
    .eq('status', 'ready')
    .order('created_at', { ascending: false })
    .limit(MAX_REPORTS_PER_USER);
  if (error || !data) return internal();
  return okResult({ reports: data.map(rowToSummary) });
}

export type SlugLookup =
  | { found: true; body: GetReportResponse; visibility: ReportVisibility }
  | { found: false };

const SLUG_RE = /^[A-Za-z0-9]{22}$/;

/**
 * By-slug logic shared by the API route and the /lineage/s/[slug] page. ready and
 * (public/unlisted, or owner) -> summary + 5-minute signed URL; anything else is "not found"
 * (never a distinct forbidden state).
 */
export async function lookupReportBySlug(
  slug: string,
  viewerId: string | null,
): Promise<SlugLookup> {
  if (!SLUG_RE.test(slug)) return { found: false };
  const service = createServiceSupabase();
  const { data } = await service
    .from('noesis_lineage_reports')
    .select(OWNER_COLUMNS)
    .eq('share_slug', slug)
    .maybeSingle();
  const row = data as OwnerRow | null;
  if (!row || row.status !== 'ready') return { found: false };
  const visible = row.visibility !== 'private' || (viewerId !== null && row.owner_id === viewerId);
  if (!visible) return { found: false };

  const signed = await service.storage
    .from(BUCKET)
    .createSignedUrl(row.storage_path, SIGNED_DOWNLOAD_SECONDS);
  if (signed.error || !signed.data) return { found: false };

  return {
    found: true,
    visibility: row.visibility as ReportVisibility,
    body: GetReportResponse.parse({
      report: rowToSummary(row),
      downloadUrl: signed.data.signedUrl,
      expiresAt: new Date(Date.now() + SIGNED_DOWNLOAD_SECONDS * 1000).toISOString(),
    }),
  };
}

export async function patchReport(
  userId: string,
  id: string,
  patch: PatchReportRequest,
): Promise<Result<ReportSummary>> {
  const service = createServiceSupabase();
  const { row, error } = await loadOwned(service, id, userId);
  if (error) return internal();
  if (!row) return notFound();
  const { data, error: updateError } = await service
    .from('noesis_lineage_reports')
    .update({
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.visibility !== undefined ? { visibility: patch.visibility } : {}),
    })
    .eq('id', id)
    .eq('owner_id', userId)
    .select(SUMMARY_COLUMNS)
    .maybeSingle();
  if (updateError || !data) return internal();
  return okResult(rowToSummary(data));
}

/** Removes the Storage object first, then the row. */
export async function deleteReport(userId: string, id: string): Promise<Result<{ deleted: true }>> {
  const service = createServiceSupabase();
  const { row, error } = await loadOwned(service, id, userId);
  if (error) return internal();
  if (!row) return notFound();
  const removed = await service.storage.from(BUCKET).remove([row.storage_path]);
  if (removed.error) return internal();
  const { error: deleteError } = await service
    .from('noesis_lineage_reports')
    .delete()
    .eq('id', id)
    .eq('owner_id', userId);
  if (deleteError) return internal();
  // Best-effort: also clear this owner's orphaned uploads (same safety rules as the cron).
  try {
    await sweepOwnerFolder(service, userId, { remaining: 200, deadline: Date.now() + 5000 });
  } catch {
    // never fail a delete because of the sweep
  }
  return okResult({ deleted: true });
}
