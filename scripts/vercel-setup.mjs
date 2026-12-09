#!/usr/bin/env node
// Vercel Project Setup Script
// Run: node scripts/vercel-setup.mjs
// Requires: vercel CLI logged in (`vercel login`)

import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

const PROJECTS = [
  {
    name: 'noesis-site',
    rootDir: 'apps/main-site',
    filter: 'main-site',
    domain: 'usenoesis.dev',
    alias: ['www.usenoesis.dev'],
    env: [
      'NEXT_PUBLIC_SITE_URL=https://usenoesis.dev',
      'NEXT_PUBLIC_WEB_APP_URL=https://app.usenoesis.dev',
      'NEXT_PUBLIC_ATLAS_APP_URL=https://atlas.usenoesis.dev',
      'NEXT_PUBLIC_APP_URL=https://app.usenoesis.dev',
      'NEXT_PUBLIC_CONTACT_EMAIL=hello@usenoesis.dev',
    ],
  },
  {
    name: 'noesis-web',
    rootDir: 'apps/web',
    filter: 'web',
    domain: 'app.usenoesis.dev',
    alias: [],
    env: [
      'NEXT_PUBLIC_SITE_URL=https://usenoesis.dev',
      'NEXT_PUBLIC_WEB_APP_URL=https://app.usenoesis.dev',
      'NEXT_PUBLIC_ATLAS_APP_URL=https://atlas.usenoesis.dev',
      'NEXT_PUBLIC_APP_URL=https://app.usenoesis.dev',
    ],
  },
  {
    name: 'noesis-atlas',
    rootDir: 'apps/atlas',
    filter: 'atlas',
    domain: 'atlas.usenoesis.dev',
    alias: [],
    env: [
      'NEXT_PUBLIC_SITE_URL=https://usenoesis.dev',
      'NEXT_PUBLIC_WEB_APP_URL=https://app.usenoesis.dev',
      'NEXT_PUBLIC_ATLAS_APP_URL=https://atlas.usenoesis.dev',
    ],
  },
];

function run(cmd, opts = {}) {
  console.log(`\n$ ${cmd}`);
  try {
    const out = execSync(cmd, {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: 'inherit',
      ...opts,
    });
    return out;
  } catch (e) {
    console.error(`❌ Command failed: ${cmd}`);
    process.exit(1);
  }
}

function projectExists(name) {
  try {
    execSync(`vercel project ls --scope=personal`, { encoding: 'utf8', stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  console.log('🚀 Setting up 3 Vercel projects for Noesis...\n');

  // Check vercel CLI
  run('vercel --version');

  for (const p of PROJECTS) {
    console.log(`\n═══════════════════════════════════════`);
    console.log(`📦 Project: ${p.name}`);
    console.log(`═══════════════════════════════════════`);

    // 1. Create project (or link if exists)
    try {
      run(`vercel link --project=${p.name} --yes --scope=personal`, { stdio: 'pipe' });
      console.log(`✅ Linked existing project: ${p.name}`);
    } catch {
      console.log(`Creating new project: ${p.name}...`);
      run(`vercel project add ${p.name} --scope=personal --framework=nextjs --root-directory=${p.rootDir} --build-command="pnpm turbo run build --filter=${p.filter}" --install-command="pnpm install --frozen-lockfile" --output-directory=.next --node-version=24`, { stdio: 'pipe' });
      run(`vercel link --project=${p.name} --yes --scope=personal`);
      console.log(`✅ Created and linked: ${p.name}`);
    }

    // 2. Set environment variables (from .env.import)
    console.log(`\n📝 Setting environment variables...`);
    // Note: You'll need to run `vercel env add` for each secret manually or use `vercel env pull`
    // This script shows what needs to be set
    console.log(`   Import .env.import via Vercel Dashboard → ${p.name} → Settings → Environment Variables`);
    console.log(`   Or run: vercel env add <KEY> production < ${p.name}.env`);

    // 3. Add custom domain
    console.log(`\n🌐 Adding domain: ${p.domain}`);
    try {
      run(`vercel domains add ${p.domain} --scope=personal`, { stdio: 'pipe' });
      run(`vercel alias set ${p.name} ${p.domain} --scope=personal`, { stdio: 'pipe' });
      console.log(`✅ Domain added: ${p.domain}`);
    } catch (e) {
      console.log(`⚠️  Domain may already exist or need manual setup`);
    }

    for (const alias of p.alias) {
      try {
        run(`vercel alias set ${p.name} ${alias} --scope=personal`, { stdio: 'pipe' });
        console.log(`✅ Alias added: ${alias}`);
      } catch {
        console.log(`⚠️  Alias ${alias} needs manual setup`);
      }
    }

    // 4. Set ignored build step
    console.log(`\n⚙️  Setting ignored build step...`);
    try {
      run(`vercel project update ${p.name} --ignored-build-step="npx turbo-ignore --fallback=HEAD^1" --scope=personal`, { stdio: 'pipe' });
      console.log(`✅ Ignored build step configured`);
    } catch {
      console.log(`⚠️  Set manually in Dashboard → Settings → General → Ignored Build Step`);
    }
  }

  console.log('\n═══════════════════════════════════════');
  console.log('✅ All projects configured!');
  console.log('═══════════════════════════════════════');
  console.log('\n📋 NEXT STEPS:');
  console.log('1. Go to Vercel Dashboard → each project → Settings → Environment Variables');
  console.log('2. Import .env.import file for each project');
  console.log('3. Add your real SMTP, UPI, Supabase secrets');
  console.log('4. Deploy each project: vercel --prod --scope=personal');
  console.log('\n🌐 Expected URLs:');
  console.log('   https://usenoesis.dev       → noesis-site');
  console.log('   https://app.usenoesis.dev   → noesis-web');
  console.log('   https://atlas.usenoesis.dev → noesis-atlas');
}

main().catch(console.error);