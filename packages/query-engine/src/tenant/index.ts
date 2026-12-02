import type { Dataset, MemberRole, PreviewTenant } from '@noesis/shared';
import type { QuerySource, TenantScope } from '../types';
import { QueryEngineError } from '../validate/errors';

export type TenantValue = string | number;

/**
 * Console scope from a signed-in member's preview choice. This is the ONLY producer of
 * `console_all`; the embed path builds scopes with `createEmbedScope` and cannot request it.
 */
export function createConsoleScope(role: MemberRole, preview: PreviewTenant): TenantScope {
  // Every member role may preview; an unknown role value (defensive) may not.
  if (!['owner', 'admin', 'editor', 'viewer'].includes(role)) {
    throw new QueryEngineError('forbidden');
  }
  return preview.mode === 'all'
    ? { kind: 'console_all' }
    : { kind: 'tenant', value: preview.value };
}

/** Embed scope: always a concrete tenant from a verified token (Phase 3). */
export function createEmbedScope(verifiedTenant: TenantValue): Extract<TenantScope, { kind: 'tenant' }> {
  return { kind: 'tenant', value: verifiedTenant };
}

/** Rejects `console_all` for any non-console source (runtime guard behind the types). */
export function assertScopeAllowed(source: QuerySource, scope: TenantScope): void {
  if (scope.kind === 'console_all' && source !== 'console') throw new QueryEngineError('forbidden');
}

/** Embed queries need an embeddable dataset with a tenant column. */
export function assertEmbeddable(
  dataset: Pick<Dataset, 'embeddable' | 'tenantColumn' | 'tenantColumnType'>,
): void {
  if (!dataset.embeddable || dataset.tenantColumn === null || dataset.tenantColumnType === null) {
    throw new QueryEngineError('dataset_not_embeddable');
  }
}

/** Coerces the tenant value to the dataset's tenant column type. */
export function coerceTenantValue(
  type: NonNullable<Dataset['tenantColumnType']>,
  value: TenantValue,
): string | number {
  switch (type) {
    case 'integer': {
      const n = typeof value === 'number' ? value : /^-?\d{1,15}$/.test(value) ? Number(value) : NaN;
      if (!Number.isSafeInteger(n)) {
        throw new QueryEngineError('invalid_query', [
          { path: 'previewTenant', message: 'Tenant value must be an integer' },
        ]);
      }
      return n;
    }
    case 'uuid': {
      const s = String(value);
      if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(s)) {
        throw new QueryEngineError('invalid_query', [
          { path: 'previewTenant', message: 'Tenant value must be a UUID' },
        ]);
      }
      return s;
    }
    case 'string':
      return String(value);
  }
}
export * from './column-type';
