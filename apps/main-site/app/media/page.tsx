import { Container, PageHero } from '../../components/blocks';
import { MediaBento } from '../../components/media-bento';
import { pageMetadata } from '../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/media',
  'Media',
  'Official Noesis profiles on LinkedIn, X, Instagram, Medium and Product Hunt.',
);

export default function MediaPage() {
  return (
    <>
      <PageHero
        title="Follow what we build."
        lead="These are the official Noesis profiles. Read the long version on Medium, or keep up wherever you already scroll."
      />
      <section aria-label="Noesis profiles" className="border-b border-border py-14 sm:py-20">
        <Container>
          <MediaBento />
        </Container>
      </section>
    </>
  );
}
