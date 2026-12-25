import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadBrandRegistry } from '../lib/registry';
import { faqEntries } from './assistant/faq';
import { installFlows } from './assistant/install-flows';
import { nudgeRules } from './assistant/nudges';
import { questionPools } from './assistant/questions';
import * as snippets from './snippets';

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

describe('brand content compliance', () => {
  const registry = loadBrandRegistry();
  const productAndFamilyCopy = [
    ...strings(registry.families),
    ...strings(registry.products),
    ...strings(snippets),
  ];

  it('contains all 8 products and 4 families', () => {
    expect(registry.families).toHaveLength(4);
    expect(registry.products).toHaveLength(8);
  });

  it.each([
    ['old brand names', /\b(Noesis Lineage|Noesis Embed|Noesis Atlas)\b/i],
    ['placeholder markers', /\b(TODO|TBD|FIXME|lorem|ipsum|placeholder|xxx)\b/i],
    ['invented percentage metrics', /\d\s*%/],
    ['unverified social-proof claims', /\b(trusted by|our customers|testimonial|case stud|used by)\b/i],
    ['pricing hypotheses in product briefs', /₹|\$\s*\d+/],
    ['market sizing or merge-rate claims', /\b(TAM|SAM|SOM|merge rate|market size)\b/i],
  ])('product & family copy contains no %s', (_name, re) => {
    for (const s of productAndFamilyCopy) {
      expect(s).not.toMatch(re);
    }
  });
});


/**
 * "Ask Noesis" copy (docs/specs/site-assistant.md sections 7-8): FAQ questions and answers, the FAQ text
 * behind every docs-guide question pool, nudge messages and the install-flow strings a visitor reads
 * (prompts, labels, notes, fix text, link titles). Snippet code is covered by the product copy above.
 */
describe('assistant copy compliance', () => {
  const faqById = new Map(faqEntries.map((f) => [f.id, f]));

  const faqText = strings(faqEntries.map((f) => ({ q: f.questions, a: f.answer, t: f.source.title })));
  const poolText = strings(
    Object.values(questionPools).flatMap((ids) =>
      ids.map((id) => {
        const f = faqById.get(id);
        return f ? { q: f.questions, a: f.answer } : '';
      }),
    ),
  );
  const nudgeText = nudgeRules.map((n) => n.message);
  // Visible flow strings only: ids, `next` pointers and snippet ids are identifiers, not copy.
  const flowText = Object.values(installFlows).flatMap((flow) =>
    Object.values(flow.nodes).flatMap((n): string[] => {
      switch (n.kind) {
        case 'choice':
          return [n.prompt, ...n.options.map((o) => o.label)];
        case 'commands':
          return [n.title, ...(n.note ? [n.note] : [])];
        case 'verify':
          return [n.prompt, ...n.problems.map((p) => p.label)];
        case 'fix':
          return [n.text, ...(n.link ? [n.link.title] : [])];
        case 'done':
          return [...(n.text ? [n.text] : []), ...n.links.map((l) => l.title)];
      }
    }),
  );

  const groups: readonly (readonly [string, string[]])[] = [
    ['FAQ questions and answers', faqText],
    ['question-pool FAQ text', poolText],
    ['nudge messages', nudgeText],
    ['install-flow strings', flowText],
  ];

  it('collects non-empty copy for every group', () => {
    for (const [name, list] of groups) expect(list.length, name).toBeGreaterThan(0);
    expect(poolText.filter((s) => s !== '').length).toBeGreaterThan(20);
  });

  it.each([
    ['old brand names', /\b(Noesis Lineage|Noesis Embed|Noesis Atlas)\b/i],
    ['placeholder markers', /\b(TODO|TBD|FIXME|lorem|ipsum|placeholder|xxx)\b/i],
    ['invented percentage metrics', /\d\s*%/],
    ['unverified social-proof claims', /\b(trusted by|our customers|testimonial|case stud|used by)\b/i],
    ['market sizing or merge-rate claims', /\b(TAM|SAM|SOM|merge rate|market size)\b/i],
    ['internal commands', /atlas:grant|supabase |vercel /i],
    ['currency amounts (those live only in content/pricing.ts)', /₹|\$\s*\d|\bINR\s*\d|\bRs\.?\s*\d/i],
  ])('assistant copy contains no %s', (_name, re) => {
    for (const [group, list] of groups) {
      for (const s of list) expect(s, `${group}: ${s}`).not.toMatch(re);
    }
  });

  it('keeps currency symbols and amounts out of every assistant content source file', () => {
    for (const file of ['faq.ts', 'nudges.ts', 'questions.ts', 'install-flows.ts']) {
      const src = readFileSync(join(__dirname, 'assistant', file), 'utf8');
      expect(src, file).not.toMatch(/₹|\$\s*\d/);
    }
  });

  it('never implies a human is answering', () => {
    for (const s of [...faqText, ...nudgeText, ...flowText]) {
      expect(s).not.toMatch(/\b(our (support )?team will (reply|respond)|a human|live chat|chat with (us|an agent))\b/i);
    }
  });

  it('tracks no file under public/assistant/ in git except index.json (model and ORT binaries stay git-ignored)', () => {
    const out = execFileSync('git', ['ls-files', '--', 'public/assistant'], { cwd: join(__dirname, '..'), encoding: 'utf8' });
    const tracked = out.split(/\r?\n/).filter(Boolean);
    expect(tracked.filter((f) => f !== 'public/assistant/index.json')).toEqual([]);
  });
});
