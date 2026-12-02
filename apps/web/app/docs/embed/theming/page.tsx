import type { Metadata } from 'next';
import { C, Callout, CodeBlock, H1, H2, Lead, P, Table, Ul } from '../../../../components/docs/blocks';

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
          [<C key="p">palette</C>, 'eight colours', 'Series colours, cycled.'],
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
          [<C key="fs">fontSize</C>, 'number', 'Base size in px.'],
          [<C key="r">radius</C>, 'number', 'Corner radius in px, 0 to 24.'],
        ]}
      />
      <CodeBlock title="React">{THEME}</CodeBlock>
      <CodeBlock title="Web component">{WC}</CodeBlock>

      <H2 id="validation">Validation</H2>
      <P>
        Colours must be hex, <C>rgb()</C>, <C>hsl()</C>, a named colour or <C>var(--name)</C>.
        Values are applied as <C>--noesis-*</C> custom properties on the dashboard and are never
        concatenated into CSS text. CSS custom properties from your page still inherit through
        the shadow boundary.
      </P>
      <Callout title="Invalid values">
        The spec requires validation but does not say whether an invalid token is ignored or
        raises an error, and it does not list the exact <C>--noesis-*</C> variable names. Prefer
        the <C>theme</C> prop.
      </Callout>

      <H2 id="locale">Locale</H2>
      <P>
        <C>locale</C> defaults to <C>en-IN</C>.
      </P>

      <H2 id="inr">INR and number notation</H2>
      <Ul>
        <li>
          Each measure in the dashboard carries its own number format. The default notation is{' '}
          <C>indian</C>, which groups digits as lakh and crore, for example <C>12,34,567</C>.
        </li>
        <li>
          <C>international</C> groups in thousands and millions.
        </li>
        <li>
          The <C>numberNotation</C> prop (<C>&apos;indian&apos;</C> or{' '}
          <C>&apos;international&apos;</C>) overrides the notation of every measure. Leave it
          unset to respect each measure.
        </li>
      </Ul>
    </article>
  );
}
