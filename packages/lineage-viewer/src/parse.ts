import { LineageGraph } from '@noesis/shared';

export const SUPPORTED_SCHEMA_VERSION = 1;
const MAX_REPORTED_ISSUES = 10;

export type ParseOutcome = { ok: true; graph: LineageGraph } | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** JSON.parse step of parseLineageGraph, split out so a worker can report progress between the steps. */
export function parseLineageJson(text: string): { ok: true; data: unknown } | { ok: false; errors: string[] } {
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch (error) {
    const detail = error instanceof Error ? ` (${error.message})` : '';
    return { ok: false, errors: [`This file is not valid JSON${detail}.`] };
  }
}

/** Parses and validates lineage JSON text. Never throws; returns readable errors. */
export function parseLineageGraph(text: string): ParseOutcome {
  const json = parseLineageJson(text);
  if (!json.ok) return json;
  return validateLineageData(json.data);
}

/** Version check + Zod validation of already parsed JSON. Never throws. */
export function validateLineageData(data: unknown): ParseOutcome {
  if (!isRecord(data)) {
    return { ok: false, errors: ['This file is not a lineage graph: expected a JSON object at the top level.'] };
  }
  if (!('schemaVersion' in data)) {
    return {
      ok: false,
      errors: ['This file is not a Noesis lineage graph: it has no "schemaVersion" field.'],
    };
  }
  if (data.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    const found = typeof data.schemaVersion === 'number' || typeof data.schemaVersion === 'string'
      ? String(data.schemaVersion)
      : 'unknown';
    return {
      ok: false,
      errors: [
        `This file uses lineage schema version ${found}, but this viewer supports version ${SUPPORTED_SCHEMA_VERSION}. ` +
          'Update the viewer or re-run the scan with a matching noesis-lineage version.',
      ],
    };
  }
  const result = LineageGraph.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues;
    const errors = issues.slice(0, MAX_REPORTED_ISSUES).map((issue) => {
      const path = issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)';
      return `${path}: ${issue.message}`;
    });
    if (issues.length > MAX_REPORTED_ISSUES) {
      errors.push(`...and ${issues.length - MAX_REPORTED_ISSUES} more problems.`);
    }
    return { ok: false, errors: ['This file does not match the lineage graph schema.', ...errors] };
  }
  return { ok: true, graph: result.data };
}
