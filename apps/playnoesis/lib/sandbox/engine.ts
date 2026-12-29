import type { Step } from './types';

/** Flags that take no value. Every other flag is followed by one. */
const SWITCHES = new Set([
  '--version', '--help', '--json', '--row-counts', '--include-sql', '--include-names', '--trust-server-certificate',
]);
const ALIASES: Readonly<Record<string, string>> = { '-o': '--output', '-i': '--input', '-d': '--direction', '-c': '--column' };

export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote = '';
  let open = false;
  for (const ch of text) {
    if (quote) {
      if (ch === quote) quote = '';
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      open = true;
    } else if (/\s/.test(ch)) {
      if (current || open) tokens.push(current);
      current = '';
      open = false;
    } else {
      current += ch;
    }
  }
  if (current || open) tokens.push(current);
  return tokens;
}

interface Command {
  readonly words: readonly string[];
  readonly flags: ReadonlyMap<string, readonly string[]>;
}

export function parseCommand(text: string): Command {
  const words: string[] = [];
  const flags = new Map<string, string[]>();
  const tokens = tokenize(text);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] as string;
    if (!token.startsWith('-')) {
      words.push(token.toLowerCase());
      continue;
    }
    const eq = token.indexOf('=');
    const raw = eq > 0 ? token.slice(0, eq) : token;
    const name = ALIASES[raw] ?? raw;
    const value = eq > 0 ? token.slice(eq + 1) : SWITCHES.has(name) ? '' : (tokens[++i] ?? '');
    flags.set(name, [...(flags.get(name) ?? []), value.toLowerCase()].sort());
  }
  return { words, flags };
}

/** Null when `input` does the same as `answer`, otherwise the first useful difference. */
export function commandProblem(input: string, answer: string): string | null {
  const got = parseCommand(input);
  const want = parseCommand(answer);
  // After `uv tool install`, the plain program name works too.
  const installed = got.words[0] === 'noesis-lineage' && want.words[0] === 'uvx';
  const wantWords = installed ? want.words.slice(1) : want.words;
  const word = wantWords.findIndex((w, i) => got.words[i] !== w);
  if (word >= 0) {
    const typed = got.words[word];
    return typed ? `“${typed}” is not what this step needs. Check the command name and its order.` : 'The command is not finished yet.';
  }
  if (got.words.length > wantWords.length) return `“${got.words[wantWords.length]}” is not needed here.`;
  for (const [name, values] of want.flags) {
    if (installed && name === '--from') continue;
    const typed = got.flags.get(name);
    if (!typed) return `Something is missing: ${name}.`;
    if (typed.join('\n') !== values.join('\n')) return `Check the value of ${name}.`;
  }
  for (const name of got.flags.keys()) if (!want.flags.has(name)) return `${name} is not needed for this step.`;
  return null;
}

const normalise = (text: string) =>
  text.trim().replace(/;$/, '').replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

export interface Verdict {
  readonly ok: boolean;
  readonly reply: string;
}

/** Check a typed or picked answer. */
export function check(step: Step, input: string): Verdict {
  const text = input.trim();
  if (normalise(text) === normalise(step.answer)) return { ok: true, reply: step.why };
  const wrong = step.wrong.find((w) => normalise(w.text) === normalise(text));
  if (wrong) return { ok: false, reply: wrong.reason };
  if (step.accept?.kind === 'command') {
    const problem = commandProblem(text, step.answer);
    return problem ? { ok: false, reply: problem } : { ok: true, reply: step.why };
  }
  if (step.accept?.kind === 'text' && step.accept.pattern?.test(text)) return { ok: true, reply: step.why };
  return { ok: false, reply: 'Not quite. Read the goal again, or take a hint.' };
}

export interface RunState {
  /** Index of the current step; equals the number of steps when finished. */
  readonly index: number;
  readonly mistakes: number;
  readonly hinted: readonly string[];
  /** The latest wrong-answer reply for the current step. */
  readonly reply: string | null;
}

export const INITIAL_RUN: RunState = { index: 0, mistakes: 0, hinted: [], reply: null };

export function submit(steps: readonly Step[], state: RunState, input: string): RunState {
  const step = steps[state.index];
  if (!step || !input.trim()) return state;
  const verdict = check(step, input);
  if (verdict.ok) return { ...state, index: state.index + 1, reply: null };
  return { ...state, mistakes: state.mistakes + 1, reply: verdict.reply };
}

export function takeHint(steps: readonly Step[], state: RunState): RunState {
  const step = steps[state.index];
  if (!step || state.hinted.includes(step.id)) return state;
  return { ...state, hinted: [...state.hinted, step.id] };
}

/** Full marks, less 5% per wrong answer and per hint, and never below 40% for finishing. */
export function runScore(state: RunState, max: number): number {
  return Math.round(max * Math.max(0.4, 1 - 0.05 * (state.mistakes + state.hinted.length)));
}

/** The answer cut into pieces to tap: a flag stays with its value. Sorted, so order is left to the player. */
export function chipsFor(step: Step): string[] {
  if (step.accept?.kind !== 'command') return [];
  const raw = step.answer.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
  const chips: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const token = raw[i] as string;
    const takesValue = token.startsWith('-') && !SWITCHES.has(token) && raw[i + 1] !== undefined;
    chips.push(takesValue ? `${token} ${raw[++i]}` : token);
  }
  return chips.sort((a, b) => a.localeCompare(b));
}

/** Options for a picked step, in a fixed order that does not give the answer away. */
export function optionsFor(step: Step): string[] {
  const options = step.wrong.map((w) => w.text);
  const at = [...step.id].reduce((s, c) => s + c.charCodeAt(0), 0) % (options.length + 1);
  options.splice(at, 0, step.answer);
  return options;
}
