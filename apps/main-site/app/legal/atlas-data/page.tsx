import { LegalDoc } from '../../../components/legal-doc';
import { pageMetadata } from '../../../components/seo';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/legal/atlas-data',
  'Atlas Open-Data Attributions',
  'OpenStreetMap (ODbL 1.0) and data.gov.in (GODL India) attributions for Atlas by Noesis.',
);

export default function AtlasDataPage() {
  return (
    <LegalDoc
      title="Atlas by Noesis Data Licenses &amp; Attribution"
      lead="Atlas by Noesis operates strictly on recorded open-source and government open data sources."
    >
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">1. OpenStreetMap (ODbL 1.0)</h2>
        <p className="text-muted-foreground">
          Spatial urban features, transit stations, amenities, and building footprints displayed in Atlas by Noesis are
          derived from OpenStreetMap contributors and licensed under the Open Database License (ODbL 1.0). Every map
          frame displays the required attribution credit.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-h3 font-semibold">2. Government Open Data License – India (data.gov.in)</h2>
        <p className="text-muted-foreground">
          Official quarterly House Price Index (HPI) and housing index series are sourced from data.gov.in / National
          Housing Bank / Reserve Bank of India releases published under the Government Open Data License – India (GODL).
        </p>
      </section>
    </LegalDoc>
  );
}
