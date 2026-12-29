'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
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

/** Dark by default, light by choice, as on the main site. */
export function ThemeSwitch({ className }: { className?: string }) {
  const light = useSyncExternalStore(subscribe, isLight, () => false);
  // The browser bar on phones follows the page.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.body).backgroundColor);
  }, [light]);
  const Icon = light ? Moon : Sun;
  const label = light ? 'Use dark theme' : 'Use light theme';
  return (
    <button type="button" aria-label={label} title={label} onClick={() => setThemePreference(light ? 'dark' : 'light')} className={cn(className)}>
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
