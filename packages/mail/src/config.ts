export interface NoesisMailConfig {
  readonly host: string;
  readonly port: number;
  readonly secure: boolean;
  readonly user: string;
  readonly pass: string;
  readonly from: string;
}

const REQUIRED_VARS = [
  'NOESIS_SMTP_HOST',
  'NOESIS_SMTP_PORT',
  'NOESIS_SMTP_USER',
  'NOESIS_SMTP_PASS',
  'NOESIS_SMTP_FROM',
] as const;

/**
 * Reads runtime SMTP configuration from `NOESIS_SMTP_*` env vars.
 * Throws an error naming the missing variable if any required setting is absent.
 */
export function getNoesisMailConfig(
  env: Record<string, string | undefined> = process.env,
): NoesisMailConfig {
  for (const key of REQUIRED_VARS) {
    if (!env[key]?.trim()) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  const host = env.NOESIS_SMTP_HOST!.trim();
  const rawPort = Number.parseInt(env.NOESIS_SMTP_PORT!.trim(), 10);
  if (!Number.isFinite(rawPort) || rawPort <= 0 || rawPort > 65535) {
    throw new Error('Invalid environment variable: NOESIS_SMTP_PORT');
  }

  const rawSecure = env.NOESIS_SMTP_SECURE?.trim().toLowerCase();
  const secure = rawSecure ? rawSecure === 'true' || rawSecure === '1' : rawPort === 465;

  return {
    host,
    port: rawPort,
    secure,
    user: env.NOESIS_SMTP_USER!.trim(),
    pass: env.NOESIS_SMTP_PASS!.trim(),
    from: env.NOESIS_SMTP_FROM!.trim(),
  };
}

export function isNoesisMailConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  try {
    getNoesisMailConfig(env);
    return true;
  } catch {
    return false;
  }
}

