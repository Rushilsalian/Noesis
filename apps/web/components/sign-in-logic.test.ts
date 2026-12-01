import { describe, expect, it } from 'vitest';
import { normaliseCode } from './sign-in-logic';

describe('sign-in logic', () => {
  it('normalises codes to at most 10 digits', () => {
    expect(normaliseCode('12 34-56789')).toBe('123456789');
    expect(normaliseCode('1234567890123')).toBe('1234567890');
  });
});
