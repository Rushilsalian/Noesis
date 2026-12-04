import { describe, expect, it } from 'vitest';
import { isCronAuthorised } from './cron-auth';

const SECRET = 'a-long-enough-test-secret-value';

describe('isCronAuthorised', () => {
  it('accepts the exact bearer token', () => {
    expect(isCronAuthorised(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });
  it('rejects missing, wrong, differently-cased and prefix/suffix variants', () => {
    expect(isCronAuthorised(null, SECRET)).toBe(false);
    expect(isCronAuthorised('', SECRET)).toBe(false);
    expect(isCronAuthorised(SECRET, SECRET)).toBe(false);
    expect(isCronAuthorised(`bearer ${SECRET}`, SECRET)).toBe(false);
    expect(isCronAuthorised(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isCronAuthorised(`Bearer ${SECRET.slice(1)}`, SECRET)).toBe(false);
  });
  it('fails closed when the secret is unset or short', () => {
    expect(isCronAuthorised('Bearer ', undefined)).toBe(false);
    expect(isCronAuthorised('Bearer ', '')).toBe(false);
    expect(isCronAuthorised('Bearer short', 'short')).toBe(false);
  });
});
