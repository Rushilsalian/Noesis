import Image from 'next/image';
import viewer from '../../public/images/lineage-viewer.webp';
import { COLUMN_HOPS } from './column-trace-data';

/** The real viewer, rendered by the CLI from its sample scan (`noesis-lineage render`). */
export function LineageViewerShot() {
  return (
    <figure className="min-w-0">
      <Image
        src={viewer}
        alt="The Lineage viewer with procedure usp_mrg_cust_agg selected: it reads Sales.SalesOrderHeader, writes tbl_cust_agg, and its join, filter and aggregation rules are listed beside the graph."
        sizes="(min-width: 1280px) 1216px, (min-width: 640px) 100vw, 900px"
        className="aspect-[3/4] w-full rounded-lg border border-border object-cover object-right sm:aspect-auto"
      />
      <figcaption className="mt-3 text-caption text-muted-foreground">
        The Lineage viewer on the CLI&apos;s sample scan.
      </figcaption>
    </figure>
  );
}

/** Column-level hops with the SQL expression that carries the value. */
export function ColumnTrace() {
  return (
    <ul className="grid lg:grid-cols-3 lg:gap-x-8">
      {COLUMN_HOPS.map((hop) => (
        <li key={hop.to} className="min-w-0 border-t border-border py-4 font-mono text-[0.75rem]">
          <p className="break-words text-muted-foreground">{hop.from}</p>
          <p className="my-1.5 border-l-2 border-line-lineage pl-3 break-words">{hop.expression}</p>
          <p className="font-semibold break-words">{hop.to}</p>
        </li>
      ))}
    </ul>
  );
}
