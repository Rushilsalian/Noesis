'use client';

import { useEffect, useRef } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Number that counts up the first time it scrolls into view. The server markup is the final value
 * (correct without JS) and width is reserved in `ch` with tabular figures, so nothing shifts.
 * No animation under reduced motion, or if the number is already visible when the page loads.
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined' || window.matchMedia(QUERY).matches) return undefined;
    let raf = 0;
    let first = true;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (first) {
          first = false;
          // Already on screen at load: keep the final value (no flash).
          if (visible) {
            io.disconnect();
            return;
          }
          // Offscreen: keep the final value in place (screenshots, print, find-in-page) until it animates.
          return;
        }
        if (!visible) return;
        io.disconnect();
        el.textContent = '0';
        const start = performance.now();
        const dur = 900;
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / dur);
          const eased = 1 - Math.pow(1 - t, 3);
          el.textContent = String(Math.round(value * eased));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = String(value);
    };
  }, [value]);
  return (
    <span
      ref={ref}
      className={className}
      style={{ display: 'inline-block', minWidth: `${String(value).length}ch`, fontVariantNumeric: 'tabular-nums' }}
    >
      {value}
    </span>
  );
}
