import type { ReactNode } from 'react';

export function H1({ children }: { children: ReactNode }) {
  return <h1 className="text-3xl font-semibold tracking-tight">{children}</h1>;
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-10 scroll-mt-6 text-xl font-semibold tracking-tight">
      {children}
    </h2>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="mt-3 leading-7">{children}</p>;
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-lg text-muted-foreground">{children}</p>;
}

export function Ul({ children }: { children: ReactNode }) {
  return <ul className="mt-3 list-disc space-y-1.5 pl-6 leading-7">{children}</ul>;
}

export function Ol({ children }: { children: ReactNode }) {
  return <ol className="mt-3 list-decimal space-y-1.5 pl-6 leading-7">{children}</ol>;
}

export function C({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-card px-1 py-0.5 font-mono text-[0.9em] break-words">
      {children}
    </code>
  );
}

/** Focusable so keyboard users can scroll long lines. Content is always a literal string. */
export function CodeBlock({ title, children }: { title?: string; children: string }) {
  return (
    <figure className="mt-4">
      {title ? <figcaption className="mb-1 text-xs text-muted-foreground">{title}</figcaption> : null}
      <pre
        tabIndex={0}
        className="overflow-x-auto rounded-md border border-border bg-card p-4 font-mono text-sm leading-6 focus-visible:outline-2 focus-visible:outline-primary"
      >
        <code>{children}</code>
      </pre>
    </figure>
  );
}

export function Callout({
  tone = 'note',
  title,
  children,
}: {
  tone?: 'note' | 'warning';
  title: string;
  children: ReactNode;
}) {
  const border = tone === 'warning' ? 'border-danger' : 'border-primary';
  return (
    <aside role="note" className={`mt-4 rounded-md border-l-4 ${border} bg-card p-4`}>
      <p className="font-medium">{title}</p>
      <div className="mt-1 leading-7">{children}</div>
    </aside>
  );
}

export function Table({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: ReactNode[][];
}) {
  return (
    <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border">
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-border align-top">
              {row.map((cell, j) => (
                <td key={j} className="py-2 pr-4 leading-6">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
