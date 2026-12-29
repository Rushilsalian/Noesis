import { describe, expect, it } from 'vitest';
import { base64ToInt8, cosine, dequantizeRow, dotQuantized, int8ToBase64, quantizeRows } from './quantize';

/** Deterministic pseudo-random unit vectors with a roughly Gaussian spread, like normalised embeddings. */
function unitRows(count: number, dims: number, seed = 7): Float32Array[] {
  let s = seed;
  const rand = (): number => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  return Array.from({ length: count }, () => {
    const v = new Float32Array(dims);
    let norm = 0;
    for (let i = 0; i < dims; i++) {
      v[i] = rand() + rand() + rand() - 1.5; // sum of uniforms ~ bell shape
      norm += (v[i] as number) ** 2;
    }
    norm = Math.sqrt(norm);
    for (let i = 0; i < dims; i++) v[i] = (v[i] as number) / norm;
    return v;
  });
}

describe('int8 quantisation', () => {
  const dims = 384;
  const rows = unitRows(60, dims);
  const { data, scales } = quantizeRows(rows, dims);

  it('keeps cosine(original, dequantised) within 0.01 of 1 for every row', () => {
    for (let r = 0; r < rows.length; r++) {
      const back = dequantizeRow(data, scales, r, dims);
      expect(1 - cosine(rows[r] as Float32Array, back)).toBeLessThanOrEqual(0.01);
    }
  });

  it('keeps query-vs-row cosine within 0.01 of the float cosine', () => {
    const query = unitRows(1, dims, 99)[0] as Float32Array;
    for (let r = 0; r < rows.length; r++) {
      const exact = cosine(query, rows[r] as Float32Array);
      const approx = dotQuantized(data, scales, r, query);
      expect(Math.abs(exact - approx)).toBeLessThanOrEqual(0.01);
    }
  });

  it('round-trips through base64', () => {
    const back = base64ToInt8(int8ToBase64(data));
    expect(back.length).toBe(data.length);
    expect(Array.from(back)).toEqual(Array.from(data));
  });

  it('handles an all-zero row and rejects a wrong width', () => {
    const q = quantizeRows([new Float32Array(4)], 4);
    expect(Array.from(q.data)).toEqual([0, 0, 0, 0]);
    expect(() => quantizeRows([new Float32Array(3)], 4)).toThrow();
  });
});
