declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

/** Queues a GTM event. Never pass personal data: emails, names or free text. */
export function trackEvent(event: 'generate_lead', params: Readonly<Record<string, string>>): void {
  window.dataLayer?.push({ event, ...params });
}
