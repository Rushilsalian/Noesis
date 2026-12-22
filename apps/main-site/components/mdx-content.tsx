import type { ReactNode } from 'react';
import { headingId, parseMarkdown, type MarkdownBlock } from '../lib/markdown';

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-foreground">
          {renderInline(token.slice(2, -2))}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key++} className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-small text-foreground">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m) {
        nodes.push(
          <a key={key++} href={m[2]} className="text-primary underline underline-offset-4 hover:no-underline">
            {m[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }
    last = match.index + token.length;
  }
  if (last < text.length) {
    nodes.push(text.slice(last));
  }
  return nodes;
}

function Block({ block, headingIds }: { block: MarkdownBlock; headingIds: boolean }) {
  switch (block.type) {
    case 'heading': {
      const id = headingIds ? headingId(block.text) : undefined;
      return block.level === 2 ? (
        <h2 id={id} className="scroll-mt-20 pt-3 font-display text-h2 font-medium text-foreground">
          {renderInline(block.text)}
        </h2>
      ) : (
        <h3 id={id} className="scroll-mt-20 pt-2 text-h3 font-semibold text-foreground">
          {renderInline(block.text)}
        </h3>
      );
    }
    case 'paragraph':
      return <p>{renderInline(block.text)}</p>;
    case 'code':
      return (
        <pre
          tabIndex={0}
          className="overflow-x-auto rounded-xl border border-border bg-card p-5 font-mono text-small leading-relaxed text-foreground"
        >
          <code>{block.code}</code>
        </pre>
      );
    case 'list': {
      const items = block.items.map((item, i) => (
        <li key={i} className="space-y-3">
          {item.blocks.map((b, j) =>
            b.type === 'paragraph' && j === 0 ? (
              <span key={j}>{renderInline(b.text)}</span>
            ) : (
              <Block key={j} block={b} headingIds={false} />
            ),
          )}
        </li>
      ));
      return block.ordered ? (
        <ol className="list-decimal space-y-2 pl-6">{items}</ol>
      ) : (
        <ul className="list-disc space-y-2 pl-5">{items}</ul>
      );
    }
    case 'table':
      return (
        <div tabIndex={0} role="group" aria-label="Table" className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-small">
            <thead className="bg-muted/60 text-foreground">
              <tr>
                {block.head.map((cell, i) =>
                  cell ? (
                    <th key={i} scope="col" className="px-4 py-2.5 font-semibold">
                      {renderInline(cell)}
                    </th>
                  ) : (
                    <td key={i} className="px-4 py-2.5" />
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i} className="border-t border-border align-top">
                  {row.map((cell, j) => (
                    <td key={j} className="px-4 py-2.5">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'quote':
      return (
        <blockquote className="space-y-3 border-l-2 border-border pl-4">
          {block.blocks.map((b, i) => (
            <Block key={i} block={b} headingIds={false} />
          ))}
        </blockquote>
      );
  }
}

/** Deterministic Markdown body renderer for trusted local content files. */
export function MdxBody({
  content,
  className,
  headingIds = false,
}: {
  content: string;
  className?: string;
  headingIds?: boolean;
}) {
  const blocks = parseMarkdown(content);
  if (blocks.length === 0) return null;
  return (
    <div className={className ?? 'space-y-4 text-pretty text-muted-foreground'}>
      {blocks.map((block, i) => (
        <Block key={i} block={block} headingIds={headingIds} />
      ))}
    </div>
  );
}
