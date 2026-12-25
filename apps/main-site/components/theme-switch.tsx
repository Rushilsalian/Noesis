'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { setThemePreference, THEME_CHANGE_EVENT, THEME_STORAGE_KEY } from '@noesis/ui/lib/theme';

const isLight = () => document.documentElement.classList.contains('light');

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_STORAGE_KEY) return;
    const light = e.newValue === 'light';
    document.documentElement.classList.toggle('light', light);
    document.documentElement.classList.toggle('dark', !light);
    onChange();
  };
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** Dark by default, light by choice. The stored value is shared with ThemeToggle in the other apps. */
export function ThemeSwitch() {
  const light = useSyncExternalStore(subscribe, isLight, () => false);
  const Icon = light ? Moon : Sun;
  const label = light ? 'Use dark theme' : 'Use light theme';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setThemePreference(light ? 'dark' : 'light')}
      className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <Icon aria-hidden="true" className="size-4" />
    </button>
  );
}
