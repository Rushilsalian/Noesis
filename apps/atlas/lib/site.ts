/** Public origins. Atlas lives on the `atlas` subdomain; the studio site on `www` is the canonical home of marketing pages. */
export const ATLAS_ORIGIN = 'https://atlas.usenoesis.dev';
export const STUDIO_ORIGIN = 'https://www.usenoesis.dev';

/** Indexable public routes. /map requires a signed-in user, so it is excluded. */
export const PUBLIC_PATHS = ['/'] as const;
