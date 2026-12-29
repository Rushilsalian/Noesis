/**
 * Held-out evaluation set 2 for the Ask Noesis assistant (spec section 8).
 *
 * Written blind (63f4366): targets were derived from the rendered site (content/products, pricing, pages, the
 * prerendered HTML ids) and never from the assistant's FAQ, question bank, index or earlier eval sets.
 *
 * NO LONGER BLIND (code review, 2026-12-18): FAQ phrasings added afterwards (0592d42) closely match several of
 * these questions, so scores on this set no longer measure generalisation. It is kept as a no-regression
 * floor only. A fresh, unseen set 3 is needed before claiming how well the assistant handles new questions.
 * Edits after scoring are limited to correcting a provably wrong expected target, logged in FIXES.
 *
 * Target format: `<url>#<anchor>`, `<url>#` for the page top. Every honest valid target is listed.
 */

export type Heldout2Group = 'lineage' | 'embed' | 'gitql' | 'pricing' | 'open-source' | 'lab';

export interface Heldout2Case {
  q: string;
  targets: readonly string[];
  group: Heldout2Group;
  /** True when the question is about a core product or company page (Lab must not outrank core). */
  core: boolean;
}

export interface Heldout2OutOfScope {
  q: string;
  kind: 'off-topic' | 'near-topic';
}

/** Provably wrong expected targets corrected after scoring (empty = none). */
export const FIXES: readonly { q: string; was: string; now: string; reason: string }[] = [
  {
    q: 'is the code on github',
    was: "['/open-source#', '/open-source#projects', '/open-source#principles']",
    now: "+ '/open-source#code'",
    reason: '/open-source#code ("Where the code lives", added 2026-12-18) names the GitHub repository; it did not exist when the targets were written',
  },
  // Founder-approved corrections, 2026-12-18, made after the first scoring run.
  {
    q: 'can i pay with a credit card',
    was: "['/pricing#', '/pricing#plans']",
    now: "+ '/pricing#pricing-title'",
    reason: '#pricing-title is the heading at the top of /pricing, the same place as the accepted page-top target /pricing#',
  },
  {
    q: 'i paid through upi, what happens next',
    was: "['/pricing#', '/pricing#plans']",
    now: "+ '/pricing#pricing-title'",
    reason: '#pricing-title is the heading at the top of /pricing, the same place as the accepted page-top target /pricing#',
  },
  {
    q: 'how long do you keep payment screenshots',
    was: 'in-scope, targets /legal/privacy',
    now: 'out-of-scope (near-topic)',
    reason: 'only /legal/privacy answers it, and /legal/* is excluded from the index by design (spec §1 non-goals)',
  },
  {
    q: 'do you train on customer data',
    was: "['/about#principles', '/legal/privacy#document']",
    now: "['/about#principles']",
    reason: '/legal/* is not indexed (spec §1), so that target can never be returned; /about#principles stays',
  },
];

const L = '/products/lineage';
const E = '/products/embed';
const G = '/products/gitql';
const A = '/products/atlas';
const N = '/products/nook';

export const heldout2Cases: readonly Heldout2Case[] = [
  // Lineage (12)
  { q: 'can i see what breaks if i change a column', group: 'lineage', core: true, targets: [`${L}#feature-column-level-impact-analysis`, `${L}#get-started-impact`] },
  { q: 'does it send my database schema to your servers', group: 'lineage', core: true, targets: [`${L}#feature-local-scan-no-upload-by-default`, `${L}#audience-trust`, '/open-source#principles'] },
  { q: 'how do i run it against postgres', group: 'lineage', core: true, targets: [`${L}#get-started-scan-postgres`, `${L}#get-started`] },
  { q: 'what login do i need to scan my sql server db', group: 'lineage', core: true, targets: [`${L}#get-started-scan-sql-server`, `${L}#get-started`] },
  { q: 'can i plug it into claude code or cursor', group: 'lineage', core: true, targets: [`${L}#feature-mcp-server-and-claude-skill`] },
  { q: 'how do i see which stored procedures write to a table', group: 'lineage', core: true, targets: [`${L}#feature-reads-writes-calls-and-foreign-keys`, `${L}#get-started-view`, `${L}#feature-column-level-impact-analysis`] },
  { q: 'scan a named instance with windows auth', group: 'lineage', core: true, targets: [`${L}#get-started-scan-sql-server`] },
  { q: 'can i export the diagram as html to send a coworker', group: 'lineage', core: true, targets: [`${L}#feature-search-schema-clustering-and-export`, `${L}#get-started-view`, `${L}#get-started-share`] },
  { q: 'how do i give my team a link to the map', group: 'lineage', core: true, targets: [`${L}#get-started-share`, `${L}#get-started-view`] },
  { q: 'wich databses can it map', group: 'lineage', core: true, targets: [`${L}#`, `${L}#audience-trust`, `${L}#how-it-works`] },
  { q: 'i inherited a huge old database full of procs nobody understands, where do i begin', group: 'lineage', core: true, targets: [`${L}#problem`, `${L}#`, `${L}#how-it-works`, `${L}#get-started`] },
  { q: 'do i need an odbc driver before scanning', group: 'lineage', core: true, targets: [`${L}#get-started-install`, `${L}#get-started-scan-sql-server`] },

  // Embed (12)
  { q: 'how do i make sure customer A cant see customer B dashboards', group: 'embed', core: true, targets: [`${E}#feature-server-side-tenant-isolation`, `${E}#audience-trust`] },
  { q: 'does it work with snowflake or bigquery', group: 'embed', core: true, targets: [`${E}#how-it-works`, `${E}#`, '/llms.txt#'] },
  { q: 'can i drop dashboards into my react app', group: 'embed', core: true, targets: [`${E}#feature-react-and-web-component-sdk`, `${E}#how-it-works`] },
  { q: 'show money in lakhs and crores', group: 'embed', core: true, targets: [`${E}#feature-indian-number-formatting`] },
  { q: 'can it email dashboards to my clients every week', group: 'embed', core: true, targets: [`${E}#feature-scheduled-email-reports`] },
  { q: 'how do i get rid of the powered by badge', group: 'embed', core: true, targets: [`${E}#feature-your-branding-on-paid-plans`, '/pricing#plan-free', '/pricing#plan-starter', '/pricing#plans'] },
  { q: 'will it hammer my production db with heavy queries', group: 'embed', core: true, targets: [`${E}#feature-caching-row-limits-and-audit-logs`, `${E}#audience-trust`] },
  { q: 'can ai build a dashboard for me', group: 'embed', core: true, targets: [`${E}#feature-visual-dashboard-builder`] },
  { q: 'whos signs the token and how long does it last', group: 'embed', core: true, targets: [`${E}#feature-server-side-tenant-isolation`] },
  { q: 'can it ever write to the customers database', group: 'embed', core: true, targets: [`${E}#audience-trust`, `${E}#feature-caching-row-limits-and-audit-logs`, `${E}#how-it-works`] },
  { q: 'what kind of companies is this built for', group: 'embed', core: true, targets: [`${E}#audience-trust`, `${E}#`, `${E}#problem`] },
  { q: 'can claude write my integration code', group: 'embed', core: true, targets: [`${E}#feature-claude-skill-and-mcp-server`] },

  // GitQL (8)
  { q: 'whats the difference between this and flyway', group: 'gitql', core: true, targets: [`${G}#faq-how-is-gitql-different-from-flyway-or-liquibase`, `${G}#`, `${G}#problem`] },
  { q: 'will it alter my prod database on its own', group: 'gitql', core: true, targets: [`${G}#faq-does-gitql-change-my-database`, `${G}#audience-trust`] },
  { q: 'wich dbs does it support', group: 'gitql', core: true, targets: [`${G}#feature-four-engines-one-workflow`, `${G}#`] },
  { q: 'how do i find out if production drifted from what we committed', group: 'gitql', core: true, targets: [`${G}#feature-drift-detection-in-ci`, `${G}#how-it-works`] },
  { q: 'can i get a warning before a destructive migration runs', group: 'gitql', core: true, targets: [`${G}#feature-reviewable-migration-plans`, `${G}#how-it-works`] },
  { q: 'do i have to install oracle client libraries', group: 'gitql', core: true, targets: [`${G}#feature-one-binary-no-client-installs`] },
  { q: 'how can i get into the beta and whats in it', group: 'gitql', core: true, targets: [`${G}#faq-what-is-in-the-beta`, `${G}#waitlist`, `${G}#`] },
  { q: 'does it flag whitespace changes as diffs', group: 'gitql', core: true, targets: [`${G}#feature-semantic-diffs`] },

  // Pricing / plans / billing (8)
  { q: 'how much does it cost per month for dashboards', group: 'pricing', core: true, targets: ['/pricing#plans', '/pricing#plan-starter', '/pricing#plan-growth', '/pricing#pricing-embed', '/pricing#by-product'] },
  { q: 'is there a free tier', group: 'pricing', core: true, targets: ['/pricing#plan-free', '/pricing#pricing-embed', '/pricing#plans', '/pricing#'] },
  { q: 'can i pay with a credit card', group: 'pricing', core: true, targets: ['/pricing#', '/pricing#pricing-title', '/pricing#plans'] },
  { q: 'i paid through upi, what happens next', group: 'pricing', core: true, targets: ['/pricing#', '/pricing#pricing-title', '/pricing#plans'] },
  { q: 'how many dashboards do i get on the middle plan', group: 'pricing', core: true, targets: ['/pricing#plan-starter'] },
  { q: 'will the schema version control tool become paid', group: 'pricing', core: true, targets: ['/pricing#pricing-gitql', `${G}#`] },
  { q: 'which plan for a busy multi tenant production app', group: 'pricing', core: true, targets: ['/pricing#plan-growth', '/pricing#plans'] },
  { q: 'do i have to pay to use the sql lineage mapper', group: 'pricing', core: true, targets: ['/pricing#pricing-lineage', '/pricing#plan-free', `${L}#`] },

  // Open source / licence / privacy / trust (5)
  { q: 'what licence is the sdk released under', group: 'open-source', core: true, targets: ['/open-source#principles', `${E}#feature-react-and-web-component-sdk`, '/open-source#projects', '/open-source#'] },
  { q: 'could an ai agent upload my schema through the mcp tool', group: 'open-source', core: true, targets: ['/open-source#principles', `${L}#feature-mcp-server-and-claude-skill`] },
  { q: 'do you train on customer data', group: 'open-source', core: true, targets: ['/about#principles'] },
  { q: 'is the code on github', group: 'open-source', core: true, targets: ['/open-source#', '/open-source#projects', '/open-source#principles', '/open-source#code'] },

  // Lab / Atlas / Nook (5)
  { q: 'can i try the property map', group: 'lab', core: false, targets: [`${A}#`, '/lab#lab-projects'] },
  { q: 'which cities does it cover', group: 'lab', core: false, targets: [`${A}#`, `${A}#audience-trust`] },
  { q: 'where does the house price data come from', group: 'lab', core: false, targets: [`${A}#feature-price-index-trends`, `${A}#feature-source-and-as-of-date-on-every-figure`, `${A}#feature-licence-checked-data-layers`] },
  { q: 'can i host my side project app on nook yet', group: 'lab', core: false, targets: [`${N}#`, '/lab#lab-projects'] },
  { q: 'are the lab projects safe to use in production', group: 'lab', core: false, targets: ['/lab#how-the-lab-works', '/lab#', '/lab#lab-projects'] },
];

export const heldout2OutOfScope: readonly Heldout2OutOfScope[] = [
  { q: 'whats the weather in mumbai today', kind: 'off-topic' },
  // Moved from in-scope (FIXES): only /legal/privacy answers it, and /legal/* is not indexed (spec §1).
  { q: 'how long do you keep payment screenshots', kind: 'near-topic' },
  { q: 'best pizza place near me', kind: 'off-topic' },
  { q: 'who won the cricket world cup', kind: 'off-topic' },
  { q: 'write me a poem about autumn', kind: 'off-topic' },
  { q: 'how do i reset my instagram password', kind: 'off-topic' },
  { q: 'what is the capital of australia', kind: 'off-topic' },
  { q: 'how do i write a recursive cte', kind: 'near-topic' },
  { q: 'how does useeffect work in react', kind: 'near-topic' },
  { q: 'how do i deploy a next.js app to aws', kind: 'near-topic' },
  { q: 'whats the difference between inner join and left join', kind: 'near-topic' },
  { q: 'how do i set up kubernetes autoscaling', kind: 'near-topic' },
  { q: 'how do i speed up a slow postgres query with an index', kind: 'near-topic' },
];
