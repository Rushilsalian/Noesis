import { z } from 'zod';

/** Canonical public origin. Single constant until a custom domain exists. No trailing slash. */
export const SITE_URL = 'https://noesis-site.vercel.app';
export const SITE_NAME = 'Noesis';
export const GITHUB_URL = 'https://github.com/Rushilsalian/Noesis';
export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;

/** Exact marketing paths. */
export const MARKETING_PATHS = [
  '/',
  '/lineage',
  '/embed',
  '/atlas',
  '/gitql',
  '/about',
  '/contact',
  '/legal/terms',
  '/legal/privacy',
  '/legal/acceptable-use',
  '/legal/atlas-data',
] as const;
export type MarketingPath = (typeof MARKETING_PATHS)[number];

/** Product app (apps/web) default origin. Override with NEXT_PUBLIC_WEB_APP_URL (https only). */
export const DEFAULT_WEB_APP_URL = 'https://noesis-web-six.vercel.app';

const emailSchema = z.string().trim().email();
const formUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((u) => u.startsWith('https://'), 'must be https');

/** Pure parser: valid https origin/base (trailing slashes stripped), else the default. Never throws. */
export function parseWebAppUrl(raw: string | undefined): string {
  const parsed = formUrlSchema.safeParse(raw);
  return (parsed.success ? parsed.data : DEFAULT_WEB_APP_URL).replace(/\/+$/, '');
}

export type ContactMethod =
  | { kind: 'form'; href: string; label: string }
  | { kind: 'email'; href: string; label: string }
  | { kind: 'github'; href: string; label: string };

export type SiteConfig = {
  readonly siteUrl: string;
  readonly siteName: string;
  readonly githubUrl: string;
  readonly webAppUrl: string;
  /** Exactly one contact method: form, else email, else GitHub issues. Never a placeholder. */
  readonly contact: ContactMethod;
};

/** Pure parser (env passed in) so it is testable. Invalid or empty values fall back; never throws. */
export function parseSiteConfig(env: Record<string, string | undefined>): SiteConfig {
  const form = formUrlSchema.safeParse(env.NEXT_PUBLIC_CONTACT_FORM_URL);
  const email = emailSchema.safeParse(env.NEXT_PUBLIC_CONTACT_EMAIL);
  let contact: ContactMethod;
  if (form.success) contact = { kind: 'form', href: form.data, label: 'Contact form' };
  else if (email.success) contact = { kind: 'email', href: `mailto:${email.data}`, label: email.data };
  else contact = { kind: 'github', href: GITHUB_ISSUES_URL, label: 'GitHub issues' };
  return { siteUrl: SITE_URL, siteName: SITE_NAME, githubUrl: GITHUB_URL, webAppUrl: parseWebAppUrl(env.NEXT_PUBLIC_WEB_APP_URL), contact };
}

/** Absolute URL for a site path. */
export function absoluteUrl(path: string): string {
  return path === '/' ? SITE_URL : `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Next inlines NEXT_PUBLIC_* only for literal `process.env.NAME` reads, so list them explicitly. */
export const siteConfig: SiteConfig = parseSiteConfig({
  NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
  NEXT_PUBLIC_CONTACT_FORM_URL: process.env.NEXT_PUBLIC_CONTACT_FORM_URL,
  NEXT_PUBLIC_WEB_APP_URL: process.env.NEXT_PUBLIC_WEB_APP_URL,
});

/** Single source for every link into the product app (console, docs, lineage viewer). */
export const WEB_APP_URL = siteConfig.webAppUrl;
export const webAppLinks = {
  console: `${WEB_APP_URL}/app`,
  lineageViewer: `${WEB_APP_URL}/lineage`,
  embedDocs: `${WEB_APP_URL}/docs/embed`,
} as const;
