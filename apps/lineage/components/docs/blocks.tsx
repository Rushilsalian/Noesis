import { Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@noesis/ui/components/alert';
import { CopyButton } from './copy-button';

export function H1({ children }: { children: ReactNode }) {
  return <h1 className="text-h1 text-balance">{children}</h1>;
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="group mt-12 scroll-mt-20 [overflow-wrap:anywhere] border-t pt-8 text-h2">
      {children}
      <a
        href={`#${id}`}
        aria-label={`Link to ${typeof children === 'string' ? children : id}`}
        className="ml-2 rounded-sm text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring group-hover:opacity-100"
      >
        #
      </a>
    </h2>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="max-w-[72ch] mt-4 leading-7">{children}</p>;
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="max-w-[72ch] mt-4 text-lg leading-8 text-muted-foreground">{children}</p>;
}

export function Ul({ children }: { children: ReactNode }) {
  return <ul className="max-w-[72ch] mt-4 list-disc space-y-2 pl-6 leading-7 marker:text-muted-foreground">{children}</ul>;
}

export function Ol({ children }: { children: ReactNode }) {
  return <ol className="max-w-[72ch] mt-4 list-decimal space-y-2 pl-6 leading-7 marker:text-muted-foreground">{children}</ol>;
}

export function C({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-sm border bg-muted px-1.5 py-0.5 font-mono text-[0.875em] break-words">
      {children}
    </code>
  );
}

/** Content is always a literal string. The scroll area is focusable so keyboard users can reach long lines. */
export function CodeBlock({ title, children }: { title?: string; children: string }) {
  return (
    <figure className="mt-5 overflow-hidden rounded-md border bg-muted">
      <div className="flex min-h-10 items-center justify-between gap-3 border-b px-3 py-1.5">
        <figcaption className="truncate font-mono text-xs text-muted-foreground">{title ?? 'code'}</figcaption>
        <CopyButton text={children} />
      </div>
      <pre
        tabIndex={0}
        aria-label={title ? `${title} code` : 'Code'}
        className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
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
  const Icon = tone === 'warning' ? TriangleAlert : Info;
  return (
    <Alert role="note" variant={tone === 'warning' ? 'destructive' : 'default'} className="mt-5">
      <Icon aria-hidden />
      <AlertTitle className="line-clamp-none">{title}</AlertTitle>
      <AlertDescription className="text-foreground">
        <div className="max-w-[72ch] leading-relaxed">{children}</div>
      </AlertDescription>
    </Alert>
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
    <div
      className="mt-5 overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted">
          <tr className="border-b">
            {head.map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b align-top last:border-b-0">
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2 leading-6">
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
