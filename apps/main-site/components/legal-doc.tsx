import type { ReactNode } from 'react';
import { PageHero, Section } from './blocks';
import { siteConfig } from '../lib/site-config';

export interface LegalDocProps {
  title: string;
  lead: string;
  children: ReactNode;
}

export function LegalDoc({ title, lead, children }: LegalDocProps) {
  return (
    <>
      <PageHero eyebrow="Legal (Draft)" title={title} lead={lead} />
      <Section id="document" eyebrow="Document" title="Terms &amp; disclosures">
        <div className="mb-8 rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
          <strong className="text-foreground">Draft notice:</strong> Entity registration details and legal counsel
          review are pending finalization. Questions or Data Principal requests can be sent via{' '}
          <a href={siteConfig.contact.href} className="font-medium text-foreground underline underline-offset-4">
            {siteConfig.contact.label}
          </a>
          .
        </div>
        <div className="max-w-prose space-y-6 text-base leading-7 text-foreground">{children}</div>
      </Section>
    </>
  );
}

