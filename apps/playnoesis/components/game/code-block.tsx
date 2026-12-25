'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@noesis/ui/components/button';

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="overflow-hidden rounded-lg border bg-muted">
      <div className="flex items-center justify-between border-b px-3 py-1.5">
        <span className="font-mono text-caption text-muted-foreground">{label ?? 'shell'}</span>
        <Button variant="ghost" size="xs" onClick={copy} aria-label={`Copy ${label ?? 'code'}`}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-caption leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}
