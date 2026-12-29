import { LegalDocument } from '../../../components/legal-doc';
import { termsDoc } from '../../../content/legal';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/terms',
  'Terms of Service',
  'Terms of Service for hosted Noesis workspaces, UPI INR plans, and open-source components.',
);

export default function TermsPage() {
  return <LegalDocument doc={termsDoc} />;
}
