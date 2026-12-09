import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** Generates a uniform random 6-digit numeric string (000000-999999). */
export function generateSixDigitCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/** Generates a 32-byte cryptographically random opaque token encoded as base64url. */
export function generateOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

/** HMAC-SHA256 hex digest of an email + 6-digit code using `NOESIS_AUTH_PEPPER`. */
export function hashAuthCode(email: string, code: string, pepper: string): string {
  return createHmac('sha256', pepper)
    .update(`code:v1:${email.trim().toLowerCase()}\0${code}`, 'utf8')
    .digest('hex');
}

/** HMAC-SHA256 hex digest of an opaque session or link token using `NOESIS_AUTH_PEPPER`. */
export function hashToken(token: string, pepper: string): string {
  return createHmac('sha256', pepper).update(`token:v1:${token}`, 'utf8').digest('hex');
}

/** HMAC-SHA256 hex digest of a client IP using `NOESIS_AUTH_PEPPER`. */
export function hashIp(ip: string, pepper: string): string {
  return createHmac('sha256', pepper).update(`ip:v1:${ip}`, 'utf8').digest('hex');
}

/** Constant-time equality for hex strings. */
export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

