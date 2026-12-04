import { ButtonLink, PageHero, Section } from '../../components/blocks';
import { pageMetadata } from '../../components/seo';
import { contactPage } from '../../content/marketing';
import { siteConfig } from '../../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/contact', contactPage.title, contactPage.description);

export default function ContactPage() {
  const c = siteConfig.contact;
  return (
    <>
      <PageHero title="Contact" lead={contactPage.lead} />
      <Section title="Reach us" alt>
        <ButtonLink href={c.href} external={c.kind !== 'email'}>
          {c.kind === 'github' ? 'Open an issue on GitHub' : c.label}
        </ButtonLink>
        <p className="mt-4 text-sm text-muted-foreground">{contactPage.note}</p>
      </Section>
    </>
  );
}
