import { ButtonLink, Container, Section } from '../components/blocks';
import { ProductCard } from '../components/product-card';
import { pageMetadata } from '../components/seo';
import { webAppLinks } from '../lib/site-config';
import { fit, mission, principles, problems, products } from '../content/marketing';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/', null, mission.body);

export default function HomePage() {
  return (
    <>
      <section className="py-14 sm:py-24">
        <Container>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            {mission.headline}
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted-foreground">{mission.body}</p>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{mission.name}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href={webAppLinks.lineageViewer}>Open a lineage file</ButtonLink>
            <ButtonLink href="/embed" variant="secondary">
              Explore Noesis Embed
            </ButtonLink>
          </div>
        </Container>
      </section>

      <Section title="Why Noesis exists" alt>
        <ul className="grid gap-4 md:grid-cols-2">
          {problems.map((p) => (
            <li key={p} className="rounded-lg border border-border bg-background p-5">
              {p}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Products">
        <ul className="grid gap-4 md:grid-cols-2">
          {products.map((p) => (
            <li key={p.slug} className="flex">
              <div className="flex w-full">
                <ProductCard product={p} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-3xl text-muted-foreground">{fit}</p>
      </Section>

      <Section title="Principles" alt>
        <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {principles.map((p) => (
            <li key={p.title} className="rounded-lg border border-border bg-background p-5">
              <h3 className="font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{p.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Get started">
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={webAppLinks.console}>Open console</ButtonLink>
          <ButtonLink href={webAppLinks.embedDocs} variant="secondary">
            Embed documentation
          </ButtonLink>
          <ButtonLink href="/contact" variant="secondary">
            Contact
          </ButtonLink>
        </div>
      </Section>
    </>
  );
}
