import type { Metadata } from 'next';
import { C, CodeBlock, H1, H2, Lead, P, Table, Ul } from '../../../../components/docs/blocks';

export const metadata: Metadata = { title: 'Embed theming and locale' };

const THEME = `<NoesisDashboard
  dashboardId="00000000-0000-0000-0000-000000000000"
  getToken={getToken}
  theme={{
    palette: ['#0f766e', '#0369a1', '#b45309', '#be123c', '#6d28d9', '#4d7c0f', '#0e7490', '#a21caf'],
    text: '#0f172a',
    muted: '#64748b',
    grid: '#e2e8f0',
    background: '#ffffff',
    surface: '#f8fafc',
    border: '#e2e8f0',
    fontFamily: '"Inter", system-ui, sans-serif',
    fontSize: 14,
    radius: 8,
  }}
  locale="en-IN"
  numberNotation="indian"
/>`;

const WC = `const el = document.querySelector('noesis-dashboard');
el.theme = { text: '#0f172a', radius: 12 };`;

export default function ThemingPage() {
  return (
    <article>
      <H1>Theming and locale</H1>
      <Lead>
        Your app passes the theme. Dashboards render inside a Shadow DOM, so your page styles do
        not leak in and the dashboard&apos;s styles do not leak out.
      </Lead>

      <H2 id="tokens">Theme tokens</H2>
      <P>
        Pass a partial theme; omitted tokens use the defaults. The shape is the chart theme plus{' '}
        <C>surface</C>, <C>border</C> and <C>fontSize</C>.
      </P>
      <Table
        caption="Theme tokens"
        head={['Token', 'Type', 'Notes']}
        rows={[
          [<C key="p">palette</C>, 'up to eight colours', 'Series colours, cycled.'],
          [<C key="t">text</C>, 'colour', 'Primary text.'],
          [<C key="m">muted</C>, 'colour', 'Secondary text and axis labels.'],
          [<C key="g">grid</C>, 'colour', 'Grid lines.'],
          [<C key="b">background</C>, 'colour', 'Dashboard background.'],
          [<C key="s">surface</C>, 'colour', 'Tile and control surfaces.'],
          [<C key="bo">border</C>, 'colour', 'Borders.'],
          [
            <C key="f">fontFamily</C>,
            'string',
            'Letters, digits, spaces, commas, quotes and hyphens only. The SDK loads no fonts; your page supplies them.',
          ],
          [<C key="fs">fontSize</C>, 'number', 'Base size in px, 10 to 24.'],
          [<C key="r">radius</C>, 'number', 'Corner radius in px, 0 to 24.'],
        ]}
      />
      <CodeBlock title="React">{THEME}</CodeBlock>
      <CodeBlock title="Web component">{WC}</CodeBlock>

      <H2 id="validation">Validation and CSS variables</H2>
      <P>
        Colours must be hex, <C>rgb()</C>/<C>rgba()</C>, <C>hsl()</C>/<C>hsla()</C>, a named colour
        or <C>var(--name)</C> (optionally with a fallback). <C>fontSize</C> must be 10 to 24 px and{' '}
        <C>radius</C> 0 to 24 px. The palette takes at most eight colours. Values are applied with
        the DOM style API as custom properties on the dashboard, never concatenated into CSS text.
      </P>
      <P>
        An invalid value is dropped, the default is used instead, and the SDK reports it once
        through <C>onError</C> (<C>noesis:error</C>) with code <C>validation_failed</C> and a
        message listing the ignored keys.
      </P>
      <Table
        caption="Theme tokens and CSS variables"
        head={['Token', 'CSS variable']}
        rows={[
          [<C key="1">text, muted, grid, background, surface, border</C>, <C key="1b">--noesis-text, --noesis-muted, --noesis-grid, --noesis-background, --noesis-surface, --noesis-border</C>],
          [<C key="2">palette[0] to palette[7]</C>, <C key="2b">--noesis-chart-1 to --noesis-chart-8</C>],
          [<C key="3">fontFamily, fontSize, radius</C>, <C key="3b">--noesis-font-family, --noesis-font-size, --noesis-radius</C>],
        ]}
      />
      <P>
        Because CSS custom properties inherit through the shadow boundary, you can also set these
        from your own stylesheet. Anything you do not set falls back to the built-in light theme.
      </P>

      <P>
        Styles are installed with <C>adoptedStyleSheets</C>. Browsers without it get one inline{' '}
        <C>&lt;style&gt;</C> element, which a strict <C>style-src</C> (no <C>&apos;unsafe-inline&apos;</C>)         blocks; see the quickstart CSP note.
      </P>

      <H2 id="locale">Locale</H2>
      <P>
        <C>locale</C> (attribute <C>locale</C>) is a BCP 47 tag and defaults to <C>en-IN</C>.
      </P>

      <H2 id="inr">INR and number notation</H2>
      <Ul>
        <li>
          Each measure carries its own number format. The default is INR with Indian notation:
          full values group as lakh and crore, for example <C>₹1,23,45,678.90</C>.
        </li>
        <li>
          Chart axes use compact units (K, L, Cr), for example <C>₹80L</C> and <C>₹1.4Cr</C>.
          International notation groups in thousands and uses K, M, B and T instead.
        </li>
        <li>
          The <C>numberNotation</C> prop (attribute <C>number-notation</C>; <C>&apos;indian&apos;</C>{' '}
          or <C>&apos;international&apos;</C>) overrides the notation of every measure. Leave it
          unset to respect each measure.
        </li>
        <li>
          Charts on a date dimension label points by the dimension&apos;s grain: day, week, month,
          quarter or year.
        </li>
      </Ul>
    </article>
  );
}
