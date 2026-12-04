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
if (!url || !secret) throw new Error('MISSING ENV: NOESIS_TEST_SUPABASE_URL / NOESIS_TEST_SUPABASE_SECRET_KEY');
if (new URL(url).hostname !== ALLOWED_HOST) throw new Error(`PROJECT GUARD: host must be ${ALLOWED_HOST}`);

const svc = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

/**
 * Creates the user, or resolves the existing one without listing auth.users. createUser runs first
 * because generateLink can itself create a user (without the noesis_test flag).
 */
async function ensureUserId() {
  const u = await svc.auth.admin.createUser({
    email: EMAIL,
    email_confirm: true,
    app_metadata: { noesis_test: true, noesis_purpose: 'design-qa' },
  });
  if (!u.error && u.data.user) {
    console.log('user: created');
    return u.data.user.id;
  }
  if (!/already|exists|registered/i.test(u.error?.message ?? '')) throw new Error(`createUser failed: ${u.error?.message}`);
  const r = await svc.auth.admin.generateLink({ type: 'magiclink', email: EMAIL });
  if (r.error || !r.data.user) throw new Error(`lookup failed: ${r.error?.message}`);
  console.log('user: exists');
  return r.data.user.id;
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
  const { chromium } = await import('@playwright/test');
  const link = await svc.auth.admin.generateLink({ type: 'magiclink', email: EMAIL });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) throw new Error(`generateLink failed: ${link.error?.message}`);
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const res = await page.goto(
    `${origin.replace(/\/+$/, '')}/auth/callback?token_hash=${encodeURIComponent(tokenHash)}&type=magiclink&next=%2F`,
  );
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
    const u = await svc.auth.admin.getUserById(id);
    const user = u.data?.user;
    if (u.error || !user || user.email !== EMAIL || user.app_metadata?.noesis_test !== true) {
      throw new Error('ABORT: workspace creator is not the design-QA test user; nothing deleted');
    }
  }
  const w = await svc.from('noesis_workspaces').delete().eq('slug', SLUG);
  if (w.error) throw new Error(`workspace delete failed: ${w.error.message}`);
  if (id) {
    const d = await svc.auth.admin.deleteUser(id);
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
