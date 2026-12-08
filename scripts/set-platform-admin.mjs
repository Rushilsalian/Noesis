#!/usr/bin/env node
/**
 * One-off bootstrap script to grant `is_platform_admin = true` to the user
 * whose email matches `NOESIS_ADMIN_EMAIL` (Step 2 of Phase 5.2).
 *
 * Reads credentials strictly from runtime env (never hard-coded).
 */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../packages/db/package.json', import.meta.url));
const { createClient } = require('@supabase/supabase-js');

if (existsSync('.env.local')) {
  process.loadEnvFile('.env.local');
}

function requireFirstEnv(names) {
  for (const name of names) {
    const val = process.env[name]?.trim();
    if (val) return val;
  }
  throw new Error(`Missing required environment variable: ${names[0]}`);
}

async function main() {
  const supabaseUrl = requireFirstEnv(['NEXT_PUBLIC_SUPABASE_URL', 'NOESIS_TEST_SUPABASE_URL']);
  const secretKey = requireFirstEnv(['SUPABASE_SECRET_KEY', 'NOESIS_TEST_SUPABASE_SECRET_KEY']);
  const adminEmail = requireFirstEnv(['NOESIS_ADMIN_EMAIL']).toLowerCase();

  const db = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: existing, error: selErr } = await db
    .from('noesis_users')
    .select('id, is_platform_admin')
    .eq('email', adminEmail)
    .maybeSingle();

  if (selErr) {
    throw new Error(`Failed to query noesis_users: ${selErr.message}`);
  }

  if (existing) {
    if (existing.is_platform_admin) {
      console.log('Platform admin flag already enabled.');
      return;
    }
    const { error: updErr } = await db
      .from('noesis_users')
      .update({ is_platform_admin: true })
      .eq('id', existing.id);
    if (updErr) {
      throw new Error(`Failed to update noesis_users: ${updErr.message}`);
    }
    console.log('Updated existing noesis_users row with is_platform_admin = true.');
    return;
  }

  const { error: insErr } = await db
    .from('noesis_users')
    .insert({ email: adminEmail, is_platform_admin: true });
  if (insErr) {
    throw new Error(`Failed to insert platform admin user: ${insErr.message}`);
  }
  console.log('Created noesis_users row with is_platform_admin = true.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

