'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { installFlows } from '../../content/assistant/install-flows';
import { installSnippets } from '../../content/snippets';
import { getNode } from '../../lib/assistant/install-flow';
import type { ExternalLink, InstallNode, InstallProduct, SourceRef } from '../../lib/assistant/schemas';
import { hrefFor } from './answer-card';
import { CopyButton } from './copy-button';

const PRODUCTS: readonly { id: InstallProduct; name: string; note: string }[] = [
  { id: 'lineage', name: 'Lineage', note: 'CLI, MCP server or Claude skill' },
  { id: 'gitql', name: 'GitQL', note: 'Beta' },
  { id: 'embed', name: 'Embed', note: 'React or web component' },
];

const optionButton =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-left text-sm text-pretty text-foreground hover:bg-muted';
const quietButton =
  'inline-flex min-h-8 items-center rounded-md px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground';

function isExternal(link: SourceRef | ExternalLink): link is ExternalLink {
  return 'href' in link;
}

function LinkItem({ link, onNavigate }: { link: SourceRef | ExternalLink; onNavigate: () => void }) {
  const cls = 'inline-flex min-h-6 items-center text-sm font-medium text-primary underline-offset-4 hover:underline';
  if (isExternal(link)) {
    return (
      <a href={link.href} target="_blank" rel="noopener noreferrer" className={cls}>
        {link.title}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={hrefFor(link)} onClick={onNavigate} className={cls}>
      {link.title}
    </Link>
  );
}

function Snippets({ ids, numbered = false }: { ids: readonly string[]; numbered?: boolean }) {
  return (
    <div className="space-y-3">
      {ids.map((id, i) => {
        const snippet = installSnippets[id];
        if (!snippet) return null;
        return (
          <figure key={id} className="min-w-0 overflow-hidden rounded-lg border border-border bg-background">
            <figcaption className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5 font-mono text-caption text-muted-foreground">
              <span className="truncate" title={snippet.label}>
                {numbered ? `${i + 1}. ` : ''}
                {snippet.label}
              </span>
              <CopyButton text={snippet.code} label={snippet.label} />
            </figcaption>
            <pre tabIndex={0} className="overflow-x-auto p-3 text-caption leading-relaxed">
              <code>{snippet.code}</code>
            </pre>
          </figure>
        );
      })}
    </div>
  );
}

function Step({
  node,
  go,
  onNavigate,
}: {
  node: InstallNode;
  go: (id: string) => void;
  onNavigate: () => void;
}) {
  switch (node.kind) {
    case 'choice':
      return (
        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">{node.prompt}</p>
          <ul className="space-y-2">
            {node.options.map((o) => (
              <li key={o.label}>
                <button type="button" className={optionButton} onClick={() => go(o.next)}>
                  {o.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      );
    case 'commands':
      return (
        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">{node.title}</p>
          {node.steps ? (
            <ul className="list-disc space-y-1.5 pl-4 text-sm text-pretty text-muted-foreground">
              {node.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          ) : null}
          <Snippets ids={node.snippetIds} numbered={node.snippetIds.length > 1} />
          {node.links ? (
            <ul className="space-y-1">
              {node.links.map((l) => (
                <li key={l.href}>
                  <LinkItem link={l} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          ) : null}
          {node.note ? <p className="text-sm text-pretty text-muted-foreground">{node.note}</p> : null}
          <button
            type="button"
            onClick={() => go(node.next)}
            className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            {node.action ?? 'I have run it'}
          </button>
        </div>
      );
    case 'verify':
      return (
        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">{node.prompt}</p>
          <ul className="space-y-2">
            <li>
              <button type="button" className={optionButton} onClick={() => go(node.ok)}>
                It worked
              </button>
            </li>
            {node.problems.map((p) => (
              <li key={p.label}>
                <button type="button" className={optionButton} onClick={() => go(p.next)}>
                  {p.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      );
    case 'fix':
      return (
        <div className="space-y-3">
          <p className="text-sm text-pretty text-foreground">{node.text}</p>
          {node.snippetIds ? <Snippets ids={node.snippetIds} /> : null}
          {node.link ? <LinkItem link={node.link} onNavigate={onNavigate} /> : null}
          <div>
            <button
              type="button"
              onClick={() => go(node.next)}
              className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Check again
            </button>
          </div>
        </div>
      );
    case 'done':
      return (
        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">{node.text ?? 'You are set up.'}</p>
          <ul className="space-y-1">
            {node.links.map((l) => (
              <li key={isExternal(l) ? l.href : hrefFor(l)}>
                <LinkItem link={l} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      );
  }
}

function Stepper({
  product,
  onChangeProduct,
  onNavigate,
}: {
  product: InstallProduct;
  onChangeProduct: () => void;
  onNavigate: () => void;
}) {
  const flow = installFlows[product];
  const [trail, setTrail] = useState<string[]>([flow.start]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const currentId = trail[trail.length - 1] ?? flow.start;

  let node: InstallNode | undefined;
  try {
    node = getNode(flow, currentId);
  } catch {
    node = undefined;
  }

  // Move focus to the new step so keyboard and screen reader users land on it.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [currentId]);

  const meta = PRODUCTS.find((p) => p.id === product);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3
          ref={headingRef}
          tabIndex={-1}
          data-autofocus=""
          className="font-mono text-caption uppercase tracking-[0.12em] text-muted-foreground outline-offset-4"
        >
          Install {meta?.name ?? product}
          {trail.length > 1 ? ` · step ${trail.length}` : ''}
        </h3>
        <button type="button" className={quietButton} onClick={onChangeProduct}>
          Change product
        </button>
      </div>

      {node ? (
        <Step node={node} go={(id) => setTrail((t) => [...t, id])} onNavigate={onNavigate} />
      ) : (
        <p className="text-sm text-muted-foreground">This step is unavailable. Restart the helper to try again.</p>
      )}

      <div className="flex gap-2 border-t border-border pt-3">
        <button
          type="button"
          className={quietButton}
          disabled={trail.length < 2}
          onClick={() => setTrail((t) => t.slice(0, -1))}
        >
          Back
        </button>
        <button type="button" className={quietButton} disabled={trail.length < 2} onClick={() => setTrail([flow.start])}>
          Restart
        </button>
      </div>
    </div>
  );
}

export function InstallTab({
  product,
  onProductChange,
  onNavigate,
}: {
  product: InstallProduct | null;
  onProductChange: (product: InstallProduct | null) => void;
  onNavigate: () => void;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      {product ? (
        <Stepper key={product} product={product} onChangeProduct={() => onProductChange(null)} onNavigate={onNavigate} />
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-pretty text-muted-foreground">
            Pick a product and I will walk you through the exact commands, one step at a time.
          </p>
          <ul className="space-y-2">
            {PRODUCTS.map((p, i) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={optionButton}
                  data-autofocus={i === 0 ? '' : undefined}
                  onClick={() => onProductChange(p.id)}
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="block text-caption text-muted-foreground">{p.note}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
