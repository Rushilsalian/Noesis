import { Check } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { ButtonLink } from './blocks';
import { plans, plansNote } from '../content/marketing';
import { webAppLinks } from '../lib/site-config';

/** Launch INR plans: features from marketing.ts and billing console CTAs. */
export function Plans() {
  return (
    <>
      <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => (
          <li
            key={p.name}
            className={cn(
              'relative flex flex-col rounded-xl border bg-card p-7 shadow-sm',
              p.featured ? 'border-primary/60 shadow-md ring-1 ring-primary/30' : 'border-border',
            )}
          >
            {p.featured ? (
              <span className="absolute -top-px left-7 right-7 h-0.5 rounded-full bg-primary" aria-hidden="true" />
            ) : null}
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display text-h2 font-medium">{p.name}</h3>
              <span className="font-mono text-sm font-medium text-foreground">{p.priceLabel}</span>
            </div>
            <p className="mt-2 min-h-12 text-sm text-pretty text-muted-foreground">{p.tagline}</p>
            <ul className="mt-6 grid gap-3 border-t border-border pt-6 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.25} />
                  <span className="text-pretty">{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-8">
              <ButtonLink
                href={p.cta.kind === 'console' ? webAppLinks.console : '/contact'}
                variant={p.featured ? 'primary' : 'secondary'}
                className="w-full"
                arrow
              >
                {p.cta.label}
              </ButtonLink>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-center text-sm text-muted-foreground">{plansNote}</p>
    </>
  );
}
