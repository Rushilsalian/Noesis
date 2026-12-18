/** Install-intent detection (spec §4 step 4). Pure; no imports beyond types. */
import type { InstallProduct } from './schemas';

/** An install verb or phrase ("install", "set up", "get it running"). */
const VERB_RE = /\b(?:install\w*|set ?up|setting up|get(?:ting)?\s+(?:\w+\s+){0,2}(?:running|started))\b/i;
/** Package managers and drivers. On their own they are not about a Noesis product. */
const TOOL_RE = /\b(?:pip|pipx|uvx?|npm|pnpm|yarn|odbc)\b/i;
const NOT_FOUND_RE = /\bnot found\b/i;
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
    strong: /\b(?:noesis-embed|web component)\b/i,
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

export function detectInstallIntent(query: string): { install: boolean; product: InstallProduct | null } {
  const verb = VERB_RE.test(query);
  const tool = TOOL_RE.test(query);
  const notFound = NOT_FOUND_RE.test(query);

  const named = PRODUCT_PATTERNS.filter((p) => p.explicit.test(query));
  const strongHint = PRODUCT_PATTERNS.filter((p) => p.strong.test(query));
  const weakHint = PRODUCT_PATTERNS.filter((p) => p.weak.test(query));
  const productSignal = named.length > 0 || strongHint.length > 0;

  const blocked = NEGATED_INSTALL_RE.test(query) || REQUIREMENT_RE.test(query) || (ABOUT_RE.test(query) && !verb);
  // 1. A verb, package manager or "not found" aimed at a Noesis product.
  // 2. A verb and a package manager next to a generic hint ("npm install for dashboards").
  // 3. A package manager that is failing ("pip install fails with python 3.10").
  // 4. A weak problem word ("python error", "token expired") next to any product signal.
  const strong =
    !blocked &&
    (((verb || tool || notFound) && productSignal) ||
      (verb && tool && weakHint.length > 0) ||
      (tool && PROBLEM_RE.test(query)) ||
      (notFound && tool));
  const install = strong || (WEAK_RE.test(query) && PROBLEM_RE.test(query) && (productSignal || weakHint.length > 0) && !blocked);
  if (!install) return { install: false, product: null };
  if (named.length === 1 && named[0]) return { install, product: named[0].product };
  if (named.length > 1) return { install, product: null };
  const hinted = strongHint.length > 0 ? strongHint : weakHint;
  if (hinted.length === 1 && hinted[0]) return { install, product: hinted[0].product };
  return { install, product: null };
}
