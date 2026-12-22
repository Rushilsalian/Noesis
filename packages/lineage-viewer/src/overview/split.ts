/**
 * Splits a schema that is too large to open in one go into connected parts, so every object can be
 * reached in detail mode. Size-capped label propagation, then small parts are merged into the
 * neighbour they share most edges with. Deterministic: same graph, same parts.
 */
const PASSES = 6;

/** `edges` holds pairs of local indices. Returns the members (local indices) of each part. */
export function splitCluster(count: number, edges: Uint32Array, cap: number): Int32Array[] {
  const { offsets, targets } = adjacency(count, edges);
  const label = Int32Array.from({ length: count }, (_, i) => i);
  const size = new Int32Array(count).fill(1);

  // Hubs last: leaves settle on their hub before hubs move.
  const order = Int32Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => degree(offsets, a) - degree(offsets, b) || a - b,
  );
  const weight = new Map<number, number>();
  for (let pass = 0; pass < PASSES; pass++) {
    let moved = 0;
    for (const node of order) {
      const own = label[node]!;
      weight.clear();
      for (let k = offsets[node]!; k < offsets[node + 1]!; k++) {
        const l = label[targets[k]!]!;
        weight.set(l, (weight.get(l) ?? 0) + 1);
      }
      const best = heaviest(weight, own, (l) => size[l]! < cap);
      if (best !== own) {
        size[own]!--;
        size[best]!++;
        label[node] = best;
        moved++;
      }
    }
    if (moved === 0) break;
  }

  mergeSmallParts(edges, label, size, cap);
  return collect(count, label, size, offsets, cap);
}

const degree = (offsets: Uint32Array, node: number): number => offsets[node + 1]! - offsets[node]!;

function adjacency(count: number, edges: Uint32Array): { offsets: Uint32Array; targets: Uint32Array } {
  const offsets = new Uint32Array(count + 1);
  for (const node of edges) offsets[node + 1]!++;
  for (let i = 0; i < count; i++) offsets[i + 1]! += offsets[i]!;
  const next = offsets.slice();
  const targets = new Uint32Array(edges.length);
  for (let i = 0; i + 1 < edges.length; i += 2) {
    const a = edges[i]!;
    const b = edges[i + 1]!;
    targets[next[a]!++] = b;
    targets[next[b]!++] = a;
  }
  return { offsets, targets };
}

/** The label with the most weight that still has room; ties keep `own`, then the lowest label. */
function heaviest(weight: ReadonlyMap<number, number>, own: number, hasRoom: (label: number) => boolean): number {
  let best = own;
  let bestWeight = weight.get(own) ?? 0;
  for (const [l, w] of weight) {
    if (l === own || w < bestWeight || !hasRoom(l)) continue;
    if (w > bestWeight || (best !== own && l < best)) {
      best = l;
      bestWeight = w;
    }
  }
  return best;
}

function mergeSmallParts(edges: Uint32Array, label: Int32Array, size: Int32Array, cap: number): void {
  const links = new Map<number, Map<number, number>>();
  const link = (a: number, b: number, w: number): void => {
    const row = links.get(a) ?? new Map<number, number>();
    row.set(b, (row.get(b) ?? 0) + w);
    links.set(a, row);
  };
  for (let i = 0; i + 1 < edges.length; i += 2) {
    const a = label[edges[i]!]!;
    const b = label[edges[i + 1]!]!;
    if (a !== b) {
      link(a, b, 1);
      link(b, a, 1);
    }
  }
  const mergedInto = new Map<number, number>();
  const queue = [...links.keys()].sort((a, b) => size[a]! - size[b]! || a - b);
  for (const part of queue) {
    const row = links.get(part);
    if (!row || size[part]! * 2 > cap) continue;
    const target = heaviest(row, part, (l) => size[l]! + size[part]! <= cap);
    if (target === part) continue;
    size[target]! += size[part]!;
    size[part] = 0;
    mergedInto.set(part, target);
    links.delete(part);
    for (const [other, w] of row) {
      links.get(other)?.delete(part);
      if (other !== target) {
        link(target, other, w);
        link(other, target, w);
      }
    }
  }
  const root = (l: number): number => {
    let at = l;
    for (let up = mergedInto.get(at); up !== undefined; up = mergedInto.get(at)) at = up;
    return at;
  };
  for (let i = 0; i < label.length; i++) label[i] = root(label[i]!);
}

/** Largest parts first. Parts still under half the cap are packed together, isolated objects last. */
function collect(count: number, label: Int32Array, size: Int32Array, offsets: Uint32Array, cap: number): Int32Array[] {
  const byLabel = new Map<number, number[]>();
  const isolated: number[] = [];
  for (let i = 0; i < count; i++) {
    if (degree(offsets, i) === 0) {
      isolated.push(i);
      continue;
    }
    const list = byLabel.get(label[i]!);
    if (list) list.push(i);
    else byLabel.set(label[i]!, [i]);
  }
  const parts: number[][] = [];
  let bin: number[] = [];
  const ranked = [...byLabel.entries()].sort((a, b) => size[b[0]]! - size[a[0]]! || a[0] - b[0]);
  for (const [, members] of ranked) {
    if (members.length * 2 > cap) {
      parts.push(members);
      continue;
    }
    if (bin.length + members.length > cap) {
      parts.push(bin);
      bin = [];
    }
    bin = bin.concat(members);
  }
  for (let at = 0; at < isolated.length; ) {
    const room = cap - bin.length;
    bin = bin.concat(isolated.slice(at, at + room));
    at += room;
    if (bin.length >= cap) {
      parts.push(bin);
      bin = [];
    }
  }
  if (bin.length > 0) parts.push(bin);
  return parts.map((p) => Int32Array.from(p));
}
