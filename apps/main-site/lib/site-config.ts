import { z } from 'zod';

/** Canonical public origin. Override with NEXT_PUBLIC_SITE_URL when a custom domain is configured. */
export const DEFAULT_SITE_URL = 'https://www.usenoesis.dev';
export const SITE_NAME = 'Noesis';
export const GITHUB_URL = 'https://github.com/usenoesis/Noesis';
export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;

/** Product app (apps/web) default origin. Override with NEXT_PUBLIC_WEB_APP_URL (https only). */
export const DEFAULT_WEB_APP_URL = 'https://app.usenoesis.dev';

/** Atlas app (apps/atlas) default origin. Override with NEXT_PUBLIC_ATLAS_APP_URL (https only). */
export const DEFAULT_ATLAS_APP_URL = 'https://atlas.usenoesis.dev';

/** Lineage app (apps/lineage) default origin. Override with NEXT_PUBLIC_LINEAGE_APP_URL (https only). */
export const DEFAULT_LINEAGE_APP_URL = 'https://lineage.usenoesis.dev';

/** PlayNoesis (apps/playnoesis), the visual learning platform for Lineage and Embed. */
export const PLAY_URL = 'https://play.usenoesis.dev';
export const playLinks = {
  home: PLAY_URL,
  lineage: `${PLAY_URL}/lineage`,
  embed: `${PLAY_URL}/embed`,
} as const;

const emailSchema = z.string().trim().email();
const formUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((u) => u.startsWith('https://'), 'must be https');

/** Pure parser: valid https origin/base (trailing slashes stripped), else fallback. Never throws. */
export function parseHttpsUrl(raw: string | undefined, fallback: string): string {
  const parsed = formUrlSchema.safeParse(raw);
  return (parsed.success ? parsed.data : fallback).replace(/\/+$/, '');
}

export function parseWebAppUrl(raw: string | undefined): string {
  return parseHttpsUrl(raw, DEFAULT_WEB_APP_URL);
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
  readonly atlasAppUrl: string;
  readonly lineageAppUrl: string;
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
  return {
    siteUrl: parseHttpsUrl(env.NEXT_PUBLIC_SITE_URL, DEFAULT_SITE_URL),
    siteName: SITE_NAME,
    githubUrl: GITHUB_URL,
    webAppUrl: parseHttpsUrl(env.NEXT_PUBLIC_WEB_APP_URL, DEFAULT_WEB_APP_URL),
    atlasAppUrl: parseHttpsUrl(env.NEXT_PUBLIC_ATLAS_APP_URL, DEFAULT_ATLAS_APP_URL),
    lineageAppUrl: parseHttpsUrl(env.NEXT_PUBLIC_LINEAGE_APP_URL, DEFAULT_LINEAGE_APP_URL),
    contact,
  };
}

/** Next inlines NEXT_PUBLIC_* only for literal `process.env.NAME` reads, so list them explicitly. */
export const siteConfig: SiteConfig = parseSiteConfig({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
  NEXT_PUBLIC_CONTACT_FORM_URL: process.env.NEXT_PUBLIC_CONTACT_FORM_URL,
  NEXT_PUBLIC_WEB_APP_URL: process.env.NEXT_PUBLIC_WEB_APP_URL,
  NEXT_PUBLIC_ATLAS_APP_URL: process.env.NEXT_PUBLIC_ATLAS_APP_URL,
  NEXT_PUBLIC_LINEAGE_APP_URL: process.env.NEXT_PUBLIC_LINEAGE_APP_URL,
});

export const SITE_URL = siteConfig.siteUrl;

/** Absolute URL for a site path. */
export function absoluteUrl(path: string): string {
  return path === '/' ? SITE_URL : `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Rewrites default web/atlas origins in content links when env overrides are active. */
export function resolveProductHref(href: string): string {
  if (href.startsWith(DEFAULT_WEB_APP_URL)) {
    return `${siteConfig.webAppUrl}${href.slice(DEFAULT_WEB_APP_URL.length)}`;
  }
  if (href.startsWith(DEFAULT_ATLAS_APP_URL)) {
    return `${siteConfig.atlasAppUrl}${href.slice(DEFAULT_ATLAS_APP_URL.length)}`;
  }
  if (href.startsWith(DEFAULT_LINEAGE_APP_URL)) {
    return `${siteConfig.lineageAppUrl}${href.slice(DEFAULT_LINEAGE_APP_URL.length)}`;
  }
  return href;
}

/** Single source for shared links into the product apps (console, docs, lineage viewer, atlas). */
export const WEB_APP_URL = siteConfig.webAppUrl;
export const ATLAS_APP_URL = siteConfig.atlasAppUrl;
export const LINEAGE_APP_URL = siteConfig.lineageAppUrl;
export const webAppLinks = {
  console: `${WEB_APP_URL}/app`,
  signIn: `${WEB_APP_URL}/sign-in`,
  lineageViewer: LINEAGE_APP_URL,
  embedDocs: `${WEB_APP_URL}/docs/embed`,
  atlasDocs: `${WEB_APP_URL}/docs/atlas`,
  atlasApp: ATLAS_APP_URL,
} as const;
