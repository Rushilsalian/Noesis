import type { QuestionPools } from '../../lib/assistant/schemas';

/**
 * Docs-guide question pools: route glob (exact path, or "*" as the default) to FAQ ids in faq.ts.
 * Each panel open draws 3 to 4 of these at random (seeded per session).
 */
export const questionPools: QuestionPools = {
  '/': [
    'which-product',
    'lineage-what-is',
    'embed-what-is',
    'gitql-what-is',
    'pricing-overview',
    'lab-what-is',
    'open-source-overview',
    'contact',
  ],
  '/products/lineage': [
    'lineage-install',
    'lineage-upload',
    'lineage-databases',
    'lineage-sql-server-scan',
    'lineage-postgres-scan',
    'lineage-impact',
    'lineage-mcp',
    'lineage-hosted-viewer',
    'lineage-pricing',
  ],
  '/products/embed': [
    'embed-what-is',
    'embed-databases',
    'embed-tenant-isolation',
    'embed-read-only',
    'embed-install',
    'embed-pricing',
    'embed-payment',
    'embed-branding',
    'embed-mcp-skill',
  ],
  '/products/gitql': [
    'gitql-what-is',
    'gitql-engines',
    'gitql-beta-access',
    'gitql-changes-db',
    'gitql-vs-flyway',
    'gitql-in-beta',
    'gitql-pricing',
    'gitql-with-lineage',
  ],
  '/pricing': [
    'pricing-overview',
    'lineage-pricing',
    'embed-pricing',
    'embed-payment',
    'gitql-pricing',
    'free-options',
    'pricing-lab-not-for-sale',
  ],
  '/open-source': [
    'open-source-overview',
    'lineage-open-source',
    'embed-sdk-open-source',
    'lineage-mcp',
    'lineage-upload',
    'which-product',
  ],
  '/lab': [
    'lab-what-is',
    'lab-production',
    'lab-graduation',
    'atlas-what-is',
    'atlas-access',
    'pricing-lab-not-for-sale',
  ],
  '/about': [
    'about-noesis',
    'which-product',
    'lab-what-is',
    'open-source-overview',
    'pricing-overview',
    'contact',
  ],
  '*': ['which-product', 'lineage-what-is', 'embed-what-is', 'gitql-what-is', 'pricing-overview', 'contact'],
};
