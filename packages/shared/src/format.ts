import { z } from 'zod';

export const CurrencyCode = z.enum(['INR', 'USD', 'EUR']);
export type CurrencyCode = z.infer<typeof CurrencyCode>;

/**
 * Number display contract shared by measures, charts and the SDK.
 * Default: INR with Indian digit grouping (1,23,45,678; compact K / L / Cr).
 */
export const NumberFormat = z
  .strictObject({
    style: z.enum(['number', 'currency', 'percent']).default('currency'),
    currency: CurrencyCode.optional(),
    notation: z.enum(['indian', 'international']).default('indian'),
    compact: z.boolean().default(false),
    decimals: z.number().int().min(0).max(4).default(2),
  })
  .transform((v) => (v.style === 'currency' && v.currency === undefined ? { ...v, currency: 'INR' as const } : v))
  .superRefine((v, ctx) => {
    if (v.style !== 'currency' && v.currency !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['currency'],
        message: 'currency is only valid when style is "currency"',
      });
    }
  });
export type NumberFormat = z.output<typeof NumberFormat>;
export type NumberFormatInput = z.input<typeof NumberFormat>;

export const DEFAULT_NUMBER_FORMAT: NumberFormat = {
  style: 'currency',
  currency: 'INR',
  notation: 'indian',
  compact: false,
  decimals: 2,
};
