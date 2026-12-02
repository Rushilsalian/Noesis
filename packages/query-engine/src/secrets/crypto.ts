import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** Fixed messages only: never include key material, plaintext or driver text. */
export type SecretErrorCode =
  | 'key_missing'
  | 'key_invalid'
  | 'format_invalid'
  | 'key_unavailable'
  | 'decrypt_failed';

export class SecretError extends Error {
  readonly code: SecretErrorCode;
  constructor(code: SecretErrorCode) {
    super(code);
    this.name = 'SecretError';
    this.code = code;
  }
}

export interface KeyEntry {
  version: number;
  key: Buffer;
}

export interface Keyring {
  current: KeyEntry;
  previous?: KeyEntry;
}

/** Identifies the row a ciphertext is bound to (AAD). */
export interface SecretBinding {
  datasourceId: string;
  workspaceId: string;
}

const KEY_RE = /^v([1-9][0-9]{0,5}):([A-Za-z0-9+/_-]+={0,2})$/;
const STORED_RE = /^v([1-9][0-9]{0,5})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{22})$/;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function parseKeyEntry(raw: string): KeyEntry {
  const m = KEY_RE.exec(raw.trim());
  if (!m) throw new SecretError('key_invalid');
  const key = Buffer.from(m[2] as string, 'base64');
  if (key.length !== 32) throw new SecretError('key_invalid');
  return { version: Number(m[1]), key };
}

/** Reads NOESIS_ENCRYPTION_KEY (required) and NOESIS_ENCRYPTION_KEY_PREVIOUS (optional). */
export function loadKeyring(env: Record<string, string | undefined> = process.env): Keyring {
  const current = env.NOESIS_ENCRYPTION_KEY;
  if (!current || current.trim() === '') throw new SecretError('key_missing');
  const keyring: Keyring = { current: parseKeyEntry(current) };
  const previous = env.NOESIS_ENCRYPTION_KEY_PREVIOUS;
  if (previous && previous.trim() !== '') {
    const prev = parseKeyEntry(previous);
    if (prev.version === keyring.current.version) throw new SecretError('key_invalid');
    keyring.previous = prev;
  }
  return keyring;
}

/** Generates a fresh key string for NOESIS_ENCRYPTION_KEY (ops helper for rotation). */
export function generateKey(version: number): string {
  if (!Number.isInteger(version) || version < 1) throw new SecretError('key_invalid');
  return `v${version}:${randomBytes(32).toString('base64')}`;
}

function aad(b: SecretBinding): Buffer {
  return Buffer.from(`noesis_datasources:${b.datasourceId}:${b.workspaceId}`, 'utf8');
}

function keyFor(keyring: Keyring, version: number): KeyEntry {
  if (keyring.current.version === version) return keyring.current;
  if (keyring.previous && keyring.previous.version === version) return keyring.previous;
  throw new SecretError('key_unavailable');
}

/** Stored format: `v<keyVersion>.<iv>.<ct>.<tag>` (base64url). */
export function encryptSecret(plaintext: string, binding: SecretBinding, keyring: Keyring): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', keyring.current.key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(aad(binding));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v${keyring.current.version}.${iv.toString('base64url')}.${ct.toString('base64url')}.${tag.toString('base64url')}`;
}

/** Key version embedded in a stored secret, or null when the format is invalid. */
export function storedKeyVersion(stored: string): number | null {
  const m = STORED_RE.exec(stored);
  return m ? Number(m[1]) : null;
}

export function decryptSecret(stored: string, binding: SecretBinding, keyring: Keyring): string {
  const m = STORED_RE.exec(stored);
  if (!m) throw new SecretError('format_invalid');
  const entry = keyFor(keyring, Number(m[1]));
  const iv = Buffer.from(m[2] as string, 'base64url');
  const ct = Buffer.from(m[3] as string, 'base64url');
  const tag = Buffer.from(m[4] as string, 'base64url');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new SecretError('format_invalid');
  try {
    const decipher = createDecipheriv('aes-256-gcm', entry.key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(aad(binding));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  } catch {
    throw new SecretError('decrypt_failed');
  }
}

export function needsRotation(stored: string, keyring: Keyring): boolean {
  const v = storedKeyVersion(stored);
  return v !== null && v !== keyring.current.version;
}

/**
 * Re-encrypts under the current key. Returns null when already current.
 * Decrypts with the previous key if needed; the plaintext never leaves this function.
 */
export function rotateSecret(
  stored: string,
  binding: SecretBinding,
  keyring: Keyring,
): { ciphertext: string; keyVersion: number } | null {
  if (!needsRotation(stored, keyring)) return null;
  const plaintext = decryptSecret(stored, binding, keyring);
  return { ciphertext: encryptSecret(plaintext, binding, keyring), keyVersion: keyring.current.version };
}
