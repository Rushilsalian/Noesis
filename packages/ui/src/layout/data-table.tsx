import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '../components/table';

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Right-aligned with tabular figures. */
  numeric?: boolean;
  className?: string;
}

export interface DataTableProps<T> {
  /** Describes the table (required for assistive tech); visually hidden unless captionVisible. */
  caption: ReactNode;
  captionVisible?: boolean;
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  /** Rendered in a full-width row when there are no rows. */
  empty?: ReactNode;
  className?: string;
}

/** Read-only table: caption, sticky header, numeric columns right-aligned. No sorting. */
export function DataTable<T>({ caption, captionVisible = false, columns, rows, rowKey, empty, className }: DataTableProps<T>) {
  return (
    <div className={cn('rounded-lg border bg-card', className)}>
      <Table>
        <TableCaption className={captionVisible ? 'mb-3' : 'sr-only'}>{caption}</TableCaption>
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c.key} scope="col" className={cn(c.numeric && 'text-right', c.className)}>
                {c.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="py-8 text-center text-muted-foreground">
                {empty ?? 'No rows'}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((c) => (
                  <TableCell key={c.key} className={cn(c.numeric && 'text-right tabular-nums', c.className)}>
                    {c.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
