#!/usr/bin/env node
// Noesis setup verification (cross-platform, no Docker).
// Usage: node scripts/verify-env.mjs
//
// SQL Server settings are read from tools/lineage-cli/.env.local (git-ignored):
//   NOESIS_MSSQL_SERVER=localhost            (or host\instance, host,port)
//   NOESIS_MSSQL_USER=noesis_dev
//   NOESIS_MSSQL_PASSWORD=...
// Optional: NOESIS_SUPABASE_DEV_REF=<project ref> to assert the dev project is listed.
// The password is passed to sqlcmd via the SQLCMDPASSWORD env var, never on the command line,
// and is never printed.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, platform } from "node:os";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const isWin = platform() === "win32";
const results = [];
// --defer-sql: report SQL Server/AdventureWorks as DEFERRED (not run, not failing).
// Used while SQL Server setup is deferred to Phase 1 (Lineage).
const deferSql = process.argv.includes("--defer-sql");

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    encoding: "utf8",
    shell: opts.shell ?? isWin, // resolve .cmd/.ps1 shims on Windows
    timeout: opts.timeout ?? 120_000,
    env: { ...process.env, ...(opts.env ?? {}) },
  });
  return {
    ok: r.status === 0,
    out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim(),
  };
}

function record(name, pass, detail) {
  results.push({ name, pass, detail });
}

function firstLine(s) {
  // Skip blank lines and CLI hint/markup lines such as "<claude-code-hint ... />".
  return (s.split(/\r?\n/).find((l) => l.trim() && !l.trim().startsWith("<")) ?? "").trim();
}

function loadEnvFile(path) {
  const env = {};
  if (!existsSync(path)) return env;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

// 1. Node >= 20, pnpm present
{
  const major = Number(process.versions.node.split(".")[0]);
  record("Node >= 20", major >= 20, `v${process.versions.node}`);
  const p = run("pnpm", ["-v"]);
  record("pnpm present", p.ok, p.ok ? firstLine(p.out) : "pnpm not found");
}

// 2. Python 3.12 + uv
{
  let uv = "uv";
  if (!run(uv, ["--version"]).ok) {
    const fallback = join(homedir(), ".local", "bin", isWin ? "uv.exe" : "uv");
    if (existsSync(fallback)) uv = `"${fallback}"`;
  }
  const v = run(uv, ["--version"]);
  record("uv present", v.ok, v.ok ? firstLine(v.out) : "uv not found");
  const py = run(uv, ["run", "--no-project", "--python", "3.12", "python", "--version"]);
  const pass = py.ok && /Python 3\.12\./.test(py.out);
  record("Python 3.12 via uv", pass, firstLine(py.out) || "failed");
}

// 3. Supabase CLI logged in (npx until Phase 0 adds it as a root dev dependency)
{
  const hasLocal = existsSync(join(repoRoot, "node_modules", ".bin", isWin ? "supabase.cmd" : "supabase"));
  const r = hasLocal
    ? run("pnpm", ["supabase", "projects", "list"], { timeout: 180_000 })
    : run("npx", ["--yes", "supabase@latest", "projects", "list"], { timeout: 180_000 });
  const devRef = process.env.NOESIS_SUPABASE_DEV_REF;
  let pass = r.ok && !/access token not provided|not logged in/i.test(r.out);
  let detail = pass ? "projects listed" : firstLine(r.out) || "failed";
  if (pass && devRef) {
    pass = r.out.includes(devRef);
    detail = pass ? `dev project ${devRef} listed` : `dev project ${devRef} NOT in list`;
  }
  record("Supabase CLI logged in", pass, detail);
}

// 4. Vercel CLI logged in
{
  const r = run("vercel", ["whoami"], { timeout: 60_000 });
  record("Vercel CLI logged in", r.ok, r.ok ? "logged in" : firstLine(r.out) || "failed");
}

// 5. ODBC Driver 18
{
  let r;
  if (isWin) {
    r = run("powershell", [
      "-NoProfile",
      "-Command",
      "(Get-OdbcDriver -Platform 64-bit | Select-Object -ExpandProperty Name) -join ';'",
    ], { shell: false });
  } else {
    r = run("odbcinst", ["-q", "-d"]);
  }
  const pass = r.ok && /ODBC Driver 18 for SQL Server/.test(r.out);
  record("ODBC Driver 18 for SQL Server", pass, pass ? "installed" : "not found");
}

// 6 + 7. SQL Server reachable, AdventureWorks present
{
  const envPath = join(repoRoot, "tools", "lineage-cli", ".env.local");
  const cfg = { ...loadEnvFile(envPath), ...process.env };
  const server = cfg.NOESIS_MSSQL_SERVER;
  const user = cfg.NOESIS_MSSQL_USER ?? "noesis_dev";
  const password = cfg.NOESIS_MSSQL_PASSWORD;
  if (deferSql) {
    record("SQL Server reachable", null, "deferred to Phase 1 (--defer-sql)");
    record("AdventureWorks present", null, "deferred to Phase 1 (--defer-sql)");
  } else if (!server || !password) {
    const msg = `missing NOESIS_MSSQL_SERVER/NOESIS_MSSQL_PASSWORD in ${relative(repoRoot, envPath)}`;
    record("SQL Server reachable", false, msg);
    record("AdventureWorks present", false, "skipped (no connection settings)");
  } else {
    const base = ["-S", server, "-U", user, "-C", "-b", "-h", "-1", "-W"];
    const sqlEnv = { env: { SQLCMDPASSWORD: password } };
    const ver = run("sqlcmd", [...base, "-Q", '"SET NOCOUNT ON; SELECT @@VERSION"'], sqlEnv);
    record("SQL Server reachable", ver.ok, ver.ok ? firstLine(ver.out) : firstLine(ver.out) || "failed");
    const aw = run(
      "sqlcmd",
      [...base, "-Q", '"SET NOCOUNT ON; SELECT COUNT(*) FROM AdventureWorks2022.sys.procedures"'],
      sqlEnv,
    );
    const n = Number(firstLine(aw.out));
    const pass = aw.ok && Number.isFinite(n) && n > 0;
    record("AdventureWorks present", pass, pass ? `${n} procedures` : firstLine(aw.out) || "failed");
  }
}

// 8. No Docker dependency in the repo
{
  const skipDirs = new Set([".git", "node_modules", ".turbo", ".next", ".venv", "dist", "build"]);
  const dockerFile = /^(Dockerfile.*|docker-compose.*\.ya?ml|compose\.ya?ml|\.dockerignore|\.devcontainer)$/i;
  // Prose (markdown) may mention Docker to forbid it; this script mentions it too.
  const selfPath = fileURLToPath(import.meta.url);
  const hits = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (skipDirs.has(name)) continue;
      const p = join(dir, name);
      const st = statSync(p);
      if (dockerFile.test(name)) hits.push(relative(repoRoot, p));
      if (st.isDirectory()) {
        walk(p);
        continue;
      }
      if (p === selfPath || /\.md$/i.test(name) || st.size > 2_000_000) continue;
      const text = readFileSync(p, "utf8");
      if (/\bdocker\b|supabase\s+(start|db\s+reset|db\s+diff)/i.test(text)) hits.push(relative(repoRoot, p));
    }
  };
  walk(repoRoot);
  record("No Docker dependency in repo", hits.length === 0, hits.length ? hits.join(", ") : "none found");
}

// 9. Embed datasource settings (apps/web/.env.local or the process environment). Values are
// validated for shape only and never printed. Missing values are DEFERRED, malformed ones FAIL.
{
  const cfg = { ...loadEnvFile(join(repoRoot, "apps", "web", ".env.local")), ...process.env };
  const keyShape = /^v[1-9][0-9]{0,5}:[A-Za-z0-9+/_-]+={0,2}$/;
  const keyOk = (v) => keyShape.test(v) && Buffer.from(v.split(":")[1], "base64").length === 32;

  const current = cfg.NOESIS_ENCRYPTION_KEY;
  if (!current) record("NOESIS_ENCRYPTION_KEY", null, "not set (needed before creating non-demo datasources)");
  else record("NOESIS_ENCRYPTION_KEY", keyOk(current), keyOk(current) ? `valid (${current.split(":")[0]})` : "malformed (expected v<n>:<base64 of 32 bytes>)");

  const previous = cfg.NOESIS_ENCRYPTION_KEY_PREVIOUS;
  if (previous) {
    const ok = keyOk(previous) && previous.split(":")[0] !== (current ?? "").split(":")[0];
    record("NOESIS_ENCRYPTION_KEY_PREVIOUS", ok, ok ? `valid (${previous.split(":")[0]})` : "malformed or same version as current");
  }

  const demo = cfg.NOESIS_DEMO_DATABASE_URL;
  if (!demo) record("NOESIS_DEMO_DATABASE_URL", null, "not set (needed for the demo datasource)");
  else {
    let ok = false;
    try {
      ok = /^postgres(ql)?:$/.test(new URL(demo).protocol);
    } catch {
      ok = false;
    }
    record("NOESIS_DEMO_DATABASE_URL", ok, ok ? "valid postgres URL" : "not a postgres URL");
  }

  const demoCa = cfg.NOESIS_DEMO_DATABASE_CA_PEM;
  if (!demoCa) record("NOESIS_DEMO_DATABASE_CA_PEM", demo ? false : null, demo ? "required when NOESIS_DEMO_DATABASE_URL is set (demo TLS is always verified)" : "not set (needed for the demo datasource)");
  else {
    const ok = demoCa.replace(/\\n/g, "\n").includes("BEGIN CERTIFICATE");
    record("NOESIS_DEMO_DATABASE_CA_PEM", ok, ok ? "looks like a PEM certificate" : "not a PEM certificate");
  }

  if (!cfg.NOESIS_TENANT_HASH_SECRET) record("NOESIS_TENANT_HASH_SECRET", cfg.VERCEL_ENV === "production" ? false : null, cfg.VERCEL_ENV === "production" ? "required in Production (embed rate limits and query logging fail closed without it)" : "not set (needed for query logging and embed rate limits)");
  else record("NOESIS_TENANT_HASH_SECRET", cfg.NOESIS_TENANT_HASH_SECRET.length >= 16, cfg.NOESIS_TENANT_HASH_SECRET.length >= 16 ? "set" : "too short (>= 16 chars)");

  // Embed token signing (Phase 3). Shape only; values are never printed.
  const signShape = /^v[0-9]{1,4}:[A-Za-z0-9+/_-]+={0,2}$/;
  const signOk = (v) => signShape.test(v) && Buffer.from(v.split(":")[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").length >= 32;
  const signCur = cfg.NOESIS_EMBED_SIGNING_KEY;
  if (!signCur) record("NOESIS_EMBED_SIGNING_KEY", null, "not set (needed to mint and verify embed tokens)");
  else record("NOESIS_EMBED_SIGNING_KEY", signOk(signCur), signOk(signCur) ? `valid (${signCur.split(":")[0]})` : "malformed (expected v<n>:<base64 of at least 32 bytes>)");
  const signPrev = cfg.NOESIS_EMBED_SIGNING_KEY_PREVIOUS;
  if (signPrev) {
    const ok = signOk(signPrev) && signPrev.split(":")[0] !== (signCur ?? "").split(":")[0];
    record("NOESIS_EMBED_SIGNING_KEY_PREVIOUS", ok, ok ? `valid (${signPrev.split(":")[0]})` : "malformed or same version as current");
  }
  const ipSecret = cfg.NOESIS_RATE_LIMIT_IP_SECRET;
  if (!ipSecret) record("NOESIS_RATE_LIMIT_IP_SECRET", cfg.VERCEL_ENV === "production" ? false : null, cfg.VERCEL_ENV === "production" ? "required in Production (fail closed without it)" : "not set (needed to key client IPs for unauthenticated rate limits)");
  else record("NOESIS_RATE_LIMIT_IP_SECRET", ipSecret.length >= 32, ipSecret.length >= 32 ? "set" : "too short (>= 32 chars)");

  // Private hosts must never be allowed on Vercel.
  const risky = cfg.NOESIS_ALLOW_PRIVATE_DATASOURCES === "1" && cfg.VERCEL_ENV;
  record("Private datasource hosts are local-only", !risky, risky ? "NOESIS_ALLOW_PRIVATE_DATASOURCES is set in a Vercel environment" : cfg.NOESIS_ALLOW_PRIVATE_DATASOURCES === "1" ? "enabled (local dev)" : "disabled");
}

// 10. Main-site public settings (apps/main-site/.env.local or the process environment). Optional;
// validated with the SAME Zod rules as apps/main-site/lib/site-config.ts so the script and the
// runtime parser cannot disagree. Unset is fine. Values are never printed.
{
  const cfg = { ...loadEnvFile(join(repoRoot, "apps", "main-site", ".env.local")), ...process.env };
  let z = null;
  try {
    z = createRequire(join(repoRoot, "apps", "main-site", "package.json"))("zod");
  } catch {
    z = null;
  }
  const keys = ["NEXT_PUBLIC_WEB_APP_URL", "NEXT_PUBLIC_CONTACT_FORM_URL", "NEXT_PUBLIC_CONTACT_EMAIL"];
  const anySet = keys.some((k) => cfg[k]);
  if (!z) {
    if (anySet) record("main-site public settings", false, "zod not installed (run pnpm install) so values cannot be validated");
  } else {
    // Keep in sync with apps/main-site/lib/site-config.ts.
    const httpsUrl = z.string().trim().url().refine((u) => u.startsWith("https://"), "must be https");
    const email = z.string().trim().email();
    if (cfg.NEXT_PUBLIC_WEB_APP_URL) {
      const ok = httpsUrl.safeParse(cfg.NEXT_PUBLIC_WEB_APP_URL).success;
      record("NEXT_PUBLIC_WEB_APP_URL", ok, ok ? "valid https URL" : "must be an https URL (the default is used otherwise)");
    }
    if (cfg.NEXT_PUBLIC_CONTACT_FORM_URL) {
      const ok = httpsUrl.safeParse(cfg.NEXT_PUBLIC_CONTACT_FORM_URL).success;
      record("NEXT_PUBLIC_CONTACT_FORM_URL", ok, ok ? "valid https URL" : "must be an https URL");
    }
    if (cfg.NEXT_PUBLIC_CONTACT_EMAIL) {
      const ok = email.safeParse(cfg.NEXT_PUBLIC_CONTACT_EMAIL).success;
      record("NEXT_PUBLIC_CONTACT_EMAIL", ok, ok ? "set" : "not an email address");
    }
  }
}

// 11. Atlas server settings (apps/atlas/.env.local or the process environment). Missing values are
// DEFERRED locally and FAIL in Production. Values are never printed.
{
  const cfg = { ...loadEnvFile(join(repoRoot, "apps", "atlas", ".env.local")), ...process.env };
  const prod = cfg.VERCEL_ENV === "production";
  const need = (name, minLen, why) => {
    const v = cfg[name];
    if (!v) record(`atlas ${name}`, prod ? false : null, prod ? "required in Production" : `not set (${why})`);
    else record(`atlas ${name}`, v.length >= minLen, v.length >= minLen ? "set" : `too short (>= ${minLen} chars)`);
  };
  need("SUPABASE_SECRET_KEY", 20, "needed by Atlas API routes, cron and scripts");
  need("CRON_SECRET", 16, "needed to authenticate the MahaRERA cron route");
  need("NOESIS_RATE_LIMIT_IP_SECRET", 32, "needed to key client IPs for rate limits");
}

// Report
const width = Math.max(...results.map((r) => r.name.length));
for (const r of results) {
  const label = r.pass === null ? "DEFER" : r.pass ? "PASS " : "FAIL ";
  console.log(`${label} ${r.name.padEnd(width)}  ${r.detail}`);
}
const failed = results.filter((r) => r.pass === false).length;
const deferred = results.filter((r) => r.pass === null).length;
const passed = results.length - failed - deferred;
console.log(`\n${passed} passed, ${failed} failed, ${deferred} deferred`);
process.exit(failed ? 1 : 0);
