import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTENT_DIR,
  getAllMarketingPaths,
  getCoreProducts,
  getLabProducts,
  groupProductsByFamily,
  loadBrandRegistry,
} from './registry';

const tempDirs: string[] = [];

function createTempContentCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'noesis-registry-'));
  tempDirs.push(dir);
  cpSync(DEFAULT_CONTENT_DIR, dir, { recursive: true });
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('product registry', () => {
  it('loads all 4 families and 8 products from content/', () => {
    const registry = loadBrandRegistry();
    expect(registry.families.map((f) => f.slug)).toEqual(['data', 'geo', 'developer-ai', 'cloud']);
    expect(registry.products.map((p) => p.slug)).toEqual([
      'lineage',
      'embed',
      'gitql',
      'atlas',
      'terra',
      'nook',
      'patchwire',
      'tandem',
    ]);
    expect(registry.products.find((p) => p.slug === 'lineage')?.status).toBe('live');
    expect(registry.products.find((p) => p.slug === 'embed')?.status).toBe('live');
    expect(registry.products.find((p) => p.slug === 'gitql')?.status).toBe('beta');
    for (const slug of ['atlas', 'terra', 'nook', 'patchwire', 'tandem']) {
      const product = registry.products.find((p) => p.slug === slug);
      expect(product?.status).toBe('research');
      expect(product?.lab?.stage).toBeTruthy();
    }
  });

  it('splits core products from Noesis Lab products', () => {
    const registry = loadBrandRegistry();
    expect(getCoreProducts(registry).map((p) => p.slug)).toEqual(['lineage', 'embed', 'gitql']);
    expect(getLabProducts(registry).map((p) => p.slug)).toEqual(['atlas', 'terra', 'nook', 'patchwire', 'tandem']);
  });

  it('fails if a product references an unknown family', () => {
    const dir = createTempContentCopy();
    writeFileSync(
      join(dir, 'products', 'bad.mdx'),
      `---
slug: bad
name: Bad
family: nonexistent
status: exploring
oneLiner: Test
headline: Test headline
problem: Test problem
steps:
  - title: One
    body: Step one
  - title: Two
    body: Step two
  - title: Three
    body: Step three
features:
  - title: Feature
    body: Body
audience: Testers
cta:
  label: Join
  waitlist: true
order: 99
accentFrom: nonexistent
---
`,
    );
    expect(() => loadBrandRegistry(dir)).toThrow(/unknown family/i);
  });

  it('fails if a product has an invalid status', () => {
    const dir = createTempContentCopy();
    writeFileSync(
      join(dir, 'products', 'bad-status.mdx'),
      `---
slug: bad-status
name: BadStatus
family: cloud
status: coming-soon
oneLiner: Test
headline: Test headline
problem: Test problem
steps:
  - title: One
    body: Step one
  - title: Two
    body: Step two
  - title: Three
    body: Step three
features:
  - title: Feature
    body: Body
audience: Testers
cta:
  label: Join
  waitlist: true
order: 99
accentFrom: cloud
---
`,
    );
    expect(() => loadBrandRegistry(dir)).toThrow();
  });

  it('extensibility: adding one product MDX updates nav grouping, grid, and sitemap automatically', () => {
    const dir = createTempContentCopy();
    writeFileSync(
      join(dir, 'products', 'beacon.mdx'),
      `---
slug: beacon
name: Beacon
family: cloud
status: exploring
oneLiner: Minimal uptime probes for small tools.
headline: Know when a small app stops answering.
problem: Heavy monitoring stacks cost more than the apps they watch.
steps:
  - title: Add URL
    body: Point Beacon at your health endpoint.
  - title: Set rules
    body: Choose alert thresholds and contacts.
  - title: Stay calm
    body: Get plain notifications only when something breaks.
features:
  - title: Quiet checks
    body: Lightweight HTTP checks from multiple regions.
audience: Indie builders running small tools.
trustPoints:
  - No agent required
cta:
  label: Tell us you are interested
  waitlist: true
order: 99
accentFrom: cloud
---
`,
    );

    const registry = loadBrandRegistry(dir);
    const grouped = groupProductsByFamily(registry);
    const cloudGroup = grouped.find((g) => g.family.slug === 'cloud');
    const paths = getAllMarketingPaths(registry);

    expect(registry.products.some((p) => p.slug === 'beacon')).toBe(true);
    expect(cloudGroup?.products.some((p) => p.slug === 'beacon')).toBe(true);
    expect(paths).toContain('/products/beacon');
  });
});
