/**
 * The home hero map: a subset of the CLI's sample scan, drawn as a transit map.
 * A table is a station; a routine (procedure or view) is a line that stops at every table it reads,
 * then every table it writes. `route-map-data.test.ts` checks each relation against the real
 * scan output in tools/lineage-cli/tests/fixtures/expected/lineage.json.
 */

export interface RouteLine {
  readonly id: string;
  readonly type: 'procedure' | 'view';
  readonly reads: readonly string[];
  /** Tables written by a procedure, or the views fed by a view. */
  readonly feeds: readonly string[];
  readonly colour: string;
}

export const ROUTES: readonly RouteLine[] = [
  {
    id: 'legacy.vw_cst_ttl',
    type: 'view',
    reads: ['Person.Person', 'Sales.Customer', 'Sales.SalesOrderHeader'],
    feeds: ['legacy.vw_cst_ttl_hi'],
    colour: 'var(--chart-1)',
  },
  {
    id: 'legacy.usp_del_stale_stg',
    type: 'procedure',
    reads: ['Sales.Customer', 'Sales.SalesOrderHeader'],
    feeds: ['legacy.stg_ord_x'],
    colour: 'var(--chart-2)',
  },
  {
    id: 'legacy.usp_ld_stg_ord',
    type: 'procedure',
    reads: ['Sales.SalesOrderHeader'],
    feeds: ['legacy.stg_ord_x', 'legacy.tbl_audit_log'],
    colour: 'var(--chart-3)',
  },
  {
    id: 'legacy.usp_mrg_cust_agg',
    type: 'procedure',
    reads: ['Sales.SalesOrderHeader'],
    feeds: ['legacy.tbl_cust_agg'],
    colour: 'var(--chart-4)',
  },
  {
    id: 'legacy.usp_sel_into_snap',
    type: 'procedure',
    reads: ['Production.Product', 'Sales.SalesOrderHeader'],
    feeds: ['legacy.tbl_prod_snap', 'legacy.tmp_ord_dump'],
    colour: 'var(--chart-5)',
  },
  {
    id: 'legacy.usp_mrg_multi',
    type: 'procedure',
    reads: ['Production.Product'],
    feeds: ['legacy.tbl_prod_snap'],
    colour: 'var(--chart-6)',
  },
  {
    id: 'legacy.usp_cur_emp_vac',
    type: 'procedure',
    reads: ['HumanResources.Employee'],
    feeds: ['legacy.tbl_audit_log'],
    colour: 'var(--chart-7)',
  },
];

export interface Station {
  readonly id: string;
  /** Capsule from (x1, y1) to (x2, y2); equal points draw a circle. */
  readonly at: readonly [x1: number, y1: number, x2: number, y2: number];
  readonly label: readonly [x: number, y: number, anchor: 'start' | 'middle' | 'end'];
}

export interface MapLayout {
  readonly width: number;
  /** Top of the viewBox, trimmed to the first label. */
  readonly top: number;
  readonly height: number;
  readonly paths: Readonly<Record<string, string>>;
  /** Centre of each line's name plate; omitted where there is no room. */
  readonly plates?: Readonly<Record<string, readonly [number, number]>>;
  readonly stations: readonly Station[];
}

export const WIDE_MAP: MapLayout = {
  width: 1200,
  top: 34,
  height: 460,
  paths: {
    'legacy.vw_cst_ttl': 'M80 140 H690 L750 80 H1010',
    'legacy.usp_del_stale_stg': 'M240 178 H810',
    'legacy.usp_ld_stg_ord': 'M400 216 H1110',
    'legacy.usp_mrg_cust_agg': 'M400 254 H690 L746 310 H890',
    'legacy.usp_sel_into_snap': 'M170 372 H280 L360 292 H640 L720 372 H910',
    'legacy.usp_mrg_multi': 'M170 410 H740',
    'legacy.usp_cur_emp_vac': 'M80 466 H914 L1110 270 V216',
  },
  plates: {
    'legacy.vw_cst_ttl': [560, 140],
    'legacy.usp_del_stale_stg': [560, 178],
    'legacy.usp_ld_stg_ord': [560, 216],
    'legacy.usp_mrg_cust_agg': [560, 254],
    'legacy.usp_sel_into_snap': [560, 292],
    'legacy.usp_mrg_multi': [480, 410],
    'legacy.usp_cur_emp_vac': [480, 466],
  },
  stations: [
    { id: 'Person.Person', at: [80, 140, 80, 140], label: [80, 112, 'middle'] },
    { id: 'Sales.Customer', at: [240, 140, 240, 178], label: [240, 112, 'middle'] },
    { id: 'Sales.SalesOrderHeader', at: [400, 140, 400, 292], label: [400, 112, 'middle'] },
    { id: 'Production.Product', at: [170, 372, 170, 410], label: [170, 344, 'middle'] },
    { id: 'HumanResources.Employee', at: [80, 466, 80, 466], label: [22, 440, 'start'] },
    { id: 'legacy.vw_cst_ttl_hi', at: [1010, 80, 1010, 80], label: [1010, 52, 'middle'] },
    { id: 'legacy.stg_ord_x', at: [810, 178, 810, 216], label: [810, 150, 'middle'] },
    { id: 'legacy.tbl_audit_log', at: [1110, 216, 1110, 216], label: [1110, 188, 'middle'] },
    { id: 'legacy.tbl_cust_agg', at: [890, 310, 890, 310], label: [890, 282, 'middle'] },
    { id: 'legacy.tbl_prod_snap', at: [740, 372, 740, 410], label: [740, 440, 'middle'] },
    { id: 'legacy.tmp_ord_dump', at: [910, 372, 910, 372], label: [910, 402, 'middle'] },
  ],
};

/** Phone layout: lines run downwards and peel off to the right, so labels never cross a line. */
export const TALL_MAP: MapLayout = {
  width: 366,
  top: 20,
  height: 520,
  paths: {
    'legacy.usp_ld_stg_ord': 'M40 150 V520',
    'legacy.usp_del_stale_stg': 'M74 64 V450',
    'legacy.vw_cst_ttl': 'M108 64 V390',
    'legacy.usp_mrg_cust_agg': 'M142 150 V330',
    'legacy.usp_sel_into_snap': 'M176 104 V270',
    'legacy.usp_mrg_multi': 'M210 104 V210',
  },
  stations: [
    { id: 'Sales.Customer', at: [74, 64, 108, 64], label: [91, 36, 'middle'] },
    { id: 'Production.Product', at: [176, 104, 210, 104], label: [232, 104, 'start'] },
    { id: 'Sales.SalesOrderHeader', at: [40, 150, 176, 150], label: [232, 150, 'start'] },
    { id: 'legacy.tbl_prod_snap', at: [176, 210, 210, 210], label: [232, 210, 'start'] },
    { id: 'legacy.tmp_ord_dump', at: [176, 270, 176, 270], label: [198, 270, 'start'] },
    { id: 'legacy.tbl_cust_agg', at: [142, 330, 142, 330], label: [164, 330, 'start'] },
    { id: 'legacy.vw_cst_ttl_hi', at: [108, 390, 108, 390], label: [130, 390, 'start'] },
    { id: 'legacy.stg_ord_x', at: [40, 450, 74, 450], label: [96, 450, 'start'] },
    { id: 'legacy.tbl_audit_log', at: [40, 520, 40, 520], label: [62, 520, 'start'] },
  ],
};

export interface Impact {
  readonly routes: ReadonlySet<string>;
  readonly stations: ReadonlySet<string>;
}

/** Everything downstream of a table: the routines that read it and what those routines feed. */
export function traceImpact(table: string, routes: readonly RouteLine[] = ROUTES): Impact {
  const hitRoutes = new Set<string>();
  const hitStations = new Set<string>();
  const queue = [table];
  for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
    for (const r of routes) {
      if (hitRoutes.has(r.id) || !r.reads.includes(at)) continue;
      hitRoutes.add(r.id);
      for (const t of r.feeds) {
        if (t === table || hitStations.has(t)) continue;
        hitStations.add(t);
        queue.push(t);
      }
    }
  }
  return { routes: hitRoutes, stations: hitStations };
}
