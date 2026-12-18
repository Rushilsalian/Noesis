/** Graph validation for Install helper flows (spec §2 InstallFlow, §8). Pure. */
import type { InstallFlow, InstallNode } from './schemas';

export function getNode(flow: InstallFlow, id: string): InstallNode | undefined {
  return Object.prototype.hasOwnProperty.call(flow.nodes, id) ? flow.nodes[id] : undefined;
}

/** Ids of the nodes a node leads to. */
export function nextIds(node: InstallNode): string[] {
  switch (node.kind) {
    case 'choice':
      return node.options.map((o) => o.next);
    case 'commands':
    case 'fix':
      return [node.next];
    case 'verify':
      return [node.ok, ...node.problems.map((p) => p.next)];
    case 'done':
      return [];
  }
}

/** Returns error messages; an empty array means the flow is valid. */
export function validateInstallFlow(
  flow: InstallFlow,
  snippets: Readonly<Record<string, { label: string; code: string }>>,
): string[] {
  const errors: string[] = [];
  const fail = (msg: string): void => {
    if (!errors.includes(msg)) errors.push(msg);
  };

  if (!getNode(flow, flow.start)) {
    fail(`start "${flow.start}" does not exist`);
    return errors;
  }

  for (const [key, node] of Object.entries(flow.nodes)) {
    if (node.id !== key) fail(`node key "${key}" does not match its id "${node.id}"`);
    for (const next of nextIds(node)) {
      if (!getNode(flow, next)) fail(`node "${node.id}" points at missing node "${next}"`);
    }
    if (node.kind === 'commands' || node.kind === 'fix') {
      for (const sid of node.snippetIds ?? []) {
        const snippet = Object.prototype.hasOwnProperty.call(snippets, sid) ? snippets[sid] : undefined;
        if (!snippet || snippet.code.trim() === '') fail(`node "${node.id}" uses missing or empty snippet "${sid}"`);
      }
    }
  }

  // Walk every path from start: each must end in a done node, and at least one must pass a commands node (GitQL's waitlist path has none).
  // State = (node, passed a commands node). Only fix -> verify may close a cycle.
  let reachedViaCommands = false;
  const memo = new Map<string, boolean>();
  const onStack: string[] = [];

  const walk = (id: string, seenCommands: boolean): boolean => {
    const node = getNode(flow, id);
    if (!node) return false; // already reported
    const seen = seenCommands || node.kind === 'commands';
    const key = `${id}|${seen ? 1 : 0}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;

    let ok = true;
    if (node.kind === 'done') {
      if (seen) reachedViaCommands = true;
    } else {
      const nexts = nextIds(node);
      if (nexts.length === 0) {
        fail(`node "${id}" is a dead end`);
        ok = false;
      }
      onStack.push(id);
      for (const next of nexts) {
        const target = getNode(flow, next);
        if (!target) continue;
        if (onStack.includes(next)) {
          if (!(node.kind === 'fix' && target.kind === 'verify')) {
            fail(`cycle ${[...onStack.slice(onStack.indexOf(next)), next].join(' -> ')} (only fix -> verify may loop)`);
            ok = false;
          }
          continue;
        }
        if (!walk(next, seen)) ok = false;
      }
      onStack.pop();
    }
    memo.set(key, ok);
    return ok;
  };

  walk(flow.start, false);
  if (!reachedViaCommands && errors.length === 0) fail('no path from start reaches done through a commands node');
  return errors;
}
