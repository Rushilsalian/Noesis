import { z } from 'zod';

/** Canonical public origin. Single constant until a custom domain exists. No trailing slash. */
export const SITE_URL = 'https://noesis.vercel.app';
export const SITE_NAME = 'Noesis';
export const GITHUB_URL = 'https://github.com/Rushilsalian/Noesis';
export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;

/** Exact marketing paths. */
export const MARKETING_PATHS = ['/', '/lineage', '/embed', '/atlas', '/about', '/contact'] as const;
export type MarketingPath = (typeof MARKETING_PATHS)[number];

/** Other public pages that belong in the sitemap. */
export const OTHER_PUBLIC_PATHS = [
  '/lineage/view',
  '/docs/embed',
  '/docs/embed/quickstart',
  '/docs/embed/api',
  '/docs/embed/security',
  '/docs/embed/theming',
] as const;

const emailSchema = z.string().trim().email();
const formUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((u) => u.startsWith('https://'), 'must be https');

export type ContactMethod =
  | { kind: 'form'; href: string; label: string }
  | { kind: 'email'; href: string; label: string }
  | { kind: 'github'; href: string; label: string };

export type SiteConfig = {
  readonly siteUrl: string;
  readonly siteName: string;
  readonly githubUrl: string;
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
  return { siteUrl: SITE_URL, siteName: SITE_NAME, githubUrl: GITHUB_URL, contact };
}

/** Absolute URL for a site path. */
export function absoluteUrl(path: string): string {
  return path === '/' ? SITE_URL : `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Next inlines NEXT_PUBLIC_* only for literal `process.env.NAME` reads, so list them explicitly. */
export const siteConfig: SiteConfig = parseSiteConfig({
  NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
  NEXT_PUBLIC_CONTACT_FORM_URL: process.env.NEXT_PUBLIC_CONTACT_FORM_URL,
});
