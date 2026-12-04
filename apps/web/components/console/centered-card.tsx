import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@noesis/ui/components/card';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';

/** Centred-card page frame for the public and one-off screens (landing, sign-in, new workspace, CLI). */
export function CenteredCard({
  title,
  description,
  children,
  wide = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  /** 42rem instead of 24rem, for list content. */
  wide?: boolean;
}): ReactNode {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#main"
        className="sr-only rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to content
      </a>
      <header className="flex h-12 items-center justify-between px-4">
        <span className="text-sm font-semibold tracking-tight">Noesis</span>
        <ThemeToggle />
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 items-center justify-center px-4 py-8 focus:outline-none">
        <Card className={`w-full gap-5 ${wide ? 'max-w-2xl' : 'max-w-sm'}`}>
          <CardHeader>
            <CardTitle>
              <h1 className="text-h2 leading-tight">{title}</h1>
            </CardTitle>
            {description ? <CardDescription>{description}</CardDescription> : null}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </main>
    </div>
  );
}
