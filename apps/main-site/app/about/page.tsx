import { STUDIO_DESCRIPTION, STUDIO_PRINCIPLES, STUDIO_TAGLINE } from '@noesis/shared';
import { ButtonLink, CtaBand, PageHero, Section } from '../../components/blocks';
import { pageMetadata } from '../../components/seo';
import { aboutMeaningParagraphs } from '../../content/pages';
import { getCoreProducts, getLabProducts } from '../../lib/registry';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/about',
  'About',
  'What Noesis means, the product studio model, shared principles, and founder note.',
);

export default function AboutPage() {
  const core = getCoreProducts();
  const lab = getLabProducts();

  return (
    <>
      <PageHero
        title={STUDIO_TAGLINE}
        lead={STUDIO_DESCRIPTION}
      />

      <Section id="meaning" title="What Noesis means.">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
          <div className="space-y-5 text-lg text-pretty text-muted-foreground">
            {aboutMeaningParagraphs.map((text, i) => (
              <p key={text}>
                {i === 0 ? (
                  <>
                    <strong className="font-semibold text-foreground">Noesis</strong>
                    {text.slice('Noesis'.length)}
                  </>
                ) : (
                  text
                )}
              </p>
            ))}
          </div>
          <div className="self-start rounded-lg bg-muted p-6 sm:p-7">
            <h3 className="text-h3">&lt;Product&gt; by Noesis</h3>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              Every product carries its own short name and is backed by Noesis. Core products:{' '}
              {core.map((p) => p.name).join(', ')}. In Noesis Lab: {lab.map((p) => p.name).join(', ')}.
            </p>
          </div>
        </div>
      </Section>

      <Section id="principles" tone="muted" title="How we build.">
        <ul className="grid gap-x-16 md:grid-cols-2">
          {STUDIO_PRINCIPLES.map((p) => (
            <li key={p.title} className="border-t border-input py-6">
              <h3 className="text-h3 font-semibold">{p.title}</h3>
              <p className="mt-1.5 text-pretty text-muted-foreground">{p.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <CtaBand
        title="See what we are building."
        lead="Explore the core products, or see what is in research and development in Noesis Lab."
      >
        <ButtonLink href="/products" arrow>
          Explore products
        </ButtonLink>
        <ButtonLink href="/lab" variant="secondary">
          Noesis Lab
        </ButtonLink>
      </CtaBand>
    </>
  );
}
