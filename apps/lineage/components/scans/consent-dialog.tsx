'use client';

import type { ReactNode } from 'react';
import { SCAN_CONSENT_VERSION } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@noesis/ui/components/dialog';

/** Version 2 of the hosted-scan notice names triggers (docs/specs/lineage-next.md section 3). Bumping SCAN_CONSENT_VERSION asks everyone again. */
export const CONSENT_STORAGE_KEY = 'noesis.lineage.hostedScanConsent';
export const CLI_COMMAND = "uvx --from 'noesis-lineage[mssql]' noesis-lineage scan --help";

export function hasAcceptedNotice(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return Number(storage?.getItem(CONSENT_STORAGE_KEY)) >= SCAN_CONSENT_VERSION;
  } catch {
    return false;
  }
}

export function rememberNotice(storage: Pick<Storage, 'setItem'> | null): void {
  try {
    storage?.setItem(CONSENT_STORAGE_KEY, String(SCAN_CONSENT_VERSION));
  } catch {
    // Private mode: the notice is shown again next time, which is the safe direction.
  }
}

/** What a hosted scan sends and keeps. Shown before a user's first hosted scan; acceptance is recorded with each scan. */
export function ConsentDialog({
  open,
  onAccept,
  onCancel,
}: {
  open: boolean;
  onAccept(): void;
  onCancel(): void;
}): ReactNode {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onCancel())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Before your first hosted scan</DialogTitle>
          <DialogDescription>
            A hosted scan reads your database&apos;s catalog on Noesis servers so it can build the lineage graph for you.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-2 pl-5 text-small text-foreground">
          <li>
            Object names, column names and module definitions (the SQL of views, procedures, functions and triggers) are
            sent to Noesis servers in Sydney. Table data is never read.
          </li>
          <li>The catalog is deleted as soon as the scan finishes, and within two days if a scan is abandoned.</li>
          <li>
            The stored graph has no full SQL, but it does contain rules: filter, join and aggregation text of up to
            2,000 characters each.
          </li>
          <li>
            If that is not acceptable, the free CLI is the private option. It runs on your machine and sends nothing:
            <code className="mt-1 block overflow-x-auto rounded-md border bg-muted px-2 py-1 font-mono text-caption">
              {CLI_COMMAND}
            </code>
          </li>
        </ul>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" onClick={onAccept}>
            I understand, run the scan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
