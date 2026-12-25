export function starsFor(score: number, max: number): 0 | 1 | 2 | 3 {
  if (max <= 0) return 0;
  const ratio = score / max;
  if (ratio >= 0.85) return 3;
  if (ratio >= 0.6) return 2;
  if (ratio >= 0.3) return 1;
  return 0;
}
