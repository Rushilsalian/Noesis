import { ButtonLink, CtaBand, PageHero, Section } from '../../components/blocks';
import { LAB_DESCRIPTION } from '../../components/lab';
import { ProductCard } from '../../components/product-card';
import { pageMetadata } from '../../components/seo';
import { getLabProducts } from '../../lib/registry';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/lab',
  'Noesis Lab',
  'Research and development projects at Noesis: Atlas, Terra, Nook, Patchwire and Tandem. Not for production use.',
);

const LAB_RULES = [
  {
    title: 'Stage comes from the repository',
    body: 'Each project shows the stage its own codebase is at (design, prototype or research preview), not a launch date.',
  },
  {
    title: 'Deployed does not mean ready',
    body: 'Some Lab projects run a public preview so we can learn from real use. Previews can change, lose data or be switched off.',
  },
  {
    title: 'Same principles as the core',
    body: 'Lab work follows the studio rules: your data stays yours, provenance by default, and people approve what agents propose.',
  },
  {
    title: 'Graduation is earned',
    body: 'A project leaves the Lab when it is hardened, reviewed for security and in use with design partners.',
  },
] as const;

export default function LabPage() {
  const products = getLabProducts();

  return (
    <>
      <PageHero
        eyebrow="Noesis Lab"
        title="Research and development, in the open."
        lead={LAB_DESCRIPTION}
        actions={
          <>
            <ButtonLink href="/products" arrow>
              See the core products
            </ButtonLink>
            <ButtonLink href="/changelog" variant="secondary">
              Read changelog
            </ButtonLink>
          </>
        }
      />

      <Section
        id="lab-projects"
        eyebrow={`${products.length} projects in R&D`}
        title="What we are building next."
        lead="Follow a project to get an email when it moves out of the Lab. We send nothing else."
      >
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <li key={p.slug} className="flex">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </Section>

      <Section id="how-the-lab-works" tone="muted" eyebrow="How the Lab works" title="Honest about what is ready.">
        <ol className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2">
          {LAB_RULES.map((rule, i) => (
            <li key={rule.title} className="flex flex-col gap-2 bg-card p-6 sm:p-7">
              <span aria-hidden="true" className="font-mono text-caption text-primary">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="text-h3 font-semibold">{rule.title}</h3>
              <p className="text-sm text-pretty text-muted-foreground">{rule.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <CtaBand
        title="Need something that works today?"
        lead="Map a legacy database with Lineage, version-control your schema with GitQL, or ship customer dashboards with Embed."
      >
        <ButtonLink href="/products" arrow>
          Explore core products
        </ButtonLink>
        <ButtonLink href="/contact" variant="secondary">
          Contact
        </ButtonLink>
      </CtaBand>
    </>
  );
}
