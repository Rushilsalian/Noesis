import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { EmbedApp } from './core/EmbedApp';
import { EmbedError } from './core/errors';
import { installStyles } from './core/styles';
import type {
  EmbedErrorInfo,
  EmbedTheme,
  FilterValues,
  LoadInfo,
  NoesisDashboardApi,
  NoesisDashboardOptions,
  NumberNotation,
  TokenExpiringInfo,
} from './core/types';

export const ELEMENT_TAG = 'noesis-dashboard';

const ATTRS = ['token', 'dashboard-id', 'base-url', 'locale', 'number-notation', 'hide-filter-bar', 'height'] as const;

/**
 * `<noesis-dashboard dashboard-id="..." token="...">`. Attributes: token, dashboard-id, base-url,
 * locale, number-notation, hide-filter-bar, height. Properties: getToken, theme, filters,
 * defaultFilters. Events: noesis:load, noesis:error, noesis:filterchange, noesis:tokenexpiring.
 */
export class NoesisDashboardElement extends HTMLElement implements NoesisDashboardApi {
  static readonly observedAttributes: readonly string[] = ATTRS;

  private mount: HTMLDivElement | null = null;
  private root: Root | null = null;
  private api: NoesisDashboardApi | null = null;
  private queued = false;
  private configErrorSent = false;
  private props: {
    getToken?: () => Promise<string>;
    theme?: EmbedTheme;
    filters?: FilterValues;
    defaultFilters?: FilterValues;
    token?: string;
  } = {};

  get getToken(): (() => Promise<string>) | undefined {
    return this.props.getToken;
  }
  set getToken(fn: (() => Promise<string>) | undefined) {
    if (fn) this.props.getToken = fn;
    else delete this.props.getToken;
    this.scheduleRender();
  }

  get theme(): EmbedTheme | undefined {
    return this.props.theme;
  }
  set theme(v: EmbedTheme | undefined) {
    if (v) this.props.theme = v;
    else delete this.props.theme;
    this.scheduleRender();
  }

  get filters(): FilterValues | undefined {
    return this.props.filters;
  }
  set filters(v: FilterValues | undefined) {
    if (v) this.props.filters = v;
    else delete this.props.filters;
    this.scheduleRender();
  }

  get defaultFilters(): FilterValues | undefined {
    return this.props.defaultFilters;
  }
  set defaultFilters(v: FilterValues | undefined) {
    if (v) this.props.defaultFilters = v;
    else delete this.props.defaultFilters;
    this.scheduleRender();
  }

  setFilters(values: FilterValues): void {
    if (this.api) this.api.setFilters(values);
    else {
      this.props.defaultFilters = values;
      this.scheduleRender();
    }
  }

  getFilters(): FilterValues {
    return this.api ? this.api.getFilters() : { ...(this.props.defaultFilters ?? {}) };
  }

  refresh(): void {
    this.api?.refresh();
  }

  setToken(token: string): void {
    if (this.api) this.api.setToken(token);
    this.props.token = token;
    this.scheduleRender();
  }

  connectedCallback(): void {
    if (!this.mount) {
      const shadow = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
      installStyles(shadow);
      this.mount = document.createElement('div');
      shadow.appendChild(this.mount);
    }
    this.root = createRoot(this.mount);
    this.render();
  }

  disconnectedCallback(): void {
    this.root?.unmount();
    this.root = null;
    this.api = null;
  }

  attributeChangedCallback(): void {
    this.scheduleRender();
  }

  private scheduleRender(): void {
    if (this.queued || !this.root) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.render();
    });
  }

  private emit<T>(name: string, detail: T): void {
    this.dispatchEvent(new CustomEvent<T>(`noesis:${name}`, { detail, bubbles: true, composed: true }));
  }

  private options(): NoesisDashboardOptions | null {
    const dashboardId = this.getAttribute('dashboard-id');
    if (!dashboardId) return null;
    const token = this.props.token ?? this.getAttribute('token') ?? undefined;
    const baseUrl = this.getAttribute('base-url');
    const locale = this.getAttribute('locale');
    const notation = this.getAttribute('number-notation');
    const height = this.getAttribute('height');
    const p = this.props;
    return {
      dashboardId,
      ...(token ? { token } : {}),
      ...(p.getToken ? { getToken: p.getToken } : {}),
      ...(baseUrl ? { baseUrl } : {}),
      ...(locale ? { locale } : {}),
      ...(notation === 'indian' || notation === 'international' ? { numberNotation: notation as NumberNotation } : {}),
      ...(height ? { height: /^\d+$/.test(height) ? Number(height) : height } : {}),
      ...(p.theme ? { theme: p.theme } : {}),
      ...(p.filters ? { filters: p.filters } : {}),
      ...(p.defaultFilters ? { defaultFilters: p.defaultFilters } : {}),
      hideFilterBar: this.hasAttribute('hide-filter-bar'),
      onLoad: (d: LoadInfo) => this.emit('load', d),
      onError: (d: EmbedErrorInfo) => this.emit('error', d),
      onFilterChange: (d: FilterValues) => this.emit('filterchange', d),
      onTokenExpiring: (d: TokenExpiringInfo) => this.emit('tokenexpiring', d),
    };
  }

  private render(): void {
    if (!this.root) return;
    const opts = this.options();
    if (!opts) {
      this.root.render(null);
      if (!this.configErrorSent) {
        this.configErrorSent = true;
        this.emit('error', new EmbedError('config_error', 'The dashboard-id attribute is required.').toInfo());
      }
      return;
    }
    this.configErrorSent = false;
    this.root.render(
      createElement(EmbedApp, {
        ...opts,
        apiRef: (api: NoesisDashboardApi | null) => {
          this.api = api;
        },
      }),
    );
  }
}

/** Registers `<noesis-dashboard>` once; safe to call repeatedly and a no-op outside browsers. */
export function defineNoesisDashboard(tag: string = ELEMENT_TAG): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tag)) customElements.define(tag, NoesisDashboardElement);
}
