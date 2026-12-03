/**
 * Minimal robots.txt evaluation (RFC 9309 subset): the most specific matching user-agent group
 * wins (our product token, else `*`); within a group the longest matching Allow/Disallow rule
 * wins, Allow on ties. `*` and `$` wildcards are supported.
 */
interface Rule {
  allow: boolean;
  pattern: string;
}

function parseGroups(text: string): Map<string, Rule[]> {
  const groups = new Map<string, Rule[]>();
  let agents: string[] = [];
  let inRules = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === 'user-agent') {
      if (inRules) {
        agents = [];
        inRules = false;
      }
      const agent = value.toLowerCase();
      agents.push(agent);
      if (!groups.has(agent)) groups.set(agent, []);
    } else if (field === 'allow' || field === 'disallow') {
      inRules = true;
      for (const a of agents) groups.get(a)?.push({ allow: field === 'allow', pattern: value });
    }
  }
  return groups;
}

function matches(pattern: string, path: string): number {
  // Returns match length, or -1 for no match. An empty Disallow matches nothing.
  if (pattern === '') return -1;
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp(`^${body.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}${anchored ? '$' : ''}`);
  return re.test(path) ? body.length : -1;
}

export function isPathAllowed(robotsTxt: string, path: string, productToken: string): boolean {
  const groups = parseGroups(robotsTxt);
  const rules = groups.get(productToken.toLowerCase()) ?? groups.get('*') ?? [];
  let best: { len: number; allow: boolean } | null = null;
  for (const r of rules) {
    const len = matches(r.pattern, path);
    if (len < 0) continue;
    if (best === null || len > best.len || (len === best.len && r.allow)) best = { len, allow: r.allow };
  }
  return best === null ? true : best.allow;
}
