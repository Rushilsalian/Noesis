'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

export interface UseInViewOptions {
  /** Stop observing after the first time the element is visible (default true). */
  once?: boolean;
  rootMargin?: string;
  threshold?: number;
}

/**
 * IntersectionObserver hook. Returns `null` until measured (render the final state for SSR and
 * no-JS, or without IntersectionObserver), then `true`/`false`.
 */
export function useInView<T extends Element>(
  options: UseInViewOptions = {},
): [RefObject<T | null>, boolean | null] {
  const { once = true, rootMargin = '0px 0px -10% 0px', threshold = 0.1 } = options;
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState<boolean | null>(null);

  useEffect(() => {
    const el = ref.current;
    // Without IntersectionObserver stay `null`: callers render the final state.
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        setInView(visible);
        if (visible && once) io.disconnect();
      },
      { rootMargin, threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [once, rootMargin, threshold]);

  return [ref, inView];
}
