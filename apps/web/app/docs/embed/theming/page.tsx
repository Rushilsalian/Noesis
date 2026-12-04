import type { Metadata } from 'next';
import {
  C,
  Callout,
  CodeBlock,
  H1,
  H2,
  Lead,
  Ol,
  P,
  Table,
  Ul,
} from '../../../../components/docs/blocks';
// The defaults table reads the SDK's own constant, so it cannot drift from what ships.
import { THEME_DEFAULTS } from 'noesis-embed/theme-defaults';

export const metadata: Metadata = { title: 'Embed theming and locale' };

/** Fictional brand colours used by the code samples on this page. */
const BRAND = {
  primary: '#0f766e', // no-hex: allow -- sample
  ink: '#0f172a', // no-hex: allow -- sample
  muted: '#64748b', // no-hex: allow -- sample
  line: '#e2e8f0', // no-hex: allow -- sample
  input: '#64748b', // no-hex: allow -- sample
  surface: '#f8fafc', // no-hex: allow -- sample
  danger: '#be123c', // no-hex: allow -- sample
  two: '#0369a1', // no-hex: allow -- sample
  three: '#b45309', // no-hex: allow -- sample
  four: '#6d28d9', // no-hex: allow -- sample
} as const;

const THEME = `<NoesisDashboard
  dashboardId="00000000-0000-0000-0000-000000000000"
  getToken={getToken}
  theme={{
    palette: ['${BRAND.primary}', '${BRAND.two}', '${BRAND.three}', '${BRAND.four}'],
    text: '${BRAND.ink}',
    muted: '${BRAND.muted}',
    grid: '${BRAND.line}',
    surface: '${BRAND.surface}',
    border: '${BRAND.line}',
    input: '${BRAND.input}',
    danger: '${BRAND.danger}',
    focus: '${BRAND.primary}',
    fontFamily: '"Inter", system-ui, sans-serif',
    fontSize: 14,
    radius: 8,
  }}
  locale="en-IN"
  numberNotation="indian"
/>`;

const WC = `const el = document.querySelector('noesis-dashboard');
el.theme = { text: '${BRAND.ink}', radius: 12 };`;

const CSS = `/* Your page stylesheet. Custom properties inherit into the shadow root. */
noesis-dashboard {
  --noesis-focus: ${BRAND.primary};
  --noesis-input: ${BRAND.input};
  --noesis-radius: 8px;
}`;

interface TokenRow {
  name: keyof typeof THEME_DEFAULTS;
  key: string;
  note: string;
}

const TOKEN_ROWS: TokenRow[] = [
  { name: '--noesis-text', key: 'text', note: 'Primary text.' },
  { name: '--noesis-muted', key: 'muted', note: 'Secondary text, labels and axis text.' },
  { name: '--noesis-grid', key: 'grid', note: 'Chart grid lines.' },
  { name: '--noesis-background', key: 'background', note: 'Dashboard background. Transparent, so your page shows through.' },
  { name: '--noesis-surface', key: 'surface', note: 'Tile and control surfaces.' },
  { name: '--noesis-border', key: 'border', note: 'Decorative borders (tiles, lists). Not used on form controls.' },
  { name: '--noesis-input', key: 'input', note: 'Outline of selects, date inputs and buttons. Keep at least 3:1 against the surface.' },
  { name: '--noesis-danger', key: 'danger', note: 'Error text.' },
  { name: '--noesis-focus', key: 'focus', note: 'Keyboard focus ring.' },
  { name: '--noesis-radius', key: 'radius', note: 'Corner radius, 0 to 24 px (a number in the theme).' },
  { name: '--noesis-font-size', key: 'fontSize', note: 'Base size, 10 to 24 px (a number in the theme).' },
  { name: '--noesis-font-family', key: 'fontFamily', note: 'Letters, digits, spaces, commas, quotes and hyphens only. The SDK loads no fonts.' },
  ...Array.from({ length: 8 }, (_, i) => ({
    name: `--noesis-chart-${i + 1}` as keyof typeof THEME_DEFAULTS,
    key: `palette[${i}]`,
    note: i === 0 ? 'Series colours, cycled. Up to eight.' : '',
  })),
];

const isColour = (v: string) => v.startsWith('#');

function Swatch({ value }: { value: string }) {
  if (!isColour(value)) return null;
  return (
    <span
      aria-hidden
      className="mr-2 inline-block size-3.5 rounded-sm border align-[-2px]"
      style={{ background: value }}
    />
  );
}

export default function ThemingPage() {
  return (
    <article>
      <H1>Theming and locale</H1>
      <Lead>
        Your app passes the theme. Dashboards render inside a Shadow DOM, so your page styles do
        not leak in and the dashboard&apos;s styles do not leak out.
      </Lead>

      <H2 id="defaults">Defaults</H2>
      <P>
        With no theme the dashboard is a neutral light design: cool grey text and borders, a white
        tile surface, a transparent background and the system font stack. It never downloads a font.
        There is no built-in dark mode; pass a dark theme from your app when your product is dark.
      </P>

      <H2 id="tokens">Theme tokens</H2>
      <P>
        Pass a partial theme; omitted tokens use the defaults below. Every token is also a CSS
        custom property on the dashboard element.
      </P>
      <Table
        caption="Theme tokens, CSS variables and defaults"
        head={['Theme key', 'CSS variable', 'Default', 'Notes']}
        rows={TOKEN_ROWS.map((r) => [
          <span key="k" className="whitespace-nowrap"><C>{r.key}</C></span>,
          <span key="v" className="whitespace-nowrap"><C>{r.name}</C></span>,
          <span key="d" className="whitespace-nowrap">
            <Swatch value={THEME_DEFAULTS[r.name]} />
            <C>{THEME_DEFAULTS[r.name]}</C>
          </span>,
          <span key="n" className="block min-w-[14rem]">{r.note}</span>,
        ])}
      />
      <CodeBlock title="React">{THEME}</CodeBlock>
      <CodeBlock title="Web component">{WC}</CodeBlock>

      <H2 id="overrides">Your overrides always win</H2>
      <P>
        The defaults are <C>:host</C> rules, the lowest priority in the cascade. A value you set
        replaces the default, token by token. In order, highest first:
      </P>
      <Ol>
        <li>
          The <C>theme</C> prop (or element property). The SDK sets each value as an inline custom
          property on the dashboard element.
        </li>
        <li>A rule in your own stylesheet that sets a <C>--noesis-*</C> property on the element.</li>
        <li>The built-in default.</li>
      </Ol>
      <CodeBlock title="styles.css">{CSS}</CodeBlock>
      <Callout title="Accessible form controls">
        Selects, date inputs and buttons are outlined with <C>--noesis-input</C>, not{' '}
        <C>--noesis-border</C>, so a pale decorative border never makes a control hard to see. The
        default meets the 3:1 non-text contrast requirement against the default surface. If you
        override <C>surface</C> or <C>input</C>, check the pair yourself.
      </Callout>
      <Callout title="Upgrading from 0.1.0">
        Before <C>input</C> and <C>focus</C> existed, controls used <C>border</C> and the focus
        ring used the first palette colour. Those still apply: if you set <C>border</C> but not{' '}
        <C>input</C>, controls keep your <C>border</C> colour; if you set <C>palette</C> but not{' '}
        <C>focus</C>, the focus ring is <C>palette[0]</C>. An explicit <C>input</C> or{' '}
        <C>focus</C> always wins.
      </Callout>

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
      <P>
        Because CSS custom properties inherit through the shadow boundary, you can also set these
        from your own stylesheet, as shown above.
      </P>

      <P>
        Styles are installed with <C>adoptedStyleSheets</C>. Browsers without it get one inline{' '}
        <C>&lt;style&gt;</C> element, which a strict <C>style-src</C> (no <C>&apos;unsafe-inline&apos;</C>) blocks; see the quickstart CSP note.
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
