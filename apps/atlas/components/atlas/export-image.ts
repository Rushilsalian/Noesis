import { tokenColor } from './theme-colors';

/** Greedy word wrap by measured width. Pure given a measure function, so it is unit-tested. */
export function wrapLines(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line === '' ? word : `${line} ${word}`;
      if (line !== '' && measure(next) > maxWidth) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

function canvasToBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png');
  });
}

/** Draws `image` with a footer of attribution, source and as-of lines underneath. */
export async function compositeWithFooter(
  image: CanvasImageSource & { width: number; height: number },
  footerLines: readonly string[],
  scale = 1,
): Promise<Blob> {
  const w = image.width;
  const font = Math.max(11, Math.round(12 * scale));
  const pad = Math.round(10 * scale);
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) throw new Error('canvas');
  probe.font = `${font}px system-ui, sans-serif`;
  const lines = footerLines.flatMap((l) => wrapLines(l, w - pad * 2, (s) => probe.measureText(s).width));
  const lineH = Math.round(font * 1.4);
  const footerH = pad * 2 + lines.length * lineH;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = image.height + footerH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = tokenColor('card');
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  ctx.fillStyle = tokenColor('muted-foreground');
  ctx.font = `${font}px system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, pad, image.height + pad + i * lineH));
  return canvasToBlob(canvas);
}

export async function chartPngWithFooter(dataUrl: string, footerLines: readonly string[]): Promise<Blob> {
  const img = await loadImage(dataUrl);
  return compositeWithFooter(img, footerLines, 2);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeFilename(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'atlas'
  );
}
