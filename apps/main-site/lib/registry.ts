import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import matter from 'gray-matter';
import {
  ChangelogFrontmatterSchema,
  FamilyFrontmatterSchema,
  GuideFrontmatterSchema,
  isLabProduct,
  ProductFrontmatterSchema,
  validateBrandRegistry,
  type ChangelogFrontmatter,
  type FamilyFrontmatter,
  type GuideFrontmatter,
  type ProductFrontmatter,
} from '@noesis/shared';

export interface FamilyEntry extends FamilyFrontmatter {
  readonly body: string;
}

export interface ProductEntry extends ProductFrontmatter {
  readonly body: string;
}

export interface ChangelogEntry extends ChangelogFrontmatter {
  readonly body: string;
}

export interface GuideEntry extends GuideFrontmatter {
  readonly body: string;
}

export interface BrandRegistry {
  readonly families: readonly FamilyEntry[];
  readonly products: readonly ProductEntry[];
  readonly changelog: readonly ChangelogEntry[];
  readonly guides: readonly GuideEntry[];
}

export interface FamilyWithProducts {
  readonly family: FamilyEntry;
  readonly products: readonly ProductEntry[];
}

function readMdxDir(dir: string): { slug: string; data: Record<string, unknown>; content: string }[] {
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.mdx'))
    .sort();
  return files.map((file) => {
    const raw = readFileSync(join(dir, file), 'utf8');
    const parsed = matter(raw);
    return {
      slug: file.replace(/\.mdx$/, ''),
      data: parsed.data as Record<string, unknown>,
      content: parsed.content.trim(),
    };
  });
}

export const DEFAULT_CONTENT_DIR = existsSync(join(process.cwd(), 'content'))
  ? join(process.cwd(), 'content')
  : join(process.cwd(), 'apps', 'main-site', 'content');

/**
 * Loads and validates all families, products, and changelog MDX files from `contentDir`.
 * Throws on schema failure, unknown family reference, mismatched `accentFrom`, or broken `related` links.
 */
export function loadBrandRegistry(contentDir = DEFAULT_CONTENT_DIR): BrandRegistry {
  const familyDocs = readMdxDir(join(contentDir, 'families'));
  const rawFamilies: FamilyEntry[] = familyDocs.map((doc) => {
    const parsed = FamilyFrontmatterSchema.parse(doc.data);
    if (parsed.slug !== doc.slug) {
      throw new Error(`Family file "${doc.slug}.mdx" has mismatched frontmatter slug "${parsed.slug}"`);
    }
    return { ...parsed, body: doc.content };
  });

  const productDocs = readMdxDir(join(contentDir, 'products'));
  const rawProducts: ProductEntry[] = productDocs.map((doc) => {
    const parsed = ProductFrontmatterSchema.parse(doc.data);
    if (parsed.slug !== doc.slug) {
      throw new Error(`Product file "${doc.slug}.mdx" has mismatched frontmatter slug "${parsed.slug}"`);
    }
    return { ...parsed, body: doc.content };
  });

  const validated = validateBrandRegistry(rawFamilies, rawProducts);
  const productSlugs = new Set(validated.products.map((p) => p.slug));

  const changelogDocs = readMdxDir(join(contentDir, 'changelog'));
  const changelog: ChangelogEntry[] = changelogDocs
    .map((doc) => {
      const parsed = ChangelogFrontmatterSchema.parse(doc.data);
      for (const pSlug of parsed.products) {
        if (!productSlugs.has(pSlug)) {
          throw new Error(`Changelog "${doc.slug}.mdx" references unknown product "${pSlug}"`);
        }
      }
      return { ...parsed, body: doc.content };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

  const guides: GuideEntry[] = readMdxDir(join(contentDir, 'guides'))
    .map((doc) => {
      const parsed = GuideFrontmatterSchema.parse(doc.data);
      if (parsed.slug !== doc.slug) {
        throw new Error(`Guide file "${doc.slug}.mdx" has mismatched frontmatter slug "${parsed.slug}"`);
      }
      if (!productSlugs.has(parsed.product)) {
        throw new Error(`Guide "${doc.slug}.mdx" references unknown product "${parsed.product}"`);
      }
      return { ...parsed, body: doc.content };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

  return {
    families: validated.families,
    products: validated.products,
    changelog,
    guides,
  };
}

let cachedRegistry: BrandRegistry | null = null;

/** Cached studio registry for static site rendering. */
export function getBrandRegistry(): BrandRegistry {
  if (!cachedRegistry) {
    cachedRegistry = loadBrandRegistry();
  }
  return cachedRegistry;
}

/** Clears the cached registry (for tests). */
export function resetBrandRegistryCache(): void {
  cachedRegistry = null;
}

/** Groups products under their families, sorted by family and product order. */
export function groupProductsByFamily(registry: BrandRegistry = getBrandRegistry()): FamilyWithProducts[] {
  return registry.families.map((family) => ({
    family,
    products: registry.products.filter((p) => p.family === family.slug),
  }));
}

/** Core products: the ones Noesis markets to customers (live or beta), in registry order. */
export function getCoreProducts(registry: BrandRegistry = getBrandRegistry()): ProductEntry[] {
  return registry.products.filter((p) => !isLabProduct(p));
}

/** Noesis Lab products: research and development, shown apart from the core products even when deployed. */
export function getLabProducts(registry: BrandRegistry = getBrandRegistry()): ProductEntry[] {
  return registry.products.filter((p) => isLabProduct(p));
}

export function getProductBySlug(
  slug: string,
  registry: BrandRegistry = getBrandRegistry(),
): ProductEntry | undefined {
  return registry.products.find((p) => p.slug === slug);
}

export function getFamilyBySlug(
  slug: string,
  registry: BrandRegistry = getBrandRegistry(),
): FamilyEntry | undefined {
  return registry.families.find((f) => f.slug === slug);
}

export function getRelatedProducts(
  product: ProductEntry,
  registry: BrandRegistry = getBrandRegistry(),
): ProductEntry[] {
  return product.related
    .map((slug) => registry.products.find((p) => p.slug === slug))
    .filter((p): p is ProductEntry => Boolean(p));
}

export function getGuideBySlug(slug: string, registry: BrandRegistry = getBrandRegistry()): GuideEntry | undefined {
  return registry.guides.find((g) => g.slug === slug);
}

export function getGuidesForProduct(
  productSlug: string,
  registry: BrandRegistry = getBrandRegistry(),
): GuideEntry[] {
  return registry.guides.filter((g) => g.product === productSlug);
}

/** Guides to read next: same topic first, then same product. */
export function getRelatedGuides(
  guide: GuideEntry,
  registry: BrandRegistry = getBrandRegistry(),
  limit = 3,
): GuideEntry[] {
  const others = registry.guides.filter((g) => g.slug !== guide.slug);
  const sameTopic = others.filter((g) => g.topic === guide.topic);
  const sameProduct = others.filter((g) => g.topic !== guide.topic && g.product === guide.product);
  return [...sameTopic, ...sameProduct].slice(0, limit);
}

export const STATIC_MARKETING_PATHS = [
  '/',
  '/products',
  '/lab',
  '/pricing',
  '/about',
  '/open-source',
  '/guides',
  '/case-study',
  '/changelog',
  '/media',
  '/contact',
  '/legal/terms',
  '/legal/privacy',
  '/legal/acceptable-use',
  '/legal/atlas-data',
] as const;

/** All indexable paths derived from the registry + static routes. */
export function getAllMarketingPaths(registry: BrandRegistry = getBrandRegistry()): string[] {
  return [
    ...STATIC_MARKETING_PATHS,
    ...registry.families.map((f) => `/families/${f.slug}`),
    ...registry.products.map((p) => `/products/${p.slug}`),
    ...registry.guides.map((g) => `/guides/${g.slug}`),
  ];
}
