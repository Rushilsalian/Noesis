import { describe, expect, it } from 'vitest';
import { signParseRequest } from './parse-signature';

// Same vector is asserted in api/_tests/test_lineage_parse.py (test_signature_vector).
const VECTOR = '124ddb44a476fd182b600aa0ae5fe1b2b96cf50acf3d880f9a1b1d51cc689d84';

describe('signParseRequest', () => {
  it('matches the Python implementation for a fixed vector', () => {
    expect(signParseRequest('test-secret', '1700000000', '{"jobId":"x"}')).toBe(VECTOR);
    expect(signParseRequest('test-secret', 1700000000, '{"jobId":"x"}')).toBe(VECTOR);
  });
  it('changes with secret, timestamp or body', () => {
    expect(signParseRequest('other', '1700000000', '{"jobId":"x"}')).not.toBe(VECTOR);
    expect(signParseRequest('test-secret', '1700000001', '{"jobId":"x"}')).not.toBe(VECTOR);
    expect(signParseRequest('test-secret', '1700000000', '{"jobId":"y"}')).not.toBe(VECTOR);
  });
});
