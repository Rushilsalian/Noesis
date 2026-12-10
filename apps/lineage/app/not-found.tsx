import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@noesis/ui/components/button';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { Brand } from '../components/brand';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex h-12 items-center justify-between border-b bg-card px-4">
        <Brand />
        <ThemeToggle />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col items-start justify-center gap-4 px-4 py-12">
        <p className="font-mono text-caption tracking-wide text-muted-foreground uppercase">404</p>
        <h1 className="text-h1 text-foreground">Page not found</h1>
        <p className="text-muted-foreground">This page does not exist, or you do not have access to it.</p>
        <Button asChild size="lg">
          <Link href="/">
            <ArrowLeft aria-hidden="true" />
            Back to home
          </Link>
        </Button>
      </main>
    </div>
  );
}
