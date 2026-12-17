import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import type { ProductFeature } from '@noesis/shared';
import { anchorSlug } from '../content/assistant/anchors';
import { FeatureIcon } from './icons';

export function Container({
  children,
  narrow,
  className,
}: {
  children: ReactNode;
  narrow?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('mx-auto w-full px-5 sm:px-8', narrow ? 'max-w-3xl' : 'max-w-6xl', className)}>
      {children}
    </div>
  );
}

/** Mono uppercase label above a headline. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        'font-mono text-caption font-medium uppercase tracking-[0.14em] text-muted-foreground',
        className,
      )}
    >
      {children}
    </p>
  );
}

/** Small status pill (Early access, Coming soon). Text, never colour alone. */
export function StatusPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 font-mono text-caption font-medium text-muted-foreground">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-highlight" />
      {children}
    </span>
  );
}

/**
 * Decorative backdrop for dark bands: blueprint grid (marketing.css), a soft primary glow from the top
 * and a few grid cells that pulse only when motion is allowed. Absolutely positioned: no layout impact.
 */
export function BlueprintBackdrop() {
  const cells = [
    [3, 2],
    [7, 5],
    [12, 1],
    [19, 3],
    [26, 2],
    [31, 6],
    [36, 1],
    [41, 4],
  ] as const;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="mk-grid mk-grid-fade absolute inset-0" />
      {cells.map(([x, y], i) => (
        <span
          key={`${x}-${y}`}
          className="absolute size-[31px] bg-primary/10 motion-safe:animate-pulse"
          style={{ left: x * 32, top: y * 32, animationDelay: `${i * 700}ms`, animationDuration: '4s' }}
        />
      ))}
      <div className="absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(55%_60%_at_50%_0%,color-mix(in_srgb,var(--primary)_22%,transparent),transparent)]" />
    </div>
  );
}

/** Forced-dark band (`.dark` scope from @noesis/ui) with the blueprint backdrop. */
export function DarkBand({
  children,
  className,
  labelledBy,
  style,
}: {
  children: ReactNode;
  className?: string;
  labelledBy?: string;
  style?: import('react').CSSProperties;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      style={style}
      className={cn('dark relative isolate overflow-hidden border-b border-border bg-background text-foreground', className)}
    >
      <BlueprintBackdrop />
      <div className="relative">{children}</div>
    </section>
  );
}

export function Section({
  id,
  eyebrow,
  title,
  lead,
  children,
  tone = 'default',
  center,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  lead?: string;
  children?: ReactNode;
  tone?: 'default' | 'muted';
  center?: boolean;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn('py-20 sm:py-28', tone === 'muted' && 'border-y border-border bg-card')}
    >
      <Container>
        <div className={cn('mb-12 max-w-2xl', center && 'mx-auto text-center')}>
          {eyebrow ? <Eyebrow className="mb-4">{eyebrow}</Eyebrow> : null}
          <h2
            id={headingId}
            className="font-display text-h1 font-medium tracking-tight text-balance sm:text-[length:calc(var(--text-display)*0.8)] sm:leading-[1.1]"
          >
            {title}
          </h2>
          {lead ? <p className="mt-4 text-lg text-pretty text-muted-foreground">{lead}</p> : null}
        </div>
        {children}
      </Container>
    </section>
  );
}

/** Product and secondary page hero: a dark band, Newsreader headline, optional visual. */
export function PageHero({
  eyebrow,
  title,
  lead,
  actions,
  visual,
  status,
}: {
  eyebrow?: string;
  title: string;
  lead: string;
  actions?: ReactNode;
  visual?: ReactNode;
  status?: ReactNode;
}) {
  return (
    <DarkBand labelledBy="page-title">
      <Container
        className={cn('py-16 sm:py-24', visual && 'grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16')}
      >
        <div className="max-w-2xl">
          {eyebrow || status ? (
            <div className="mb-6 flex flex-wrap items-center gap-3">
              {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
              {status}
            </div>
          ) : null}
          <h1 id="page-title" className="mk-display text-h1 text-balance sm:text-display">
            {title}
          </h1>
          <p className="mt-6 text-lg text-pretty text-muted-foreground">{lead}</p>
          {actions ? <div className="mt-9 flex flex-wrap gap-3">{actions}</div> : null}
        </div>
        {visual ? <div className="min-w-0">{visual}</div> : null}
      </Container>
    </DarkBand>
  );
}

const buttonBase =
  'group inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-standard';

const buttonVariants = {
  primary: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
  secondary: 'border border-input/70 bg-card text-foreground hover:border-input hover:bg-muted',
} as const;

function ArrowIcon({ external }: { external: boolean }) {
  return external ? (
    <ArrowUpRight
      aria-hidden="true"
      className="size-4 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
    />
  ) : (
    <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
  );
}

export function ButtonLink({
  href,
  children,
  variant = 'primary',
  external,
  arrow,
  className,
}: {
  href: string;
  children: ReactNode;
  variant?: keyof typeof buttonVariants;
  external?: boolean;
  /** Trailing arrow; links that open a new tab get the up-right arrow. */
  arrow?: boolean;
  className?: string;
}) {
  const cls = cn(buttonBase, buttonVariants[variant], className);
  const icon = arrow ? <ArrowIcon external={Boolean(external)} /> : null;
  if (external || href.startsWith('mailto:') || href.startsWith('https://')) {
    return (
      <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
        {icon}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
      {icon}
    </Link>
  );
}

/** Text link with an arrow (24 px minimum hit height). */
export function ArrowLink({
  href,
  children,
  external,
  className,
}: {
  href: string;
  children: ReactNode;
  external?: boolean;
  className?: string;
}) {
  const cls = cn(
    'group inline-flex min-h-6 items-center gap-1.5 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline',
    className,
  );
  const icon = <ArrowIcon external={Boolean(external)} />;
  if (external || href.startsWith('https://')) {
    return (
      <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
        {icon}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
      {icon}
    </Link>
  );
}

export function Bullets({ items }: { items: readonly string[] }) {
  return (
    <ul className="grid max-w-3xl gap-3.5">
      {items.map((t) => (
        <li key={t} className="flex gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm bg-primary/12 text-primary"
          >
            <Check className="size-3.5" strokeWidth={2.5} />
          </span>
          <span className="text-pretty">{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** Icon feature grid with hairline dividers; cells are equal height. */
export function FeatureGrid({ features, columns = 3 }: { features: readonly ProductFeature[]; columns?: 2 | 3 | 4 }) {
  return (
    <ul
      className={cn(
        'grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2',
        columns === 3 && 'lg:grid-cols-3',
        columns === 4 && 'lg:grid-cols-4',
      )}
    >
      {features.map((f) => (
        <li key={f.title} id={`feature-${anchorSlug(f.title)}`} className="flex flex-col gap-3 bg-card p-6 sm:p-7">
          <span className="flex size-9 items-center justify-center rounded-md border border-border bg-background text-primary">
            <FeatureIcon name={f.icon} className="size-[18px]" />
          </span>
          <h3 className="mt-1 text-h3 font-semibold">{f.title}</h3>
          <p className="text-sm text-pretty text-muted-foreground">{f.body}</p>
        </li>
      ))}
    </ul>
  );
}

/** Numbered how-it-works steps on a hairline. */
export function Steps({ steps }: { steps: readonly { title: string; body: string }[] }) {
  return (
    <ol className="grid gap-10 md:grid-cols-3 md:gap-8">
      {steps.map((s, i) => (
        <li key={s.title} className="relative border-t border-border pt-6">
          <span aria-hidden="true" className="absolute -top-px left-0 h-px w-12 bg-primary" />
          <p className="font-mono text-caption font-medium text-primary">
            <span className="sr-only">Step </span>
            {String(i + 1).padStart(2, '0')}
          </p>
          <h3 className="mt-3 text-h3 font-semibold">{s.title}</h3>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

/** Code sample in a window frame. Scrolls horizontally inside itself, never the page. */
export function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-md">
      <figcaption className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-2.5 font-mono text-caption text-muted-foreground">
        <span aria-hidden="true" className="flex gap-1.5">
          <span className="size-2 rounded-full bg-input/50" />
          <span className="size-2 rounded-full bg-input/50" />
          <span className="size-2 rounded-full bg-input/50" />
        </span>
        <span>{label}</span>
      </figcaption>
      <pre tabIndex={0} className="overflow-x-auto p-5 text-small leading-relaxed">
        <code>{code}</code>
      </pre>
    </figure>
  );
}

/** Closing call-to-action band (dark). */
export function CtaBand({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <DarkBand className="border-b-0">
      <Container className="py-20 text-center sm:py-28">
        <h2
          id="cta-title"
          className="mx-auto max-w-3xl font-display text-h1 font-medium tracking-tight text-balance sm:text-[length:calc(var(--text-display)*0.86)] sm:leading-[1.08]"
        >
          {title}
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-lg text-pretty text-muted-foreground">{lead}</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">{children}</div>
      </Container>
    </DarkBand>
  );
}
