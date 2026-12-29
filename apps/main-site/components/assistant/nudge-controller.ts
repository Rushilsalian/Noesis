/**
 * Lazy chunk (loaded in idle time by the launcher): gathers behaviour signals with timers and a passive
 * scroll listener and asks the pure nudge engine whether to show one message. No network, no query text.
 */
import { nudgeRules } from '../../content/assistant/nudges';
import { pickNudge } from '../../lib/assistant/nudge-engine';
import { dismissNudge, readSession, readStorage, recordVisit, writeSession } from '../../lib/assistant/storage';
import type { NudgeRule } from '../../lib/assistant/schemas';

const TICK_MS = 1000;
const SCROLL_NOISE_PX = 4;

let visitRecorded = false;

function isMobileViewport(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
}

function focusInForm(): boolean {
  const el = document.activeElement;
  if (!el || el === document.body) return false;
  if (el.closest('[data-noesis-assistant]')) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function dismissNudgeRule(id: string): void {
  dismissNudge(id);
}

/** Watches one route. Call the returned function on route change or unmount (dwell and scroll then reset). */
export function startNudgeWatcher(opts: { route: string; onNudge: (rule: NudgeRule) => void }): () => void {
  if (!visitRecorded) {
    visitRecorded = true;
    recordVisit(new Date().toISOString().slice(0, 10));
  }

  const isMobile = isMobileViewport();
  let dwellMs = 0;
  let lastTick = performance.now();
  let lastY = window.scrollY;
  let direction: 'up' | 'down' | null = null;
  let reversals = 0;
  let maxScrollRatio = 0;
  let done = false;

  const evaluate = (): void => {
    if (done) return;
    const rule = pickNudge({
      route: opts.route,
      isMobile,
      signals: { dwellMs, maxScrollRatio, scrollReversals: reversals, focusInForm: focusInForm() },
      storage: readStorage(),
      session: readSession(),
      rules: nudgeRules,
    });
    if (!rule) return;
    done = true;
    writeSession({ nudgeShown: true });
    opts.onNudge(rule);
  };

  const onScroll = (): void => {
    const y = window.scrollY;
    const delta = y - lastY;
    if (Math.abs(delta) >= SCROLL_NOISE_PX) {
      const next = delta > 0 ? 'down' : 'up';
      if (next === 'up' && direction === 'down') reversals += 1;
      direction = next;
      lastY = y;
    }
    const scrollable = document.documentElement.scrollHeight;
    if (scrollable > 0) {
      maxScrollRatio = Math.max(maxScrollRatio, Math.min(1, (y + window.innerHeight) / scrollable));
    }
    evaluate();
  };

  const timer = window.setInterval(() => {
    const now = performance.now();
    if (!document.hidden) dwellMs += now - lastTick;
    lastTick = now;
    evaluate();
  }, TICK_MS);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  return () => {
    done = true;
    window.clearInterval(timer);
    window.removeEventListener('scroll', onScroll);
  };
}
