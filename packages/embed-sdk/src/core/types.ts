// Public types are self-contained (no imports) so the published .d.ts files need no other package.

export type FilterScalar = string | number | boolean;
export type FilterValue = FilterScalar | FilterScalar[] | { from: string; to: string };

/** Filter values as exchanged with the API and the host, keyed by filter id. */
export type FilterValues = Record<string, FilterValue>;

/** API error codes the SDK can surface, plus client-side ones. */
export type EmbedErrorCode =
  | 'validation_failed'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'expired_token'
  | 'rate_limited'
  | 'unknown_field'
  | 'invalid_query'
  | 'datasource_inactive'
  | 'datasource_unreachable'
  | 'query_failed'
  | 'query_timeout'
  | 'invalid_token'
  | 'origin_not_allowed'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'internal'
  | 'network_error'
  | 'invalid_response'
  | 'config_error';

export interface EmbedErrorInfo {
  code: EmbedErrorCode;
  message: string;
  requestId: string;
  chartId?: string;
}

export interface LoadInfo {
  dashboardId: string;
  chartCount: number;
  durationMs: number;
}

export interface TokenExpiringInfo {
  /** ISO 8601 expiry of the token that is about to expire. */
  expiresAt: string;
}

/**
 * Theme tokens. Every colour must be a hex, rgb(a), hsl(a), named colour or `var(--x)`; anything else is
 * ignored and reported through `onError`.
 */
export interface EmbedTheme {
  /** Up to eight series colours. */
  palette?: readonly string[];
  fontFamily?: string;
  /** Base font size in px (10 to 24). */
  fontSize?: number;
  text?: string;
  muted?: string;
  grid?: string;
  background?: string;
  surface?: string;
  border?: string;
  /** Corner radius in px (0 to 24). */
  radius?: number;
}

export interface EmbedHandlers {
  onLoad?: (info: LoadInfo) => void;
  onError?: (error: EmbedErrorInfo) => void;
  onFilterChange?: (values: FilterValues) => void;
  onTokenExpiring?: (info: TokenExpiringInfo) => void;
}

export type NumberNotation = 'indian' | 'international';

/** Imperative API, exposed on the React ref and on the element. */
export interface NoesisDashboardApi {
  setFilters(values: FilterValues): void;
  getFilters(): FilterValues;
  refresh(): void;
  setToken(token: string): void;
}

export interface NoesisDashboardOptions extends EmbedHandlers {
  /** Defaults to the production API. */
  baseUrl?: string;
  dashboardId: string;
  token?: string;
  getToken?: () => Promise<string>;
  theme?: EmbedTheme;
  /** BCP 47 tag, default `en-IN`. */
  locale?: string;
  /** Overrides the notation of every measure. */
  numberNotation?: NumberNotation;
  /** Controlled filter values. */
  filters?: FilterValues;
  defaultFilters?: FilterValues;
  hideFilterBar?: boolean;
  /** px or any CSS length. */
  height?: number | string;
}

export const DEFAULT_BASE_URL = 'https://noesis-web-six.vercel.app';
export const DEFAULT_LOCALE = 'en-IN';
