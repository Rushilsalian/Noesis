import { describe, expect, it } from 'vitest';
import { matchRoute, pickNudge, type PickNudgeInput } from './nudge-engine';
import type { NudgeRule } from './schemas';

const open = { mode: 'chat' as const };
const dwell: NudgeRule = { id: 'lineage-dwell', routes: ['/products/lineage'], trigger: { kind: 'dwell', ms: 25000 }, message: 'm', opens: open, priority: 5 };
const scroll: NudgeRule = { id: 'embed-scroll', routes: ['/products/*'], trigger: { kind: 'scroll', ratio: 0.6 }, message: 'm', opens: open, priority: 4 };
const ret: NudgeRule = { id: 'return', routes: ['/'], trigger: { kind: 'return-visit', minVisits: 2 }, message: 'm', opens: open, priority: 3 };
const price: NudgeRule = { id: 'pricing', routes: ['/pricing'], trigger: { kind: 'pricing-hesitation', ms: 20000, minScrollReversals: 2 }, message: 'm', opens: open, priority: 3 };
const legal: NudgeRule = { id: 'any', routes: ['*'], trigger: { kind: 'dwell', ms: 1 }, message: 'm', opens: open, priority: 1 };
const rules = [dwell, scroll, ret, price, legal];

function input(over: Partial<PickNudgeInput> = {}): PickNudgeInput {
  return {
    route: '/products/lineage',
    isMobile: false,
    signals: { dwellMs: 30000, maxScrollRatio: 0, scrollReversals: 0, focusInForm: false },
    storage: { visits: 3, lastVisitDay: '2026-12-17', dismissedNudges: [], openedEver: false },
    session: { nudgeShown: false, opened: false },
    rules,
    ...over,
  };
}

describe('matchRoute', () => {
  it('matches exact, prefix and all', () => {
    expect(matchRoute('/pricing', '/pricing')).toBe(true);
    expect(matchRoute('/pricing', '/pricing/x')).toBe(false);
    expect(matchRoute('/products/*', '/products/embed')).toBe(true);
    expect(matchRoute('/products/*', '/about')).toBe(false);
    expect(matchRoute('*', '/anything')).toBe(true);
  });
});

describe('pickNudge triggers', () => {
  it('dwell fires at its threshold', () => {
    expect(pickNudge(input({ signals: { dwellMs: 24999, maxScrollRatio: 0, scrollReversals: 0, focusInForm: false } }))?.id).toBe('any');
    expect(pickNudge(input({ rules: [dwell], signals: { dwellMs: 24999, maxScrollRatio: 0, scrollReversals: 0, focusInForm: false } }))).toBeNull();
    expect(pickNudge(input({ rules: [dwell], signals: { dwellMs: 25000, maxScrollRatio: 0, scrollReversals: 0, focusInForm: false } }))?.id).toBe('lineage-dwell');
  });
  it('scroll fires at its ratio', () => {
    const base = { route: '/products/embed', rules: [scroll] };
    expect(pickNudge(input({ ...base, signals: { dwellMs: 0, maxScrollRatio: 0.59, scrollReversals: 0, focusInForm: false } }))).toBeNull();
    expect(pickNudge(input({ ...base, signals: { dwellMs: 0, maxScrollRatio: 0.6, scrollReversals: 0, focusInForm: false } }))?.id).toBe('embed-scroll');
  });
  it('return-visit needs minVisits', () => {
    const s = { dwellMs: 0, maxScrollRatio: 0, scrollReversals: 0, focusInForm: false };
    const st = (visits: number) => ({ visits, lastVisitDay: null, dismissedNudges: [], openedEver: false });
    expect(pickNudge(input({ route: '/', rules: [ret], signals: s, storage: st(1) }))).toBeNull();
    expect(pickNudge(input({ route: '/', rules: [ret], signals: s, storage: st(2) }))?.id).toBe('return');
  });
  it('pricing-hesitation needs dwell and reversals', () => {
    const sig = (dwellMs: number, scrollReversals: number) => ({ dwellMs, maxScrollRatio: 0, scrollReversals, focusInForm: false });
    const base = { route: '/pricing', rules: [price] };
    expect(pickNudge(input({ ...base, signals: sig(20000, 1) }))).toBeNull();
    expect(pickNudge(input({ ...base, signals: sig(19999, 2) }))).toBeNull();
    expect(pickNudge(input({ ...base, signals: sig(20000, 2) }))?.id).toBe('pricing');
  });
  it('highest priority wins', () => {
    const sig = { dwellMs: 30000, maxScrollRatio: 0.9, scrollReversals: 0, focusInForm: false };
    expect(pickNudge(input({ signals: sig }))?.id).toBe('lineage-dwell');
  });
});

describe('pickNudge hard caps', () => {
  it('at most one per session', () => {
    expect(pickNudge(input({ session: { nudgeShown: true, opened: false } }))).toBeNull();
  });
  it('never on legal pages', () => {
    expect(pickNudge(input({ route: '/legal/privacy' }))).toBeNull();
    expect(pickNudge(input({ route: '/legal' }))).toBeNull();
  });
  it('no first-visit mobile nudges, but later mobile visits are fine', () => {
    const st = (visits: number) => ({ visits, lastVisitDay: null, dismissedNudges: [], openedEver: false });
    expect(pickNudge(input({ isMobile: true, storage: st(1) }))).toBeNull();
    expect(pickNudge(input({ isMobile: true, storage: st(2) }))).not.toBeNull();
    expect(pickNudge(input({ isMobile: false, storage: st(1) }))).not.toBeNull();
  });
  it('not after the widget has opened this session', () => {
    expect(pickNudge(input({ session: { nudgeShown: false, opened: true } }))).toBeNull();
  });
  it('not while focus is in a form field', () => {
    expect(pickNudge(input({ signals: { dwellMs: 99999, maxScrollRatio: 1, scrollReversals: 9, focusInForm: true } }))).toBeNull();
  });
  it('skips dismissed ids', () => {
    const st = { visits: 3, lastVisitDay: null, dismissedNudges: ['lineage-dwell', 'any'], openedEver: false };
    expect(pickNudge(input({ storage: st }))).toBeNull();
  });
  it('is off without storage', () => {
    expect(pickNudge(input({ storage: null }))).toBeNull();
  });
  it('is off when no rule matches the route', () => {
    expect(pickNudge(input({ route: '/about', rules: [dwell, scroll] }))).toBeNull();
  });
});
