import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { ArrowLink, ButtonLink, Container, DarkBand, Eyebrow, Section } from '../../components/blocks';
import { LabList } from '../../components/lab';
import { Plans } from '../../components/plans';
import { pageMetadata } from '../../components/seo';
import { getBrandRegistry, getLabProducts, getProductBySlug } from '../../lib/registry';

export const dynamic = 'force-static';

export const metadata = pageMetadata(
  '/pricing',
  'Pricing',
  'Lineage is free and open source, Embed has transparent INR plans paid via UPI, and GitQL is free during the beta.',
);

/** How each core product is priced, in the order the products appear on the site. */
const CORE_PRICING: Readonly<Record<string, { readonly price: string; readonly detail: string }>> = {
  lineage: {
    price: 'Free, open source',
    detail: 'The CLI, local viewer and MCP server are Apache-2.0. Nothing to buy.',
  },
  embed: {
    price: 'From ₹0 / month',
    detail: 'A free development workspace, then Starter and Growth plans below.',
  },
  gitql: {
    price: 'Free during the beta',
    detail: 'We will publish pricing before the beta ends, and beta users hear first.',
  },
};

export default function PricingPage() {
  const registry = getBrandRegistry();
  const lab = getLabProducts(registry);

  return (
    <>
      <DarkBand labelledBy="pricing-title">
        <Container className="py-16 sm:py-24">
          <div className="max-w-2xl">
            <Eyebrow>Pricing</Eyebrow>
            <h1 id="pricing-title" className="mt-4 font-display text-display font-medium tracking-tight text-balance">
              Small, honest INR plans. Paid via UPI.
            </h1>
            <p className="mt-4 text-lead text-muted-foreground">
              Lineage is free. Embed has transparent monthly INR tiers: scan the UPI QR in your workspace console, upload
              your 12-digit UTR proof, and receive confirmation by email. GitQL is free while it is in beta.
            </p>
          </div>
        </Container>
      </DarkBand>

      <Section id="by-product" title="Pricing by product" lead="Our three core products, and what each one costs today.">
        <ul className="grid gap-5 md:grid-cols-3">
          {Object.entries(CORE_PRICING).map(([slug, pricing]) => {
            const product = getProductBySlug(slug, registry);
            if (!product) return null;
            return (
              <li key={slug} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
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
        title="Embed workspace plans"
        lead="Paid in INR via UPI. The free plan also covers the hosted Lineage viewer."
      >
        <Plans />
      </Section>

      {lab.length > 0 ? (
        <Section
          id="lab"
          eyebrow="Noesis Lab · in R&D"
          title="Lab projects are not for sale."
          lead="We don't charge for research and development work. Follow a project to hear when it leaves the Lab."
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
