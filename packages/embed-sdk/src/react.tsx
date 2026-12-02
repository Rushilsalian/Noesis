'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { EmbedApp } from './core/EmbedApp';
import { installStyles } from './core/styles';
import type { NoesisDashboardApi, NoesisDashboardOptions } from './core/types';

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

export interface NoesisDashboardProps extends NoesisDashboardOptions {
  /** Imperative API: setFilters, getFilters, refresh, setToken. */
  ref?: Ref<NoesisDashboardApi>;
  className?: string;
  style?: CSSProperties;
}

/**
 * Embeds a published Noesis dashboard. Rendering happens inside an open Shadow DOM, so host CSS
 * cannot leak in; theme tokens are the only styling surface.
 */
export function NoesisDashboard({ ref, className, style, ...options }: NoesisDashboardProps): ReactNode {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [shadow, setShadow] = useState<ShadowRoot | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    installStyles(root);
    setShadow(root);
  }, []);

  return (
    <div ref={hostRef} className={className} style={{ display: 'block', ...style }} data-noesis-host="">
      {shadow ? createPortal(<EmbedApp {...options} {...(ref ? { apiRef: ref } : {})} />, shadow) : null}
    </div>
  );
}
