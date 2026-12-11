const DEFAULT_LINEAGE_APP_URL = 'https://lineage.usenoesis.dev';

export function lineageAppOrigin(raw: string | undefined = process.env.NEXT_PUBLIC_LINEAGE_APP_URL): string {
  try {
    const url = new URL(raw?.trim() || DEFAULT_LINEAGE_APP_URL);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
  } catch {
    // fall back to the default
  }
  return DEFAULT_LINEAGE_APP_URL;
}

/**
 * Lineage moved to its own app (docs/specs/lineage-platform.md section 5.1): old page URLs redirect there
 * with 308. Pages only. The /api/v1/lineage/* and /api/v1/cli/* mounts stay because old CLIs do not
 * follow redirects on POST.
 */
export function lineageRedirects(raw?: string) {
  const lineage = lineageAppOrigin(raw);
  return [
    { source: '/lineage', destination: `${lineage}/`, permanent: true },
    { source: '/lineage/s/:slug', destination: `${lineage}/s/:slug`, permanent: true },
    { source: '/docs/lineage', destination: `${lineage}/docs`, permanent: true },
    { source: '/cli/:path*', destination: `${lineage}/cli/:path*`, permanent: true },
  ];
}
