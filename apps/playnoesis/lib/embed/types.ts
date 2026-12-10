export interface Tenant {
  readonly value: string;
  readonly name: string;
}

export interface FactRow {
  readonly id: string;
  readonly tenant: string;
  /** Category the dashboard groups by (doctor, class, lane). */
  readonly dim: string;
  readonly month: string;
  readonly amount: number;
  /** A personal-looking field, so a leak feels like a leak. Always fictional. */
  readonly subject: string;
}

export interface EmbedTable {
  readonly name: string;
  readonly columns: readonly string[];
  /** The tenant column, or null when the table needs a view that joins one in. */
  readonly tenantColumn: string | null;
}

export interface EmbedDataset {
  readonly slug: string;
  readonly name: string;
  readonly industry: string;
  readonly difficulty: 'Easy' | 'Medium' | 'Hard';
  readonly summary: string;
  readonly pains: readonly string[];
  readonly tenantColumn: string;
  readonly tenantNoun: string;
  readonly tenants: readonly Tenant[];
  readonly fact: {
    readonly table: string;
    readonly dimLabel: string;
    readonly subjectLabel: string;
    readonly amountLabel: string;
    readonly rows: readonly FactRow[];
  };
  readonly tables: readonly EmbedTable[];
}
