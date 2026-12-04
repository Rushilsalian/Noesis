import { ButtonLink, Container, PageHero } from '../../components/blocks';
import { pageMetadata } from '../../components/seo';
import { contactPage } from '../../content/marketing';
import { siteConfig } from '../../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/contact', contactPage.title, contactPage.description);

export default function ContactPage() {
  const c = siteConfig.contact;
  return (
    <>
      <PageHero eyebrow="Contact" title="Contact" lead={contactPage.lead} />
      <section aria-labelledby="reach-title" className="py-20 sm:py-28">
        <Container narrow>
          <div className="rounded-xl border border-border bg-card p-8 shadow-md sm:p-10">
            <h2 id="reach-title" className="font-display text-h1 font-medium tracking-tight">
              Reach us
            </h2>
            <p className="mt-3 text-pretty text-muted-foreground">
              Lineage, Embed, Atlas or GitQL: plans, early access, or a question about your data.
            </p>
            <div className="mt-8">
              <ButtonLink href={c.href} external={c.kind !== 'email'} arrow>
                {c.kind === 'github' ? 'Open an issue on GitHub' : c.label}
              </ButtonLink>
            </div>
            <p className="mt-6 border-t border-border pt-6 text-sm text-muted-foreground">{contactPage.note}</p>
          </div>
        </Container>
      </section>
    </>
  );
}
