import { Check } from 'lucide-react';
import { PLAN_DEFINITIONS, type PlanSlug } from '@noesis/shared';
import { cn } from '@noesis/ui/lib/cn';
import { ButtonLink } from './blocks';
import { webAppLinks } from '../lib/site-config';

const DISPLAY_PLANS: readonly {
  readonly slug: PlanSlug;
  readonly features: readonly string[];
  readonly ctaLabel: string;
  readonly featured?: boolean;
}[] = [
  {
    slug: 'free',
    features: [
      'Lineage by Noesis CLI and viewer, free and open source (Apache-2.0)',
      'Up to 2 published dashboards and 50 monthly active viewers',
      'Embed SDK under Apache-2.0 with Powered by Noesis badge',
    ],
    ctaLabel: 'Start free',
  },
  {
    slug: 'starter',
    featured: true,
    features: [
      'Up to 10 published dashboards and 1,000 monthly active viewers',
      'Your branding and colours, no “powered by” badge',
      'Server-side tenant isolation on every query',
      'Read-only connections to PostgreSQL, MySQL or SQL Server',
    ],
    ctaLabel: 'Start Starter',
  },
  {
    slug: 'growth',
    features: [
      'Up to 50 published dashboards and 10,000 monthly active viewers',
      'White-label embed delivery with custom themes and Indian notation',
      'Encrypted credentials and full workspace audit logs',
    ],
    ctaLabel: 'Start Growth',
  },
  {
    slug: 'atlas',
    features: [
      'Full access to MMR and Bengaluru micro-markets (OpenStreetMap & data.gov.in)',
      'Amenity proximity, transit access, construction signals and HPI trends',
      'CSV and PNG exports with verified source attribution',
    ],
    ctaLabel: 'Subscribe to Atlas',
  },
  {
    slug: 'all',
    features: [
      'Up to 50 published dashboards and 10,000 monthly active viewers',
      'White-label embedded dashboards + full Atlas access',
      'Razorpay INR billing with instant workspace activation',
    ],
    ctaLabel: 'Start Suite',
  },
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')} / month`;
}

/** Launch INR plans sourced directly from @noesis/shared PLAN_DEFINITIONS. */
export function Plans() {
  return (
    <>
      <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {DISPLAY_PLANS.map((item) => {
          const def = PLAN_DEFINITIONS[item.slug];
          return (
            <li
              key={def.slug}
              className={cn(
                'relative flex flex-col rounded-xl border bg-card p-7 shadow-sm',
                item.featured ? 'border-primary/60 shadow-md ring-1 ring-primary/30' : 'border-border',
              )}
            >
              {item.featured ? (
                <span className="absolute -top-px left-7 right-7 h-0.5 rounded-full bg-primary" aria-hidden="true" />
              ) : null}
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-h2 font-medium">{def.name}</h3>
                <span className="font-mono text-sm font-medium text-foreground">{formatInr(def.monthlyInr)}</span>
              </div>
              <p className="mt-2 min-h-12 text-sm text-pretty text-muted-foreground">{def.tagline}</p>
              <ul className="mt-6 grid gap-3 border-t border-border pt-6 text-sm">
                {item.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.25} />
                    <span className="text-pretty">{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-8">
                <ButtonLink
                  href={webAppLinks.console}
                  variant={item.featured ? 'primary' : 'secondary'}
                  className="w-full"
                  arrow
                >
                  {item.ctaLabel}
                </ButtonLink>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Live product workspace plans are billed monthly in INR via Razorpay. Early-access products (Terra, Patchwire,
        Tandem, Nook) are free during early access.
      </p>
    </>
  );
}
