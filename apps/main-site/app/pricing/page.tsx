import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { ArrowLink, ButtonLink, Container, DarkBand, Eyebrow, Section } from '../../components/blocks';
import { LabList } from '../../components/lab';
import { LineagePlans, Plans } from '../../components/plans';
import { pageMetadata } from '../../components/seo';
import {
  corePricing,
  pricingByProductSection,
  pricingHero,
  pricingLabSection,
  pricingMetaDescription,
  pricingPlansSection,
  lineagePlansSection,
} from '../../content/pricing';
import { getBrandRegistry, getLabProducts, getProductBySlug } from '../../lib/registry';

export const dynamic = 'force-static';

export const metadata = pageMetadata(
  '/pricing',
  'Pricing',
  pricingMetaDescription,
);

export default function PricingPage() {
  const registry = getBrandRegistry();
  const lab = getLabProducts(registry);

  return (
    <>
      <DarkBand labelledBy="pricing-title">
        <Container className="py-16 sm:py-24">
          <div className="max-w-2xl">
            <Eyebrow>{pricingHero.eyebrow}</Eyebrow>
            <h1 id="pricing-title" className="mt-4 font-display text-display font-medium tracking-tight text-balance">
              {pricingHero.title}
            </h1>
            <p className="mt-4 text-lead text-muted-foreground">{pricingHero.lead}</p>
          </div>
        </Container>
      </DarkBand>

      <Section id="by-product" title={pricingByProductSection.title} lead={pricingByProductSection.lead}>
        <ul className="grid gap-5 md:grid-cols-3">
          {Object.entries(corePricing).map(([slug, pricing]) => {
            const product = getProductBySlug(slug, registry);
            if (!product) return null;
            return (
              <li key={slug} id={`pricing-${slug}`} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
                <div className="flex items-center justify-between gap-2">
                  <ProductLockup slug={product.slug} name={product.name} family={product.family} size="sm" />
                  <StatusBadge status={product.status} />
                </div>
                <p className="font-display text-h3 font-medium text-foreground">{pricing.price}</p>
                <p className="text-sm text-pretty text-muted-foreground">{pricing.detail}</p>
                <div className="mt-auto pt-2">
                  <ArrowLink href={`/products/${product.slug}`}>Explore {product.name}</ArrowLink>
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section
        id="plans"
        tone="muted"
        title={pricingPlansSection.title}
        lead={pricingPlansSection.lead}
      >
        <Plans />
      </Section>

      <Section id="lineage-plans" title={lineagePlansSection.title} lead={lineagePlansSection.lead}>
        <LineagePlans />
      </Section>

      {lab.length > 0 ? (
        <Section
          id="lab"
          eyebrow="Noesis Lab · in R&D"
          title={pricingLabSection.title}
          lead={pricingLabSection.lead}
        >
          <LabList products={lab} />
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/lab" variant="secondary" arrow>
              About Noesis Lab
            </ButtonLink>
          </div>
        </Section>
      ) : null}
    </>
  );
}
