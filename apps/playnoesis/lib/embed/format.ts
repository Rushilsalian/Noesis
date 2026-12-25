/** Indian digit grouping: 18450000 -> "1,84,50,000". */
export function groupIndian(value: number): string {
  const negative = value < 0;
  const [intPart, frac] = Math.abs(value).toFixed(0).split('.') as [string, string | undefined];
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
  return `${negative ? '-' : ''}${grouped}${frac ? `.${frac}` : ''}`;
}

/** Two decimals, rounded half-up from an integer to avoid float drift (1.845 -> "1.85"). */
const twoDp = (value: number, unit: number): string => {
  const hundredths = Math.round(value / (unit / 100));
  return (hundredths / 100).toFixed(2).replace(/\.?0+$/, '');
};

/** Compact INR: crore (1e7) and lakh (1e5), else full grouping. 18450000 -> "₹1.85 Cr". */
export function formatInr(value: number, style: 'compact' | 'full' = 'compact'): string {
  if (style === 'full') return `₹${groupIndian(value)}`;
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${twoDp(abs, 1e7)} Cr`;
  if (abs >= 1e5) return `${sign}₹${twoDp(abs, 1e5)} L`;
  return `${sign}₹${groupIndian(abs)}`;
}
