import Link from 'next/link';
import type { ReactNode } from 'react';

export function Container({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return (
    <div className={`mx-auto px-4 sm:px-6 ${narrow ? 'max-w-3xl' : 'max-w-6xl'}`}>{children}</div>
  );
}

export function Section({
  title,
  children,
  alt,
}: {
  title: string;
  children: ReactNode;
  alt?: boolean;
}) {
  return (
    <section className={`py-12 sm:py-16 ${alt ? 'bg-card' : ''}`}>
      <Container>
        <h2 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h2>
        {children}
      </Container>
    </section>
  );
}

export function PageHero({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children?: ReactNode;
}) {
  return (
    <section className="py-12 sm:py-20">
      <Container>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">{lead}</p>
        {children ? <div className="mt-8 flex flex-wrap gap-3">{children}</div> : null}
      </Container>
    </section>
  );
}

export function ButtonLink({
  href,
  children,
  variant = 'primary',
  external,
}: {
  href: string;
  children: ReactNode;
  variant?: 'primary' | 'secondary';
  external?: boolean;
}) {
  const cls =
    variant === 'primary'
      ? 'bg-primary text-primary-foreground'
      : 'border border-border text-foreground hover:bg-card';
  const base = `inline-flex items-center rounded-md px-4 py-2 font-medium ${cls}`;
  if (external || href.startsWith('mailto:') || href.startsWith('https://')) {
    return (
      <a
        href={href}
        className={base}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={base}>
      {children}
    </Link>
  );
}

export function Bullets({ items }: { items: readonly string[] }) {
  return (
    <ul className="grid max-w-3xl gap-3">
      {items.map((t) => (
        <li key={t} className="flex gap-3">
          <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-sm font-medium text-muted-foreground">{label}</figcaption>
      <pre
        tabIndex={0}
        className="overflow-x-auto rounded-md border border-border bg-card p-4 text-sm"
      >
        <code>{code}</code>
      </pre>
    </figure>
  );
}
