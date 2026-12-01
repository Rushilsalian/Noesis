import { z } from 'zod';

export const Uuid = z.uuid();
export type Uuid = z.infer<typeof Uuid>;

/** Must match enum noesis_member_role (same order). */
export const MemberRole = z.enum(['owner', 'admin', 'editor', 'viewer']);
export type MemberRole = z.infer<typeof MemberRole>;

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;

/** Trims first, then validates (DB: 1..80 chars, no edge whitespace, no control chars). */
export const WorkspaceName = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine((s) => !CONTROL_CHARS.test(s), { message: 'Must not contain control characters' });
export type WorkspaceName = z.infer<typeof WorkspaceName>;

export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'app',
  'api',
  'auth',
  'admin',
  'new',
  'settings',
  'www',
  'noesis',
  'lineage',
  'atlas',
  'embed',
  'sign-in',
  'sign-out',
  'static',
  '_next',
]);

/** Mirrors DB check: ^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$ and no '--'. */
export const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/;

/** Format only (output contract): regex + no consecutive hyphens. */
export const SlugFormat = z
  .string()
  .regex(SLUG_REGEX, { message: 'Use 3-48 lowercase letters, digits or hyphens' })
  .refine((s) => !s.includes('--'), { message: 'Must not contain consecutive hyphens' });
export type SlugFormat = z.infer<typeof SlugFormat>;

/** Input slug: format plus reserved-name check. */
export const Slug = SlugFormat
  .refine((s) => !RESERVED_SLUGS.has(s), { message: 'This slug is reserved' });
export type Slug = z.infer<typeof Slug>;

/** Returns '' when the result would be shorter than 3 chars (UI then asks for a slug). */
export function slugify(name: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const cut = base.slice(0, 48).replace(/-+$/g, '');
  return cut.length < 3 ? '' : cut;
}
