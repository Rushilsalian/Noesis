export interface ColumnHop {
  readonly from: string;
  readonly to: string;
  readonly expression: string;
}

/** Column edges copied from the CLI sample scan; column-trace-data.test.ts checks them against it. */
export const COLUMN_HOPS: readonly ColumnHop[] = [
  { from: 'Sales.SalesOrderHeader.TotalDue', to: 'legacy.tbl_cust_agg.TotAmt', expression: 'SUM(h.TotalDue)' },
  { from: 'Sales.SalesOrderHeader.OrderDate', to: 'legacy.tbl_cust_agg.LastOrdDt', expression: 'MAX(h.OrderDate)' },
  {
    from: 'legacy.vw_cst_ttl.ttl',
    to: 'legacy.vw_cst_ttl_hi.tier_cd',
    expression: "CASE WHEN v.ttl > 100000 THEN 'A' WHEN v.ttl > 50000 THEN 'B' ELSE 'C' END",
  },
];
