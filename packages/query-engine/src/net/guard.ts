import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';

export type NetErrorCode = 'blocked_host' | 'unresolvable';

export class NetError extends Error {
  readonly code: NetErrorCode;
  constructor(code: NetErrorCode) {
    super(code);
    this.name = 'NetError';
    this.code = code;
  }
}

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export type LookupAll = (host: string) => Promise<ResolvedAddress[]>;

export type EnvLike = Record<string, string | undefined>;

/**
 * Private hosts are allowed only for local development: the flag must be exactly "1" and no
 * Vercel environment marker may be present.
 */
export function privateHostsAllowed(env: EnvLike = process.env): boolean {
  if (env.NOESIS_ALLOW_PRIVATE_DATASOURCES !== '1') return false;
  if (env.VERCEL_ENV || env.VERCEL) return false;
  // Relaxed TLS and private hosts are never acceptable in a production build, wherever it runs.
  if (env.NODE_ENV === 'production') return false;
  return true;
}

/**
 * True for anything that is not a plain public unicast address. Covers loopback, RFC 1918,
 * CGNAT, link-local (cloud metadata), 0.0.0.0/8, multicast, broadcast, reserved ranges,
 * ::1, fc00::/7, fe80::/10, transitional IPv6 forms and IPv4-mapped forms of all of these.
 * Unparseable input is blocked.
 */
export function isBlockedAddress(ip: string): boolean {
  if (!ipaddr.isValid(ip)) return true;
  const raw = ipaddr.parse(ip);
  // ::/96 (IPv4-compatible, e.g. ::7f00:1) can embed any IPv4 address, including private ones.
  if (raw.kind() === 'ipv6' && (raw as ipaddr.IPv6).parts.slice(0, 6).every((p) => p === 0)) return true;
  let addr: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    addr = ipaddr.process(ip);
  } catch {
    return true;
  }
  if (addr.kind() === 'ipv6') {
    const v6 = addr as ipaddr.IPv6;
    if (v6.isIPv4MappedAddress()) return isBlockedAddress(v6.toIPv4Address().toString());
  }
  return addr.range() !== 'unicast';
}

/** Hostname of our own Supabase project (a datasource must never point at it). */
export function ownSupabaseHost(env: EnvLike = process.env): string | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isOwnSupabaseHost(host: string, env: EnvLike = process.env): boolean {
  const own = ownSupabaseHost(env);
  if (!own) return false;
  const h = host.toLowerCase().replace(/\.$/, '');
  if (h === own) return true;
  const ref = own.split('.')[0];
  // db.<ref>.supabase.co and similar project-scoped hosts
  return Boolean(ref) && own.endsWith('.supabase.co') && h.endsWith(`.${ref}.supabase.co`);
}

/**
 * True for Supabase shared-pooler hosts (*.pooler.supabase.com) when the connection username
 * carries our own project ref (`user.<ref>`). The ref is derived from the same env var as
 * `isOwnSupabaseHost`.
 */
export function isOwnSupabasePooler(host: string, user: string | undefined, env: EnvLike = process.env): boolean {
  const own = ownSupabaseHost(env);
  if (!own || !user) return false;
  const ref = own.split('.')[0];
  if (!ref) return false;
  const h = host.toLowerCase().replace(/\.$/, '');
  if (!h.endsWith('.pooler.supabase.com')) return false;
  const dot = user.lastIndexOf('.');
  return dot >= 0 && user.slice(dot + 1).toLowerCase() === ref;
}

const defaultLookup: LookupAll = async (host) => {
  const rows = await dnsLookup(host, { all: true, verbatim: true });
  return rows.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }));
};

export interface ResolveOptions {
  env?: EnvLike;
  /** Datasource username; lets the guard recognise our own project on a shared pooler. */
  user?: string;
  lookup?: LookupAll;
}

/**
 * Resolves `host` and returns the address to connect to (callers must connect to this IP,
 * not the hostname, so DNS rebinding between check and connect is impossible).
 * Every resolved address must pass; one blocked address rejects the host.
 */
export async function resolvePinnedHost(host: string, opts: ResolveOptions = {}): Promise<ResolvedAddress> {
  const env = opts.env ?? process.env;
  const allowPrivate = privateHostsAllowed(env);
  if (!allowPrivate && (isOwnSupabaseHost(host, env) || isOwnSupabasePooler(host, opts.user, env))) {
    throw new NetError('blocked_host');
  }

  let addresses: ResolvedAddress[];
  const literal = isIP(host);
  if (literal) {
    addresses = [{ address: host, family: literal === 6 ? 6 : 4 }];
  } else {
    try {
      addresses = await (opts.lookup ?? defaultLookup)(host);
    } catch {
      throw new NetError('unresolvable');
    }
  }
  if (addresses.length === 0) throw new NetError('unresolvable');
  if (!allowPrivate && addresses.some((a) => isBlockedAddress(a.address))) {
    throw new NetError('blocked_host');
  }
  return addresses[0] as ResolvedAddress;
}

/**
 * Save-time check: rejects blocked hosts but tolerates DNS failures (the connection test
 * reports those as unreachable).
 */
export async function assertHostAllowed(host: string, opts: ResolveOptions = {}): Promise<void> {
  try {
    await resolvePinnedHost(host, opts);
  } catch (e) {
    if (e instanceof NetError && e.code === 'unresolvable') return;
    throw e;
  }
}
