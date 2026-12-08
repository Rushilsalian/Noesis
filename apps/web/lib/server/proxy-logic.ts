export function isProtectedPath(pathname: string): boolean {
  return (
    pathname === '/app' ||
    pathname.startsWith('/app/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

/** Shared lineage reports are never indexed by header (the page also carries a robots meta tag). */
export function needsNoindex(pathname: string): boolean {
  return pathname === '/lineage/s' || pathname.startsWith('/lineage/s/');
}

/**
 * Embed API routes authenticate with a bearer token or API key and never use cookies, so the
 * proxy skips session refresh. Exact paths: `/api/v1/embed-origins` is session based and must NOT match.
 */
export function skipsSessionRefresh(pathname: string): boolean {
  return pathname === '/api/v1/embed-tokens' || pathname === '/api/v1/embed' || pathname.startsWith('/api/v1/embed/');
}
