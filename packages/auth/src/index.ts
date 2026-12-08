export {
  clearSessionCookie,
  getCurrentUser,
  getUserFromRequest,
  requirePlatformAdmin,
  requireRole,
  requireUser,
  setSessionCookie,
} from './next';
export {
  getAllowedReturnOrigins,
  getAuthPepper,
  getRequiredCookieDomain,
  resolveSessionCookieOptions,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  SESSION_TTL_SECONDS,
} from './config';
export { extractClientIp, sanitizeUserAgent, verifyStateChangingOrigin } from './csrf';
export {
  authenticateCliSession,
  createCliSession,
  getSessionByToken,
  issueSessionForEmail,
  requestSignInCode,
  revokeAllUserSessions,
  revokeSessionByToken,
  verifyOneClickLink,
  verifySignInCode,
  type AuthActionResult,
  type AuthDeps,
} from './service';
export type { AuthUser, SessionLookupResult } from './types';

