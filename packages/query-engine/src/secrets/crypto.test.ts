import { describe, expect, it } from 'vitest';
import {
  SecretError,
  decryptSecret,
  encryptSecret,
  generateKey,
  loadKeyring,
  needsRotation,
  rotateSecret,
  storedKeyVersion,
} from './crypto';

const B = {
  datasourceId: '11111111-1111-4111-8111-111111111111',
  workspaceId: '22222222-2222-4222-8222-222222222222',
};
const K1 = generateKey(1);
const K2 = generateKey(2);
const ring1 = loadKeyring({ NOESIS_ENCRYPTION_KEY: K1 });
const ring2 = loadKeyring({ NOESIS_ENCRYPTION_KEY: K2, NOESIS_ENCRYPTION_KEY_PREVIOUS: K1 });

function codeOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof SecretError ? e.code : 'other';
  }
}

describe('secret encryption', () => {
  it('round-trips and uses the documented format', () => {
    const stored = encryptSecret('p@ss w0rd u', B, ring1);
    expect(stored).toMatch(/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{22}$/);
    expect(stored).not.toContain('p@ss');
    expect(decryptSecret(stored, B, ring1)).toBe('p@ss w0rd u');
  });

  it('uses a fresh IV per encryption', () => {
    expect(encryptSecret('x', B, ring1)).not.toBe(encryptSecret('x', B, ring1));
  });

  it('rejects a different datasource id or workspace id (AAD)', () => {
    const stored = encryptSecret('secret', B, ring1);
    expect(codeOf(() => decryptSecret(stored, { ...B, datasourceId: B.workspaceId }, ring1))).toBe('decrypt_failed');
    expect(codeOf(() => decryptSecret(stored, { ...B, workspaceId: B.datasourceId }, ring1))).toBe('decrypt_failed');
  });

  it('detects tampering in each segment', () => {
    const [v, iv, ct, tag] = encryptSecret('secret', B, ring1).split('.') as [string, string, string, string];
    const flip = (s: string) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
    expect(codeOf(() => decryptSecret([v, flip(iv), ct, tag].join('.'), B, ring1))).toBe('decrypt_failed');
    expect(codeOf(() => decryptSecret([v, iv, flip(ct), tag].join('.'), B, ring1))).toBe('decrypt_failed');
    expect(codeOf(() => decryptSecret([v, iv, ct, flip(tag)].join('.'), B, ring1))).toBe('decrypt_failed');
  });

  it('rejects malformed stored values', () => {
    expect(codeOf(() => decryptSecret('garbage', B, ring1))).toBe('format_invalid');
    expect(codeOf(() => decryptSecret('v1.a.b.c', B, ring1))).toBe('format_invalid');
  });

  it('rejects a wrong key with the same version', () => {
    const stored = encryptSecret('secret', B, ring1);
    const other = loadKeyring({ NOESIS_ENCRYPTION_KEY: generateKey(1) });
    expect(codeOf(() => decryptSecret(stored, B, other))).toBe('decrypt_failed');
  });

  it('fails closed when the key version is unavailable', () => {
    const stored = encryptSecret('secret', B, ring1);
    const ring3 = loadKeyring({ NOESIS_ENCRYPTION_KEY: generateKey(3) });
    expect(codeOf(() => decryptSecret(stored, B, ring3))).toBe('key_unavailable');
  });
});

describe('keyring', () => {
  it('requires the current key', () => {
    expect(codeOf(() => loadKeyring({}))).toBe('key_missing');
    expect(codeOf(() => loadKeyring({ NOESIS_ENCRYPTION_KEY: '  ' }))).toBe('key_missing');
  });
  it('rejects bad formats and lengths', () => {
    expect(codeOf(() => loadKeyring({ NOESIS_ENCRYPTION_KEY: 'abc' }))).toBe('key_invalid');
    expect(codeOf(() => loadKeyring({ NOESIS_ENCRYPTION_KEY: `v1:${Buffer.alloc(16).toString('base64')}` }))).toBe(
      'key_invalid',
    );
    expect(codeOf(() => loadKeyring({ NOESIS_ENCRYPTION_KEY: K1, NOESIS_ENCRYPTION_KEY_PREVIOUS: K1 }))).toBe(
      'key_invalid',
    );
  });
  it('generateKey produces a loadable 32-byte key', () => {
    expect(loadKeyring({ NOESIS_ENCRYPTION_KEY: generateKey(7) }).current.version).toBe(7);
  });
});

describe('rotation', () => {
  it('decrypts old-key secrets with PREVIOUS and re-encrypts under current', () => {
    const old = encryptSecret('secret', B, ring1);
    expect(storedKeyVersion(old)).toBe(1);
    expect(needsRotation(old, ring2)).toBe(true);
    expect(decryptSecret(old, B, ring2)).toBe('secret');
    const rotated = rotateSecret(old, B, ring2);
    expect(rotated?.keyVersion).toBe(2);
    expect(storedKeyVersion(rotated?.ciphertext ?? '')).toBe(2);
    expect(decryptSecret(rotated?.ciphertext ?? '', B, ring2)).toBe('secret');
    const ring2Only = loadKeyring({ NOESIS_ENCRYPTION_KEY: K2 });
    expect(codeOf(() => decryptSecret(old, B, ring2Only))).toBe('key_unavailable');
    expect(decryptSecret(rotated?.ciphertext ?? '', B, ring2Only)).toBe('secret');
  });
  it('is a no-op for current-key secrets', () => {
    const cur = encryptSecret('secret', B, ring2);
    expect(needsRotation(cur, ring2)).toBe(false);
    expect(rotateSecret(cur, B, ring2)).toBeNull();
  });
  it('refuses to rotate under a different binding', () => {
    const old = encryptSecret('secret', B, ring1);
    expect(codeOf(() => rotateSecret(old, { ...B, datasourceId: B.workspaceId }, ring2))).toBe('decrypt_failed');
  });
});
