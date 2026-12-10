import { ButtonLink, Container, PageHero } from '../../components/blocks';
import { pageMetadata } from '../../components/seo';
import { getCoreProducts } from '../../lib/registry';
import { siteConfig } from '../../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/contact',
  'Contact',
  'Get in touch with Noesis about Lineage, GitQL, Embed, billing, the GitQL beta, or Noesis Lab.',
);

export default function ContactPage() {
  const c = siteConfig.contact;
  const productNames = getCoreProducts()
    .map((p) => p.name)
    .join(', ');

  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Contact"
        lead={`Questions about ${productNames}, workspace plans, the GitQL beta, or Noesis Lab? Reach us here.`}
      />
      <section aria-labelledby="reach-title" className="py-20 sm:py-28">
        <Container narrow>
          <div className="rounded-xl border border-border bg-card p-8 shadow-md sm:p-10">
            <h2 id="reach-title" className="font-display text-h1 font-medium tracking-tight">
              Reach us
            </h2>
            <p className="mt-3 text-pretty text-muted-foreground">
              Workspace support, enterprise questions, or feedback on any Noesis product.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href={c.href} external={c.kind !== 'email'} arrow>
                {c.kind === 'github' ? 'Open an issue on GitHub' : c.label}
              </ButtonLink>
              <ButtonLink href="https://gravatar.com/usenoesis" external variant="secondary" arrow>
                Gravatar profile
              </ButtonLink>
            </div>
            <p className="mt-6 border-t border-border pt-6 text-sm text-muted-foreground">
              Nothing you do on this page is tracked or stored by Noesis. For the GitQL beta or Noesis Lab updates,
              sign up directly on each product page.
            </p>
          </div>
        </Container>
      </section>
    </>
  );
}
