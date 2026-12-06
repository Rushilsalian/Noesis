import { LegalDoc } from '../../../components/legal-doc';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/acceptable-use',
  'Acceptable Use Policy',
  'Rules for database credentials, tenant scoping, and rate-limited public embed endpoints.',
);

export default function AcceptableUsePage() {
  return (
    <LegalDoc
      title="Acceptable Use Policy"
      lead="Usage standards that protect workspace isolation, upstream customer databases, and public embed availability."
    >
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">1. Read-only database users &amp; authorization</h2>
        <p className="text-muted-foreground">
          You must only connect databases you own or are expressly authorized to query, using a dedicated read-only
          database role. Automated tenant tokens must reflect genuine authenticated tenant identities in your
          application.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">2. Prohibited conduct</h2>
        <p className="text-muted-foreground">
          Automated stress testing against multi-tenant shared endpoints without prior arrangement, attempting to bypass
          per-tenant rate limits or origin allowlists, or uploading unlawful or malicious payloads is prohibited.
        </p>
      </section>
    </LegalDoc>
  );
}

