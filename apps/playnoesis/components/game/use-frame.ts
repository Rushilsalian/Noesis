'use client';

import { useEffect, useRef } from 'react';

/** Calls `onFrame(dt)` every animation frame while `running`. dt is in seconds, capped at 50 ms. */
export function useAnimationFrame(onFrame: (dt: number) => void, running: boolean): void {
  const ref = useRef(onFrame);
  useEffect(() => {
    ref.current = onFrame;
  }, [onFrame]);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      ref.current(dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}
