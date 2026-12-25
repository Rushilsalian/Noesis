import { createHash, randomBytes } from 'node:crypto';

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
/** 32 symbols, without I, O, 0 and 1 (ambiguous when typed from a terminal). */
export const USER_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const USER_CODE_LENGTH = 8;

export type RandomSource = (size: number) => Uint8Array;

/** Uniform base62 string via rejection sampling (bytes >= 248 are discarded to avoid modulo bias). */
export function randomBase62(length: number, source: RandomSource = randomBytes): string {
  let out = '';
  while (out.length < length) {
    const buf = source(Math.ceil((length - out.length) * 1.1) + 4);
    for (const b of buf) {
      if (b < 248 && out.length < length) out += BASE62[b % 62];
    }
  }
  return out;
}

/** Report share slug: 22 base62 chars (~131 bits). */
export function generateSlug(source?: RandomSource): string {
  return randomBase62(22, source);
}

/** Device user_code: 8 chars from a 32-symbol alphabet (256 divides by 32, so no bias). */
export function generateUserCode(source: RandomSource = randomBytes): string {
  const buf = source(USER_CODE_LENGTH);
  let out = '';
  for (let i = 0; i < USER_CODE_LENGTH; i++) out += USER_CODE_ALPHABET[(buf[i] ?? 0) & 31];
  return out;
}

/** Secret polled by the CLI. Only its SHA-256 is stored. */
export function generateDeviceCode(source?: RandomSource): string {
  return randomBase62(43, source);
}

/** nlc_ + 43 base62 chars (~256 bits). Only its SHA-256 is stored. */
export function generateCliToken(source?: RandomSource): string {
  return `nlc_${randomBase62(43, source)}`;
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

const USER_CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;

/** Uppercases and strips spaces and dashes. Returns null if the result is not a valid user code. */
export function normaliseUserCode(input: string): string | null {
  const cleaned = input.toUpperCase().replace(/[\s-]/g, '');
  return USER_CODE_RE.test(cleaned) ? cleaned : null;
}
