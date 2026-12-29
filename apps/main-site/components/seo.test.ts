import { describe, expect, it } from 'vitest';
import { getBrandRegistry } from '../lib/registry';
import {
  faqJsonLd,
  guideMetadata,
  BRAND_ALTERNATE_NAMES,
  ORGANIZATION_ID,
  organizationJsonLd,
  productAlternateNames,
  softwareApplicationJsonLd,
} from './seo';

type Node = Record<string, unknown>;

describe('brand entity JSON-LD', () => {
  const graph = organizationJsonLd()['@graph'] as Node[];
  const org = graph.find((n) => n['@type'] === 'Organization');
  const site = graph.find((n) => n['@type'] === 'WebSite');

  it('captures usenoesis spellings on Organization and WebSite', () => {
    expect(org?.alternateName).toEqual(expect.arrayContaining(['usenoesis', 'Use Noesis', 'usenoesis.dev']));
    expect(site?.alternateName).toEqual([...BRAND_ALTERNATE_NAMES]);
  });

  it('links WebSite to the Organization @id on the www host', () => {
    expect(ORGANIZATION_ID).toBe('https://www.usenoesis.dev/#organization');
    expect(site?.publisher).toEqual({ '@id': ORGANIZATION_ID });
  });

  it('disambiguates from other Noesis companies', () => {
    expect(String(org?.disambiguatingDescription)).toMatch(/Not Noesis Technologies/);
  });
});

describe('product JSON-LD', () => {
  it('gives every registry product alternate names and an Organization publisher', () => {
    for (const product of getBrandRegistry().products) {
      expect(productAlternateNames(product.slug).length).toBeGreaterThan(0);
      const node = softwareApplicationJsonLd(product, `https://www.usenoesis.dev/products/${product.slug}`);
      expect(node.alternateName).toContain(`Noesis ${product.name}`);
      expect((node.publisher as Node)['@id']).toBe(ORGANIZATION_ID);
    }
  });

  it('includes the PyPI package name for Lineage', () => {
    expect(productAlternateNames('lineage')).toContain('noesis-lineage');
  });
});

describe('offers, FAQ and social images', () => {
  const registry = getBrandRegistry();
  const offers = (slug: string) =>
    softwareApplicationJsonLd(registry.products.find((p) => p.slug === slug)!, 'https://x.test').offers;

  it('publishes prices for core products only', () => {
    expect(offers('lineage')).toMatchObject({ priceCurrency: 'INR', lowPrice: 0 });
    expect(offers('embed')).toMatchObject({ priceCurrency: 'INR', lowPrice: 0 });
    expect(offers('gitql')).toMatchObject({ priceCurrency: 'INR', price: 0 });
    for (const lab of ['atlas', 'nook', 'terra', 'patchwire', 'tandem']) expect(offers(lab)).toBeUndefined();
  });

  it('maps each FAQ entry to a Question', () => {
    const ld = faqJsonLd([{ q: 'Q?', a: 'A.' }], 'https://x.test');
    expect(ld).toMatchObject({ '@type': 'FAQPage', mainEntity: [{ name: 'Q?', acceptedAnswer: { text: 'A.' } }] });
  });

  it('gives each guide its own social image', () => {
    const guide = registry.guides[0]!;
    expect(JSON.stringify(guideMetadata(guide).openGraph)).toContain(`/guides/${guide.slug}/opengraph-image`);
  });
});
