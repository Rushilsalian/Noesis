/** Origin of the Supabase project, for signed Storage downloads of shared reports (connect-src). */
function supabaseOrigin(): string | null {
  const raw = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

/**
 * CSP for every page (docs/specs/lineage-platform.md section 8). The viewer parses and lays out graphs in
 * blob: workers; graphs are fetched only from this origin and the Supabase Storage host.
 */
export function lineageCsp(isDev = process.env.NODE_ENV !== 'production'): string {
  const supabase = supabaseOrigin();
  const connect = ["'self'", ...(supabase ? [supabase] : [])];
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connect.join(' ')}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
