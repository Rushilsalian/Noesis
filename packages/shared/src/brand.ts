import { z } from 'zod';

/** Kebab-case identifier for families, products, and changelog entries. */
export const BrandSlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case');

export type BrandSlug = z.infer<typeof BrandSlugSchema>;

export const ProductStatusSchema = z.enum(['live', 'beta', 'early-access', 'exploring', 'research']);
export type ProductStatus = z.infer<typeof ProductStatusSchema>;

export const PRODUCT_STATUS_META: Readonly<
  Record<ProductStatus, { readonly label: string; readonly description: string }>
> = {
  live: { label: 'Live', description: 'Generally available' },
  beta: { label: 'Beta', description: 'Usable, may change' },
  'early-access': { label: 'Early access', description: 'Being built with design partners' },
  exploring: { label: 'Exploring', description: 'Idea stage, gauging interest' },
  research: { label: 'In R&D', description: 'Noesis Lab: research and development, not for production use' },
};

/**
 * R&D stage for a Noesis Lab product, taken from the product's own repository status.
 * Required when `status` is `research`, and only allowed then.
 */
export const ProductLabSchema = z.strictObject({
  stage: z.string().min(1),
  summary: z.string().min(1),
});
export type ProductLab = z.infer<typeof ProductLabSchema>;

export const FamilyFrontmatterSchema = z.strictObject({
  slug: BrandSlugSchema,
  name: z.string().min(1),
  promise: z.string().min(1),
  order: z.number().int().min(0),
});
export type FamilyFrontmatter = z.infer<typeof FamilyFrontmatterSchema>;

export const ProductStepSchema = z.strictObject({
  title: z.string().min(1),
  body: z.string().min(1),
});
export type ProductStep = z.infer<typeof ProductStepSchema>;

export const ProductFeatureSchema = z.strictObject({
  icon: z.string().min(1).optional(),
  title: z.string().min(1),
  body: z.string().min(1),
});
export type ProductFeature = z.infer<typeof ProductFeatureSchema>;

export const ProductFaqSchema = z.strictObject({
  q: z.string().min(1),
  a: z.string().min(1),
});
export type ProductFaq = z.infer<typeof ProductFaqSchema>;

const ProductLinkCtaSchema = z.strictObject({
  label: z.string().min(1),
  href: z.string().min(1),
  external: z.boolean().optional(),
});

const ProductWaitlistCtaSchema = z.strictObject({
  label: z.string().min(1),
  waitlist: z.literal(true),
});

export const ProductCtaSchema = z.union([ProductLinkCtaSchema, ProductWaitlistCtaSchema]);
export type ProductCta = z.infer<typeof ProductCtaSchema>;

export const ProductFrontmatterSchema = z.strictObject({
  slug: BrandSlugSchema,
  name: z.string().min(1),
  family: BrandSlugSchema,
  status: ProductStatusSchema,
  oneLiner: z.string().min(1),
  headline: z.string().min(1),
  problem: z.string().min(1),
  steps: z.tuple([ProductStepSchema, ProductStepSchema, ProductStepSchema]),
  features: z.array(ProductFeatureSchema).min(1),
  audience: z.string().min(1),
  trustPoints: z.array(z.string().min(1)).default([]),
  cta: ProductCtaSchema,
  secondaryCta: ProductCtaSchema.optional(),
  appUrl: z.string().url().optional(),
  githubUrl: z.string().url().optional(),
  openSource: z.boolean().optional(),
  related: z.array(BrandSlugSchema).default([]),
  relationshipNote: z.string().min(1).optional(),
  order: z.number().int().min(0),
  accentFrom: BrandSlugSchema,
  faq: z.array(ProductFaqSchema).optional(),
  lab: ProductLabSchema.optional(),
  /** Search title and description for the product page; the page falls back to name and oneLiner. */
  seoTitle: z.string().min(1).max(60).optional(),
  seoDescription: z.string().min(1).max(170).optional(),
});
export type ProductFrontmatter = z.infer<typeof ProductFrontmatterSchema>;

/** YAML parses bare dates into Date objects; normalise both forms to YYYY-MM-DD. */
const ContentDateSchema = z
  .union([z.string(), z.date()])
  .transform((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v))
  .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'));

export const ChangelogFrontmatterSchema = z.strictObject({
  slug: BrandSlugSchema,
  title: z.string().min(1),
  date: ContentDateSchema,
  summary: z.string().min(1),
  products: z.array(BrandSlugSchema).default([]),
});
export type ChangelogFrontmatter = z.infer<typeof ChangelogFrontmatterSchema>;

export const GuideTopicSchema = z.enum(['lineage', 'embedded-analytics', 'schema-change', 'sql']);
export type GuideTopic = z.infer<typeof GuideTopicSchema>;

export const GuideFrontmatterSchema = z.strictObject({
  slug: BrandSlugSchema,
  title: z.string().min(1).max(90),
  /** Used in <title> when the H1 is too long for a search result. */
  seoTitle: z.string().min(1).max(60).optional(),
  description: z.string().min(1).max(170),
  /** Focus keyword: one per guide, never shared between guides. */
  keyword: z.string().min(1),
  topic: GuideTopicSchema,
  /** The product the guide's call to action points to. */
  product: BrandSlugSchema,
  date: ContentDateSchema,
  updated: ContentDateSchema.optional(),
});
export type GuideFrontmatter = z.infer<typeof GuideFrontmatterSchema>;

export const WaitlistRequestSchema = z.strictObject({
  productSlug: BrandSlugSchema,
  email: z
    .string()
    .trim()
    .email('Enter a valid email address.')
    .max(320)
    .transform((v) => v.toLowerCase()),
  name: z.string().trim().max(120).optional(),
  company: z.string().trim().max(160).optional(),
  role: z.string().trim().max(120).optional(),
  source: z.string().trim().max(120).optional(),
  consent: z.literal(true, {
    error: 'Consent is required to join the waitlist.',
  }),
  /** Honeypot field: real users leave this empty. */
  website: z.string().max(200).optional(),
});
export type WaitlistRequest = z.infer<typeof WaitlistRequestSchema>;

export const WaitlistResponseSchema = z.strictObject({
  ok: z.literal(true),
  alreadyJoined: z.boolean(),
});
export type WaitlistResponse = z.infer<typeof WaitlistResponseSchema>;

export const STUDIO_PRINCIPLES = [
  {
    title: 'Your data stays yours',
    body: 'Read-only access, local-first where possible, and no training on customer data.',
  },
  {
    title: 'Provenance by default',
    body: 'Every number, layer and change links back to its source and as-of date.',
  },
  {
    title: 'Human in control',
    body: 'Agents propose and people approve, with clear diffs and audit logs.',
  },
  {
    title: 'Small and honest pricing',
    body: 'Transparent INR tiers without per-viewer traps, and free open-source tools.',
  },
  {
    title: 'Built in the open',
    body: 'Open-source tools where it helps teams adopt and inspect the work.',
  },
] as const;

export const STUDIO_TAGLINE = 'Clarity, built.';
export const STUDIO_DESCRIPTION =
  'Noesis builds focused tools for the databases teams already run: map legacy SQL with Lineage, version-control schemas with GitQL, and ship customer-facing dashboards with Embed.';

/** Returns true when a product accepts waitlist signups (beta invites, early access, and Lab R&D updates). */
export function isWaitlistStatus(status: ProductStatus): boolean {
  return status === 'beta' || status === 'early-access' || status === 'exploring' || status === 'research';
}

/** Returns true for Noesis Lab products: in research and development, kept apart from the core products. */
export function isLabProduct(product: Pick<ProductFrontmatter, 'status'>): boolean {
  return product.status === 'research';
}

/**
 * Validates referential integrity across loaded families and products.
 * Throws on duplicate slugs, unknown families, mismatched accentFrom, or broken related links.
 */
export function validateBrandRegistry<
  TFamily extends FamilyFrontmatter,
  TProduct extends ProductFrontmatter,
>(families: readonly TFamily[], products: readonly TProduct[]): {
  families: TFamily[];
  products: TProduct[];
} {
  const familySlugs = new Set<string>();
  for (const f of families) {
    if (familySlugs.has(f.slug)) {
      throw new Error(`Duplicate family slug "${f.slug}"`);
    }
    familySlugs.add(f.slug);
  }

  const productSlugs = new Set<string>();
  for (const p of products) {
    if (productSlugs.has(p.slug)) {
      throw new Error(`Duplicate product slug "${p.slug}"`);
    }
    productSlugs.add(p.slug);
    if (!familySlugs.has(p.family)) {
      throw new Error(`Product "${p.slug}" references unknown family "${p.family}"`);
    }
    if (p.status === 'research' && !p.lab) {
      throw new Error(`Product "${p.slug}" is in R&D (status "research") and must declare its lab stage`);
    }
    if (p.lab && p.status !== 'research') {
      throw new Error(`Product "${p.slug}" declares a lab stage but its status is "${p.status}", not "research"`);
    }
    if (p.accentFrom !== p.family) {
      throw new Error(
        `Product "${p.slug}" has accentFrom="${p.accentFrom}" which must match family="${p.family}"`,
      );
    }
  }

  for (const p of products) {
    for (const rel of p.related) {
      if (rel === p.slug) {
        throw new Error(`Product "${p.slug}" cannot list itself in related`);
      }
      if (!productSlugs.has(rel)) {
        throw new Error(`Product "${p.slug}" references unknown related product "${rel}"`);
      }
    }
  }

  return {
    families: [...families].sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug)),
    products: [...products].sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug)),
  };
}
