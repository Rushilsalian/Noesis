import type { NudgeRule } from '../../lib/assistant/schemas';

/**
 * Launch nudge rules (docs/specs/site-assistant.md section 5). The engine enforces the global caps
 * (one per session, never on /legal/*, never on a first mobile visit, never after the widget opens).
 * Higher priority wins when several rules are due.
 */
export const nudgeRules: readonly NudgeRule[] = [
  {
    id: 'lineage-install-dwell',
    routes: ['/products/lineage'],
    trigger: { kind: 'dwell', ms: 25_000 },
    message: 'Want the exact install command for your database?',
    opens: { mode: 'install', product: 'lineage' },
    priority: 50,
  },
  {
    id: 'embed-token-scroll',
    routes: ['/products/embed'],
    trigger: { kind: 'scroll', ratio: 0.6 },
    message: 'Need help wiring the token route?',
    opens: { mode: 'install', product: 'embed' },
    priority: 50,
  },
  {
    id: 'gitql-beta-dwell',
    routes: ['/products/gitql'],
    trigger: { kind: 'dwell', ms: 25_000 },
    message: 'Questions about the GitQL beta?',
    opens: { mode: 'chat', faqId: 'gitql-beta-access' },
    priority: 50,
  },
  {
    id: 'home-return-visit',
    routes: ['/'],
    trigger: { kind: 'return-visit', minVisits: 2 },
    message: 'Pick up where you left off?',
    opens: { mode: 'docs' },
    priority: 30,
  },
  {
    id: 'pricing-hesitation',
    routes: ['/pricing'],
    trigger: { kind: 'pricing-hesitation', ms: 20_000, minScrollReversals: 2 },
    message: 'Have a pricing question? Here is the quick answer.',
    opens: { mode: 'chat', faqId: 'pricing-overview' },
    priority: 60,
  },
];
