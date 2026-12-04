import Link from 'next/link';
import type { ReactNode } from 'react';
import { DocsNav } from '../../components/docs/docs-nav';

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <header className="mb-8 flex items-center justify-between border-b border-border pb-4">
        <Link href="/" className="font-semibold">
          Noesis
        </Link>
        <span className="text-sm text-muted-foreground">Documentation</span>
      </header>
      <div className="flex flex-col gap-8 md:flex-row">
        <DocsNav />
        <main id="main" className="min-w-0 max-w-3xl flex-1 pb-16">
          {children}
        </main>
      </div>
    </div>
  );
}
