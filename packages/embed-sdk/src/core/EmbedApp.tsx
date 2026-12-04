import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { ChartTheme } from '@noesis/charts';
import { DashboardController } from './controller';
import { DashboardView } from './DashboardView';
import { EmbedError } from './errors';
import { TokenManager } from './token-manager';
import { applyThemeVars, validateTheme } from './theme';
import {
  DEFAULT_BASE_URL,
  DEFAULT_LOCALE,
  type EmbedHandlers,
  type FilterValues,
  type NoesisDashboardApi,
  type NoesisDashboardOptions,
} from './types';

export interface EmbedAppProps extends NoesisDashboardOptions {
  apiRef?: Ref<NoesisDashboardApi>;
}

/** CSS-variable theme: the real colours live in custom properties set on the root element. */
function buildChartTheme(radius: number): ChartTheme {
  const p = (i: number): string => `var(--noesis-chart-${i})`;
  return {
    palette: [p(1), p(2), p(3), p(4), p(5), p(6), p(7), p(8)],
    fontFamily: 'var(--noesis-font-family)',
    text: 'var(--noesis-text)',
    muted: 'var(--noesis-muted)',
    grid: 'var(--noesis-grid)',
    background: 'var(--noesis-surface)',
    danger: 'var(--noesis-danger)',
    radius,
  };
}

/** The renderer shared by the React component and the web component. */
export function EmbedApp(props: EmbedAppProps): ReactNode {
  const {
    baseUrl = DEFAULT_BASE_URL,
    dashboardId,
    token,
    getToken,
    theme,
    locale = DEFAULT_LOCALE,
    numberNotation,
    filters,
    defaultFilters,
    hideFilterBar = false,
    height,
    apiRef,
  } = props;

  // Latest callbacks without re-creating the controller.
  const handlers = useRef<EmbedHandlers>({});
  const getTokenRef = useRef<(() => Promise<string>) | undefined>(undefined);
  useEffect(() => {
    handlers.current = {
      ...(props.onLoad ? { onLoad: props.onLoad } : {}),
      ...(props.onError ? { onError: props.onError } : {}),
      ...(props.onFilterChange ? { onFilterChange: props.onFilterChange } : {}),
      ...(props.onTokenExpiring ? { onTokenExpiring: props.onTokenExpiring } : {}),
    };
    getTokenRef.current = getToken;
  });

  const tokensRef = useRef<TokenManager | null>(null);
  const [controller, setController] = useState<DashboardController | null>(null);
  const initialRef = useRef({ token, filters: filters ?? defaultFilters, hasGetToken: getToken !== undefined });

  useEffect(() => {
    const init = initialRef.current;
    const tokens = new TokenManager({
      token: init.token,
      getToken: init.hasGetToken ? () => (getTokenRef.current ? getTokenRef.current() : Promise.reject(new Error('no getToken'))) : undefined,
      onExpiring: (info) => handlers.current.onTokenExpiring?.(info),
      onRefreshError: (e: EmbedError) => handlers.current.onError?.(e.toInfo()),
    });
    tokensRef.current = tokens;
    const c = new DashboardController({
      baseUrl,
      dashboardId,
      tokens,
      handlers: () => handlers.current,
      initialFilters: init.filters,
    });
    setController(c);
    c.load();
    return () => {
      c.dispose();
      tokens.dispose();
      tokensRef.current = null;
      setController(null);
    };
  }, [baseUrl, dashboardId]);

  // A new token prop replaces the one in memory and reschedules the refresh.
  useEffect(() => {
    if (token && tokensRef.current && tokensRef.current.current() !== token) tokensRef.current.setToken(token);
  }, [token, controller]);

  // Controlled filters are mirrored into the controller without re-emitting.
  useEffect(() => {
    if (controller && filters) controller.setFilters(filters, false);
  }, [controller, filters]);

  const themeKey = JSON.stringify(theme ?? null);
  const tokens = useMemo(() => validateTheme(theme), [themeKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (rootRef.current) applyThemeVars(rootRef.current, tokens);
    if (tokens.rejected.length > 0) {
      handlers.current.onError?.({
        code: 'validation_failed',
        message: `Ignored invalid theme values: ${tokens.rejected.join(', ')}`,
        requestId: '',
      });
    }
  }, [tokens]);

  const chartTheme = useMemo(() => buildChartTheme(tokens.radius), [tokens.radius]);

  useImperativeHandle(
    apiRef,
    () => ({
      setFilters: (v: FilterValues) => controller?.setFilters(v),
      getFilters: () => controller?.getFilters() ?? {},
      refresh: () => controller?.refresh(),
      setToken: (t: string) => tokensRef.current?.setToken(t),
    }),
    [controller],
  );

  const onFilters = useCallback(
    (values: FilterValues) => {
      if (filters !== undefined) handlers.current.onFilterChange?.(values);
      else controller?.setFilters(values);
    },
    [controller, filters],
  );

  return (
    <div
      ref={rootRef}
      className="nd-root"
      style={height !== undefined ? { height } : undefined}
      data-noesis-dashboard={dashboardId}
    >
      {controller ? (
        <DashboardView
          controller={controller}
          theme={chartTheme}
          locale={locale}
          numberNotation={numberNotation}
          hideFilterBar={hideFilterBar}
          onFilters={onFilters}
        />
      ) : (
        <div className="nd-state" role="status" aria-busy="true">
          Loading dashboard…
        </div>
      )}
    </div>
  );
}
