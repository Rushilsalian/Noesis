import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { ArrowLink, ButtonLink, PageHero, Section } from '../../components/blocks';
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
      <PageHero headingId="pricing-title" title={pricingHero.title} lead={pricingHero.lead} />

      <Section id="by-product" title={pricingByProductSection.title} lead={pricingByProductSection.lead}>
        <ul className="grid gap-10 md:grid-cols-3">
          {Object.entries(corePricing).map(([slug, pricing]) => {
            const product = getProductBySlug(slug, registry);
            if (!product) return null;
            return (
              <li key={slug} id={`pricing-${slug}`} className="flex flex-col gap-4 border-t-2 border-foreground pt-5">
                <div className="flex items-center justify-between gap-2">
                  <ProductLockup slug={product.slug} name={product.name} family={product.family} size="sm" />
                  <StatusBadge status={product.status} />
                </div>
                <p className="text-h2">{pricing.price}</p>
                <p className="text-pretty text-muted-foreground">{pricing.detail}</p>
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
