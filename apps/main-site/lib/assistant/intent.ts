/** Install-intent detection (spec §4 step 4). Pure; no imports beyond types. */
import type { InstallProduct } from './schemas';

const INSTALL_RE = /\b(?:install\w*|set ?up|pip|pipx|uvx?|npm|pnpm|yarn|odbc|python|drivers?|not found|errors?|tokens?)\b/i;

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

export function detectInstallIntent(query: string): { install: boolean; product: InstallProduct | null } {
  const install = INSTALL_RE.test(query);
  if (!install) return { install: false, product: null };
  const named = PRODUCT_PATTERNS.filter((p) => p.explicit.test(query));
  if (named.length === 1 && named[0]) return { install, product: named[0].product };
  if (named.length > 1) return { install, product: null };
  const hinted = PRODUCT_PATTERNS.filter((p) => p.synonyms.test(query));
  if (hinted.length === 1 && hinted[0]) return { install, product: hinted[0].product };
  return { install, product: null };
}
