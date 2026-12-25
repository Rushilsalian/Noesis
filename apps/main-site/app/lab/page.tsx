import { ButtonLink, CtaBand, PageHero, Section } from '../../components/blocks';
import { LAB_DESCRIPTION } from '../../components/lab';
import { ProductCard } from '../../components/product-card';
import { pageMetadata } from '../../components/seo';
import { labRules } from '../../content/pages';
import { getLabProducts } from '../../lib/registry';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/lab',
  'Noesis Lab',
  'Research and development projects at Noesis: Atlas, Terra, Nook, Patchwire and Tandem. Not for production use.',
);

export default function LabPage() {
  const products = getLabProducts();

  return (
    <>
      <PageHero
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

      <Section id="how-the-lab-works" tone="muted" title="Honest about what is ready.">
        <ul className="grid gap-x-16 md:grid-cols-2">
          {labRules.map((rule) => (
            <li key={rule.title} className="border-t border-input py-6">
              <h3 className="text-h3 font-semibold">{rule.title}</h3>
              <p className="mt-1.5 text-pretty text-muted-foreground">{rule.body}</p>
            </li>
          ))}
        </ul>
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
