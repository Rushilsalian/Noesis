/**
 * Int8 per-row quantisation for the index vectors (spec §2, `AssistantIndex.vectors` / `scales`).
 * Rows are L2-normalised embeddings; each row is stored as Int8 with its own scale (maxAbs / 127), so a
 * dequantised value is `q * scale`. No imports, no Node APIs: runs in the build script, tests and the worker.
 */

/** Rounds to 6 significant digits so the scales stay short in index.json. */
export function roundScale(scale: number): number {
  return Number(scale.toPrecision(6));
}

/** Quantises `rows` (each `dims` floats) to Int8 with one scale per row. */
export function quantizeRows(rows: readonly Float32Array[], dims: number): { data: Int8Array; scales: number[] } {
  const data = new Int8Array(rows.length * dims);
  const scales: number[] = [];
  rows.forEach((row, r) => {
    if (row.length !== dims) throw new Error(`row ${r} has ${row.length} dims, expected ${dims}`);
    let maxAbs = 0;
    for (let i = 0; i < dims; i++) maxAbs = Math.max(maxAbs, Math.abs(row[i] as number));
    const scale = maxAbs === 0 ? 1 : roundScale(maxAbs / 127);
    scales.push(scale);
    for (let i = 0; i < dims; i++) {
      const q = Math.round((row[i] as number) / scale);
      data[r * dims + i] = Math.max(-127, Math.min(127, q));
    }
  });
  return { data, scales };
}

/** Dequantises one row. */
export function dequantizeRow(data: Int8Array, scales: readonly number[], row: number, dims: number): Float32Array {
  const out = new Float32Array(dims);
  const scale = scales[row] as number;
  for (let i = 0; i < dims; i++) out[i] = (data[row * dims + i] as number) * scale;
  return out;
}

/** Dot product of a quantised row with a float query, without materialising the row. */
export function dotQuantized(data: Int8Array, scales: readonly number[], row: number, query: Float32Array): number {
  const dims = query.length;
  const base = row * dims;
  let sum = 0;
  for (let i = 0; i < dims; i++) sum += (data[base + i] as number) * (query[i] as number);
  return sum * (scales[row] as number);
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] as number;
    const y = b[i] as number;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

// ---------------------------------------------------------------- base64 (btoa/atob exist in browsers, workers and Node >= 16)

export function int8ToBase64(data: Int8Array): string {
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(binary);
}

export function base64ToInt8(b64: string): Int8Array {
  const binary = atob(b64);
  const out = new Int8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = (binary.charCodeAt(i) << 24) >> 24;
  return out;
}
