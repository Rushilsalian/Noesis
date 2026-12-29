import { getBrandRegistry } from '../../../lib/registry';
import { absoluteUrl, SITE_NAME } from '../../../lib/site-config';

export const dynamic = 'force-static';

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function GET(): Response {
  const items = getBrandRegistry().guides.map((g) => {
    const url = absoluteUrl(`/guides/${g.slug}`);
    return `<item><title>${escapeXml(g.title)}</title><link>${url}</link><guid>${url}</guid><pubDate>${new Date(g.date).toUTCString()}</pubDate><description>${escapeXml(g.description)}</description></item>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${SITE_NAME} guides</title><link>${absoluteUrl('/guides')}</link><atom:link href="${absoluteUrl('/guides/feed.xml')}" rel="self" type="application/rss+xml"/><description>Practical guides for database teams.</description><language>en</language>${items.join('')}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
