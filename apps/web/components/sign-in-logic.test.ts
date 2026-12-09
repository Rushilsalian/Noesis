import { describe, expect, it } from 'vitest';
import { normaliseCode } from './sign-in-logic';

describe('sign-in logic', () => {
  it('normalises codes to at most 6 digits', () => {
    expect(normaliseCode('12 34-56')).toBe('123456');
    expect(normaliseCode('1234567890')).toBe('123456');
  });
});
