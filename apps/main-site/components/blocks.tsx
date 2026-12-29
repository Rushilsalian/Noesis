import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import type { ProductFeature } from '@noesis/shared';
import type { MarketingBand } from '@noesis/ui/tokens/marketing';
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
    <div className={cn('mx-auto w-full px-5 sm:px-8', narrow ? 'max-w-3xl' : 'max-w-7xl', className)}>
      {children}
    </div>
  );
}

export type BandTone = MarketingBand | 'ink';

const TRACKS: Record<MarketingBand, string> = {
  lineage: 'bg-line-lineage',
  embed: 'bg-line-embed',
  gitql: 'bg-line-gitql',
};

/** Full-bleed dark band. Product tones tint it and end in a track of the line colour. */
export function Band({
  children,
  tone = 'ink',
  className,
  labelledBy,
}: {
  children: ReactNode;
  tone?: BandTone;
  className?: string;
  labelledBy?: string;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={cn(
        tone === 'ink' ? 'dark' : `mk-band-${tone}`,
        'border-b border-border bg-background text-foreground',
        className,
      )}
    >
      {children}
      {tone === 'ink' ? null : <div aria-hidden="true" className={cn('h-1', TRACKS[tone])} />}
    </section>
  );
}

export function Section({
  id,
  title,
  lead,
  children,
  tone = 'default',
}: {
  id?: string;
  title: string;
  lead?: string;
  children?: ReactNode;
  tone?: 'default' | 'muted';
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cn('border-b border-border py-14 sm:py-20', tone === 'muted' && 'bg-muted')}>
      <Container>
        <div className="mb-9 grid gap-x-16 gap-y-3 lg:grid-cols-2 lg:items-start">
          <h2 id={headingId} className="max-w-xl text-h1">
            {title}
          </h2>
          {lead ? <p className="max-w-xl text-pretty text-muted-foreground">{lead}</p> : null}
        </div>
        {children}
      </Container>
    </section>
  );
}

/** Lets long identifiers such as CONVERT_IMPLICIT wrap at underscores on narrow screens. */
function breakable(title: string): ReactNode {
  return title.split('_').flatMap((part, i) => (i === 0 ? [part] : ['_', <wbr key={i} />, part]));
}

/** Secondary page hero. */
export function PageHero({
  title,
  lead,
  actions,
  status,
  tone = 'ink',
  headingId = 'page-title',
}: {
  title: string;
  lead: string;
  actions?: ReactNode;
  /** Factual state of the page, such as "Draft". */
  status?: string;
  tone?: BandTone;
  /** Anchor the assistant links to; keep it stable. */
  headingId?: string;
}) {
  return (
    <Band labelledBy={headingId} tone={tone}>
      <Container className="py-12 sm:py-16">
        {status ? <p className="mb-4 w-fit rounded-md border border-input px-2.5 text-small font-semibold">{status}</p> : null}
        <h1 id={headingId} className="mk-display max-w-4xl">
          {breakable(title)}
        </h1>
        <p className="mt-5 max-w-2xl text-pretty text-muted-foreground">{lead}</p>
        {actions ? <div className="mt-8 flex flex-wrap gap-3">{actions}</div> : null}
      </Container>
    </Band>
  );
}

const buttonBase =
  'group inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-small font-semibold whitespace-nowrap transition-colors duration-150 ease-standard';

const buttonVariants = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/85',
  secondary: 'border border-input text-foreground hover:border-foreground hover:bg-accent',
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
    'group inline-flex min-h-6 items-center gap-1.5 rounded-sm font-semibold text-foreground underline underline-offset-[5px] decoration-foreground/30 hover:decoration-foreground',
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
    <ul className="grid max-w-3xl gap-2.5">
      {items.map((t) => (
        <li key={t} className="flex gap-3">
          <span
            aria-hidden="true"
            className="mt-1 shrink-0 text-primary"
          >
            <Check className="size-4" strokeWidth={2.5} />
          </span>
          <span className="text-pretty">{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** Features as a ruled list, three across on wide screens. */
export function FeatureGrid({ features }: { features: readonly ProductFeature[] }) {
  return (
    <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
      {features.map((f) => (
        <li
          key={f.title}
          id={`feature-${anchorSlug(f.title)}`}
          className="grid grid-cols-[1.5rem_1fr] gap-x-3 border-t border-border py-5"
        >
          <FeatureIcon name={f.icon} className="mt-0.5 size-5 text-muted-foreground" />
          <div>
            <h3 className="text-h3">{f.title}</h3>
            <p className="mt-1 text-small text-pretty text-muted-foreground">{f.body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** How-it-works steps as numbered stops on the product's line. */
export function Steps({
  steps,
  lineClass = 'bg-foreground',
  compact,
}: {
  steps: readonly { title: string; body: string }[];
  /** Background utility that colours the line. */
  lineClass?: string;
  compact?: boolean;
}) {
  return (
    <ol className="grid md:grid-cols-3">
      {steps.map((s, i) => (
        <li key={s.title} className="relative pb-9 pl-14 last:pb-0 md:pr-8 md:pb-0 md:pl-0">
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-4 left-[13px] h-full w-1.5 md:top-[13px] md:left-4 md:h-1.5 md:w-full',
              i === steps.length - 1 && 'hidden',
              lineClass,
            )}
          />
          <span className="absolute top-0 left-0 flex size-8 items-center justify-center rounded-full border-[3px] border-foreground bg-background text-small font-bold tabular-nums md:relative">
            <span className="sr-only">Step </span>
            {i + 1}
          </span>
          <h3 className="pt-1 text-h3 md:mt-4 md:pt-0">{s.title}</h3>
          <p className={cn('mt-1.5 text-pretty text-muted-foreground', compact && 'text-small')}>{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

/** Code sample. Scrolls horizontally inside itself, never the page. */
export function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <figure className="dark min-w-0 overflow-hidden rounded-lg border border-border bg-card text-foreground">
      <figcaption className="border-b border-border px-4 py-2.5 text-caption text-muted-foreground">{label}</figcaption>
      <pre tabIndex={0} className="overflow-x-auto p-4 text-[0.75rem] leading-[1.75]">
        <code>{code}</code>
      </pre>
    </figure>
  );
}

/** Closing call-to-action band. */
export function CtaBand({
  title,
  lead,
  children,
  tone = 'ink',
}: {
  title: string;
  lead: string;
  children: ReactNode;
  tone?: BandTone;
}) {
  return (
    <Band tone={tone} labelledBy="cta-title">
      <Container className="grid gap-8 py-14 sm:py-20 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div>
          <h2 id="cta-title" className="text-h1">
            {title}
          </h2>
          <p className="mt-3 max-w-xl text-pretty text-muted-foreground">{lead}</p>
        </div>
        <div className="flex flex-wrap gap-3 lg:justify-end">{children}</div>
      </Container>
    </Band>
  );
}
