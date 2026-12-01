export function isProtectedPath(pathname: string): boolean {
  return pathname === '/app' || pathname.startsWith('/app/');
}

/** Shared lineage reports are never indexed by header (the page also carries a robots meta tag). */
export function needsNoindex(pathname: string): boolean {
  return pathname === '/lineage/s' || pathname.startsWith('/lineage/s/');
}
