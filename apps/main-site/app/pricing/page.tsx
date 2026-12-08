import { Check } from 'lucide-react';
import { isWaitlistStatus, PRODUCT_PLAN_CATALOG } from '@noesis/shared';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { ButtonLink, Container, DarkBand, Eyebrow, Section } from '../../components/blocks';
import { Plans } from '../../components/plans';
import { pageMetadata } from '../../components/seo';
import { getBrandRegistry } from '../../lib/registry';
import { webAppLinks } from '../../lib/site-config';

export const dynamic = 'force-static';

export const metadata = pageMetadata(
  '/pricing',
  'Pricing',
  'Transparent INR pricing across Noesis products, paid via UPI with email verification.',
);

export default function PricingPage() {
  const registry = getBrandRegistry();
  const earlyAccessProducts = registry.products.filter((p) => isWaitlistStatus(p.status));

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
              Every live product has transparent monthly INR tiers. Scan the UPI QR in your workspace console, upload
              your 12-digit UTR proof, and receive confirmation by email.
            </p>
          </div>
        </Container>
      </DarkBand>

      <Section
        id="plans"
        title="Live workspace plans"
        lead="Lineage by Noesis CLI and viewer are free and open source (Apache-2.0). Embed, Atlas, and Suite plans use the tiers below."
      >
        <div className="space-y-14">
          <div className="space-y-8">
            <div className="flex items-center justify-end">
              <StatusBadge status="live" />
            </div>
            <Plans />
          </div>

          <div className="border-t border-border pt-12">
            <h2 className="font-display text-h2 font-medium">Plan summary by product</h2>
            <div className="mt-6 grid gap-5 md:grid-cols-3">
              {Object.values(PRODUCT_PLAN_CATALOG).map((entry) => (
                <div key={entry.productSlug} className="rounded-xl border border-border bg-card p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-h3 font-medium">{entry.productName}</h3>
                    <StatusBadge status="live" />
                  </div>
                  <ul className="space-y-2 text-sm">
                    {entry.plans.map((p) => (
                      <li key={p.slug} className="flex items-center justify-between gap-2 border-b border-border/60 pb-2 last:border-b-0 last:pb-0">
                        <span className="flex items-center gap-2">
                          <Check aria-hidden="true" className="size-3.5 text-primary" />
                          {p.name}
                        </span>
                        <span className="font-mono text-caption">
                          {p.monthlyInr === 0 ? 'Free' : `₹${p.monthlyInr.toLocaleString('en-IN')}/mo`}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <ButtonLink
                    href={`${webAppLinks.console}?upgrade=${encodeURIComponent(`${entry.productSlug}:${entry.plans[entry.plans.length - 1]!.slug}`)}`}
                    variant="secondary"
                    className="w-full"
                    arrow
                  >
                    Pay with UPI
                  </ButtonLink>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-border pt-12">
            <h2 className="font-display text-h2 font-medium">Early-access products</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Free during early access. Join the waitlist on any product page for pilot onboarding.
            </p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {earlyAccessProducts.map((p) => (
                <div key={p.slug} className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <ProductLockup slug={p.slug} name={p.name} family={p.family} size="sm" />
                      <StatusBadge status={p.status} />
                    </div>
                    <p className="text-sm text-muted-foreground">{p.oneLiner}</p>
                    <p className="font-mono text-caption text-foreground">Free during early access</p>
                  </div>
                  <ButtonLink href={`/products/${p.slug}#waitlist`} variant="secondary" className="w-full" arrow>
                    Join waitlist
                  </ButtonLink>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}

