import { createHash } from 'node:crypto';

export const PLACEHOLDER = '<script id="noesis-lineage-data" type="application/json"></script>';

const ESCAPES: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/** Same escaping as the CLI's `render`: nothing in the data can end the script block. */
export function escapeJsonForScript(text: string): string {
  return text.replace(/[<>&\u2028\u2029]/g, (ch) => ESCAPES[ch] as string);
}

const REQUIRED_CSP = ["default-src 'none'", "connect-src 'none'"];

export type ViewerResult = { ok: true; html: string } | { ok: false; error: string };

/**
 * Embeds the graph in the packaged standalone viewer, like `noesis-lineage render`. The viewer's own
 * Content-Security-Policy meta tag (no network, `connect-src 'none'`) is checked, so a changed
 * or tampered viewer file is refused rather than shown.
 */
export function buildViewerHtml(viewerBytes: Uint8Array, expectedSha256: string, graphText: string): ViewerResult {
  const actual = createHash('sha256').update(viewerBytes).digest('hex');
  const viewerHtml = new TextDecoder('utf-8').decode(viewerBytes);
  if (actual !== expectedSha256.trim().split(/\s+/)[0]?.toLowerCase()) {
    return { ok: false, error: 'The bundled viewer does not match its checksum. Reinstall the extension.' };
  }
  const csp = /<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]*)"/i.exec(viewerHtml)?.[1];
  if (!csp || REQUIRED_CSP.some((directive) => !csp.includes(directive))) {
    return { ok: false, error: 'The bundled viewer has no strict Content-Security-Policy.' };
  }
  const parts = viewerHtml.split(PLACEHOLDER);
  if (parts.length !== 2) return { ok: false, error: 'The bundled viewer has no data placeholder.' };
  let payload: string;
  try {
    payload = escapeJsonForScript(JSON.stringify(JSON.parse(graphText)));
  } catch {
    return { ok: false, error: 'lineage.json is not valid JSON.' };
  }
  // The extension shows lineage only; the ER diagram stays in the CLI viewer and the web app.
  return {
    ok: true,
    html: `${parts[0]}<script id="noesis-lineage-data" type="application/json" data-er-diagram="off">${payload}</script>${parts[1]}`,
  };
}
