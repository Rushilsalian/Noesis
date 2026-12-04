/** Colour-theme preference shared by ThemeScript (pre-paint) and ThemeToggle. */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'noesis-theme';
export const THEME_CHANGE_EVENT = 'noesis-theme-change';

/**
 * Pre-paint script: applies a stored `light`/`dark` class to <html> before first paint. With no
 * stored value (System) no class is set and the `prefers-color-scheme` media query decides.
 * Kept tiny and dependency-free; it is inlined into every page head.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');var c=document.documentElement.classList;c.remove('light','dark');if(t==='light'||t==='dark'){c.add(t)}}catch(e){}})();`;

export function isThemePreference(v: unknown): v is ThemePreference {
  return v === 'system' || v === 'light' || v === 'dark';
}

export function readThemePreference(): ThemePreference {
  try {
    const v = window.localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Applies the preference to <html> (classes only) and persists it. */
export function setThemePreference(pref: ThemePreference): void {
  const cl = document.documentElement.classList;
  cl.remove('light', 'dark');
  if (pref !== 'system') cl.add(pref);
  try {
    if (pref === 'system') window.localStorage.removeItem(THEME_STORAGE_KEY);
    else window.localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Storage can be unavailable (privacy mode); the class still applies for this page view.
  }
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

/** Subscribes to preference changes from this tab (toggle) and other tabs (storage event). */
export function subscribeThemePreference(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent): void => {
    if (e.key === null || e.key === THEME_STORAGE_KEY) {
      const pref = readThemePreference();
      const cl = document.documentElement.classList;
      cl.remove('light', 'dark');
      if (pref !== 'system') cl.add(pref);
      onChange();
    }
  };
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}
