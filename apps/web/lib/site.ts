/** Public origins. The console lives on the `app` subdomain; the studio site on `www` is the canonical home of marketing pages. */
export const WEB_ORIGIN = 'https://app.usenoesis.dev';
export const STUDIO_ORIGIN = 'https://www.usenoesis.dev';

/** Indexable public routes of this app: docs and the public lineage viewer. Authenticated routes are excluded. */
export const PUBLIC_PATHS = [
  '/lineage',
  '/docs/lineage',
  '/docs/embed',
  '/docs/embed/quickstart',
  '/docs/embed/api',
  '/docs/embed/security',
  '/docs/embed/theming',
  '/docs/embed/plans',
  '/docs/atlas',
] as const;
