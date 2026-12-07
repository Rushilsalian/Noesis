import type { Metadata } from 'next';
import Link from 'next/link';
import { C, H1, H2, Lead, P, Ul } from '../../../components/docs/blocks';

export const metadata: Metadata = {
  title: 'Embed by Noesis documentation',
  description: 'Embed multi-tenant dashboards by Noesis in your SaaS product.',
};

export default function EmbedDocsPage() {
  return (
    <article>
      <H1>Embed by Noesis</H1>
      <Lead>
        Show one published dashboard to each of your customers, with every query filtered to that
        customer&apos;s rows.
      </Lead>
      <P>
        Your backend uses a workspace API key to mint a short-lived embed token for one dashboard
        and one tenant. Your frontend renders the dashboard with <C>noesis-embed</C>, as a React
        component or as the <C>&lt;noesis-dashboard&gt;</C> web component. Each end customer sees
        only the rows where the dataset&apos;s tenant column equals the tenant value in the
        verified token.
      </P>
      <H2 id="pages">Where to go next</H2>
      <Ul>
        <li>
          <Link className="rounded-sm text-primary underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/docs/embed/quickstart">
            Quickstart
          </Link>
          : create a key, allow an origin, mint a token, embed.
        </li>
        <li>
          <Link className="rounded-sm text-primary underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/docs/embed/security">
            Security model
          </Link>
          : what the token proves, and what the browser can and cannot send.
        </li>
        <li>
          <Link className="rounded-sm text-primary underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/docs/embed/theming">
            Theming and locale
          </Link>
          : theme tokens, <C>en-IN</C> and lakh/crore formatting.
        </li>
        <li>
          <Link className="rounded-sm text-primary underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/docs/embed/api">
            API reference
          </Link>
          : endpoints, error codes, SDK props, events and methods.
        </li>
      </Ul>
      <H2 id="not-supported">Not supported in this release</H2>
      <Ul>
        <li>Iframe embedding.</li>
        <li>Wildcard origins.</li>
        <li>Per-key dashboard scoping and per-token revocation lists.</li>
        <li>Workspace-stored themes (your app passes the theme).</li>
        <li>Custom-SQL datasets.</li>
      </Ul>
    </article>
  );
}
