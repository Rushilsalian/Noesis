/** Install-intent detection (spec §4 step 4). Pure; no imports beyond types. */
import type { InstallProduct } from './schemas';

/** Always install intent. */
const INSTALL_RE =
  /\b(?:install\w*|set ?up|setting up|pip|pipx|uvx?|npm|pnpm|yarn|odbc|not found|get(?:ting)?\s+(?:\w+\s+){0,2}(?:running|started))\b/i;
/** Install intent only together with PROBLEM_RE ("python error", "token expired"), so "how does the token isolate tenants" stays a question. */
const WEAK_RE = /\b(?:python|drivers?|errors?|tokens?)\b/i;
const PROBLEM_RE = /\b(?:errors?|fail\w*|missing|not working|doesn'?t work|broken|exit\w* (?:with )?code|expired|401|too old)\b/i;

const PRODUCT_PATTERNS: readonly { product: InstallProduct; explicit: RegExp; synonyms: RegExp }[] = [
  {
    product: 'lineage',
    explicit: /\blineage\b/i,
    synonyms: /\b(?:sql ?server|mssql|t-?sql|postgres(?:ql)?|pg|odbc|uvx?|pipx|noesis-lineage)\b/i,
  },
  {
    product: 'gitql',
    explicit: /\bgit-?ql\b/i,
    synonyms: /\b(?:schema (?:version|migration)\w*|version control)\b/i,
  },
  {
    product: 'embed',
    explicit: /\bembed(?:ded)?\b/i,
    synonyms: /\b(?:dashboards?|noesis-embed|react|web component|tenant)\b/i,
  },
];

/** "without installing anything", "no install needed": the visitor wants to avoid installing. */
const NEGATED_INSTALL_RE = /\b(?:without|no|never|avoid|skip)\s+(?:\w+\s+)?install\w*|\bdon'?t (?:want|need|have) to install\b/i;
/** Licence and source questions mention npm/pip as places, not as a request for steps. */
const ABOUT_RE = /\b(?:licen[cs]\w*|open[- ]source|free software|source code)\b/i;
/** An explicit request to install or run something; it keeps install intent even in a licence question. */
const VERB_RE = /\b(?:install\w*|set ?up|setting up|get(?:ting)?\s+(?:\w+\s+){0,2}(?:running|started))\b/i;

export function detectInstallIntent(query: string): { install: boolean; product: InstallProduct | null } {
  const strong =
    INSTALL_RE.test(query) && !NEGATED_INSTALL_RE.test(query) && !(ABOUT_RE.test(query) && !VERB_RE.test(query));
  const install = strong || (WEAK_RE.test(query) && PROBLEM_RE.test(query));
  if (!install) return { install: false, product: null };
  const named = PRODUCT_PATTERNS.filter((p) => p.explicit.test(query));
  if (named.length === 1 && named[0]) return { install, product: named[0].product };
  if (named.length > 1) return { install, product: null };
  const hinted = PRODUCT_PATTERNS.filter((p) => p.synonyms.test(query));
  if (hinted.length === 1 && hinted[0]) return { install, product: hinted[0].product };
  return { install, product: null };
}
