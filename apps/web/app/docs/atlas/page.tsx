import type { Metadata } from 'next';
import { C, H1, H2, Lead, P, Ul } from '../../../components/docs/blocks';

export const metadata: Metadata = {
  title: 'Atlas by Noesis documentation',
  description: 'Open-source Mumbai Metropolitan Region spatial analytics and housing indices.',
};

export default function AtlasDocsPage() {
  return (
    <article>
      <H1>Atlas by Noesis</H1>
      <Lead>
        Spatial real-estate market intelligence starting with 39 micro-markets across the Mumbai Metropolitan Region
        (MMR).
      </Lead>
      <P>
        Atlas combines spatial urban infrastructure signals with official aggregate price indices using strictly recorded,
        permissively licensed public datasets.
      </P>
      <H2 id="sources">Verified open-source data provenance</H2>
      <Ul>
        <li>
          <C>osm</C> (OpenStreetMap via Overpass API, ODbL 1.0): transit stations, rail/metro corridors, construction
          sites, schools, hospitals, and retail amenity density mapped to micro-market polygons.
        </li>
        <li>
          <C>data_gov_in</C> (Government Open Data License India): RBI House Price Index (HPI) and NHB RESIDEX quarterly
          city series.
        </li>
      </Ul>
      <P>
        Every KPI card, trend chart, and CSV export in Atlas carries an inline source key and refresh timestamp. Atlas is a
        Noesis Lab research preview and is not sold. Access is granted per workspace by invitation; contact us to request
        it.
      </P>
    </article>
  );
}

