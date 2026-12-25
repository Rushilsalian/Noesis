/**
 * Held-out set 3: BLIND. Written 2026-12-18 by an agent that read only the public site pages, never the assistant's
 * FAQ, index, engine or earlier eval sets. Do not tune matching or FAQ phrasings against these questions; if they
 * are ever used for tuning, relabel this header "NO LONGER BLIND".
 *
 * Exception, one item: "github repo link" failed the first blind run, and on 2026-12-18 the founder asked for a
 * "where's the code" section on /open-source (#code) plus GitHub phrasings on the open-source FAQ. That item is no
 * longer blind; the other 59 are.
 */
export type Heldout3Group = 'lineage' | 'embed' | 'gitql' | 'pricing' | 'open-source' | 'company' | 'legal' | 'lab';

export interface Heldout3Case {
  q: string;
  /** 'url#anchor' targets; any one in the top 3 is a hit. 'url#*' accepts any section of that page. */
  targets: readonly string[];
  group: Heldout3Group;
  /** True when the question is about a core product or company page (Lab must not outrank core). */
  core: boolean;
}

export interface Heldout3OutOfScope {
  q: string;
  kind: 'off-topic' | 'near-topic';
}

export const heldout3Cases: readonly Heldout3Case[] = [
  // lineage (12)
  { q: 'how do i install the lineage tool', targets: ['/products/lineage#get-started-install'], group: 'lineage', core: true },
  { q: 'does lineage work with postgres or only sql server?', targets: ['/products/lineage#get-started-scan-postgres', '/products/lineage#get-started-scan-sql-server', '/products/lineage#'], group: 'lineage', core: true },
  { q: 'we have 400 stored procs nobody understands, can this help', targets: ['/products/lineage#problem', '/products/lineage#feature-business-rules-extracted-per-procedure'], group: 'lineage', core: true },
  { q: 'if i change a column what breaks downstream', targets: ['/products/lineage#feature-column-level-impact-analysis', '/products/lineage#get-started-impact'], group: 'lineage', core: true },
  { q: 'is my schema sent to your servers when i scan', targets: ['/products/lineage#feature-local-scan-no-upload-by-default', '/products/lineage#audience-trust'], group: 'lineage', core: true },
  { q: 'can claude code see my db structure before writing a migration', targets: ['/products/lineage#feature-mcp-server-and-claude-skill'], group: 'lineage', core: true },
  { q: 'how do i send a teammate a link to the map', targets: ['/products/lineage#get-started-share'], group: 'lineage', core: true },
  { q: 'is there a vs code extension for lineage', targets: ['/products/lineage#', '/pricing#pricing-lineage'], group: 'lineage', core: true },
  { q: 'can i export the diagram as html', targets: ['/products/lineage#feature-search-schema-clustering-and-export'], group: 'lineage', core: true },
  { q: 'what does a procedure read and write, can it show me', targets: ['/products/lineage#feature-reads-writes-calls-and-foreign-keys', '/products/lineage#get-started-view'], group: 'lineage', core: true },
  { q: 'scan sql server command', targets: ['/products/lineage#get-started-scan-sql-server'], group: 'lineage', core: true },
  { q: 'whats lineage by noesis in simple words', targets: ['/products/lineage#', '/products/lineage#how-it-works'], group: 'lineage', core: true },

  // embed (10)
  { q: 'we are a saas, can we put dashboards inside our product for each customer', targets: ['/products/embed#', '/products/embed#how-it-works', '/products/embed#problem'], group: 'embed', core: true },
  { q: 'how do you stop customer A seeing customer B data', targets: ['/products/embed#feature-server-side-tenant-isolation', '/products/embed#audience-trust'], group: 'embed', core: true },
  { q: 'is there a react component', targets: ['/products/embed#feature-react-and-web-component-sdk'], group: 'embed', core: true },
  { q: 'can my users build their own charts without code', targets: ['/products/embed#feature-visual-dashboard-builder'], group: 'embed', core: true },
  { q: 'emailed weekly reports to clients?', targets: ['/products/embed#feature-scheduled-email-reports'], group: 'embed', core: true },
  { q: 'will it hammer my production db with queries', targets: ['/products/embed#feature-caching-row-limits-and-audit-logs'], group: 'embed', core: true },
  { q: 'can i remove the noesis logo from dashboards', targets: ['/products/embed#feature-your-branding-on-paid-plans', '/pricing#pricing-embed'], group: 'embed', core: true },
  { q: 'does it show lakhs and crores', targets: ['/products/embed#feature-indian-number-formatting'], group: 'embed', core: true },
  { q: 'embed mcp server for ai assistants', targets: ['/products/embed#feature-claude-skill-and-mcp-server'], group: 'embed', core: true },
  { q: 'how does embed work step by step', targets: ['/products/embed#how-it-works'], group: 'embed', core: true },

  // gitql (7)
  { q: 'what is gitql', targets: ['/products/gitql#', '/products/gitql#problem', '/products/gitql#how-it-works'], group: 'gitql', core: true },
  { q: 'which databases does gitql handle, oracle too?', targets: ['/products/gitql#feature-four-engines-one-workflow'], group: 'gitql', core: true },
  { q: 'gitql vs flyway', targets: ['/products/gitql#faq-how-is-gitql-different-from-flyway-or-liquibase'], group: 'gitql', core: true },
  { q: 'can i try gitql now or is it waitlist', targets: ['/products/gitql#waitlist', '/products/gitql#faq-what-is-in-the-beta', '/products/gitql#quickstart'], group: 'gitql', core: true },
  { q: 'can it catch schema drift in our pipeline', targets: ['/products/gitql#feature-drift-detection-in-ci'], group: 'gitql', core: true },
  { q: 'does it need an agent installed on the server', targets: ['/products/gitql#feature-one-binary-no-client-installs'], group: 'gitql', core: true },
  { q: 'branch and merge for database tables like git?', targets: ['/products/gitql#feature-branches-commits-and-merges', '/products/gitql#how-it-works'], group: 'gitql', core: true },

  // pricing (9)
  { q: 'how much does it cost', targets: ['/pricing#', '/pricing#by-product', '/pricing#pricing-title'], group: 'pricing', core: true },
  { q: 'is there a free plan for the lineage app', targets: ['/pricing#pricing-lineage'], group: 'pricing', core: true },
  { q: 'pro plan price lineage', targets: ['/pricing#pricing-lineage'], group: 'pricing', core: true },
  { q: 'team plan 3999 what do i get', targets: ['/pricing#pricing-lineage'], group: 'pricing', core: true },
  { q: 'can i pay by upi', targets: ['/pricing#pricing-title', '/pricing#pricing-lineage', '/pricing#pricing-embed'], group: 'pricing', core: true },
  { q: 'do you take credit cards or stripe', targets: ['/pricing#pricing-title', '/pricing#'], group: 'pricing', core: true },
  { q: 'embed starter vs growth', targets: ['/pricing#plan-starter', '/pricing#plan-growth', '/pricing#pricing-embed'], group: 'pricing', core: true },
  { q: 'free dev workspace for embed?', targets: ['/pricing#plan-free', '/pricing#pricing-embed'], group: 'pricing', core: true },
  { q: 'how much will gitql cost after beta', targets: ['/pricing#pricing-gitql', '/pricing#by-product'], group: 'pricing', core: true },

  // open-source (5)
  { q: 'is noesis open source', targets: ['/open-source#*'], group: 'open-source', core: true },
  { q: 'what licence is the cli under', targets: ['/open-source#*', '/products/lineage#audience-trust'], group: 'open-source', core: true },
  { q: 'github repo link', targets: ['/open-source#*', '/products/lineage#'], group: 'open-source', core: true },
  { q: 'why do you open source your tools', targets: ['/open-source#principles'], group: 'open-source', core: true },
  { q: 'can i audit the code myself before running it on prod', targets: ['/open-source#principles', '/products/lineage#audience-trust'], group: 'open-source', core: true },

  // company (5)
  { q: 'what does the name noesis mean', targets: ['/about#meaning'], group: 'company', core: true },
  { q: 'who is behind this company', targets: ['/about#*'], group: 'company', core: true },
  { q: 'how do i contact you', targets: ['/contact#'], group: 'company', core: true },
  { q: 'need to talk to someone about a demo', targets: ['/contact#'], group: 'company', core: true },
  { q: 'what products do you make', targets: ['/about#*', '/pricing#by-product'], group: 'company', core: true },

  // legal (5): the legal pages have no indexed targets, so these are answered by product trust sections
  { q: 'do you see my database credentials', targets: ['/products/lineage#feature-local-scan-no-upload-by-default', '/products/lineage#audience-trust'], group: 'legal', core: true },
  { q: 'is lineage read only on my database', targets: ['/products/lineage#audience-trust', '/products/lineage#feature-local-scan-no-upload-by-default'], group: 'legal', core: true },
  { q: 'does gitql modify my live database', targets: ['/products/gitql#faq-does-gitql-change-my-database', '/products/gitql#audience-trust'], group: 'legal', core: true },
  { q: 'what proof do i send after paying', targets: ['/pricing#pricing-title'], group: 'legal', core: true },
  { q: 'are embed queries logged for audit', targets: ['/products/embed#feature-caching-row-limits-and-audit-logs', '/products/embed#audience-trust'], group: 'legal', core: true },

  // lab (7)
  { q: 'what is the noesis lab', targets: ['/lab#lab-projects', '/lab#how-the-lab-works', '/lab#'], group: 'lab', core: false },
  { q: 'real estate price maps india', targets: ['/products/atlas#*'], group: 'lab', core: false },
  { q: 'can i buy atlas', targets: ['/pricing#lab', '/products/atlas#waitlist', '/products/atlas#'], group: 'lab', core: false },
  { q: 'what is nook', targets: ['/products/nook#problem', '/products/nook#how-it-works', '/products/nook#'], group: 'lab', core: false },
  { q: 'tool that opens PRs when an api changes', targets: ['/products/patchwire#*'], group: 'lab', core: false },
  { q: 'share an ai coding session live with a colleague', targets: ['/products/tandem#*'], group: 'lab', core: false },
  { q: 'geospatial dataset catalog with licences', targets: ['/products/terra#*'], group: 'lab', core: false },
];

export const heldout3OutOfScope: readonly Heldout3OutOfScope[] = [
  { q: 'whats the weather in mumbai today', kind: 'off-topic' },
  { q: 'how do i center a div in css', kind: 'off-topic' },
  { q: 'write me a poem about cats', kind: 'off-topic' },
  { q: 'react useEffect running twice why', kind: 'off-topic' },
  { q: 'who won the cricket match yesterday', kind: 'off-topic' },
  { q: 'best pizza place near me', kind: 'off-topic' },
  { q: 'does lineage support oracle databases', kind: 'near-topic' },
  { q: 'do you have a mobile app for ios', kind: 'near-topic' },
  { q: 'are you hiring right now, any open roles', kind: 'near-topic' },
  { q: 'do you offer on-premise deployment with an SLA', kind: 'near-topic' },
  { q: 'is there a student discount', kind: 'near-topic' },
  { q: 'can lineage scan mongodb', kind: 'near-topic' },
];
