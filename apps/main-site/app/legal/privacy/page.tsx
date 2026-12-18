import { LegalDocument } from '../../../components/legal-doc';
import { privacyDoc } from '../../../content/legal';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/privacy',
  'Privacy Policy',
  'Data protection disclosures aligned with India Digital Personal Data Protection Act, 2023 (DPDP Act).',
);

export default function PrivacyPage() {
  return <LegalDocument doc={privacyDoc} />;
}
