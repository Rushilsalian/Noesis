import { STUDIO_DESCRIPTION, STUDIO_PRINCIPLES, STUDIO_TAGLINE } from '@noesis/shared';
import { ButtonLink, CtaBand, PageHero, Section } from '../../components/blocks';
import { pageMetadata } from '../../components/seo';
import { getBrandRegistry } from '../../lib/registry';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/about',
  'About',
  'What Noesis means, the product studio model, shared principles, and founder note.',
);

export default function AboutPage() {
  const registry = getBrandRegistry();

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
              Each product in the studio solves one specific problem well: mapping legacy SQL Server logic, embedding
              tenant-isolated dashboards, exploring source-cited property markets, repairing third-party API breakages,
              steering live AI agents as a team, or hosting small software without enterprise overhead.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 sm:p-7">
            <p className="font-mono text-caption uppercase tracking-wider text-primary">Endorsed brand model</p>
            <h3 className="mt-2 text-h3 font-semibold text-foreground">&lt;Product&gt; by Noesis</h3>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              Every product carries its own short name and is backed by Noesis across {registry.families.length} families:{' '}
              {registry.families.map((f) => f.name).join(', ')}.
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

      <Section id="founder-note" eyebrow="Founder note" title="A note from the studio.">
        <div className="max-w-3xl rounded-xl border border-dashed border-border bg-card p-6 sm:p-8">
          <p className="font-mono text-caption uppercase tracking-wider text-muted-foreground">
            Founder note — awaiting final text
          </p>
          <p className="mt-3 text-pretty text-muted-foreground">
            [Founder note will appear here once finalized.]
          </p>
        </div>
      </Section>

      <CtaBand
        title="See what we are building."
        lead="Explore our live products or join the early-access waitlist for upcoming studio releases."
      >
        <ButtonLink href="/products" arrow>
          Explore products
        </ButtonLink>
        <ButtonLink href="/contact" variant="secondary">
          Contact
        </ButtonLink>
      </CtaBand>
    </>
  );
}
