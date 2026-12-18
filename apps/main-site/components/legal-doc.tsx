import type { ReactNode } from 'react';
import type { LegalDocContent } from '../content/legal';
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


/** Renders `code` and [label](https://url) inside a legal paragraph; everything else is plain text. */
function InlineText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g);
  return (
    <>
      {parts.map((part, i) => {
        const code = /^`([^`]+)`$/.exec(part);
        if (code) {
          return (
            <code key={i} className="font-mono">
              {code[1]}
            </code>
          );
        }
        const link = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/.exec(part);
        if (link) {
          return (
            <a
              key={i}
              href={link[2]}
              className="font-medium text-primary underline-offset-4 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              {link[1]}
            </a>
          );
        }
        return part;
      })}
    </>
  );
}

/** A whole legal document from content/legal.ts, sections numbered in order, each with its anchor id. */
export function LegalDocument({ doc }: { doc: LegalDocContent }) {
  return (
    <LegalDoc title={doc.title} lead={doc.lead}>
      {doc.sections.map((s, i) => (
        <section key={s.anchor} id={s.anchor} className="scroll-mt-24 space-y-2">
          <h2 className="text-h3 font-semibold">
            {i + 1}. {s.title}
          </h2>
          {s.paragraphs.map((p) => (
            <p key={p.slice(0, 40)} className="text-muted-foreground">
              <InlineText text={p} />
            </p>
          ))}
        </section>
      ))}
    </LegalDoc>
  );
}
