import { describe, expect, it } from 'vitest';
import { absoluteUrl, DEFAULT_WEB_APP_URL, parseSiteConfig, parseWebAppUrl, SITE_URL, GITHUB_ISSUES_URL } from './site-config';

describe('parseSiteConfig', () => {
  it('falls back to GitHub issues', () => {
    const c = parseSiteConfig({});
    expect(c.contact).toEqual({ kind: 'github', href: GITHUB_ISSUES_URL, label: 'GitHub issues' });
    expect(c.siteUrl).toBe('https://noesis-site.vercel.app');
  });
  it('uses mailto when only email set', () => {
    expect(parseSiteConfig({ NEXT_PUBLIC_CONTACT_EMAIL: 'a@b.co' }).contact.href).toBe('mailto:a@b.co');
  });
  it('prefers the form over email', () => {
    const c = parseSiteConfig({ NEXT_PUBLIC_CONTACT_EMAIL: 'a@b.co', NEXT_PUBLIC_CONTACT_FORM_URL: 'https://f.example/x' });
    expect(c.contact.kind).toBe('form');
  });
  it('rejects non-https forms and keeps a valid email', () => {
    const c = parseSiteConfig({ NEXT_PUBLIC_CONTACT_EMAIL: 'a@b.co', NEXT_PUBLIC_CONTACT_FORM_URL: 'http://f.example' });
    expect(c.contact.kind).toBe('email');
  });
  it('ignores empty and invalid values', () => {
    expect(parseSiteConfig({ NEXT_PUBLIC_CONTACT_EMAIL: '', NEXT_PUBLIC_CONTACT_FORM_URL: 'javascript:alert(1)' }).contact.kind).toBe('github');
    expect(parseSiteConfig({ NEXT_PUBLIC_CONTACT_EMAIL: 'not an email' }).contact.kind).toBe('github');
  });
});

describe('absoluteUrl', () => {
  it('joins paths without double slashes', () => {
    expect(absoluteUrl('/')).toBe(SITE_URL);
    expect(absoluteUrl('/about')).toBe(`${SITE_URL}/about`);
  });
});

describe('parseWebAppUrl', () => {
  it('defaults when unset or empty', () => {
    expect(parseWebAppUrl(undefined)).toBe(DEFAULT_WEB_APP_URL);
    expect(parseWebAppUrl('')).toBe(DEFAULT_WEB_APP_URL);
    expect(parseSiteConfig({}).webAppUrl).toBe('https://noesis-web-six.vercel.app');
  });
  it('accepts https and strips trailing slashes', () => {
    expect(parseWebAppUrl('https://app.example.com/')).toBe('https://app.example.com');
  });
  it('rejects http, other schemes and uppercase schemes', () => {
    for (const bad of ['http://app.example.com', 'javascript:alert(1)', 'HTTPS://app.example.com', 'not a url']) {
      expect(parseWebAppUrl(bad)).toBe(DEFAULT_WEB_APP_URL);
    }
  });
});
