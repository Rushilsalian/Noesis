/**
 * Prose of the About, Open source and Lab pages, kept as data so the pages render from it and the
 * assistant index chunks the same text. Moved verbatim from the page files.
 */

export interface PageSection {
  /** Element id of the section on its page (the link anchor). */
  anchor: string;
  title: string;
  paragraphs: readonly string[];
}

/** About, "What Noesis means." Rendered as the lead copy of `#meaning`. */
export const aboutMeaningParagraphs = [
  'Noesis is Greek for pure understanding — grasping something complex directly and clearly.',
  'Each product solves one specific problem well. Our core products work on the databases teams already run: Lineage maps legacy SQL Server and PostgreSQL logic, GitQL puts schemas under Git-style version control, and Embed shares tenant-isolated dashboards with your customers.',
  'Everything else we are building lives in Noesis Lab, labelled as research and development until it is ready.',
] as const;

export const aboutSections: readonly PageSection[] = [
  { anchor: 'meaning', title: 'What Noesis means.', paragraphs: aboutMeaningParagraphs },
];

export const openSourceCommitments = [
  'Lineage CLI and local viewer are licensed under Apache-2.0 and never upload anything unless you run an explicit share command.',
  'The Lineage MCP server is Apache-2.0 too. It runs locally over stdio and has no share tool, so an agent cannot upload your schema.',
  'The noesis-embed React and web component SDK is open source under Apache-2.0 so you can inspect every token and request.',
  'Future developer tools will ship open source wherever local execution and auditability help teams adopt them.',
] as const;

/** Open source, "Where the code lives." Paths are folders of the public GitHub repository. */
export const openSourceCodeLocations = [
  'All of our open-source code is in one public GitHub repository: github.com/usenoesis/Noesis.',
  'Lineage CLI and local viewer: tools/lineage-cli (Python, Apache-2.0).',
  'Lineage MCP server: tools/lineage-mcp (Apache-2.0). Lineage VS Code extension: tools/vscode-lineage (Apache-2.0).',
  'Embed SDK (noesis-embed): packages/embed-sdk (Apache-2.0). Embed MCP server: packages/embed-mcp (Apache-2.0).',
  'Claude skills for Lineage and Embed: tools/claude-skills.',
] as const;

export const openSourceSections: readonly PageSection[] = [
  { anchor: 'code', title: 'Where the code lives.', paragraphs: openSourceCodeLocations },
  { anchor: 'principles', title: 'Inspectable by default.', paragraphs: openSourceCommitments },
];

export const labRules = [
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

export const labSections: readonly PageSection[] = [
  {
    anchor: 'how-the-lab-works',
    title: 'Honest about what is ready.',
    paragraphs: labRules.map((r) => `${r.title}. ${r.body}`),
  },
];
