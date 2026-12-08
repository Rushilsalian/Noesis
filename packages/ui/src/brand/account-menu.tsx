'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, LogOut, ShieldOff, User } from 'lucide-react';
import { Button } from '../components/button';

export interface AccountMenuProps {
  readonly email: string;
  readonly name?: string | null;
  readonly signOutAction?: string;
  readonly signOutEverywhereAction?: string;
}

/** Account menu showing signed-in user identity, Sign out, and Sign out everywhere. */
export function AccountMenu({
  email,
  name,
  signOutAction = '/auth/sign-out',
  signOutEverywhereAction = '/auth/sign-out-everywhere',
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const displayLabel = name?.trim() || email;

  return (
    <div ref={rootRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Account menu"
        onClick={() => setOpen((v) => !v)}
      >
        <User aria-hidden="true" className="size-4" />
        <span className="max-w-36 truncate max-sm:hidden">{displayLabel}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 opacity-70" />
      </Button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-50 mt-2 w-64 rounded-lg border border-border bg-card p-2 text-card-foreground shadow-lg"
        >
          <div className="border-b border-border px-2.5 py-2">
            {name?.trim() ? (
              <p className="truncate text-sm font-medium text-foreground">{name.trim()}</p>
            ) : null}
            <p className="truncate font-mono text-caption text-muted-foreground">{email}</p>
          </div>
          <div className="mt-1.5 flex flex-col gap-1">
            <form action={signOutAction} method="post">
              <button
                type="submit"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-muted"
              >
                <LogOut aria-hidden="true" className="size-4 text-muted-foreground" />
                Sign out
              </button>
            </form>
            <form action={signOutEverywhereAction} method="post">
              <button
                type="submit"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-danger transition-colors hover:bg-muted"
              >
                <ShieldOff aria-hidden="true" className="size-4" />
                Sign out everywhere
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

