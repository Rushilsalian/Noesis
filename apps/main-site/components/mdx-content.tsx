import type { ReactNode } from 'react';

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

/** Lightweight, deterministic MDX/Markdown body renderer for trusted local content files. */
export function MdxBody({ content, className }: { content: string; className?: string }) {
  if (!content.trim()) return null;
  const blocks = content.split(/\r?\n\r?\n/);

  return (
    <div className={className ?? 'space-y-4 text-pretty text-muted-foreground'}>
      {blocks.map((block, idx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        if (trimmed.startsWith('### ')) {
          return (
            <h3 key={idx} className="pt-2 text-h3 font-semibold text-foreground">
              {renderInline(trimmed.slice(4))}
            </h3>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h2 key={idx} className="pt-3 font-display text-h2 font-medium text-foreground">
              {renderInline(trimmed.slice(3))}
            </h2>
          );
        }
        const lines = trimmed.split(/\r?\n/);
        if (lines.every((l) => l.trim().startsWith('- '))) {
          return (
            <ul key={idx} className="list-disc space-y-2 pl-5">
              {lines.map((l, li) => (
                <li key={li}>{renderInline(l.trim().slice(2))}</li>
              ))}
            </ul>
          );
        }
        return <p key={idx}>{renderInline(lines.join(' '))}</p>;
      })}
    </div>
  );
}

