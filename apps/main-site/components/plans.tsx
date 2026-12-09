import { Check } from 'lucide-react';
import { PLAN_DEFINITIONS, type PlanSlug } from '@noesis/shared';
import { cn } from '@noesis/ui/lib/cn';
import { ButtonLink } from './blocks';
import { webAppLinks } from '../lib/site-config';

const DISPLAY_PLANS: readonly {
  readonly slug: PlanSlug;
  readonly ctaLabel: string;
  readonly featured?: boolean;
}[] = [
  { slug: 'free', ctaLabel: 'Start free' },
  { slug: 'starter', ctaLabel: 'Pay with UPI', featured: true },
  { slug: 'growth', ctaLabel: 'Pay with UPI' },
  { slug: 'atlas', ctaLabel: 'Pay with UPI' },
  { slug: 'all', ctaLabel: 'Pay with UPI' },
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')} / month`;
}

/** INR plans sourced from @noesis/shared PLAN_DEFINITIONS with UPI checkout flow. */
export function Plans() {
  return (
    <>
      <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {DISPLAY_PLANS.map((item) => {
          const def = PLAN_DEFINITIONS[item.slug];
          const href =
            def.monthlyInr > 0
              ? `${webAppLinks.console}?upgrade=${encodeURIComponent(`${def.productSlug}:${def.slug}`)}`
              : webAppLinks.console;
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
                {def.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.25} />
                    <span className="text-pretty">{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-8">
                <ButtonLink
                  href={href}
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
        Live product workspace plans are paid in INR via UPI QR with manual email verification. Early-access products
        (Terra, Patchwire, Tandem, Nook) are free during early access.
      </p>
    </>
  );
}
