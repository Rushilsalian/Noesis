import { LegalDoc } from '../../../components/legal-doc';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/privacy',
  'Privacy Policy',
  'Data protection disclosures aligned with India Digital Personal Data Protection Act, 2023 (DPDP Act).',
);

export default function PrivacyPage() {
  return (
    <LegalDoc
      title="Privacy Policy (DPDP Act 2023)"
      lead="How Noesis collects, processes, protects, and deletes personal data in accordance with the Digital Personal Data Protection Act, 2023 (India)."
    >
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">1. Data collected &amp; purpose</h2>
        <p className="text-muted-foreground">
          When you sign in to a workspace, Noesis processes your email address strictly for passwordless email-code
          authentication and workspace membership control. Customer SQL data queried through Embed by Noesis is
          read-only and never retained beyond short-lived workspace-scoped response caches. End-viewer activity for
          quota metering is stored solely as an irreversible HMAC-SHA256 hash (<code className="font-mono">viewerHash</code>)
          with no email, cookie tracking, or IP address. When you voluntarily join an early-access waitlist, we store
          the email and optional profile fields you submit solely to notify you about that product&apos;s onboarding.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">2. Ask Noesis site assistant</h2>
        <p className="text-muted-foreground">
          Ask Noesis, the search assistant on this site, runs entirely in your browser. What you type is not sent to
          Noesis or to anyone else, is not stored, and is gone when you close or reload the page. Its search model is
          downloaded from usenoesis.dev, not from a third party.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">3. Website analytics</h2>
        <p className="text-muted-foreground">
          This website (usenoesis.dev) uses Google Analytics, loaded through Google Tag Manager, to understand which
          pages are visited and how they are used: page views, scrolling, clicks on links to other sites, file
          downloads and form interactions. Google sets analytics cookies in your browser and receives your IP address
          and browser details to do this, under{' '}
          <a
            href="https://policies.google.com/privacy"
            className="font-medium text-primary underline-offset-4 hover:underline"
            rel="noopener noreferrer"
            target="_blank"
          >
            Google&apos;s privacy policy
          </a>
          . We use these reports only to improve the site. Nothing you type into Ask Noesis is sent to Google. You can
          block analytics with your browser&apos;s tracking protection or a content blocker without losing access to
          the site.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">4. UPI payment proof retention</h2>
        <p className="text-muted-foreground">
          When you submit a UPI payment screenshot or PDF for manual verification, the proof file is stored in a
          private, server-only storage bucket solely to verify the transaction and resolve billing disputes. Uploaded
          payment proof files are retained for 180 days by default and then automatically purged by scheduled
          housekeeping cron.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">5. Security safeguards</h2>
        <p className="text-muted-foreground">
          Stored datasource credentials are encrypted at rest with versioned AES-GCM keys. Authentication codes and
          session tokens are stored only as cryptographic HMAC-SHA256 digests. Error monitoring and audit logs redact
          authorization headers, cookies, tokens, and user emails prior to transmission.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">6. Data Principal rights</h2>
        <p className="text-muted-foreground">
          Under the DPDP Act 2023, you may request access, correction, or erasure of your workspace account or waitlist
          data, or raise a grievance through the contact link above.
        </p>
      </section>
    </LegalDoc>
  );
}
