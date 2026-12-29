import { describe, expect, it } from 'vitest';
import { advance, MAX_CATCH_UP, STEP } from './clock';

const stepsFor = (frame: number, seconds: number) => {
  let carry = 0;
  let steps = 0;
  for (let i = 0; i < Math.round(seconds / frame); i++) {
    const r = advance(carry, frame);
    carry = r.carry;
    steps += r.steps;
  }
  return steps;
};

describe('fixed-step clock', () => {
  it('runs the same number of steps at 144, 60 and 10 frames a second', () => {
    for (const fps of [144, 60, 10]) expect(Math.abs(stepsFor(1 / fps, 10) - 600), `${fps} fps`).toBeLessThanOrEqual(1);
  });

  it('does not jump ahead after a long stall', () => {
    expect(advance(0, 30).steps).toBe(Math.round(MAX_CATCH_UP / STEP));
  });
});
