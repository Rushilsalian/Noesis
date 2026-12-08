export interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly name: string | null;
  readonly isPlatformAdmin: boolean;
  readonly sessionId: string;
}

export interface SessionLookupResult {
  readonly user: AuthUser;
  readonly expiresAt: string;
  readonly refreshed: boolean;
}

