/**
 * Contracts for "Ask Noesis", the on-site assistant (docs/specs/site-assistant.md §2).
 *
 * Main-site only: no other app or package uses these, and nothing crosses a network boundary.
 * Imported at build time, in tests and by the lazy panel chunk; never by the launcher.
 */
import { z } from 'zod';

const kebab = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be kebab-case');

/** Products the install helper covers (core products only). */
export const InstallProductSchema = z.enum(['lineage', 'gitql', 'embed']);
export type InstallProduct = z.infer<typeof InstallProductSchema>;

/** Key of `installSnippets` in content/snippets.ts. Resolution is checked by `validateInstallFlow`. */
export const SnippetIdSchema = kebab;
export type SnippetId = z.infer<typeof SnippetIdSchema>;

/** Link to where an answer lives on the site. */
export const SourceRefSchema = z.object({
  url: z.string().startsWith('/'),
  anchor: z.string().regex(/^[a-z0-9-]+$/).nullable(),
  title: z.string().min(1),
});
export type SourceRef = z.infer<typeof SourceRefSchema>;

export const ExternalLinkSchema = z.object({
  href: z.url({ protocol: /^https$/ }),
  title: z.string().min(1),
});
export type ExternalLink = z.infer<typeof ExternalLinkSchema>;

export const FaqActionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('install'), product: InstallProductSchema }),
  z.object({ kind: z.literal('contact') }),
]);
export type FaqAction = z.infer<typeof FaqActionSchema>;

export const FaqEntrySchema = z.object({
  id: kebab,
  /** Phrasings a visitor might use; all are indexed. */
  questions: z.array(z.string().min(3)).min(1).max(6),
  /** Plain text, no markdown. */
  answer: z.string().min(1).max(600),
  source: SourceRefSchema,
  /** Registry slug, or null for company-level answers. */
  product: z.string().nullable(),
  action: FaqActionSchema.optional(),
});
export type FaqEntry = z.infer<typeof FaqEntrySchema>;

export const ChunkKindSchema = z.enum(['faq', 'product', 'guide', 'pricing', 'page', 'llms']);
export type ChunkKind = z.infer<typeof ChunkKindSchema>;

export const IndexChunkSchema = z.object({
  /** `${url}#${anchor}:${n}` */
  id: z.string().min(1),
  title: z.string().min(1),
  url: z.string().startsWith('/'),
  anchor: z.string().nullable(),
  product: z.string().nullable(),
  /** From `isLabProduct`, never hand-written. */
  lab: z.boolean(),
  kind: ChunkKindSchema,
  /** For kind 'faq': the FaqEntry id the chunk was built from. */
  faqId: z.string().optional(),
  text: z.string().min(1).max(900),
  tokens: z.number().int().nonnegative(),
});
export type IndexChunk = z.infer<typeof IndexChunkSchema>;

export const ModelInfoSchema = z.object({
  id: z.string(),
  revision: z.string(),
  dims: z.literal(384),
  dtype: z.literal('q8'),
  pooling: z.literal('mean'),
  normalize: z.literal(true),
  /** Path segment for self-hosted assets: `/assistant/<assetVersion>/{models,ort}/`. First 8 hex of the model.lock.json hash. */
  assetVersion: z.string().regex(/^[a-f0-9]{8}$/),
});
export type ModelInfo = z.infer<typeof ModelInfoSchema>;

/** One row per FAQ phrasing (`FaqEntry.questions[i]`), embedded on their own so a query can match any phrasing. */
export const FaqVectorsSchema = z.object({
  /** FaqEntry id for each row, in row order (an id repeats once per phrasing). */
  faqIds: z.array(z.string()),
  /** base64 Int8, faqIds.length × dims. */
  vectors: z.string(),
  /** Per-row dequantisation scale. */
  scales: z.array(z.number()),
});
export type FaqVectors = z.infer<typeof FaqVectorsSchema>;

/** public/assistant/index.json. `model`, `vectors`, `scales` and `faqVectors` are all set (semantic) or all null (BM25 only). */
export const AssistantIndexSchema = z.object({
  version: z.literal(1),
  chunker: z.literal('v1'),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  model: ModelInfoSchema.nullable(),
  chunks: z.array(IndexChunkSchema),
  /** base64 Int8, chunks.length × dims. */
  vectors: z.string().nullable(),
  scales: z.array(z.number()).nullable(),
  /** P2: FAQ phrasing vectors. Null (or absent, in a P1 index) means BM25 only. */
  faqVectors: FaqVectorsSchema.nullable().default(null),
});
export type AssistantIndex = z.infer<typeof AssistantIndexSchema>;

const nodeId = kebab;

export const InstallNodeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('choice'),
    id: nodeId,
    prompt: z.string().min(1),
    options: z.array(z.object({ label: z.string().min(1), next: nodeId })).min(1),
  }),
  z.object({
    kind: z.literal('commands'),
    id: nodeId,
    title: z.string().min(1),
    /** Shown as a list above the commands. */
    steps: z.array(z.string().min(1)).optional(),
    snippetIds: z.array(SnippetIdSchema).min(1),
    note: z.string().optional(),
    links: z.array(ExternalLinkSchema).optional(),
    /** Label of the button to the next step; "I have run it" when absent. */
    action: z.string().min(1).optional(),
    next: nodeId,
  }),
  z.object({
    kind: z.literal('verify'),
    id: nodeId,
    prompt: z.string().min(1),
    ok: nodeId,
    problems: z.array(z.object({ label: z.string().min(1), next: nodeId })),
  }),
  z.object({
    kind: z.literal('fix'),
    id: nodeId,
    text: z.string().min(1),
    snippetIds: z.array(SnippetIdSchema).optional(),
    link: z.union([SourceRefSchema, ExternalLinkSchema]).optional(),
    next: nodeId,
  }),
  z.object({
    kind: z.literal('done'),
    id: nodeId,
    text: z.string().optional(),
    links: z.array(z.union([SourceRefSchema, ExternalLinkSchema])),
  }),
]);
export type InstallNode = z.infer<typeof InstallNodeSchema>;

/**
 * Structural shape only. Graph rules (every `next` resolves, every path from `start` reaches
 * `done` through a `commands` node, cycles only fix→verify, every snippetId exists) are checked
 * by `validateInstallFlow` in lib/assistant/install-flow.ts.
 */
export const InstallFlowSchema = z.object({
  product: InstallProductSchema,
  start: nodeId,
  nodes: z.record(z.string(), InstallNodeSchema),
});
export type InstallFlow = z.infer<typeof InstallFlowSchema>;

export const NudgeTriggerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('dwell'), ms: z.number().int().positive() }),
  z.object({ kind: z.literal('scroll'), ratio: z.number().min(0).max(1) }),
  z.object({ kind: z.literal('return-visit'), minVisits: z.number().int().min(2) }),
  z.object({
    kind: z.literal('pricing-hesitation'),
    ms: z.number().int().positive(),
    minScrollReversals: z.number().int().min(1),
  }),
]);
export type NudgeTrigger = z.infer<typeof NudgeTriggerSchema>;

export const AssistantModeSchema = z.enum(['chat', 'install', 'docs']);
export type AssistantMode = z.infer<typeof AssistantModeSchema>;

export const NudgeRuleSchema = z.object({
  id: kebab,
  /** Path globs: exact ("/pricing") or a trailing "*" ("/products/*"). */
  routes: z.array(z.string().startsWith('/')).min(1),
  trigger: NudgeTriggerSchema,
  message: z.string().min(1).max(140),
  opens: z.object({
    mode: AssistantModeSchema,
    product: InstallProductSchema.optional(),
    faqId: z.string().optional(),
  }),
  priority: z.number().int(),
});
export type NudgeRule = z.infer<typeof NudgeRuleSchema>;

/** Docs-guide question pools: route glob (or "*") → FAQ ids. */
export const QuestionPoolsSchema = z.record(z.string(), z.array(kebab).min(1));
export type QuestionPools = z.infer<typeof QuestionPoolsSchema>;

/** What retrieval returns to the panel (lib/assistant/retrieve.ts). */
export type AnswerResult =
  | { kind: 'faq'; faq: FaqEntry; score: number }
  | { kind: 'chunks'; chunks: { chunk: IndexChunk; score: number }[] }
  | { kind: 'install'; product: InstallProduct | null }
  | { kind: 'no-match'; suggestions: FaqEntry[] };

/** Client-side persisted state (spec §3). Never holds query text. */
export const AssistantStorageSchema = z.object({
  visits: z.number().int().nonnegative(),
  lastVisitDay: z.string().nullable(),
  dismissedNudges: z.array(z.string()),
  openedEver: z.boolean(),
});
export type AssistantStorage = z.infer<typeof AssistantStorageSchema>;

export const AssistantSessionSchema = z.object({
  nudgeShown: z.boolean(),
  opened: z.boolean(),
});
export type AssistantSession = z.infer<typeof AssistantSessionSchema>;
