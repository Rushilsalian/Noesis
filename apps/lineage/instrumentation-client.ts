import * as Sentry from '@sentry/nextjs';
import { scrubSentryEvent } from '@noesis/shared';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();

if (dsn) {
  Sentry.init({
    dsn,
    enabled: true,
    tracesSampleRate: 0.05,
    beforeSend(event) {
      return scrubSentryEvent(event as unknown as Parameters<typeof scrubSentryEvent>[0]) as unknown as typeof event;
    },
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
