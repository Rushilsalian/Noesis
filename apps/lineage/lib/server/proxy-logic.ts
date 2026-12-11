/** Pages that need a signed-in user: CLI device approval and tokens, and workspace pages. */
export function isProtectedPath(pathname: string): boolean {
  return (
    pathname === '/cli' ||
    pathname.startsWith('/cli/') ||
    pathname === '/w' ||
    pathname.startsWith('/w/')
  );
}

/** Shared lineage reports are never indexed by header (the page also carries a robots meta tag). */
export function needsNoindex(pathname: string): boolean {
  return pathname === '/s' || pathname.startsWith('/s/');
}
