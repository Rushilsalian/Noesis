/**
 * Static stylesheet for the shadow root. Theme values never appear here: they are set as custom
 * properties with `style.setProperty` (see theme.ts), so host input cannot add rules.
 */
export const STYLE_TEXT = `
:host{display:block;contain:content;--noesis-text:#111827;--noesis-muted:#6b7280;--noesis-grid:#e5e7eb;--noesis-background:transparent;--noesis-surface:#ffffff;--noesis-border:#e5e7eb;--noesis-radius:8px;--noesis-font-size:14px;--noesis-font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;--noesis-chart-1:#4338ca;--noesis-chart-2:#0891b2;--noesis-chart-3:#d97706;--noesis-chart-4:#059669;--noesis-chart-5:#db2777;--noesis-chart-6:#7c3aed;--noesis-chart-7:#65a30d;--noesis-chart-8:#dc2626}
:host([hidden]){display:none}
*,*::before,*::after{box-sizing:border-box}
.nd-root{container-type:inline-size;color:var(--noesis-text);background:var(--noesis-background);font-family:var(--noesis-font-family);font-size:var(--noesis-font-size);line-height:1.4;overflow:auto;padding:4px}
.nd-filters{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin:0 0 12px;padding:0}
.nd-field{display:flex;flex-direction:column;gap:4px;min-width:150px;border:0;margin:0;padding:0}
.nd-field>label,.nd-field>legend,.nd-field summary{color:var(--noesis-muted);font-size:.85em;padding:0}
.nd-field select,.nd-field input[type=date],.nd-btn{font:inherit;color:var(--noesis-text);background:var(--noesis-surface);border:1px solid var(--noesis-border);border-radius:var(--noesis-radius);padding:6px 10px;min-height:34px}
.nd-field select:focus-visible,.nd-field input:focus-visible,.nd-btn:focus-visible,.nd-field summary:focus-visible{outline:2px solid var(--noesis-chart-1);outline-offset:2px}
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
.nd-state[role=alert]{color:#b91c1c}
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
