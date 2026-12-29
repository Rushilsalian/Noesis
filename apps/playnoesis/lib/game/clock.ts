/** Fixed-step game clock: the simulation advances in equal steps however fast frames arrive. */
export const STEP = 1 / 60;
/** Longest gap replayed after a stall or a hidden tab, so the game never jumps ahead. */
export const MAX_CATCH_UP = 0.25;

/** Turn elapsed real time into whole steps, carrying the remainder to the next frame. */
export function advance(carry: number, elapsed: number): { steps: number; carry: number } {
  const total = carry + Math.min(MAX_CATCH_UP, Math.max(0, elapsed));
  const steps = Math.floor(total / STEP + 1e-9);
  return { steps, carry: Math.max(0, total - steps * STEP) };
}
