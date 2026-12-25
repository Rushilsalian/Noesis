import type { ReactNode } from 'react';
import { PRODUCT_PLAN_CATALOG, type LineagePlanDefinition } from '@noesis/shared';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@noesis/ui/components/table';

export function formatInr(amount: number): string {
  return amount === 0 ? 'Free' : `₹${amount.toLocaleString('en-IN')}`;
}

/** The sellable Lineage plans, straight from the catalog (the same source the payment-request handler prices from). */
export function lineagePlans(): readonly LineagePlanDefinition[] {
  const entry = PRODUCT_PLAN_CATALOG.lineage;
  return (entry?.plans ?? []) as readonly LineagePlanDefinition[];
}

const ROWS: readonly { label: string; value: (p: LineagePlanDefinition) => string }[] = [
  { label: 'Price per month', value: (p) => formatInr(p.monthlyInr) },
  { label: 'Hosted scans per month', value: (p) => String(p.limits.hostedScansPerMonth) },
  { label: 'Datasources', value: (p) => String(p.limits.datasources) },
  { label: 'Stored scans', value: (p) => String(p.limits.storedScans) },
  { label: 'Scan retention', value: (p) => `${p.limits.retentionDays} days` },
  { label: 'Private workspace reports', value: (p) => (p.limits.privateReports === 0 ? 'None' : String(p.limits.privateReports)) },
  { label: 'Objects per hosted scan', value: (p) => p.limits.maxObjectsPerScan.toLocaleString('en-IN') },
  { label: 'Members', value: (p) => String(p.limits.members) },
  { label: 'Compare stored scans', value: (p) => (p.limits.storedCompare ? 'Yes' : 'No') },
];

/** Plan comparison table, shared by the public pricing page and the billing page. */
export function PlanTable({ highlight }: { highlight?: string }): ReactNode {
  const plans = lineagePlans();
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">
              <span className="sr-only">Limit</span>
            </TableHead>
            {plans.map((p) => (
              <TableHead key={p.slug} scope="col" aria-current={p.slug === highlight ? 'true' : undefined}>
                {p.name}
                {p.slug === highlight ? ' (current)' : ''}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map((row) => (
            <TableRow key={row.label}>
              <TableHead scope="row" className="font-medium text-foreground">
                {row.label}
              </TableHead>
              {plans.map((p) => (
                <TableCell key={p.slug}>{row.value(p)}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
