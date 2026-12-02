import { describe, expect, it } from 'vitest';
import { goldenGraph } from '../../shared/src/__fixtures__/lineage-golden';
import { parseLineageGraph } from './parse';

describe('parseLineageGraph', () => {
  it('accepts a valid graph', () => {
    const out = parseLineageGraph(JSON.stringify(goldenGraph));
    expect(out.ok).toBe(true);
  });

  it('reports invalid JSON readably', () => {
    const out = parseLineageGraph('{nope');
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.errors[0]).toMatch(/not valid JSON/);
  });

  it('rejects non-object JSON', () => {
    const out = parseLineageGraph('[1,2]');
    expect(out.ok).toBe(false);
  });

  it('explains an unknown schemaVersion', () => {
    const out = parseLineageGraph(JSON.stringify({ ...goldenGraph, schemaVersion: 2 }));
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.errors[0]).toMatch(/schema version 2.*supports version 1/);
  });

  it('explains a missing schemaVersion', () => {
    const out = parseLineageGraph(JSON.stringify({ nodes: [] }));
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.errors[0]).toMatch(/schemaVersion/);
  });

  it('lists schema problems with paths and caps the list', () => {
    const bad = { ...goldenGraph, nodes: goldenGraph.nodes.map((n) => ({ ...n, id: 'bad' })) };
    const out = parseLineageGraph(JSON.stringify(bad));
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.errors[0]).toMatch(/does not match/);
      expect(out.errors.some((e) => e.startsWith('nodes.0.id'))).toBe(true);
      expect(out.errors.length).toBeLessThanOrEqual(12);
    }
  });
});
