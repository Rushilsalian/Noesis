import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LineageDiff, LineageGraph, LineageUnusedReport } from '@noesis/shared';
import { parseLineageGraph } from '../parse';
import { AnalysisInputError, FAIL_ON_MODES, buildDiffUnion, diffGraphs, dialectWarning, failOnExitCode, findUnused, mergeGraphs, parseIgnoreText, toJson, unusedToCsv, type FailOnMode } from './index';

/** Parity with the Python CLI on the shared fixtures in tools/lineage-cli/tests/fixtures. */
const FIXTURES = resolve(__dirname, '../../../../tools/lineage-cli/tests/fixtures');

function read(kind: string, name: string): string {
  return readFileSync(resolve(FIXTURES, kind, name), 'utf8').replace(/^﻿/, '');
}

function loadGraph(kind: string, name: string): LineageGraph {
  const outcome = parseLineageGraph(read(kind, name));
  if (!outcome.ok) throw new Error(`${name}: ${outcome.errors.join('; ')}`);
  return outcome.graph;
}

interface DiffCase {
  name: string;
  a: string;
  b: string;
  expected: string;
  stderrContains?: string;
  runs: { failOn: FailOnMode[]; exitCode: number }[];
}
interface MergeCase {
  name: string;
  inputs: { file: string; alias: string }[];
  expected?: string;
  error?: string;
  exitCode?: number;
}
interface UnusedCase {
  name: string;
  input: string;
  excludeSchema?: string[];
  ignoreFile?: string;
  expected: string;
}

function cases<T>(kind: string): T[] {
  return (JSON.parse(read(kind, 'cases.json')) as { cases: T[] }).cases;
}

describe('diff parity', () => {
  for (const c of cases<DiffCase>('diff')) {
    it(c.name, async () => {
      const a = loadGraph('diff', c.a);
      const b = loadGraph('diff', c.b);
      const result = await diffGraphs(a, b);
      expect(result).toEqual(JSON.parse(read('diff', c.expected)));
      expect(toJson(result)).toBe(read('diff', c.expected));
      expect(LineageDiff.safeParse(result).success).toBe(true);
      if (c.stderrContains !== undefined) expect(dialectWarning(a, b)).toContain(c.stderrContains);
      for (const run of c.runs) {
        expect(failOnExitCode(result, a, b, run.failOn), `${c.name} --fail-on ${run.failOn.join(',')}`).toBe(
          run.exitCode,
        );
      }
    });
  }

  it('knows every fail-on mode the cases use', () => {
    const used = new Set(cases<DiffCase>('diff').flatMap((c) => c.runs.flatMap((r) => r.failOn)));
    for (const mode of used) expect(FAIL_ON_MODES).toContain(mode);
  });
});

describe('merge parity', () => {
  for (const c of cases<MergeCase>('merge')) {
    it(c.name, async () => {
      const inputs = c.inputs.map((i) => ({ graph: loadGraph('merge', i.file), alias: i.alias }));
      if (c.error !== undefined) {
        await expect(mergeGraphs(inputs)).rejects.toThrow(AnalysisInputError);
        await expect(mergeGraphs(inputs)).rejects.toThrow(c.error);
        return;
      }
      const merged = await mergeGraphs(inputs);
      const expected = read('merge', c.expected ?? '');
      expect(merged).toEqual(JSON.parse(expected));
      expect(toJson(merged)).toBe(expected);
      expect(LineageGraph.safeParse(merged).success).toBe(true);
    });
  }
});

describe('unused parity', () => {
  for (const c of cases<UnusedCase>('unused')) {
    it(c.name, () => {
      const graph = loadGraph('unused', c.input);
      const report = findUnused(graph, {
        excludeSchemas: c.excludeSchema ?? [],
        ignore: c.ignoreFile !== undefined ? parseIgnoreText(read('unused', c.ignoreFile)) : [],
      });
      const expected = read('unused', c.expected);
      expect(report).toEqual(JSON.parse(expected));
      expect(toJson(report)).toBe(expected);
      expect(LineageUnusedReport.safeParse(report).success).toBe(true);
    });
  }

  it('exports CSV with a header and quoting', () => {
    const report = findUnused(loadGraph('unused', 'categories.json'));
    const csv = unusedToCsv(report.items);
    expect(csv.split('\r\n')[0]).toBe('id,category,missing,confidence,reason');
    expect(csv.split('\r\n')).toHaveLength(report.items.length + 2);
    expect(csv).toContain('"');
  });

  it('matches ignore globs case-insensitively with * and ? only', () => {
    const [p] = parseIgnoreText('[DBO].[stage_?*]');
    expect(p?.test('[dbo].[stage_x1]')).toBe(true);
    expect(p?.test('[dbo].[stage_]')).toBe(false);
    expect(p?.test('[dbo].[other]')).toBe(false);
  });
});

describe('diff union', () => {
  it('tags every node and keeps removed nodes drawable', async () => {
    const a = loadGraph('diff', 'basic/a.json');
    const b = loadGraph('diff', 'basic/b.json');
    const diff = await diffGraphs(a, b);
    const { graph, status } = buildDiffUnion(a, b, diff);
    expect(LineageGraph.safeParse(graph).success).toBe(true);
    expect(graph.nodes).toHaveLength(status.size);
    for (const id of diff.nodes.removed) expect(status.get(id)).toBe('removed');
    for (const id of diff.nodes.added) expect(status.get(id)).toBe('added');
    for (const c of diff.nodes.changed) expect(status.get(c.id)).toBe('changed');
  });
});
