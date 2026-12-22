import { GuideTopicSchema, type GuideTopic } from '@noesis/shared';
import { PageHero, Section } from '../../components/blocks';
import { GuideList } from '../../components/guide-list';
import { pageMetadata } from '../../components/seo';
import { getBrandRegistry } from '../../lib/registry';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/guides',
  'Guides: SQL Lineage, Embedded Analytics & Schema Change',
  'Practical guides for database teams: column-level lineage, safe schema changes, multi-tenant embedded analytics and SQL performance.',
);

const TOPICS: Record<GuideTopic, { title: string; lead: string }> = {
  lineage: {
    title: 'Data lineage and legacy databases',
    lead: 'Work out what depends on what in a database you did not write.',
  },
  'embedded-analytics': {
    title: 'Embedded analytics for SaaS',
    lead: 'Ship customer-facing dashboards without leaking one tenant to another.',
  },
  'schema-change': {
    title: 'Safe schema change',
    lead: 'Rename, retire and version database objects without breaking reports.',
  },
  sql: {
    title: 'SQL correctness and performance',
    lead: 'Common query problems, how to recognise them and how to fix them.',
  },
};

export default function GuidesPage() {
  const { guides } = getBrandRegistry();
  return (
    <>
      <PageHero
        eyebrow="Guides"
        title="Practical guides for database teams."
        lead="Column-level lineage, safe schema changes, multi-tenant analytics and the SQL problems that show up in every legacy database."
      />
      {GuideTopicSchema.options.map((topic, i) => {
        const entries = guides.filter((g) => g.topic === topic);
        if (entries.length === 0) return null;
        return (
          <Section
            key={topic}
            id={topic}
            tone={i % 2 === 1 ? 'muted' : 'default'}
            title={TOPICS[topic].title}
            lead={TOPICS[topic].lead}
          >
            <GuideList guides={entries} />
          </Section>
        );
      })}
    </>
  );
}
