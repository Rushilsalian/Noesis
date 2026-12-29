import { llmsBody } from '../../content/llms';
import { getBrandRegistry } from '../../lib/registry';
import { absoluteUrl } from '../../lib/site-config';

export const dynamic = 'force-static';

export function GET(): Response {
  const guides = getBrandRegistry().guides.map(
    (g) => `- [${g.title}](${absoluteUrl(`/guides/${g.slug}`)}): ${g.description}`,
  );
  return new Response(`${llmsBody}\n## Guides\n${guides.join('\n')}\n`, {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
