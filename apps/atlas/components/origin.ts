/**
 * CSRF guard for state-changing POSTs. A request with an Origin header that
 * differs from the request's own origin is rejected. A missing Origin is allowed
 * (non-browser clients; SameSite cookies cover browsers).
 */
export function isSameOrigin(originHeader: string | null, requestUrl: string): boolean {
  if (originHeader === null) return true;
  try {
    return new URL(originHeader).origin === new URL(requestUrl).origin;
  } catch {
    return false;
  }
}
