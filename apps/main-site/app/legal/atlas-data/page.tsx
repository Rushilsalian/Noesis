import { LegalDocument } from '../../../components/legal-doc';
import { atlasDataDoc } from '../../../content/legal';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/atlas-data',
  'Atlas Open-Data Attributions',
  'OpenStreetMap (ODbL 1.0) and data.gov.in (GODL India) attributions for Atlas by Noesis.',
);

export default function AtlasDataPage() {
  return <LegalDocument doc={atlasDataDoc} />;
}
