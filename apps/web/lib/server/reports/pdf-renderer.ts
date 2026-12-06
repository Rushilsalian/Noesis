import type { ChartSpec, QueryResult } from '@noesis/shared';

export interface PdfChartSection {
  chart: ChartSpec;
  result: QueryResult | null;
  error?: string | undefined;
}

export interface DashboardPdfInput {
  dashboardName: string;
  scheduleName: string;
  tenantValue: string;
  generatedAtIso: string;
  charts: readonly PdfChartSection[];
}

function pdfEscape(text: string): string {
  // Keep clean ASCII for built-in PDF Helvetica font and escape parentheses/backslashes.
  const ascii = text
    .replace(/₹/g, 'INR ')
    .replace(/[^\x20-\x7E]/g, '?');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function formatCell(val: string | number | boolean | null): string {
  if (val === null) return '—';
  if (typeof val === 'number') return val.toLocaleString('en-IN');
  return String(val);
}

function buildLines(input: DashboardPdfInput): { text: string; size: number; bold?: boolean }[] {
  const lines: { text: string; size: number; bold?: boolean }[] = [
    { text: input.dashboardName, size: 16, bold: true },
    {
      text: `Schedule: ${input.scheduleName}   |   Tenant: ${input.tenantValue}   |   Generated: ${input.generatedAtIso.slice(0, 19).replace('T', ' ')} UTC`,
      size: 9,
    },
    { text: '----------------------------------------------------------------------------------------------', size: 9 },
  ];

  for (const sec of input.charts) {
    lines.push({ text: `${sec.chart.title} [${sec.chart.type.toUpperCase()}]`, size: 12, bold: true });
    if (sec.error) {
      lines.push({ text: `  Query error: ${sec.error}`, size: 9 });
      lines.push({ text: '', size: 6 });
      continue;
    }
    if (!sec.result || sec.result.rows.length === 0) {
      lines.push({ text: '  No matching rows for this tenant scope.', size: 9 });
      lines.push({ text: '', size: 6 });
      continue;
    }

    const headers = sec.result.columns.map((c) => c.label).join(' | ');
    lines.push({ text: `  ${headers}`, size: 9, bold: true });
    for (const row of sec.result.rows.slice(0, 12)) {
      const formatted = row.map((cell) => formatCell(cell)).join(' | ').slice(0, 105);
      lines.push({ text: `  ${formatted}`, size: 9 });
    }
    if (sec.result.rowCount > 12) {
      lines.push({ text: `  ... and ${sec.result.rowCount - 12} additional rows`, size: 8 });
    }
    lines.push({ text: '', size: 6 });
  }

  return lines;
}

/** Generates a deterministic multi-page PDF 1.4 binary summary without native Chrome dependencies. */
export function renderDashboardReportPdf(input: DashboardPdfInput): Buffer {
  const lines = buildLines(input);
  const pages: string[] = [];
  let y = 785;
  let streamLines: string[] = [];

  const flushPage = () => {
    if (streamLines.length === 0) return;
    pages.push(`BT\n${streamLines.join('\n')}\nET\n`);
    streamLines = [];
    y = 785;
  };

  for (const line of lines) {
    const step = line.size + 6;
    if (y - step < 50) {
      flushPage();
    }
    if (line.text) {
      const font = line.bold ? '/F2' : '/F1';
      streamLines.push(`${font} ${line.size} Tf 1 0 0 1 48 ${y} Tm (${pdfEscape(line.text)}) Tj`);
    }
    y -= step;
  }
  flushPage();

  if (pages.length === 0) {
    pages.push('BT\n/F1 12 Tf 1 0 0 1 48 785 Tm (Noesis Dashboard Report) Tj\nET\n');
  }

  // Build PDF objects:
  // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold),
  // 5..: alternating Page + Content stream pairs.
  const objects: string[] = [];
  const pageRefs: string[] = [];
  let objId = 5;

  for (let i = 0; i < pages.length; i += 1) {
    const pageId = objId++;
    const contentId = objId++;
    pageRefs.push(`${pageId} 0 R`);
    const content = pages[i]!;
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}endstream\nendobj\n`,
    );
  }

  const fixedObjects = [
    `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`,
    `2 0 obj\n<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pageRefs.length} >>\nendobj\n`,
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`,
    `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`,
    ...objects,
  ];

  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [];
  let cursor = Buffer.byteLength(chunks[0]!, 'latin1');

  for (const obj of fixedObjects) {
    offsets.push(cursor);
    chunks.push(obj);
    cursor += Buffer.byteLength(obj, 'latin1');
  }

  const xrefOffset = cursor;
  const totalObjects = fixedObjects.length + 1;
  chunks.push(`xref\n0 ${totalObjects}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    chunks.push(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return Buffer.from(chunks.join(''), 'latin1');
}

