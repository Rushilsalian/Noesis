import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EMBED_DATASETS } from '../embed/datasets';
import { rankProgress } from '../game/rank';
import { isUnlocked, nextOpenLevel } from '../game/unlock';
import { LINEAGE_DATASETS } from '../lineage/datasets';
import captured from './captured.json';
import { CLI_VERSION } from './cli-version';
import { EMBED_INSTALL_STEPS, EMBED_REAL_STEPS } from './embed-install';
import { check, chipsFor, commandProblem, INITIAL_RUN, optionsFor, parseCommand, runScore, submit, takeHint } from './engine';
import { LINEAGE_INSTALL_STEPS } from './lineage-install';
import { embedTasks, prepTasks, scanTasks } from './tasks';
import type { Step } from './types';

const RUNS: [string, readonly Step[]][] = [
  ['lineage install', LINEAGE_INSTALL_STEPS],
  ['embed install', EMBED_INSTALL_STEPS],
  ['embed real', EMBED_REAL_STEPS],
  ...LINEAGE_DATASETS.flatMap((d): [string, readonly Step[]][] => [
    [`${d.slug} prep`, prepTasks(d.slug)],
    [`${d.slug} scan`, scanTasks(d.slug)],
  ]),
  ...EMBED_DATASETS.map((d): [string, readonly Step[]] => [d.slug, embedTasks(d.slug)]),
];
const cli = readFileSync(new URL('../../../../tools/lineage-cli/src/noesis_lineage/cli.py', import.meta.url), 'utf8');

describe('sandbox content', () => {
  for (const [name, steps] of RUNS) {
    it(`${name} can be finished and explains every wrong option`, () => {
      expect(steps.length).toBeGreaterThan(0);
      expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
      let state = INITIAL_RUN;
      for (const s of steps) {
        for (const w of s.wrong) expect(check(s, w.text), `${s.id}: ${w.text}`).toEqual({ ok: false, reply: w.reason });
        // A step is typed, or it is picked from at least two options.
        if (!s.accept) expect(s.wrong.length, s.id).toBeGreaterThan(0);
        expect(new Set(optionsFor(s)).size, s.id).toBe(s.wrong.length + 1);
        state = submit(steps, state, s.answer);
      }
      expect(state).toMatchObject({ index: steps.length, mistakes: 0 });
      expect(runScore(state, 100)).toBe(100);
    });
  }

  it('gives the wizard at least two options for every install step', () => {
    for (const s of [...LINEAGE_INSTALL_STEPS, ...EMBED_INSTALL_STEPS]) expect(s.wrong.length, s.id).toBeGreaterThan(1);
  });

  it('uses only commands and flags that the CLI has', () => {
    for (const [, steps] of RUNS) {
      for (const s of steps) {
        if (s.accept?.kind !== 'command') continue;
        const { words, flags } = parseCommand(s.answer);
        const command = words[words.indexOf('noesis-lineage') + 1];
        if (command) expect(cli, s.id).toContain(`def ${command}(`);
        for (const f of flags.keys()) if (f !== '--from') expect(cli, `${s.id} ${f}`).toContain(`"${f}"`);
      }
    }
  });
});

describe('command checking', () => {
  const answer = "uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --server a --database B --schema x --schema y -o lineage.json";
  it('ignores flag order, quotes, aliases, case of values and = signs', () => {
    expect(commandProblem('uvx --from "noesis-lineage[mssql]" noesis-lineage scan --output=lineage.json --schema y --database b  --server A --schema x', answer)).toBeNull();
    expect(commandProblem('noesis-lineage scan --server a --database B --schema x --schema y -o lineage.json', answer)).toBeNull();
  });
  it('names the first difference', () => {
    expect(commandProblem('uvx noesis-lineage scan', answer)).toContain('--from');
    expect(commandProblem(answer.replace('--server a', ''), answer)).toContain('--server');
    expect(commandProblem(answer.replace('--schema y', ''), answer)).toContain('--schema');
    expect(commandProblem(`${answer} --json`, answer)).toContain('--json');
    expect(commandProblem('uvx --from x noesis-lineage', answer)).toContain('not finished');
    expect(commandProblem(answer.replace('scan', 'render'), answer)).toContain('render');
  });
  it('makes chips that rebuild the answer', () => {
    for (const [, steps] of RUNS) {
      for (const s of steps) {
        const chips = chipsFor(s);
        if (chips.length) expect(parseCommand(chips.join(' ')).flags, s.id).toEqual(parseCommand(s.answer).flags);
      }
    }
  });
  it('accepts other ways to set the password, but not an empty one', () => {
    const step = LINEAGE_INSTALL_STEPS.find((s) => s.id === 'password') as Step;
    for (const ok of ['$env:NOESIS_MSSQL_PASSWORD = "x"', 'export NOESIS_MSSQL_PASSWORD=x', 'read -rs NOESIS_MSSQL_PASSWORD']) {
      expect(check(step, ok).ok, ok).toBe(true);
    }
    expect(check(step, '$env:NOESIS_MSSQL_PASSWORD =').ok).toBe(false);
  });
});

describe('scoring', () => {
  it('counts mistakes and each hint once, with a floor', () => {
    const steps = LINEAGE_INSTALL_STEPS;
    let s = submit(steps, INITIAL_RUN, 'nope');
    s = takeHint(steps, takeHint(steps, s));
    expect(runScore(s, 100)).toBe(90);
    expect(submit(steps, s, '   ')).toBe(s);
    expect(runScore({ ...s, mistakes: 99 }, 100)).toBe(40);
  });
});

describe('unlocking', () => {
  const slugs = ['install', 'a', 'b', 'c'];
  it('opens levels in order', () => {
    expect(slugs.map((s) => isUnlocked({}, 'lineage', slugs, s))).toEqual([true, false, false, false]);
    expect(isUnlocked({ 'lineage:install': {} }, 'lineage', slugs, 'a')).toBe(true);
    expect(isUnlocked({ 'embed:install': {} }, 'lineage', slugs, 'a')).toBe(false);
    expect(isUnlocked({}, 'lineage', slugs, 'unknown')).toBe(false);
  });
  it('keeps levels that were cleared before the install level existed', () => {
    const old = { 'lineage:a': {} };
    expect(slugs.map((s) => isUnlocked(old, 'lineage', slugs, s))).toEqual([true, true, true, false]);
    expect(nextOpenLevel(old, 'lineage', slugs)).toBe('install');
  });
});

describe('captured CLI output', () => {
  it('comes from the version the game names', () => {
    expect(captured.cliVersion).toBe(CLI_VERSION);
  });

  it('matches the Kirana Mart map: same objects, same data-flow edges', () => {
    const d = LINEAGE_DATASETS[0]!;
    // CLI ids look like [dbo].[sales]; the linked server also has its database name in the id.
    const plain = (id: string) => id.replace('[posdb].', '').replaceAll('[', '').replaceAll(']', '');
    const real = captured.sets['kirana-mart'];
    expect(real.nodes.map(plain).sort()).toEqual(d.nodes.map((n) => plain(n.id.toLowerCase())).sort());
    // The CLI writes calls as caller -> callee, the game as dependency direction. Files have no foreign keys.
    const edges = real.edges.map(([kind, from, to]) =>
      kind === 'calls' ? `calls ${plain(to!)} ${plain(from!)}` : `${kind} ${plain(from!)} ${plain(to!)}`,
    );
    expect(edges.sort()).toEqual(
      d.edges.filter((e) => e.kind !== 'fk').map((e) => `${e.kind} ${plain(e.from.toLowerCase())} ${plain(e.to.toLowerCase())}`).sort(),
    );
  });
});

describe('rank progress', () => {
  it('keeps the rank thresholds and counts stars to the next rank', () => {
    const names = [0, 1, 7, 8, 14, 15, 21, 22, 24].map((s) => rankProgress(s, 24).name);
    expect(names).toEqual([
      'Rookie', 'Analyst', 'Analyst', 'Data Detective', 'Data Detective', 'Principal Detective', 'Principal Detective', 'Clarity Legend', 'Clarity Legend',
    ]);
    expect(rankProgress(0, 24)).toMatchObject({ next: { name: 'Analyst', stars: 1 }, share: 0 });
    expect(rankProgress(11, 24).next).toEqual({ name: 'Principal Detective', stars: 4 });
    expect(rankProgress(24, 24)).toMatchObject({ next: null, share: 1 });
    // The debrief ranks a single level out of 3 stars.
    expect([0, 1, 2, 3].map((s) => rankProgress(s, 3).name)).toEqual(['Rookie', 'Data Detective', 'Principal Detective', 'Clarity Legend']);
  });
});
