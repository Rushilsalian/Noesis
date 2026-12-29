'use client';

import { useEffect, useRef } from 'react';
import { advance, STEP } from '../../lib/game/clock';

/** While `running`, calls `onFrame(STEP)` once for each fixed step that real time has covered. */
export function useAnimationFrame(onFrame: (dt: number) => void, running: boolean): void {
  const ref = useRef(onFrame);
  useEffect(() => {
    ref.current = onFrame;
  }, [onFrame]);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let carry = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const next = advance(carry, (t - last) / 1000);
      last = t;
      carry = next.carry;
      for (let i = 0; i < next.steps; i++) ref.current(STEP);
      raf = requestAnimationFrame(tick);
    };
    // Time spent in a hidden tab is not played back.
    const onVisible = () => {
      last = performance.now();
    };
    document.addEventListener('visibilitychange', onVisible);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [running]);
}
