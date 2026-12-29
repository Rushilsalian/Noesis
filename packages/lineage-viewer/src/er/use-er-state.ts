import { useCallback, useMemo, useState } from 'react';
import type { GraphIndex } from '../model';
import { ER_MAX_TABLES, buildErModel, selectEr, type ErModel, type ErRelationship, type ErScope, type ErSelection } from './model';

export interface ErState {
  model: ErModel;
  /** Declared relationships, plus the guessed ones when they are switched on. */
  relationships: readonly ErRelationship[];
  showInferred: boolean;
  setShowInferred(on: boolean): void;
  scope: ErScope;
  /** Null goes back to the default scope. */
  setScope(scope: ErScope | null): void;
  /** True when every table fits, so "all" can be offered. */
  canShowAll: boolean;
  /** Schemas that have tables and pass the schema filter, with their table counts. */
  schemas: readonly (readonly [schema: string, tables: number])[];
  selection: ErSelection;
  expanded: ReadonlySet<string>;
  toggleExpanded(id: string): void;
}

/** State of the ER view. It lives in the viewer, so it survives a visit to the lineage view. */
export function useErState(index: GraphIndex, active: boolean, schemaFilter: ReadonlySet<string>): ErState | null {
  const [inferredChoice, setInferredChoice] = useState<boolean | null>(null);
  const [scopeChoice, setScope] = useState<ErScope | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const model = useMemo(() => (active ? buildErModel(index) : null), [active, index]);
  const toggleExpanded = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  // Guesses help most when nothing is declared; otherwise they are opt-in.
  const showInferred = inferredChoice ?? (model !== null && model.declared.length === 0);
  const relationships = useMemo(
    () => (model === null ? [] : showInferred ? [...model.declared, ...model.inferred] : model.declared),
    [model, showInferred],
  );
  const schemas = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of model?.tables ?? []) {
      if (schemaFilter.has(t.schema)) counts.set(t.schema, (counts.get(t.schema) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => a[0].localeCompare(b[0]));
  }, [model, schemaFilter]);
  const canShowAll = schemas.reduce((n, [, count]) => n + count, 0) <= ER_MAX_TABLES;

  const scope = useMemo<ErScope>(() => {
    if (scopeChoice?.kind === 'table') return scopeChoice;
    if (scopeChoice?.kind === 'schema' && schemas.some(([s]) => s === scopeChoice.schema)) return scopeChoice;
    if (canShowAll) return { kind: 'all' };
    const largest = schemas.reduce((a, b) => (b[1] > a[1] ? b : a));
    return { kind: 'schema', schema: largest[0] };
  }, [scopeChoice, schemas, canShowAll]);
  const selection = useMemo<ErSelection>(
    () => (model === null ? { tables: [], relationships: [], total: 0, totalRelationships: 0 } : selectEr(model, relationships, scope, schemaFilter)),
    [model, relationships, scope, schemaFilter],
  );
  return useMemo(
    () =>
      model === null
        ? null
        : {
            model,
            relationships,
            showInferred,
            setShowInferred: setInferredChoice,
            scope,
            setScope,
            canShowAll,
            schemas,
            selection,
            expanded,
            toggleExpanded,
          },
    [model, relationships, showInferred, scope, canShowAll, schemas, selection, expanded, toggleExpanded],
  );
}
