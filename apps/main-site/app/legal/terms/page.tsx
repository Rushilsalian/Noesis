import { LegalDoc } from '../../../components/legal-doc';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/terms',
  'Terms of Service',
  'Terms of Service for hosted Noesis workspaces, billing subscriptions, and open-source components.',
);

export default function TermsPage() {
  return (
    <LegalDoc
      title="Terms of Service"
      lead="Governing terms for Embed by Noesis, Lineage by Noesis sharing, and Atlas by Noesis workspace subscriptions."
    >
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">1. Scope &amp; open-source licenses</h2>
        <p className="text-muted-foreground">
          Lineage by Noesis CLI and the client-side <code className="font-mono">noesis-embed</code> SDK are licensed
          under the Apache License 2.0. Hosted multi-tenant console services, server-side token minting, and Atlas by
          Noesis spatial datasets are governed by these Terms.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">2. Subscriptions &amp; INR billing</h2>
        <p className="text-muted-foreground">
          Paid workspace plans are billed monthly in Indian Rupees (INR) via Razorpay Subscriptions. You may cancel at
          any time from workspace billing settings; cancellations take effect at the end of the active billing cycle
          and downgrade the workspace to the Free tier.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">3. Customer data &amp; availability</h2>
        <p className="text-muted-foreground">
          You retain all rights to schemas, datasets, and dashboards connected via read-only database credentials. Hosted
          services are provided &ldquo;as is&rdquo; with best-effort availability and automated rollback safeguards.
        </p>
      </section>
    </LegalDoc>
  );
}
