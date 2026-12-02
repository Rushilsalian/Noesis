export function isProtectedPath(pathname: string): boolean {
  return pathname === '/app' || pathname.startsWith('/app/');
}

/** Shared lineage reports are never indexed by header (the page also carries a robots meta tag). */
export function needsNoindex(pathname: string): boolean {
  return pathname === '/lineage/s' || pathname.startsWith('/lineage/s/');
}

/**
 * Embed API routes authenticate with a bearer token or API key and never use cookies, so the
 * proxy skips the Supabase session refresh (one fewer auth call per request). Exact paths:
 * `/api/v1/embed-origins` is session based and must NOT match.
 */
export function skipsSessionRefresh(pathname: string): boolean {
  return (
    pathname === '/api/v1/embed-tokens' ||
    pathname === '/api/v1/embed' ||
    pathname.startsWith('/api/v1/embed/') ||
    isMarketingPath(pathname)
  );
}

/**
 * Public static marketing pages read no session. Exact matches only (no prefixes, except the
 * generated Open Graph image): `/lineage/view`, `/lineage/s/*` and `/app/*` are NOT included.
 */
const MARKETING_EXACT: ReadonlySet<string> = new Set([
  '/',
  '/lineage',
  '/embed',
  '/atlas',
  '/about',
  '/contact',
  '/robots.txt',
  '/sitemap.xml',
]);

export function isMarketingPath(pathname: string): boolean {
  return MARKETING_EXACT.has(pathname) || pathname === '/opengraph-image' || pathname.startsWith('/opengraph-image-');
}
