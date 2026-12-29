import { LegalDocument } from '../../../components/legal-doc';
import { acceptableUseDoc } from '../../../content/legal';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/acceptable-use',
  'Acceptable Use Policy',
  'Rules for database credentials, tenant scoping, and rate-limited public embed endpoints.',
);

export default function AcceptableUsePage() {
  return <LegalDocument doc={acceptableUseDoc} />;
}
