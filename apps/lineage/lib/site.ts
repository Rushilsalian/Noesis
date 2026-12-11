/** Public origins. Lineage lives on the `lineage` subdomain; the studio site on `www` is the canonical home of marketing pages. */
export const LINEAGE_ORIGIN = 'https://lineage.usenoesis.dev';
export const STUDIO_ORIGIN = 'https://www.usenoesis.dev';

/** Indexable public routes of this app. Shared reports, CLI pages and workspace pages are excluded. */
export const PUBLIC_PATHS = ['/', '/docs', '/pricing'] as const;
