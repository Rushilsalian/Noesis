'use client';

import { useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';
import {
  readThemePreference,
  setThemePreference,
  subscribeThemePreference,
  type ThemePreference,
} from '../lib/theme';

const OPTIONS: readonly { value: ThemePreference; label: string; Icon: LucideIcon }[] = [
  { value: 'system', label: 'System theme', Icon: Monitor },
  { value: 'light', label: 'Light theme', Icon: Sun },
  { value: 'dark', label: 'Dark theme', Icon: Moon },
];

const serverSnapshot = (): ThemePreference => 'system';

/** System / Light / Dark switch. Persists to localStorage['noesis-theme']; pair with ThemeScript. */
export function ThemeToggle({ className }: { className?: string }) {
  const pref = useSyncExternalStore(subscribeThemePreference, readThemePreference, serverSnapshot);
  return (
    <div
      role="group"
      aria-label="Colour theme"
      data-testid="theme-toggle"
      className={cn('inline-flex items-center gap-0.5 rounded-md border bg-card p-0.5', className)}
    >
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={pref === value}
          aria-label={label}
          title={label}
          onClick={() => setThemePreference(value)}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground transition-colors',
            'hover:bg-accent hover:text-accent-foreground',
            'aria-pressed:bg-muted aria-pressed:text-foreground',
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
        </button>
      ))}
    </div>
  );
}
