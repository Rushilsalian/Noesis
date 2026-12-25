/**
 * Retrieval eval set for "Ask Noesis" (docs/specs/site-assistant.md section 8).
 *
 * Written independently of content/assistant/faq.ts `questions` and of retrieve.calibration.test.ts,
 * so the score is not inflated by the thresholds having been tuned on the same phrasings.
 * Targets are `url#anchor`; `url#*` accepts any anchor on that page. Several targets are listed only
 * where more than one place on the site genuinely answers the question.
 */
import type { InstallProduct } from '../schemas';

export type EvalGroup = 'lineage' | 'embed' | 'gitql' | 'pricing' | 'open-source' | 'company' | 'lab' | 'atlas';

export interface RetrievalCase {
  q: string;
  group: EvalGroup;
  /** Acceptable `url#anchor` targets; `url#*` matches any anchor on the page. */
  targets: readonly string[];
  /** True when the question is about a core product or core page: a Lab result must never outrank core. */
  core: boolean;
}

export interface InstallCase {
  q: string;
  product: InstallProduct;
}

const L = '/products/lineage';
const E = '/products/embed';
const G = '/products/gitql';

export const retrievalCases: readonly RetrievalCase[] = [
  // ---- Lineage ----
  { q: 'Does Lineage map which SQL Server procedures call other procedures?', group: 'lineage', core: true, targets: [`${L}#problem`, `${L}#how-it-works`, `${L}#feature-reads-writes-calls-and-foreign-keys`] },
  { q: 'Is anything uploaded off my machine when I run a Lineage scan?', group: 'lineage', core: true, targets: [`${L}#feature-local-scan-no-upload-by-default`, `${L}#audience-trust`] },
  { q: 'With Lineage, which objects break if I rename a column?', group: 'lineage', core: true, targets: [`${L}#feature-column-level-impact-analysis`, `${L}#get-started-impact`] },
  { q: 'Does Lineage handle PostgreSQL as well as SQL Server?', group: 'lineage', core: true, targets: [`${L}#how-it-works`, `${L}#problem`, `${L}#get-started-scan-postgres`] },
  { q: 'Can Claude use the output of a Lineage scan?', group: 'lineage', core: true, targets: [`${L}#feature-mcp-server-and-claude-skill`] },
  { q: 'Can I send a Lineage map to a teammate by link?', group: 'lineage', core: true, targets: [`${L}#get-started-share`] },
  { q: 'Does Lineage extract business rules from stored procedures?', group: 'lineage', core: true, targets: [`${L}#feature-business-rules-extracted-per-procedure`] },
  { q: 'What database permissions does a Lineage scan need?', group: 'lineage', core: true, targets: [`${L}#audience-trust`] },
  { q: 'Can I search and export the schema in Lineage?', group: 'lineage', core: true, targets: [`${L}#feature-search-schema-clustering-and-export`] },
  { q: 'Who is Lineage for?', group: 'lineage', core: true, targets: [`${L}#audience-trust`] },
  { q: 'Once Lineage has scanned my database, how do I view the map?', group: 'lineage', core: true, targets: [`${L}#get-started-view`, `${L}#how-it-works`] },
  { q: 'Is Lineage free or paid?', group: 'lineage', core: true, targets: ['/pricing#pricing-lineage', '/open-source#principles', `${L}#audience-trust`] },

  // ---- Embed ----
  { q: 'I want customer-facing charts inside my SaaS app', group: 'embed', core: true, targets: [`${E}#problem`] },
  { q: 'How do you stop one of my customers from seeing another customer numbers?', group: 'embed', core: true, targets: [`${E}#feature-server-side-tenant-isolation`, `${E}#audience-trust`] },
  { q: 'What databases can my dashboards pull from?', group: 'embed', core: true, targets: [`${E}#how-it-works`] },
  { q: 'Does Embed support React and web components?', group: 'embed', core: true, targets: [`${E}#feature-react-and-web-component-sdk`] },
  { q: 'Can Embed email reports on a schedule?', group: 'embed', core: true, targets: [`${E}#feature-scheduled-email-reports`] },
  { q: 'Are numbers shown with lakh and crore grouping?', group: 'embed', core: true, targets: [`${E}#feature-indian-number-formatting`] },
  { q: 'Could a dashboard query ever change data in my database?', group: 'embed', core: true, targets: [`${E}#audience-trust`, `${E}#feature-caching-row-limits-and-audit-logs`] },
  { q: 'What does the Embed Growth plan cost each month?', group: 'embed', core: true, targets: ['/pricing#plan-growth', '/pricing#pricing-embed', '/pricing#by-product'] },
  { q: 'Can I remove Noesis branding from Embed dashboards?', group: 'embed', core: true, targets: [`${E}#feature-your-branding-on-paid-plans`] },
  { q: 'Does Embed have a visual dashboard builder?', group: 'embed', core: true, targets: [`${E}#feature-visual-dashboard-builder`] },
  { q: 'Are results cached and are rows capped?', group: 'embed', core: true, targets: [`${E}#feature-caching-row-limits-and-audit-logs`] },
  { q: 'Is there an MCP server for Embed?', group: 'embed', core: true, targets: [`${E}#feature-claude-skill-and-mcp-server`] },

  // ---- GitQL ----
  { q: 'Is there something like Git, but for my database schema?', group: 'gitql', core: true, targets: [`${G}#problem`, `${G}#feature-branches-commits-and-merges`] },
  { q: 'Which database engines can GitQL talk to?', group: 'gitql', core: true, targets: [`${G}#feature-four-engines-one-workflow`] },
  { q: 'How can I get a place in the GitQL beta?', group: 'gitql', core: true, targets: [`${G}#waitlist`, `${G}#faq-what-is-in-the-beta`] },
  { q: 'Does GitQL touch my live database on its own?', group: 'gitql', core: true, targets: [`${G}#faq-does-gitql-change-my-database`, `${G}#feature-reviewable-migration-plans`] },
  { q: 'How does GitQL compare with Liquibase?', group: 'gitql', core: true, targets: [`${G}#faq-how-is-gitql-different-from-flyway-or-liquibase`] },
  { q: 'Does GitQL detect schema drift in CI?', group: 'gitql', core: true, targets: [`${G}#feature-drift-detection-in-ci`] },
  { q: 'Does GitQL show schema diffs?', group: 'gitql', core: true, targets: [`${G}#feature-semantic-diffs`] },

  // ---- Pricing / open source / company ----
  { q: 'What will GitQL charge once the beta is over?', group: 'pricing', core: true, targets: ['/pricing#pricing-gitql', `${G}#faq-what-is-in-the-beta`, `${G}#waitlist`] },
  { q: 'What does each Noesis product cost?', group: 'pricing', core: true, targets: ['/pricing#by-product', '/pricing#pricing-lineage', '/pricing#pricing-embed', '/pricing#pricing-gitql', '/pricing#pricing-title'] },
  // #code (added 2026-12-18) lists every open-source package with its licence.
  { q: 'Which Noesis products are open source?', group: 'open-source', core: true, targets: ['/open-source#principles', '/open-source#code'] },
  { q: 'Where does the name Noesis come from?', group: 'company', core: true, targets: ['/about#meaning'] },
  { q: 'Who do I contact about a billing problem?', group: 'company', core: true, targets: ['/contact#*'] },
  { q: 'Which Noesis product should I use first?', group: 'company', core: true, targets: ['/about#meaning', '/#*', `${L}#problem`, `${E}#problem`, `${G}#problem`] },

  // ---- Lab ----
  { q: 'What projects are in the Noesis Lab right now?', group: 'lab', core: false, targets: ['/lab#lab-projects', '/lab#how-the-lab-works'] },
  { q: 'Can I purchase the research projects?', group: 'lab', core: false, targets: ['/pricing#lab', '/lab#how-the-lab-works', '/lab#lab-projects'] },
  { q: 'Tell me about the Nook app hosting prototype', group: 'lab', core: false, targets: ['/products/nook#*'] },
  { q: 'Is Patchwire ready to use on production code?', group: 'lab', core: false, targets: ['/products/patchwire#*', '/lab#how-the-lab-works'] },
  { q: 'What does Tandem do for shared AI coding sessions?', group: 'lab', core: false, targets: ['/products/tandem#*'] },
  { q: 'Does Terra catalogue licensed geospatial datasets?', group: 'lab', core: false, targets: ['/products/terra#*'] },

  // ---- Atlas ----
  { q: 'Do you have property price maps for the Mumbai region?', group: 'atlas', core: false, targets: ['/products/atlas#*'] },
  { q: 'How can I get into the Atlas preview?', group: 'atlas', core: false, targets: ['/products/atlas#*'] },
  { q: 'Can I compare two neighbourhoods side by side in Atlas?', group: 'atlas', core: false, targets: ['/products/atlas#feature-side-by-side-comparison', '/products/atlas#*'] },
];

/** Install-intent questions: the answer must be `kind: 'install'` for the named product. */
export const installCases: readonly InstallCase[] = [
  { q: 'Which command installs Lineage on Windows?', product: 'lineage' },
  { q: 'Show me the pnpm command to add the Embed SDK', product: 'embed' },
  { q: 'Walk me through the GitQL installation', product: 'gitql' },
  { q: 'uvx says command not found when I try noesis-lineage', product: 'lineage' },
];

/** Nothing on the site answers these: the retriever must return `no-match`. */
export const outOfScopeQuestions: readonly string[] = [
  'What time does the sun set in Pune today?',
  'Who won the cricket match last night?',
  'Give me a recipe for paneer butter masala',
  'Translate good morning into Spanish',
  'What is the best laptop for gaming?',
  'Tell me a joke about accountants',
  'How tall is Mount Everest?',
  'Should I buy gold or fixed deposits?',
];
