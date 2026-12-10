import { LegalDoc } from '../../../components/legal-doc';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/terms',
  'Terms of Service',
  'Terms of Service for hosted Noesis workspaces, UPI INR plans, and open-source components.',
);

export default function TermsPage() {
  return (
    <LegalDoc
      title="Terms of Service"
      lead="Governing terms for Embed by Noesis workspace subscriptions, Lineage by Noesis sharing, and the Atlas by Noesis research preview."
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
        <h2 className="text-h3 font-semibold">2. UPI payments &amp; manual verification</h2>
        <p className="text-muted-foreground">
          Paid workspace plans are billed in Indian Rupees (INR) via UPI QR transfers with manual verification. After
          submitting your 12-digit UTR reference and payment proof, verification is typically completed within 24 hours.
          There are no automatic recurring debits: you receive renewal reminders before the end of each period, followed
          by a 3-day grace window before workspace limits revert to the Free tier (your data is preserved).
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">3. Refund policy</h2>
        <p className="text-muted-foreground">
          [PLACEHOLDER — Refund policy to be completed by the Noesis operator before general launch: specify conditions
          for duplicate transfers, rejected proofs, and pro-rata/cancellation refunds.]
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">4. Customer data &amp; availability</h2>
        <p className="text-muted-foreground">
          You retain all rights to schemas, datasets, and dashboards connected via read-only database credentials. Hosted
          services are provided &ldquo;as is&rdquo; with best-effort availability and automated rollback safeguards.
        </p>
      </section>
    </LegalDoc>
  );
}
