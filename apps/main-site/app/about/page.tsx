import { STUDIO_DESCRIPTION, STUDIO_PRINCIPLES, STUDIO_TAGLINE } from '@noesis/shared';
import { ButtonLink, CtaBand, PageHero, Section } from '../../components/blocks';
import { pageMetadata } from '../../components/seo';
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
        eyebrow="About Noesis"
        title={STUDIO_TAGLINE}
        lead={STUDIO_DESCRIPTION}
      />

      <Section id="meaning" eyebrow="The name" title="What Noesis means.">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
          <div className="space-y-5 text-lg text-pretty text-muted-foreground">
            <p>
              <strong className="font-semibold text-foreground">Noesis</strong> is Greek for pure understanding —
              grasping something complex directly and clearly.
            </p>
            <p>
              Each product solves one specific problem well. Our core products work on the databases teams already run:
              Lineage maps legacy SQL Server and PostgreSQL logic, GitQL puts schemas under Git-style version control,
              and Embed shares tenant-isolated dashboards with your customers.
            </p>
            <p>
              Everything else we are building lives in Noesis Lab, labelled as research and development until it is
              ready.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 sm:p-7">
            <p className="font-mono text-caption uppercase tracking-wider text-primary">Endorsed brand model</p>
            <h3 className="mt-2 text-h3 font-semibold text-foreground">&lt;Product&gt; by Noesis</h3>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              Every product carries its own short name and is backed by Noesis. Core products:{' '}
              {core.map((p) => p.name).join(', ')}. In Noesis Lab: {lab.map((p) => p.name).join(', ')}.
            </p>
          </div>
        </div>
      </Section>

      <Section id="principles" tone="muted" eyebrow="Shared principles" title="How we build.">
        <ol className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2 lg:grid-cols-3">
          {STUDIO_PRINCIPLES.map((p, i) => (
            <li key={p.title} className="flex flex-col gap-2 bg-card p-6 sm:p-7">
              <span aria-hidden="true" className="font-mono text-caption text-primary">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="text-h3 font-semibold">{p.title}</h3>
              <p className="text-sm text-pretty text-muted-foreground">{p.body}</p>
            </li>
          ))}
        </ol>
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
