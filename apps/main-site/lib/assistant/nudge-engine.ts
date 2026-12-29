/** Pure nudge selection (spec §5). All hard caps live here. */
import type { AssistantSession, AssistantStorage, NudgeRule } from './schemas';

/** Exact path, trailing "*" prefix ("/products/*"), or "*" for every path. */
export function matchRoute(glob: string, path: string): boolean {
  if (glob === '*') return true;
  if (glob.endsWith('*')) return path.startsWith(glob.slice(0, -1));
  return glob === path;
}

export interface NudgeSignals {
  dwellMs: number;
  maxScrollRatio: number;
  scrollReversals: number;
  focusInForm: boolean;
}

export interface PickNudgeInput {
  route: string;
  isMobile: boolean;
  signals: NudgeSignals;
  storage: AssistantStorage | null;
  session: AssistantSession;
  rules: readonly NudgeRule[];
}

function isLegal(route: string): boolean {
  return route === '/legal' || route.startsWith('/legal/');
}

function triggered(rule: NudgeRule, signals: NudgeSignals, storage: AssistantStorage): boolean {
  const t = rule.trigger;
  switch (t.kind) {
    case 'dwell':
      return signals.dwellMs >= t.ms;
    case 'scroll':
      return signals.maxScrollRatio >= t.ratio;
    case 'return-visit':
      return storage.visits >= t.minVisits;
    case 'pricing-hesitation':
      return signals.dwellMs >= t.ms && signals.scrollReversals >= t.minScrollReversals;
  }
}

/** The highest-priority rule that may show now, or null. */
export function pickNudge(input: PickNudgeInput): NudgeRule | null {
  const { route, isMobile, signals, storage, session, rules } = input;
  if (!storage) return null; // no localStorage: nudges are off
  if (session.nudgeShown || session.opened) return null;
  if (isLegal(route)) return null;
  if (storage.visits <= 1 && isMobile) return null;
  if (signals.focusInForm) return null;

  let best: NudgeRule | null = null;
  for (const rule of rules) {
    if (storage.dismissedNudges.includes(rule.id)) continue;
    if (!rule.routes.some((g) => matchRoute(g, route))) continue;
    if (!triggered(rule, signals, storage)) continue;
    if (!best || rule.priority > best.priority) best = rule;
  }
  return best;
}
