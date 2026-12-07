import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppBrandFooter, AppBrandHeader } from './app-brand';
import { getFamilyAccent } from './family-accent';
import { NoesisMark, NoesisWordmark } from './noesis-mark';
import { ProductIcon } from './product-icon';
import { ProductLockup } from './product-lockup';
import { StatusBadge } from './status-badge';

describe('brand components', () => {
  it('renders NoesisMark and NoesisWordmark cleanly', () => {
    const mark = renderToStaticMarkup(<NoesisMark variant="outline" />);
    expect(mark).toContain('<svg');
    const wordmark = renderToStaticMarkup(<NoesisWordmark />);
    expect(wordmark).toContain('Noesis');
  });

  it('maps family accents with fallback', () => {
    expect(getFamilyAccent('data').textClass).toBe('text-family-data');
    expect(getFamilyAccent('geo').textClass).toBe('text-family-geo');
    expect(getFamilyAccent('developer-ai').textClass).toBe('text-family-developer-ai');
    expect(getFamilyAccent('cloud').textClass).toBe('text-family-cloud');
    expect(getFamilyAccent('custom-future').textClass).toBe('text-primary');
  });

  it('renders ProductIcon for known slugs and unknown fallback slug', () => {
    const atlas = renderToStaticMarkup(<ProductIcon slug="atlas" family="geo" />);
    expect(atlas).toContain('text-family-geo');
    const unknown = renderToStaticMarkup(<ProductIcon slug="beacon" family="cloud" />);
    expect(unknown).toContain('text-family-cloud');
  });

  it('renders ProductLockup as "<Product> by Noesis"', () => {
    const html = renderToStaticMarkup(<ProductLockup slug="patchwire" name="Patchwire" family="developer-ai" />);
    expect(html).toContain('Patchwire');
    expect(html).toContain('by Noesis');
  });

  it('renders StatusBadge for all 4 statuses', () => {
    expect(renderToStaticMarkup(<StatusBadge status="live" />)).toContain('Live');
    expect(renderToStaticMarkup(<StatusBadge status="beta" />)).toContain('Beta');
    expect(renderToStaticMarkup(<StatusBadge status="early-access" />)).toContain('Early access');
    expect(renderToStaticMarkup(<StatusBadge status="exploring" />)).toContain('Exploring');
  });

  it('renders AppBrandHeader and AppBrandFooter with studio back-link', () => {
    const header = renderToStaticMarkup(<AppBrandHeader slug="atlas" name="Atlas" family="geo" />);
    expect(header).toContain('Atlas');
    expect(header).toContain('by Noesis');
    const footer = renderToStaticMarkup(<AppBrandFooter productName="Atlas" />);
    expect(footer).toContain('All Noesis products');
    expect(footer).toContain('https://noesis-site.vercel.app/products');
  });
});

