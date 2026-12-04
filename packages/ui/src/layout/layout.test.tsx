import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Database } from 'lucide-react';
import { AppShell } from './app-shell';
import { DataTable } from './data-table';
import { PageHeader } from './page-header';
import { Sidebar } from './sidebar';
import { EmptyState, ErrorState, LoadingState } from './states';
import { StatTile } from './stat-tile';
import { ThemeScript } from './theme-script';
import { ThemeToggle } from './theme-toggle';
import { useReducedMotion } from '../hooks/use-reduced-motion';

const count = (html: string, re: RegExp): number => html.match(re)?.length ?? 0;

describe('AppShell', () => {
  it('renders skip link, header, nav and a single main#main', () => {
    const html = renderToStaticMarkup(
      <AppShell header={<span>Brand</span>} sidebar={<a href="/x">X</a>} navLabel="Workspace">
        <p>body</p>
      </AppShell>,
    );
    expect(html).toContain('href="#main"');
    expect(count(html, /<header/g)).toBe(1);
    expect(html).toContain('<nav aria-label="Workspace"');
    expect(count(html, /<main/g)).toBe(1);
    expect(html).toMatch(/<main[^>]*id="main"/);
    expect(html).toContain('aria-label="Open navigation"');
  });

  it('omits the drawer trigger and nav without a sidebar', () => {
    const html = renderToStaticMarkup(<AppShell header="h">c</AppShell>);
    expect(html).not.toContain('<nav');
    expect(html).not.toContain('Open navigation');
  });
});

describe('PageHeader', () => {
  it('renders exactly one h1 with description and actions', () => {
    const html = renderToStaticMarkup(
      <PageHeader title="Datasets" description="All datasets" actions={<button type="button">New</button>} />,
    );
    expect(count(html, /<h1/g)).toBe(1);
    expect(html).toContain('All datasets');
    expect(html).toContain('>New<');
  });
});

describe('Sidebar', () => {
  it('marks the current item with aria-current="page" only', () => {
    const html = renderToStaticMarkup(
      <Sidebar
        sections={[
          {
            id: 'main',
            label: 'Build',
            collapsible: true,
            items: [
              { href: '/a', label: 'Datasources', icon: Database, current: true },
              { href: '/b', label: 'Datasets' },
            ],
          },
        ]}
      />,
    );
    expect(count(html, /aria-current="page"/g)).toBe(1);
    expect(html).toMatch(/href="\/a"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/a"/);
    expect(html).toContain('<details');
  });
});

describe('states', () => {
  it('ErrorState uses role=alert; EmptyState does not', () => {
    expect(renderToStaticMarkup(<ErrorState title="Failed" />)).toContain('role="alert"');
    expect(renderToStaticMarkup(<EmptyState title="Nothing" action={<a href="/new">New</a>} />)).not.toContain(
      'role="alert"',
    );
  });

  it('LoadingState is a polite status with reserved row heights', () => {
    const html = renderToStaticMarkup(<LoadingState rows={2} rowHeight={40} label="Loading keys" />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Loading keys');
    expect(count(html, /height:40px/g)).toBe(2);
  });
});

describe('DataTable', () => {
  const columns = [
    { key: 'name', header: 'Name', cell: (r: { name: string; n: number }) => r.name },
    { key: 'n', header: 'Rows', numeric: true, cell: (r: { name: string; n: number }) => r.n },
  ];

  it('has a caption, scoped headers and tabular numeric cells', () => {
    const html = renderToStaticMarkup(
      <DataTable caption="Datasets" columns={columns} rows={[{ name: 'a', n: 3 }]} rowKey={(r) => r.name} />,
    );
    expect(html).toContain('<caption');
    expect(count(html, /scope="col"/g)).toBe(2);
    expect(html).toMatch(/text-right tabular-nums[^>]*>3</);
  });

  it('renders the empty slot across all columns', () => {
    const html = renderToStaticMarkup(
      <DataTable caption="Datasets" columns={columns} rows={[]} rowKey={(r) => r.name} empty="No datasets" />,
    );
    expect(html).toMatch(/colspan="2"/i);
    expect(html).toContain('No datasets');
  });
});

describe('StatTile', () => {
  it('describes the delta with text, not colour alone', () => {
    const html = renderToStaticMarkup(
      <StatTile label="Revenue" value="₹1.2M" delta={{ value: '+4%', direction: 'up', tone: 'positive' }} />,
    );
    expect(html).toContain('Up');
    expect(html).toContain('+4%');
    expect(html).toContain('tabular-nums');
  });
});

describe('theme', () => {
  it('ThemeScript inlines the pre-paint script', () => {
    expect(renderToStaticMarkup(<ThemeScript />)).toContain("localStorage.getItem('noesis-theme')");
  });

  it('ThemeToggle renders three pressed-state buttons, System pressed on the server', () => {
    const html = renderToStaticMarkup(<ThemeToggle />);
    expect(count(html, /aria-pressed=/g)).toBe(3);
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="System theme"/);
  });

  it('useReducedMotion assumes reduced motion during SSR', () => {
    function Probe() {
      return <span>{String(useReducedMotion())}</span>;
    }
    expect(renderToStaticMarkup(<Probe />)).toBe('<span>true</span>');
  });
});
