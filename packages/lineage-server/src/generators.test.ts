import { describe, expect, it } from 'vitest';
import {
  USER_CODE_ALPHABET,
  generateCliToken,
  generateDeviceCode,
  generateSlug,
  generateUserCode,
  normaliseUserCode,
  randomBase62,
  sha256Hex,
} from './generators';
import { allow, resetRateLimits } from './rate-limit';

describe('generators', () => {
  it('slug is 22 base62 chars and unique', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const s = generateSlug();
      expect(s).toMatch(/^[A-Za-z0-9]{22}$/);
      seen.add(s);
    }
    expect(seen.size).toBe(500);
  });

  it('userCode is 8 chars from the 32-symbol alphabet', () => {
    expect(USER_CODE_ALPHABET).toHaveLength(32);
    expect(new Set(USER_CODE_ALPHABET).size).toBe(32);
    for (let i = 0; i < 200; i++) expect(generateUserCode()).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  });

  it('userCode maps every byte value into the alphabet', () => {
    const all = Uint8Array.from({ length: 256 }, (_, i) => i);
    for (let i = 0; i < 256; i += 8) {
      const code = generateUserCode(() => all.slice(i, i + 8));
      for (const ch of code) expect(USER_CODE_ALPHABET).toContain(ch);
    }
  });

  it('base62 rejects biased bytes (>= 248)', () => {
    const calls: number[] = [];
    const src = (n: number) => {
      calls.push(n);
      return calls.length === 1 ? new Uint8Array(n).fill(255) : new Uint8Array(n).fill(1);
    };
    expect(randomBase62(5, src)).toBe('11111');
    expect(calls.length).toBeGreaterThan(1);
  });

  it('device code and cli token shapes', () => {
    expect(generateDeviceCode()).toMatch(/^[A-Za-z0-9]{43}$/);
    expect(generateCliToken()).toMatch(/^nlc_[A-Za-z0-9]{43}$/);
    expect(generateCliToken()).not.toBe(generateCliToken());
  });

  it('sha256Hex matches a known vector', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('normaliseUserCode accepts dashes and lower case, rejects bad symbols', () => {
    expect(normaliseUserCode('abcd-efgh')).toBe('ABCDEFGH');
    expect(normaliseUserCode(' ABCD EFGH ')).toBe('ABCDEFGH');
    expect(normaliseUserCode('ABCDEFG0')).toBeNull();
    expect(normaliseUserCode('ABCDEFGHJ')).toBeNull();
    expect(normaliseUserCode('')).toBeNull();
  });
});

describe('rate limiter', () => {
  it('blocks after the limit and recovers after the window', () => {
    resetRateLimits();
    expect(allow('k', 2, 1000, 0)).toBe(true);
    expect(allow('k', 2, 1000, 1)).toBe(true);
    expect(allow('k', 2, 1000, 2)).toBe(false);
    expect(allow('other', 2, 1000, 2)).toBe(true);
    expect(allow('k', 2, 1000, 1500)).toBe(true);
  });
});
