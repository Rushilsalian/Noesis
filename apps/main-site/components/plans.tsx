import { Check } from 'lucide-react';
import { LINEAGE_PLAN_DEFINITIONS, PLAN_DEFINITIONS, type PlanSlug, type SellablePlan } from '@noesis/shared';
import { cn } from '@noesis/ui/lib/cn';
import { ButtonLink } from './blocks';
import { siteConfig, webAppLinks } from '../lib/site-config';

const DISPLAY_PLANS: readonly {
  readonly slug: PlanSlug;
  readonly ctaLabel: string;
  readonly featured?: boolean;
}[] = [
  { slug: 'free', ctaLabel: 'Start free' },
  { slug: 'starter', ctaLabel: 'Pay with UPI', featured: true },
  { slug: 'growth', ctaLabel: 'Pay with UPI' },
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')} / month`;
}

interface PlanCard {
  readonly def: SellablePlan;
  readonly href: string;
  readonly ctaLabel: string;
  readonly featured?: boolean | undefined;
}

function PlanCards({ cards }: { cards: readonly PlanCard[] }) {
  return (
    <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {cards.map(({ def, href, ctaLabel, featured }) => (
        <li
          key={def.slug}
          id={`plan-${def.slug}`}
          className={cn(
            'relative flex flex-col rounded-xl border bg-card p-7 shadow-sm',
            featured ? 'border-primary/60 shadow-md ring-1 ring-primary/30' : 'border-border',
          )}
        >
          {featured ? (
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
            <ButtonLink href={href} variant={featured ? 'primary' : 'secondary'} className="w-full" arrow>
              {ctaLabel}
            </ButtonLink>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** INR plans sourced from @noesis/shared PLAN_DEFINITIONS with UPI checkout flow. */
export function Plans() {
  return (
    <>
      <PlanCards
        cards={DISPLAY_PLANS.map((item) => {
          const def = PLAN_DEFINITIONS[item.slug];
          const href =
            def.monthlyInr > 0
              ? `${webAppLinks.console}?upgrade=${encodeURIComponent(`${def.productSlug}:${def.slug}`)}`
              : webAppLinks.console;
          return { def, href, ctaLabel: item.ctaLabel, featured: item.featured };
        })}
      />
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Workspace plans are paid in INR via UPI QR with manual email verification. GitQL is free during the beta. Noesis
        Lab projects are not sold while they are in R&amp;D.
      </p>
    </>
  );
}

/** Lineage app plans from @noesis/shared LINEAGE_PLAN_DEFINITIONS; checkout happens in the Lineage app. */
export function LineagePlans() {
  const app = siteConfig.lineageAppUrl;
  return (
    <PlanCards
      cards={[
        { def: LINEAGE_PLAN_DEFINITIONS.lineage_free, href: app, ctaLabel: 'Start free' },
        { def: LINEAGE_PLAN_DEFINITIONS.lineage_pro, href: `${app}/pricing`, ctaLabel: 'See Pro', featured: true },
        { def: LINEAGE_PLAN_DEFINITIONS.lineage_team, href: `${app}/pricing`, ctaLabel: 'See Team' },
      ]}
    />
  );
}
