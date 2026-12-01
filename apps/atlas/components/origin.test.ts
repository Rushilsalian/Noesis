import { describe, expect, it } from 'vitest';
import { isSameOrigin } from './origin';

const url = 'http://localhost:3001/auth/sign-out';

describe('isSameOrigin', () => {
  it('allows missing origin', () => expect(isSameOrigin(null, url)).toBe(true));
  it('allows matching origin', () => expect(isSameOrigin('http://localhost:3001', url)).toBe(true));
  it('rejects other host', () => expect(isSameOrigin('https://evil.example', url)).toBe(false));
  it('rejects other port', () => expect(isSameOrigin('http://localhost:3000', url)).toBe(false));
  it('rejects other scheme', () => expect(isSameOrigin('https://localhost:3001', url)).toBe(false));
  it('rejects null/garbage origin', () => {
    expect(isSameOrigin('null', url)).toBe(false);
    expect(isSameOrigin('', url)).toBe(false);
  });
});
