import Link from 'next/link';
import { Container, PageHero } from '../../components/blocks';
import { MdxBody } from '../../components/mdx-content';
import { pageMetadata } from '../../components/seo';
import { getBrandRegistry, getProductBySlug } from '../../lib/registry';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/changelog',
  'Changelog',
  'Studio releases, product launches, and brand updates across Noesis.',
);

export default function ChangelogPage() {
  const registry = getBrandRegistry();

  return (
    <>
      <PageHero
        eyebrow="Changelog"
        title="Studio releases and updates."
        lead="Product milestones, new capabilities, and platform updates tagged by product."
      />
      <section aria-label="Changelog entries" className="py-16 sm:py-24">
        <Container narrow>
          <ol className="space-y-12">
            {registry.changelog.map((entry) => (
              <li key={entry.slug} className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time dateTime={entry.date} className="font-mono text-caption text-muted-foreground">
                    {entry.date}
                  </time>
                  <div className="flex flex-wrap gap-1.5">
                    {entry.products.map((slug) => {
                      const prod = getProductBySlug(slug, registry);
                      return (
                        <Link
                          key={slug}
                          href={`/products/${slug}`}
                          className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-caption text-muted-foreground hover:text-foreground"
                        >
                          {prod?.name ?? slug}
                        </Link>
                      );
                    })}
                  </div>
                </div>
                <h2 className="mt-4 font-display text-h2 font-medium text-foreground">{entry.title}</h2>
                <p className="mt-2 text-base text-pretty text-muted-foreground">{entry.summary}</p>
                {entry.body ? (
                  <div className="mt-6 border-t border-border pt-6">
                    <MdxBody content={entry.body} />
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </Container>
      </section>
    </>
  );
}

