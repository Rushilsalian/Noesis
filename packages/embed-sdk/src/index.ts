import { defineNoesisDashboard } from './element';

defineNoesisDashboard();

export { defineNoesisDashboard, ELEMENT_TAG, NoesisDashboardElement } from './element';
export type {
  EmbedErrorCode,
  EmbedErrorInfo,
  EmbedHandlers,
  EmbedTheme,
  FilterValues,
  LoadInfo,
  NoesisDashboardApi,
  NoesisDashboardOptions,
  NumberNotation,
  TokenExpiringInfo,
} from './core/types';
