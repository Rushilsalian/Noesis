import { describe, expect, it } from 'vitest';
import { getNode, validateInstallFlow } from './install-flow';
import type { InstallFlow } from './schemas';

const snippets = { 'a-cmd': { label: 'A', code: 'run a' }, 'empty-cmd': { label: 'E', code: '  ' } };

const good: InstallFlow = {
  product: 'lineage',
  start: 'pick',
  nodes: {
    pick: { kind: 'choice', id: 'pick', prompt: 'Which?', options: [{ label: 'A', next: 'run' }] },
    run: { kind: 'commands', id: 'run', title: 'Run', snippetIds: ['a-cmd'], next: 'check' },
    check: { kind: 'verify', id: 'check', prompt: 'Worked?', ok: 'finish', problems: [{ label: 'No', next: 'fixit' }] },
    fixit: { kind: 'fix', id: 'fixit', text: 'Fix it', snippetIds: ['a-cmd'], next: 'check' },
    finish: { kind: 'done', id: 'finish', links: [] },
  },
};

const clone = (): InstallFlow => structuredClone(good);

describe('validateInstallFlow', () => {
  it('accepts a good flow (fix -> verify loop allowed)', () => {
    expect(validateInstallFlow(good, snippets)).toEqual([]);
  });

  it('reports a missing start', () => {
    expect(validateInstallFlow({ ...good, start: 'nope' }, snippets)[0]).toMatch(/start/);
  });

  it('reports a dangling next', () => {
    const f = clone();
    f.nodes.run = { kind: 'commands', id: 'run', title: 'Run', snippetIds: ['a-cmd'], next: 'ghost' };
    expect(validateInstallFlow(f, snippets).join('\n')).toMatch(/missing node "ghost"/);
  });

  it('allows a path to done without commands (waitlist) when another path has commands', () => {
    const f = clone();
    f.nodes.pick = { kind: 'choice', id: 'pick', prompt: 'Which?', options: [{ label: 'A', next: 'run' }, { label: 'skip', next: 'finish' }] };
    expect(validateInstallFlow(f, snippets)).toEqual([]);
  });

  it('requires at least one path through a commands node', () => {
    const f = clone();
    f.nodes.pick = { kind: 'choice', id: 'pick', prompt: 'Which?', options: [{ label: 'skip', next: 'finish' }] };
    expect(validateInstallFlow(f, snippets).join('\n')).toMatch(/through a commands node/);
  });

  it('rejects a self-loop that can never reach done', () => {
    const f = clone();
    f.nodes.check = { kind: 'verify', id: 'check', prompt: 'Worked?', ok: 'finish', problems: [] };
    delete f.nodes.fixit;
    f.nodes.pick = { kind: 'choice', id: 'pick', prompt: 'Which?', options: [{ label: 'A', next: 'run' }, { label: 'B', next: 'stuck' }] };
    f.nodes.stuck = { kind: 'verify', id: 'stuck', prompt: 'x', ok: 'stuck', problems: [] };
    expect(validateInstallFlow(f, snippets).join('\n')).toMatch(/cycle/);
  });

  it('rejects cycles other than fix -> verify', () => {
    const f = clone();
    f.nodes.check = { kind: 'verify', id: 'check', prompt: 'Worked?', ok: 'finish', problems: [{ label: 'again', next: 'run' }] };
    expect(validateInstallFlow(f, snippets).join('\n')).toMatch(/cycle/);
  });

  it('rejects missing and empty snippets', () => {
    const f = clone();
    f.nodes.run = { kind: 'commands', id: 'run', title: 'Run', snippetIds: ['nope', 'empty-cmd'], next: 'check' };
    const errs = validateInstallFlow(f, snippets).join('\n');
    expect(errs).toMatch(/"nope"/);
    expect(errs).toMatch(/"empty-cmd"/);
  });

  it('getNode finds nodes and does not leak prototype keys', () => {
    expect(getNode(good, 'run')?.kind).toBe('commands');
    expect(getNode(good, 'constructor')).toBeUndefined();
  });
});
