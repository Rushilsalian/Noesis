/**
 * Static stylesheet for the shadow root. Theme values never appear in rules: they are custom
 * properties, overridden with `style.setProperty` on the host (see theme.ts) or by host-page CSS on
 * the element, both of which beat these `:host` defaults. Host input cannot add rules.
 *
 * Defaults are the neutral Schematic light tokens with the system font stack (no font download).
 * This file is the SDK's allow-listed token file: values are literals (the SDK never imports CSS
 * from @noesis/ui) and __tests__/styles-tokens.test.ts asserts they equal `@noesis/ui/tokens`.
 */
export const THEME_DEFAULTS = {
  '--noesis-text': '#0D1522',
  '--noesis-muted': '#4A5567',
  '--noesis-grid': '#DCE1E8',
  '--noesis-background': 'transparent',
  '--noesis-surface': '#FFFFFF',
  '--noesis-border': '#DCE1E8',
  '--noesis-input': '#7A8495',
  '--noesis-danger': '#C0262D',
  '--noesis-focus': '#1F4FD1',
  '--noesis-radius': '4px',
  '--noesis-font-size': '14px',
  '--noesis-font-family': 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  '--noesis-chart-1': '#1F4FD1',
  '--noesis-chart-2': '#D97400',
  '--noesis-chart-3': '#00A69B',
  '--noesis-chart-4': '#7D3125',
  '--noesis-chart-5': '#A57CF7',
  '--noesis-chart-6': '#3E7D5C',
  '--noesis-chart-7': '#875179',
  '--noesis-chart-8': '#696900',
} as const;

const HOST_DEFAULTS = Object.entries(THEME_DEFAULTS)
  .map(([name, value]) => `${name}:${value}`)
  .join(';');

export const STYLE_TEXT = `
:host{display:block;contain:content;${HOST_DEFAULTS}}
:host([hidden]){display:none}
*,*::before,*::after{box-sizing:border-box}
.nd-root{container-type:inline-size;color:var(--noesis-text);background:var(--noesis-background);font-family:var(--noesis-font-family);font-size:var(--noesis-font-size);line-height:1.4;overflow:auto;padding:4px}
.nd-filters{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin:0 0 12px;padding:0}
.nd-field{display:flex;flex-direction:column;gap:4px;min-width:150px;border:0;margin:0;padding:0}
.nd-field>label,.nd-field>legend,.nd-field summary{color:var(--noesis-muted);font-size:.85em;padding:0}
.nd-field select,.nd-field input[type=date],.nd-btn{font:inherit;color:var(--noesis-text);background:var(--noesis-surface);border:1px solid var(--noesis-input);border-radius:var(--noesis-radius);padding:6px 10px;min-height:34px}
.nd-field select:focus-visible,.nd-field input:focus-visible,.nd-btn:focus-visible,.nd-field summary:focus-visible{outline:2px solid var(--noesis-focus);outline-offset:2px}
.nd-btn{cursor:pointer}
.nd-fixed{color:var(--noesis-muted);padding:6px 0}
.nd-range{display:flex;gap:6px}
.nd-multi{position:relative}
.nd-multi summary{cursor:pointer}
.nd-multi-list{display:flex;flex-direction:column;gap:4px;max-height:220px;overflow:auto;margin-top:4px;padding:8px;background:var(--noesis-surface);border:1px solid var(--noesis-border);border-radius:var(--noesis-radius)}
.nd-multi-list label{display:flex;gap:6px;align-items:center;color:var(--noesis-text)}
.nd-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px}
.nd-card{grid-column:var(--nd-col,1/-1);min-width:0;background:var(--noesis-surface);border:1px solid var(--noesis-border);border-radius:var(--noesis-radius);padding:12px}
.nd-card[data-kpi]{padding:0;border:0;background:transparent;container-type:inline-size}
.nd-card[data-kpi] [role=group]>div:nth-child(2){font-size:clamp(20px,8cqi,44px)!important;overflow-wrap:anywhere}
.nd-title{margin:0 0 8px;font-size:1em;font-weight:600}
.nd-state{display:flex;align-items:center;justify-content:center;min-height:160px;padding:16px;text-align:center;color:var(--noesis-muted)}
.nd-state[role=alert]{color:var(--noesis-danger)}
.nd-brand{display:flex;justify-content:flex-end;align-items:center;gap:4px;margin-top:8px;font-size:.75em;color:var(--noesis-muted)}
.nd-brand a{color:inherit;text-decoration:none;font-weight:500}
.nd-brand a:hover{text-decoration:underline}
.nd-brand a:focus-visible{outline:2px solid var(--noesis-focus);outline-offset:2px;border-radius:var(--noesis-radius)}
@container (max-width:640px){.nd-card{grid-column:1/-1}.nd-filters{flex-direction:column;align-items:stretch}.nd-field{min-width:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

const sheetCache = new WeakMap<ShadowRoot, true>();

/**
 * Installs the stylesheet with constructable stylesheets (no inline style element, CSP-friendly).
 * Browsers without support fall back to a single style element.
 */
export function installStyles(root: ShadowRoot): void {
  if (sheetCache.has(root)) return;
  sheetCache.set(root, true);
  if (typeof CSSStyleSheet !== 'undefined' && 'adoptedStyleSheets' in root) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(STYLE_TEXT);
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      return;
    } catch {
      // fall through to the style element
    }
  }
  const el = document.createElement('style');
  el.textContent = STYLE_TEXT;
  root.appendChild(el);
}
