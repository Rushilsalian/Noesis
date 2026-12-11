import { jsonError, newRequestId } from './http';

/** After this instant the apps/web mounts of the Lineage API return 410 (spec decision D8, 6 months). */
export const LEGACY_MOUNT_SUNSET = new Date('2027-06-10T00:00:00.000Z');

export const LEGACY_MOUNT_MESSAGE =
  'This endpoint has moved to https://lineage.usenoesis.dev. Upgrade the Noesis CLI: uvx noesis-lineage@latest, or pip install -U noesis-lineage.';

export interface LegacyMountOptions {
  /** Injectable clock for tests. */
  now?: () => Date;
  sunset?: Date;
}

/** Wraps a handler: unchanged before the sunset date, 410 with an upgrade message from then on. */
export function legacyMount<A extends unknown[]>(
  handler: (...args: A) => Promise<Response>,
  options: LegacyMountOptions = {},
): (...args: A) => Promise<Response> {
  const now = options.now ?? (() => new Date());
  const sunset = options.sunset ?? LEGACY_MOUNT_SUNSET;
  return (...args: A) => {
    if (now().getTime() >= sunset.getTime()) {
      return Promise.resolve(jsonError(410, 'not_found', LEGACY_MOUNT_MESSAGE, newRequestId()));
    }
    return handler(...args);
  };
}
