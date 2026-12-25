/** Small fixture index and FAQs shared by the assistant unit tests. */
import type { AssistantIndex, FaqEntry, IndexChunk } from './schemas';

type ChunkInit = Pick<IndexChunk, 'url' | 'anchor' | 'title' | 'text'> & Partial<IndexChunk>;

function chunk(i: number, init: ChunkInit): IndexChunk {
  return {
    id: `${init.url}#${init.anchor ?? ''}:${i}`,
    product: null,
    lab: false,
    kind: 'product',
    tokens: init.text.split(/\s+/).length,
    ...init,
  };
}

export const fixtureFaqs: FaqEntry[] = [
  {
    id: 'lineage-upload',
    questions: ['Does Lineage upload my database schema?', 'Is my data sent anywhere when I scan?'],
    answer: 'No. The Lineage CLI never uploads anything unless you run the explicit share command.',
    source: { url: '/products/lineage', anchor: 'faq-does-lineage-upload', title: 'Lineage FAQ' },
    product: 'lineage',
  },
  {
    id: 'embed-tenant',
    questions: ['How does Embed isolate tenants?', 'How is tenant data separated between customers?'],
    answer: 'The tenant filter comes from a verified embed token and is applied on the server for every query.',
    source: { url: '/products/embed', anchor: 'faq-how-does-embed-isolate-tenants', title: 'Embed FAQ' },
    product: 'embed',
  },
  {
    id: 'gitql-beta',
    questions: ['What is in the GitQL beta?', 'Can I try GitQL now?'],
    answer: 'The Git-first CLI workflow on four engines. Join the waitlist for access.',
    source: { url: '/products/gitql', anchor: 'faq-what-is-in-the-beta', title: 'GitQL FAQ' },
    product: 'gitql',
  },
  {
    id: 'atlas-access',
    questions: ['Can I use Atlas?'],
    answer: 'Atlas is a research preview and access is invite-only.',
    source: { url: '/products/atlas', anchor: null, title: 'Atlas' },
    product: 'atlas',
  },
];

export const fixtureChunks: IndexChunk[] = [
  ...fixtureFaqs.map((f, i) =>
    chunk(0, {
      url: f.source.url,
      anchor: f.source.anchor,
      title: f.source.title,
      text: `${f.questions.join(' ')} ${f.answer}`,
      kind: 'faq',
      faqId: f.id,
      product: f.product,
      lab: f.product === 'atlas',
      id: `faq-${i}`,
    }),
  ),
  chunk(0, {
    url: '/products/lineage',
    anchor: 'feature-column-level-lineage',
    title: 'Lineage: column-level lineage',
    product: 'lineage',
    text: 'Lineage maps tables, views and stored procedures in SQL Server and PostgreSQL down to the column.',
  }),
  chunk(0, {
    url: '/products/atlas',
    anchor: 'problem',
    title: 'Atlas',
    product: 'atlas',
    lab: true,
    text: 'Atlas maps tables of real-estate prices across the Mumbai region with a map of micro-markets and tables of prices.',
  }),
  chunk(0, {
    url: '/pricing',
    anchor: 'plan-starter',
    title: 'Embed Starter plan',
    product: 'embed',
    kind: 'pricing',
    text: 'Embed Starter plan: monthly price in INR paid by UPI. Up to 10 dashboards.',
  }),
  chunk(0, {
    url: '/products/embed',
    anchor: 'feature-branding',
    title: 'Embed: branding',
    product: 'embed',
    text: 'Embed dashboards use your branding and colours and the price of white label is included in paid plans.',
  }),
  chunk(0, {
    url: '/about',
    anchor: 'meaning',
    title: 'What Noesis means.',
    kind: 'page',
    text: 'Noesis is Greek for pure understanding, grasping something complex directly and clearly.',
  }),
];

export const fixtureIndex: AssistantIndex = {
  version: 1,
  chunker: 'v1',
  sourceHash: 'a'.repeat(64),
  model: null,
  chunks: fixtureChunks,
  vectors: null,
  scales: null,
  faqVectors: null,
};
