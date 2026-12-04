import { THEME_SCRIPT } from '../lib/theme';

/**
 * Pre-paint theme script. Render inside <head> of the root layout and add
 * `suppressHydrationWarning` to <html> (the script may add `light`/`dark` before hydration).
 */
export function ThemeScript({ nonce }: { nonce?: string }) {
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />;
}
