#!/usr/bin/env node
// Phase 4.5 design-QA account on the DEV Supabase project (never production).
//
//   node scripts/design-qa-account.mjs ensure                 create (idempotent) user + workspace (plan atlas)
//   node scripts/design-qa-account.mjs signin <origin> <out>  sign in through <origin>/auth/callback, save Playwright storage state
//   node scripts/design-qa-account.mjs delete                 remove the workspace and the user
//
// Uses NOESIS_TEST_SUPABASE_* from the root .env.local and the same project guard as the e2e suites.
// Never prints keys, tokens or magic links. The workspace slug deliberately does not start with
// "rls-", so the RLS suite's leftover check is unaffected.
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const ALLOWED_HOST = 'whegskwiqjcllpwkfiro.supabase.co';
export const EMAIL = 'noesis-design-qa@example.com';
export const SLUG = 'design-qa';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const envFile = join(root, '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const url = process.env.NOESIS_TEST_SUPABASE_URL;
const secret = process.env.NOESIS_TEST_SUPABASE_SECRET_KEY;
const pepper = process.env.NOESIS_AUTH_PEPPER;
if (!url || !secret || !pepper) {
  throw new Error('MISSING ENV: NOESIS_TEST_SUPABASE_URL / NOESIS_TEST_SUPABASE_SECRET_KEY / NOESIS_AUTH_PEPPER');
}
if (new URL(url).hostname !== ALLOWED_HOST) throw new Error(`PROJECT GUARD: host must be ${ALLOWED_HOST}`);

const svc = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

function hashToken(token) {
  return createHmac('sha256', pepper).update(`token:v1:${token}`, 'utf8').digest('hex');
}

function hashCode(email, code) {
  return createHmac('sha256', pepper).update(`code:v1:${email.trim().toLowerCase()}\0${code}`, 'utf8').digest('hex');
}

async function ensureUserId() {
  const existing = await svc.from('noesis_users').select('id').eq('email', EMAIL).maybeSingle();
  if (existing.error) throw new Error(`user lookup failed: ${existing.error.message}`);
  if (existing.data?.id) {
    console.log('user: exists');
    return existing.data.id;
  }
  const inserted = await svc
    .from('noesis_users')
    .insert({ email: EMAIL, email_verified_at: new Date().toISOString() })
    .select('id')
    .single();
  if (inserted.error || !inserted.data) throw new Error(`create user failed: ${inserted.error?.message}`);
  console.log('user: created');
  return inserted.data.id;
}

async function ensure() {
  const userId = await ensureUserId();

  const existing = await svc.from('noesis_workspaces').select('id, plan').eq('slug', SLUG).maybeSingle();
  if (existing.error) throw new Error(`workspace lookup failed: ${existing.error.message}`);
  let workspaceId = existing.data?.id;
  if (!workspaceId) {
    const w = await svc.rpc('noesis_create_workspace', { p_name: 'Design QA', p_slug: SLUG, p_owner: userId });
    if (w.error || !w.data) throw new Error(`workspace failed: ${w.error?.message}`);
    workspaceId = w.data.id;
    console.log('workspace: created');
  } else console.log('workspace: exists');

  if (existing.data?.plan !== 'atlas') {
    const up = await svc.from('noesis_workspaces').update({ plan: 'atlas' }).eq('id', workspaceId);
    if (up.error) throw new Error(`plan failed: ${up.error.message}`);
    console.log('plan: atlas');
  }
  console.log(`ok: ${EMAIL}, workspace /app/${SLUG}`);
}

async function signin(origin, out) {
  if (!origin || !out) throw new Error('usage: signin <origin> <storage-state-out.json>');
  const outPath = resolve(out);
  const allowed = join(root, '.design-artifacts') + sep;
  if (!outPath.startsWith(allowed)) throw new Error(`refusing output path outside ${allowed}`);
  await ensureUserId();
  const token = randomBytes(32).toString('base64url');
  const ins = await svc.from('noesis_auth_codes').insert({
    email: EMAIL,
    code_hash: hashCode(EMAIL, '000000'),
    link_token_hash: hashToken(token),
    purpose: 'sign_in',
    expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    ip_hash: hashToken('design-qa'),
  });
  if (ins.error) throw new Error(`seed sign-in token failed: ${ins.error.message}`);
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const res = await page.goto(
    `${origin.replace(/\/+$/, '')}/auth/verify?token=${encodeURIComponent(token)}&next=%2F`,
  );
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => u.pathname !== '/auth/verify', { timeout: 15_000 });
  mkdirSync(dirname(outPath), { recursive: true });
  await ctx.storageState({ path: outPath });
  await browser.close();
  console.log(`signed in (status ${res?.status() ?? 'n/a'}); storage state saved to ${outPath}`);
}

async function del() {
  const ws = await svc.from('noesis_workspaces').select('created_by').eq('slug', SLUG).maybeSingle();
  if (ws.error) throw new Error(`workspace lookup failed: ${ws.error.message}`);
  const id = ws.data?.created_by;
  if (id) {
    const u = await svc.from('noesis_users').select('email').eq('id', id).maybeSingle();
    if (u.error || !u.data || u.data.email !== EMAIL) {
      throw new Error('ABORT: workspace creator is not the design-QA test user; nothing deleted');
    }
  }
  const w = await svc.from('noesis_workspaces').delete().eq('slug', SLUG);
  if (w.error) throw new Error(`workspace delete failed: ${w.error.message}`);
  await svc.from('noesis_auth_codes').delete().eq('email', EMAIL);
  if (id) {
    const d = await svc.from('noesis_users').delete().eq('id', id);
    if (d.error) throw new Error(`user delete failed: ${d.error.message}`);
  }
  console.log('deleted');
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'ensure') await ensure();
else if (cmd === 'signin') await signin(args[0], args[1]);
else if (cmd === 'delete') await del();
else {
  console.error('usage: design-qa-account.mjs ensure | signin <origin> <out.json> | delete');
  process.exit(2);
}
