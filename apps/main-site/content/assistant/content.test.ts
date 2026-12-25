import { describe, expect, it } from 'vitest';
import {
  FaqEntrySchema,
  InstallFlowSchema,
  NudgeRuleSchema,
  QuestionPoolsSchema,
} from '../../lib/assistant/schemas';
import { installSnippets } from '../snippets';
import { anchorSlug } from './anchors';
import { faqEntries } from './faq';
import { installFlows } from './install-flows';
import { nudgeRules } from './nudges';
import { questionPools } from './questions';

const CORE_ROUTES = [
  '/',
  '/products/lineage',
  '/products/embed',
  '/products/gitql',
  '/pricing',
  '/open-source',
  '/lab',
  '/about',
];

const MONEY = /₹|\$\s*\d+|\bINR\s*\d|\d\s*%/;
const FORBIDDEN =
  /\b(Noesis Lineage|Noesis Embed|Noesis Atlas|TODO|TBD|FIXME|lorem|ipsum|placeholder|xxx|trusted by|our customers|testimonial|case stud|used by|TAM|SAM|SOM|merge rate|market size)\b|atlas:grant|supabase |vercel /i;

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

describe('assistant FAQ', () => {
  it('has 35 to 60 entries that parse', () => {
    expect(faqEntries.length).toBeGreaterThanOrEqual(35);
    expect(faqEntries.length).toBeLessThanOrEqual(60);
    for (const entry of faqEntries) FaqEntrySchema.parse(entry);
  });

  it('has unique ids', () => {
    const ids = faqEntries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('contains no amounts, banned claims or internal commands', () => {
    for (const s of [...strings(faqEntries), ...strings(nudgeRules), ...strings(questionPools)]) {
      expect(s).not.toMatch(MONEY);
      expect(s).not.toMatch(FORBIDDEN);
    }
  });

  it('never leaks internal commands for Atlas and says access is by invitation', () => {
    const atlas = faqEntries.filter((e) => e.product === 'atlas');
    expect(atlas.length).toBeGreaterThan(0);
    expect(atlas.map((e) => e.answer).join(' ')).toMatch(/invit/i);
  });
});

describe('question pools', () => {
  it('parses and covers every core route with at least 6 entries plus a default', () => {
    QuestionPoolsSchema.parse(questionPools);
    expect(questionPools['*']).toBeDefined();
    for (const route of CORE_ROUTES) expect(questionPools[route]?.length ?? 0).toBeGreaterThanOrEqual(6);
  });

  it('only references existing FAQ ids, without duplicates per route', () => {
    const ids = new Set(faqEntries.map((e) => e.id));
    for (const [route, pool] of Object.entries(questionPools)) {
      expect(new Set(pool).size, route).toBe(pool.length);
      for (const id of pool) expect(ids.has(id), `${route}: ${id}`).toBe(true);
    }
  });
});

describe('nudge rules', () => {
  it('parse, have unique ids and reference existing FAQ ids', () => {
    const ids = new Set(faqEntries.map((e) => e.id));
    for (const rule of nudgeRules) {
      NudgeRuleSchema.parse(rule);
      if (rule.opens.faqId) expect(ids.has(rule.opens.faqId)).toBe(true);
    }
    expect(new Set(nudgeRules.map((r) => r.id)).size).toBe(nudgeRules.length);
  });

  it('are the five launch rules and never target /legal', () => {
    expect(nudgeRules).toHaveLength(5);
    for (const rule of nudgeRules) for (const route of rule.routes) expect(route.startsWith('/legal')).toBe(false);
  });
});

describe('install flows', () => {
  it.each(Object.entries(installFlows))('%s flow parses and has resolving links and snippets', (_product, flow) => {
    InstallFlowSchema.parse(flow);
    expect(flow.nodes[flow.start]).toBeDefined();
    for (const node of Object.values(flow.nodes)) {
      expect(flow.nodes[node.id]).toBe(node);
      const nexts =
        node.kind === 'choice'
          ? node.options.map((o) => o.next)
          : node.kind === 'verify'
            ? [node.ok, ...node.problems.map((p) => p.next)]
            : node.kind === 'done'
              ? []
              : [node.next];
      for (const next of nexts) expect(flow.nodes[next], `${node.id} -> ${next}`).toBeDefined();
      if (node.kind === 'commands' || node.kind === 'fix') {
        for (const id of node.snippetIds ?? []) {
          expect(installSnippets[id]?.code.length ?? 0, id).toBeGreaterThan(0);
        }
      }
    }
  });

  it('does not inline commands and keeps GitQL free of invented install commands', () => {
    const gitqlText = strings(installFlows.gitql).join('\n');
    expect(gitqlText).not.toMatch(/gitql (install|download)|curl |irm /i);
    for (const s of strings(installFlows)) {
      expect(s).not.toMatch(/\b(curl|irm)\b.*\|/);
      expect(s).not.toMatch(FORBIDDEN);
    }
  });
});

describe('install snippets', () => {
  it('keys are kebab-case and codes are non-empty', () => {
    for (const [key, snippet] of Object.entries(installSnippets)) {
      expect(key).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(snippet.code.trim().length).toBeGreaterThan(0);
    }
  });

  it('installs or runs SQL Server with the double-quoted mssql extra', () => {
    for (const [key, snippet] of Object.entries(installSnippets)) {
      if (!key.startsWith('lineage-')) continue;
      const fetchesPackage = /\b(uvx|install)\b/.test(snippet.code) && !/\b(render|update-shell)\b/.test(snippet.code);
      if (fetchesPackage && key.includes('mssql')) expect(snippet.code, key).toContain('"noesis-lineage[mssql]"');
    }
  });

  it('keeps Lineage commands paste-ready in PowerShell, cmd.exe, bash and zsh', () => {
    for (const [key, snippet] of Object.entries(installSnippets)) {
      if (!key.startsWith('lineage-') || /^lineage-(mcp-(claude-desktop|vscode)|mcp-install|skill)/.test(key)) continue;
      // Single quotes break cmd.exe; only the macOS/Linux password prompts may use them.
      if (!key.endsWith('-sh')) expect(snippet.code, key).not.toContain("'");
      // No comments (cmd.exe passes # through as an argument) and every user value is quoted, so PowerShell
      // does not split "host,1433" at the comma.
      expect(snippet.code, key).not.toContain('#');
      for (const flag of ['--server', '--database', '--user']) {
        if (snippet.code.includes(`${flag} `)) expect(snippet.code, key).toMatch(new RegExp(`${flag} "YOUR_[A-Z]+"`));
      }
    }
  });

  it('gives every Lineage CLI run a password step and a render command for its shell and manager', () => {
    for (const node of Object.values(installFlows.lineage.nodes)) {
      if (node.kind !== 'commands' || !node.id.startsWith('cli-run-')) continue;
      const [, , platform, source, manager] = node.id.split('-');
      const shell = platform === 'mac' || platform === 'linux' ? 'sh' : platform;
      if (source === 'mssqlwin') {
        expect(node.snippetIds.join(' '), node.id).not.toContain('password');
        expect(node.snippetIds.join(' '), node.id).toContain('lineage-scan-mssql-windows');
      } else {
        expect(node.snippetIds, node.id).toContain(`lineage-password-${source}-${shell}`);
        expect(node.snippetIds, node.id).toContain(`lineage-clear-password-${source}-${shell}`);
      }
      expect(node.snippetIds, node.id).toContain(manager === 'uvx' ? 'lineage-render' : 'lineage-render-installed');
    }
  });
});

describe('Lineage prerequisites', () => {
  const nodes = Object.values(installFlows.lineage.nodes);

  it('come right before every CLI run, with the ODBC driver for SQL Server only', () => {
    const runs = nodes.filter((n) => n.id.startsWith('cli-run-'));
    expect(runs.length).toBeGreaterThan(0);
    for (const run of runs) {
      const prep = installFlows.lineage.nodes[run.id.replace('cli-run-', 'cli-prep-')];
      if (prep?.kind !== 'commands') throw new Error(`no prerequisites for ${run.id}`);
      expect(prep.next).toBe(run.id);
      expect(prep.snippetIds.some((id) => id.startsWith('lineage-prereq-odbc-')), run.id).toBe(run.id.includes('mssql'));
    }
  });

  it('installs the MCP server from PyPI before a client is configured', () => {
    expect(installSnippets['lineage-mcp-install']?.code).toBe('uv tool install noesis-lineage-mcp');
    for (const [key, snippet] of Object.entries(installSnippets)) expect(snippet.code, key).not.toMatch(/uvx\W+noesis-lineage-mcp/);
    expect(installSnippets['lineage-mcp-claude-code']?.code).toContain('"--"');
  });
});

describe('anchorSlug', () => {
  it('lowercases, collapses non-alphanumerics, trims and caps at 60 characters', () => {
    expect(anchorSlug('Local scan, no upload by default')).toBe('local-scan-no-upload-by-default');
    expect(anchorSlug('  Does GitQL change my database?  ')).toBe('does-gitql-change-my-database');
    expect(anchorSlug('x'.repeat(80))).toHaveLength(60);
    expect(anchorSlug('a'.repeat(59) + ' b')).toBe('a'.repeat(59));
  });
});
