/** Install-intent detection (spec §4 step 4). Pure; no imports beyond types. */
import type { InstallProduct } from './schemas';

/** An install verb or phrase ("install", "set up", "get it running"). */
const VERB_RE = /\b(?:install\w*|set ?up|setting up|get(?:ting)?\s+(?:\w+\s+){0,2}(?:running|started))\b/i;
/** Package managers and drivers. On their own they are not about a Noesis product. */
const TOOL_RE = /\b(?:pip|pipx|uvx?|npm|pnpm|yarn|odbc)\b/i;
/** "<tool or command> not found" (a missing executable). A bare "page not found" is not about installing. */
const NOT_FOUND_RE = /\b(?:command|executable|binary|uvx?|pipx?|pip|npm|pnpm|yarn|python|noesis-lineage|noesis-embed)(?:\s+\w+)?\s+not found\b/i;
/** Nouns only Noesis tools are called ("the CLI", "the MCP server"); other vendors' CLIs are removed first. */
const NOUN_RE = /\b(?:cli|mcp server|vs ?code extension|sdk)\b/i;
const OTHER_CLI_RE = /\b(?:aws|azure|gcloud|docker|kubectl|github|gh|git|supabase|vercel|npm|angular|expo)\s+(?:cli|sdk)\b/gi;
/** A package-manager add/install subcommand counts as an install verb ("pnpm add", "npm i"). */
const PM_VERB_RE = /\b(?:npm|pnpm|yarn|pip|pipx|uv)\s+(?:add|i|install|global add|tool install)\b/i;
/** "how do I install it": no product, but unmistakably an install question. */
const INSTALL_IT_RE = /\binstall(?:ing)? (?:it|this|that)\b/i;
/** "how do I get started" with nothing after it. */
const BARE_START_RE = /^\W*(?:(?:how|where) (?:do|can|should|would) (?:i|we) |i (?:want|need) to |help me )?(?:get|getting) started(?: with (?:it|this|noesis))?\W*$/i;
/** "python version too old": a Noesis-specific failure even without a product name. */
// `[^?!]*`, not `[^.?!]*`: version numbers ("python 3.10") contain dots.
const PYTHON_OLD_RE = /\bpython(?:\s+version)?\b[^?!]*\b(?:too old|outdated|unsupported)\b|\b(?:too old|outdated)\b[^?!]*\bpython\b/i;
/** Install intent only together with PROBLEM_RE ("python error", "token expired"), so "how does the token isolate tenants" stays a question. */
const WEAK_RE = /\b(?:python|drivers?|errors?|tokens?)\b/i;
const PROBLEM_RE = /\b(?:errors?|fail\w*|missing|not working|doesn'?t work|broken|exit\w* (?:with )?code|expired|401|too old|refus\w*|cannot|can'?t)\b/i;

/**
 * A Noesis product is named (`explicit`), implied by a term only our tools use (`strong`), or implied by a generic
 * term that other tools share too (`weak`: "postgres", "react", "dashboards"). Weak terms only count next to a
 * package-manager word, so "how do I set up Postgres replication" or "install React" is not an install question.
 */
const PRODUCT_PATTERNS: readonly { product: InstallProduct; explicit: RegExp; strong: RegExp; weak: RegExp }[] = [
  {
    product: 'lineage',
    explicit: /\blineage\b/i,
    strong: /\b(?:uvx?|pipx|odbc|noesis-lineage)\b/i,
    weak: /\b(?:sql ?server|mssql|t-?sql|postgres(?:ql)?|pg)\b/i,
  },
  {
    product: 'gitql',
    explicit: /\bgit-?ql\b/i,
    strong: /\bschema (?:version|migration)\w*\b/i,
    weak: /\bversion control\b/i,
  },
  {
    product: 'embed',
    explicit: /\bembed(?:ded)?\b/i,
    // Only Embed-shaped: "the SDK" / "dashboard SDK" (not "the Stripe SDK"), a token mint or an expired token that is not
    // a login/JWT/session token, and a 401 only next to a token.
    strong:
      /\b(?:noesis-embed|web component|(?:the|your|noesis|dashboards?)\s+sdk|tokens? mint\w*|(?<!\b(?:jwt|login|session|access|auth|oauth|refresh|github|api)\s)tokens? expired|expired (?:embed )?tokens?)\b|\btokens?\b[^?.!]*\b401\b|\b401\b[^?.!]*\btokens?\b/i,
    weak: /\b(?:dashboards?|react|tenants?)\b/i,
  },
];

/** "without installing anything", "no install needed": the visitor wants to avoid installing. */
const NEGATED_INSTALL_RE = /\b(?:without|no|never|avoid|skip)\s+(?:\w+\s+)?install\w*|\bdon'?t (?:want|need|have) to install\b/i;
/** "do I have to install X", "is installation required": a requirements question that content answers, not a request for steps. */
const REQUIREMENT_RE =
  /\b(?:do|does|will|would|must|should|can|could)\s+(?:i|we|you|it|they|one)\s+(?:really\s+)?(?:have to|need to|need|has to|must|want to|ever need to)\s+install\w*|\b(?:is|are)\s+(?:an?\s+|the\s+)?(?:install\w*|setup)\s+(?:required|needed|necessary|mandatory)\b|\brequires?\s+(?:an?\s+|any\s+)?install\w*/i;
/** Licence and source questions mention npm/pip as places, not as a request for steps. */
const ABOUT_RE = /\b(?:licen[cs]\w*|open[- ]source|free software|source code)\b/i;

/** "what do I need to install Lineage on Windows": asks for the steps, so it is not a requirements question. */
const WHAT_TO_INSTALL_RE = /\b(?:what|which)\b[^?.!]*\b(?:do|does|will|would|should)\s+(?:i|we|you)\s+(?:really\s+)?need to install\b/i;

export function detectInstallIntent(query: string): { install: boolean; product: InstallProduct | null } {
  const verb = VERB_RE.test(query) || PM_VERB_RE.test(query);
  const tool = TOOL_RE.test(query);
  const notFound = NOT_FOUND_RE.test(query);
  const noun = NOUN_RE.test(query.replace(OTHER_CLI_RE, ''));

  const named = PRODUCT_PATTERNS.filter((p) => p.explicit.test(query));
  const strongHint = PRODUCT_PATTERNS.filter((p) => p.strong.test(query));
  const weakHint = PRODUCT_PATTERNS.filter((p) => p.weak.test(query));
  const productSignal = named.length > 0 || strongHint.length > 0 || noun;

  const requirement = REQUIREMENT_RE.test(query) && !WHAT_TO_INSTALL_RE.test(query);
  const blocked = NEGATED_INSTALL_RE.test(query) || requirement || (ABOUT_RE.test(query) && !verb);
  // 1. A verb, package manager or "tool not found" aimed at a Noesis product, or at a Noesis-only noun (CLI, SDK, ...).
  // 2. A verb and a package manager next to a generic hint ("npm install for dashboards").
  // 3. A package manager that is failing ("pip install fails with python 3.10").
  // 4. A weak problem word ("python error", "token expired") next to any product signal.
  // 5. Product-less but unmistakable: "command not found", "install it", a bare "how do I get started", "python too old".
  const strong =
    !blocked &&
    (((verb || tool || notFound) && productSignal) ||
      (verb && tool && weakHint.length > 0) ||
      (tool && PROBLEM_RE.test(query)) ||
      notFound ||
      INSTALL_IT_RE.test(query) ||
      BARE_START_RE.test(query) ||
      PYTHON_OLD_RE.test(query));
  const install = strong || (WEAK_RE.test(query) && PROBLEM_RE.test(query) && (productSignal || weakHint.length > 0) && !blocked);
  if (!install) return { install: false, product: null };
  if (named.length === 1 && named[0]) return { install, product: named[0].product };
  if (named.length > 1) return { install, product: null };
  const hinted = strongHint.length > 0 ? strongHint : weakHint;
  if (hinted.length === 1 && hinted[0]) return { install, product: hinted[0].product };
  return { install, product: null };
}
