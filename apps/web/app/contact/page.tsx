import type { Metadata } from 'next';
import { STUDIO_ORIGIN } from '../../lib/site';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  // The studio site on www is the canonical home of this page; the app-host copy must not compete with it.
  alternates: { canonical: `${STUDIO_ORIGIN}/contact` },
  title: 'Contact | Noesis',
  description: 'Get in touch with Noesis about any studio product, billing, or early access.',
};

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <header className="mb-12">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Contact</p>
        <h1 className="mt-3 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
          Contact
        </h1>
        <p className="mt-3 text-base text-muted-foreground sm:text-lg">
          Questions about Noesis products, workspace plans, or early access? Reach us here.
        </p>
      </header>

      <section aria-labelledby="reach-title">
        <div className="rounded-xl border border-border bg-card p-8 shadow-sm sm:p-10">
          <h2 id="reach-title" className="font-display text-2xl font-medium tracking-tight text-foreground">
            Reach us
          </h2>
          <p className="mt-3 text-pretty text-muted-foreground">
            Workspace support, enterprise questions, or feedback on any Noesis product.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="https://gravatar.com/usenoesis"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              <span>Gravatar profile</span>
              <span aria-hidden="true">↗</span>
            </a>
          </div>
          <p className="mt-6 border-t border-border pt-6 text-sm text-muted-foreground">
            Nothing you do on this page is tracked or stored by Noesis.
          </p>
        </div>
      </section>
    </main>
  );
}
