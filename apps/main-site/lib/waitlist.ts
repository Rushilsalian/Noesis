import { createHash, createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isWaitlistStatus, WaitlistRequestSchema, type WaitlistRequest } from '@noesis/shared';
import { getBrandRegistry, getProductBySlug } from './registry';

const IP_SECRET_MIN_LENGTH = 32;

export interface WaitlistRateLimitResult {
  allowed: boolean;
  retryAfterS: number;
}

export interface WaitlistDeps {
  checkRateLimit: (ipBucketKey: string) => Promise<WaitlistRateLimitResult>;
  insertEntry: (entry: WaitlistRequest) => Promise<{ alreadyJoined: boolean }>;
  isProductEligible?: (slug: string) => boolean;
}

export function hashWaitlistClientIp(request: Request): string | null {
  const secret = process.env.NOESIS_RATE_LIMIT_IP_SECRET;
  if (!secret || secret.length < IP_SECRET_MIN_LENGTH) {
    if (process.env.VERCEL_ENV === 'production') return null;
    return createHash('sha256').update('waitlist:dev-unkeyed').digest('hex');
  }
  const fwd = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? '';
  const ip = fwd.trim().slice(0, 64) || 'unknown';
  const hmac = createHmac('sha256', secret).update(ip).digest('hex');
  return createHash('sha256').update(`waitlist.ip:${hmac}`).digest('hex');
}

export function defaultIsProductEligible(slug: string): boolean {
  const product = getProductBySlug(slug, getBrandRegistry());
  return Boolean(product && isWaitlistStatus(product.status));
}

export async function handleWaitlistPost(
  request: Request,
  deps: WaitlistDeps,
): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = WaitlistRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      { error: firstIssue?.message ?? 'Invalid waitlist submission.' },
      { status: 400 },
    );
  }

  const data = parsed.data;

  // Honeypot triggered: pretend success so bots do not retry or probe.
  if (data.website && data.website.trim().length > 0) {
    return NextResponse.json({ ok: true, alreadyJoined: false }, { status: 200 });
  }

  const isEligible = deps.isProductEligible ?? defaultIsProductEligible;
  if (!isEligible(data.productSlug)) {
    return NextResponse.json(
      { error: 'Waitlist is only open for beta, early-access and Noesis Lab products.' },
      { status: 400 },
    );
  }

  const bucketKey = hashWaitlistClientIp(request);
  if (!bucketKey) {
    return NextResponse.json(
      { error: 'Waitlist service is temporarily unavailable.' },
      { status: 503 },
    );
  }

  try {
    const limit = await deps.checkRateLimit(bucketKey);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a moment and try again.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterS) } },
      );
    }

    const result = await deps.insertEntry(data);
    return NextResponse.json(
      { ok: true, alreadyJoined: result.alreadyJoined },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { error: 'Could not save your waitlist request. Please try again.' },
      { status: 503 },
    );
  }
}

