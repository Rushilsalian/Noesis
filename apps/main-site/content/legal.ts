/**
 * Copy of the /legal pages, kept as data so the pages render from it and the assistant index chunks the same
 * text (moved verbatim from the page files). Inline markup in paragraphs: `code` and [label](https://url).
 * A section with `indexed: false` is rendered but kept out of the assistant index (for example a placeholder).
 */

export interface LegalSection {
  /** Element id of the section on its page (the link anchor). */
  anchor: string;
  /** Heading without its number; the page numbers sections in order. */
  title: string;
  paragraphs: readonly string[];
  indexed?: false;
}

export interface LegalDocContent {
  url: string;
  /** Short name used in assistant answer titles, e.g. "Privacy policy". */
  name: string;
  title: string;
  lead: string;
  /** Set when the document is about one product (Atlas: a Lab product). */
  product?: string;
  sections: readonly LegalSection[];
}

export const privacyDoc: LegalDocContent = {
  url: '/legal/privacy',
  name: 'Privacy policy',
  title: 'Privacy Policy (DPDP Act 2023)',
  lead: 'How Noesis collects, processes, protects, and deletes personal data in accordance with the Digital Personal Data Protection Act, 2023 (India).',
  sections: [
    {
      anchor: 'data-collected',
      title: 'Data collected & purpose',
      paragraphs: [
        'When you sign in to a workspace, Noesis processes your email address strictly for passwordless email-code authentication and workspace membership control. Customer SQL data queried through Embed by Noesis is read-only and never retained beyond short-lived workspace-scoped response caches. End-viewer activity for quota metering is stored solely as an irreversible HMAC-SHA256 hash (`viewerHash`) with no email, cookie tracking, or IP address. When you voluntarily join an early-access waitlist, we store the email and optional profile fields you submit solely to notify you about that product\'s onboarding.',
      ],
    },
    {
      anchor: 'site-assistant',
      title: 'Ask Noesis site assistant',
      paragraphs: [
        'Ask Noesis, the search assistant on this site, runs entirely in your browser. What you type is not sent to Noesis or to anyone else, is not stored, and is gone when you close or reload the page. Its search model is downloaded from usenoesis.dev, not from a third party.',
      ],
    },
    {
      anchor: 'analytics',
      title: 'Website analytics',
      paragraphs: [
        "This website (usenoesis.dev) uses Google Analytics, loaded through Google Tag Manager, to understand which pages are visited and how they are used: page views, scrolling, clicks on links to other sites, file downloads and form interactions. Google sets analytics cookies in your browser and receives your IP address and browser details to do this, under [Google's privacy policy](https://policies.google.com/privacy). We use these reports only to improve the site. Nothing you type into Ask Noesis is sent to Google. You can block analytics with your browser's tracking protection or a content blocker without losing access to the site.",
      ],
    },
    {
      anchor: 'payment-proof-retention',
      title: 'UPI payment proof retention',
      paragraphs: [
        'When you submit a UPI payment screenshot or PDF for manual verification, the proof file is stored in a private, server-only storage bucket solely to verify the transaction and resolve billing disputes. Uploaded payment proof files are retained for 180 days by default and then automatically purged by scheduled housekeeping cron.',
      ],
    },
    {
      anchor: 'security',
      title: 'Security safeguards',
      paragraphs: [
        'Stored datasource credentials are encrypted at rest with versioned AES-GCM keys. Authentication codes and session tokens are stored only as cryptographic HMAC-SHA256 digests. Error monitoring and audit logs redact authorization headers, cookies, tokens, and user emails prior to transmission.',
      ],
    },
    {
      anchor: 'your-rights',
      title: 'Data Principal rights',
      paragraphs: [
        'Under the DPDP Act 2023, you may request access, correction, or erasure of your workspace account or waitlist data, or raise a grievance through the contact link above.',
      ],
    },
  ],
};

export const termsDoc: LegalDocContent = {
  url: '/legal/terms',
  name: 'Terms of service',
  title: 'Terms of Service',
  lead: 'Governing terms for Embed by Noesis workspace subscriptions, Lineage by Noesis sharing, and the Atlas by Noesis research preview.',
  sections: [
    {
      anchor: 'scope-and-licenses',
      title: 'Scope & open-source licenses',
      paragraphs: [
        'Lineage by Noesis CLI and the client-side `noesis-embed` SDK are licensed under the Apache License 2.0. Hosted multi-tenant console services, server-side token minting, and Atlas by Noesis spatial datasets are governed by these Terms.',
      ],
    },
    {
      anchor: 'upi-payments',
      title: 'UPI payments & manual verification',
      paragraphs: [
        'Paid workspace plans are billed in Indian Rupees (INR) via UPI QR transfers with manual verification. After submitting your 12-digit UTR reference and payment proof, verification is typically completed within 24 hours. There are no automatic recurring debits: you receive renewal reminders before the end of each period, followed by a 3-day grace window before workspace limits revert to the Free tier (your data is preserved).',
      ],
    },
    {
      anchor: 'refunds',
      title: 'Refund policy',
      paragraphs: [
        '[PLACEHOLDER — Refund policy to be completed by the Noesis operator before general launch: specify conditions for duplicate transfers, rejected proofs, and pro-rata/cancellation refunds.]',
      ],
      // A placeholder is not an answer.
      indexed: false,
    },
    {
      anchor: 'customer-data',
      title: 'Customer data & availability',
      paragraphs: [
        'You retain all rights to schemas, datasets, and dashboards connected via read-only database credentials. Hosted services are provided “as is” with best-effort availability and automated rollback safeguards.',
      ],
    },
  ],
};

export const acceptableUseDoc: LegalDocContent = {
  url: '/legal/acceptable-use',
  name: 'Acceptable use policy',
  title: 'Acceptable Use Policy',
  lead: 'Usage standards that protect workspace isolation, upstream customer databases, and public embed availability.',
  sections: [
    {
      anchor: 'authorized-access',
      title: 'Read-only database users & authorization',
      paragraphs: [
        'You must only connect databases you own or are expressly authorized to query, using a dedicated read-only database role. Automated tenant tokens must reflect genuine authenticated tenant identities in your application.',
      ],
    },
    {
      anchor: 'prohibited-conduct',
      title: 'Prohibited conduct',
      paragraphs: [
        'Automated stress testing against multi-tenant shared endpoints without prior arrangement, attempting to bypass per-tenant rate limits or origin allowlists, or uploading unlawful or malicious payloads is prohibited.',
      ],
    },
  ],
};

export const atlasDataDoc: LegalDocContent = {
  url: '/legal/atlas-data',
  name: 'Atlas data licences',
  title: 'Atlas by Noesis Data Licenses & Attribution',
  lead: 'Atlas by Noesis operates strictly on recorded open-source and government open data sources.',
  product: 'atlas',
  sections: [
    {
      anchor: 'openstreetmap',
      title: 'OpenStreetMap (ODbL 1.0)',
      paragraphs: [
        'Spatial urban features, transit stations, amenities, and building footprints displayed in Atlas by Noesis are derived from OpenStreetMap contributors and licensed under the Open Database License (ODbL 1.0). Every map frame displays the required attribution credit.',
      ],
    },
    {
      anchor: 'government-open-data',
      title: 'Government Open Data License – India (data.gov.in)',
      paragraphs: [
        'Official quarterly House Price Index (HPI) and housing index series are sourced from data.gov.in / National Housing Bank / Reserve Bank of India releases published under the Government Open Data License – India (GODL).',
      ],
    },
  ],
};

export const legalDocs: readonly LegalDocContent[] = [privacyDoc, termsDoc, acceptableUseDoc, atlasDataDoc];

/** Paragraph text without inline markup, for the assistant index. */
export function legalPlainText(paragraph: string): string {
  return paragraph.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '$1').replace(/`([^`]+)`/g, '$1');
}
