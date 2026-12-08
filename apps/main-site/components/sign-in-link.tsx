'use client';

import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};

function buildNextHref(baseHref: string, nextUrl: string): string {
  try {
    const u = new URL(baseHref);
    u.searchParams.set('next', nextUrl);
    return u.toString();
  } catch {
    return baseHref;
  }
}

export function SignInLink({
  signInHref,
  className,
  children = 'Sign in',
}: {
  readonly signInHref: string;
  readonly className?: string;
  readonly children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => null,
  );
  const href = origin
    ? buildNextHref(signInHref, `${origin}${pathname ?? '/'}`)
    : signInHref;

  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        event.preventDefault();
        window.location.assign(buildNextHref(signInHref, window.location.href));
      }}
    >
      {children}
    </a>
  );
}

