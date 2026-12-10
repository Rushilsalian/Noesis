import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyExceptions, checkSql, contentSha256, isWarning, tokenise } from './check-migration-prefix.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const passDir = join(here, '__fixtures__', 'migrations', 'pass');
const failDir = join(here, '__fixtures__', 'migrations', 'fail');
const script = join(here, 'check-migration-prefix.mjs');
const OK_NAME = '20261201009999_noesis_inline.sql';

const run = (file) => checkSql(file, readFileSync(file, 'utf8'));
const errors = (fs) => fs.filter((f) => !isWarning(f));
const inline = (sql) => checkSql(OK_NAME, sql);
const inlineRules = (sql) => errors(inline(sql)).map((f) => f.rule);

test('core migration passes (warnings only)', () => {
  const file = join(root, 'supabase', 'migrations', '20261201000000_noesis_core.sql');
  const f = run(file);
  assert.deepEqual(errors(f), []);
  assert.ok(f.some((x) => x.rule === 'warn-dynamic-identifier'));
  assert.ok(!f.some((x) => x.rule === 'warn-revoke-anon'));
});

for (const name of readdirSync(passDir)) {
  test(`pass/${name} has no errors`, () => {
    assert.deepEqual(errors(run(join(passDir, name))), []);
  });
}

// fixture file -> rule that must be reported
const P = '20261201009900_noesis_';
const expected = {
  [`${P}quoted_upper.sql`]: 'create-name',
  [`${P}quoted_case.sql`]: 'create-name',
  [`${P}unprefixed.sql`]: 'create-name',
  [`${P}auth_function.sql`]: 'create-name',
  [`${P}index_no_name.sql`]: 'create-name',
  [`${P}index_foreign_table.sql`]: 'create-target',
  [`${P}bucket_name.sql`]: 'bucket-literal',
  [`${P}bucket_nonliteral.sql`]: 'bucket-literal',
  [`${P}bucket_select.sql`]: 'bucket-literal',
  [`${P}bucket_update.sql`]: 'bucket-where',
  [`${P}bucket_delete.sql`]: 'bucket-where',
  [`${P}storage_policy.sql`]: 'create-name',
  [`${P}storage_policy_prefixed.sql`]: 'create-target',
  [`${P}alter_table.sql`]: 'alter-name',
  [`${P}drop_table.sql`]: 'drop-name',
  [`${P}truncate_table.sql`]: 'truncate-name',
  [`${P}comment_on.sql`]: 'comment-name',
  [`${P}default_privileges.sql`]: 'forbidden',
  [`${P}role.sql`]: 'forbidden',
  [`${P}dynamic_sql_fmt_s.sql`]: 'dynamic-sql',
  [`${P}dynamic_sql_fmt_pos_s.sql`]: 'dynamic-sql',
  [`${P}dynamic_sql_fmt_width_s.sql`]: 'dynamic-sql',
  [`${P}dynamic_sql_fmt_mixed.sql`]: 'dynamic-sql',
  [`${P}dynamic_sql_grant_prefix.sql`]: 'dynamic-sql',
  [`${P}dynamic_sql_revoke_prefix.sql`]: 'dynamic-sql',
  [`${P}set_config_quoted.sql`]: 'forbidden',
  [`${P}set_config_qualified.sql`]: 'forbidden',
  [`${P}dynamic_sql_concat.sql`]: 'dynamic-sql',
  [`${P}dynamic_sql_convert_from.sql`]: 'dynamic-sql',
  [`${P}dynamic_sql_variable.sql`]: 'dynamic-sql',
  [`${P}dynamic_sql_format_var.sql`]: 'dynamic-sql',
  [`${P}set_config_role.sql`]: 'forbidden',
  [`${P}set_quoted_role.sql`]: 'forbidden',
  [`${P}grant_role_quoted_on.sql`]: 'grant-role',
  [`${P}set_role_after_then.sql`]: 'forbidden',
  [`${P}role_demo_no_connlimit.sql`]: 'forbidden',
  [`${P}role_demo_connlimit_10.sql`]: 'forbidden',
  [`${P}grant_role_service.sql`]: 'grant-role',
  [`${P}grant_role_postgres.sql`]: 'grant-role',
  [`${P}grant_role_pg_read_all.sql`]: 'grant-role',
  [`${P}grant_role_to_anon.sql`]: 'grant-role',
  [`${P}revoke_role_membership.sql`]: 'grant-role',
  [`${P}grant_role_in_execute.sql`]: 'grant-role',
  [`${P}set_role.sql`]: 'forbidden',
  [`${P}set_local_role.sql`]: 'forbidden',
  [`${P}set_session_authorization.sql`]: 'forbidden',
  [`${P}role_demo_password.sql`]: 'forbidden',
  [`${P}role_demo_superuser.sql`]: 'forbidden',
  [`${P}role_demo_inherit.sql`]: 'forbidden',
  [`${P}role_demo_lookalike.sql`]: 'forbidden',
  [`${P}role_demo_alter_password.sql`]: 'forbidden',
  [`${P}role_demo_alter_off.sql`]: 'forbidden',
  [`${P}role_alter_other.sql`]: 'forbidden',
  [`${P}role_demo_drop.sql`]: 'forbidden',
  [`${P}role_demo_trailing.sql`]: 'forbidden',
  [`${P}grant_usage_other_role.sql`]: 'grant-target',
  [`${P}grant_usage_other_schema.sql`]: 'grant-target',
  [`${P}grant_usage_extra.sql`]: 'grant-target',
  [`${P}alter_database.sql`]: 'forbidden',
  [`${P}drop_schema.sql`]: 'forbidden',
  [`${P}ext_other.sql`]: 'extension',
  [`${P}ext_no_ine.sql`]: 'extension',
  [`${P}dml_insert.sql`]: 'dml-target',
  [`${P}dml_update.sql`]: 'dml-target',
  [`${P}dml_unqualified.sql`]: 'dml-target',
  [`${P}rls_missing.sql`]: 'rls-missing',
  [`${P}trigger_auth.sql`]: 'create-target',
  [`${P}trigger_fn.sql`]: 'create-target',
  [`${P}body_ddl.sql`]: 'create-name',
  [`${P}body_execute.sql`]: 'drop-name',
  [`${P}grant_other.sql`]: 'grant-target',
  [`${P}grant_schema.sql`]: 'grant-target',
  [`${P}create_kind.sql`]: 'create-kind',
  [`${P}rename_table_users.sql`]: 'rename-name',
  [`${P}rename_function.sql`]: 'rename-name',
  [`${P}rename_policy_on.sql`]: 'rename-name',
  [`${P}set_schema_auth.sql`]: 'set-schema',
  [`${P}add_constraint_unprefixed.sql`]: 'constraint-name',
  [`${P}rename_constraint.sql`]: 'constraint-name',
  '20261201009901_users.sql': 'filename',
};

test('every fail fixture is covered', () => {
  assert.deepEqual(readdirSync(failDir).sort(), Object.keys(expected).sort());
});

for (const [name, rule] of Object.entries(expected)) {
  test(`fail/${name} reports ${rule}`, () => {
    const rules = errors(run(join(failDir, name))).map((f) => f.rule);
    assert.ok(rules.includes(rule), `got [${rules.join(', ')}]`);
  });
}

test('tokeniser keeps line numbers, strips comments, scans dollar bodies', () => {
  const src = "-- aaa\n/* bbb\n c */ select 'x -- y';\ndo $$ select 1 -- c\n$$;\n";
  const { code, raw } = tokenise(src);
  assert.equal(code.length, src.length);
  assert.equal(code.split('\n').length, src.split('\n').length);
  assert.ok(!code.includes('aaa') && !code.includes('bbb'));
  assert.ok(raw.includes("'x -- y'"));
  assert.ok(code.includes('select 1'));
});

test('findings carry the right line number', () => {
  const f = inline('-- hi\n\ncreate table users (id int);\n');
  assert.equal(f.find((x) => x.rule === 'create-name').line, 3);
});

test('comments and strings are ignored', () => {
  assert.deepEqual(inlineRules("-- create table users\n/* drop table users */\nselect 'create table users';"), []);
});

test('quoted identifiers are case sensitive, unquoted are lowercased', () => {
  assert.deepEqual(inlineRules("create type public.NOESIS_t as enum ('a');"), []);
  assert.deepEqual(inlineRules("create type public.\"NOESIS_t\" as enum ('a');"), ['create-name']);
  assert.deepEqual(inlineRules("create type public.\"noesis_t\" as enum ('a');"), []);
});

test('dollar-quoted bodies are scanned', () => {
  assert.deepEqual(inlineRules('do $q$ begin drop table users; end $q$;'), ['drop-name']);
});

test('on conflict do update and for update are not DML targets', () => {
  const sql =
    'insert into public.noesis_a (id) values (1) on conflict (id) do update set id = 2;\n' +
    'create policy noesis_p on public.noesis_a for update to authenticated using (true);\n';
  assert.deepEqual(inlineRules(sql), []);
});

test('missing revoke from anon is a warning, not an error', () => {
  const sql = 'create table public.noesis_w (id int);\nalter table public.noesis_w enable row level security;\n';
  const f = inline(sql);
  assert.deepEqual(errors(f), []);
  assert.ok(f.some((x) => x.rule === 'warn-revoke-anon'));
  assert.ok(!inline(sql + 'revoke all on public.noesis_w from anon;').some((x) => x.rule === 'warn-revoke-anon'));
});

test('format %I is a warning and skips verification', () => {
  const f = inline("do $$ begin execute format('drop table public.%I', 'x'); end $$;");
  assert.deepEqual(errors(f), []);
  assert.ok(f.some((x) => x.rule === 'warn-dynamic-identifier'));
});

test('CLI: exit codes and output format', () => {
  const opts = { encoding: 'utf8' };
  const ok = spawnSync(process.execPath, [script, join(passDir, '20261201000200_noesis_storage_lineage.sql')], opts);
  assert.equal(ok.status, 0);
  const bad = spawnSync(process.execPath, [script, join(failDir, `${P}unprefixed.sql`)], opts);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /^.+\.sql:1: create-name: /m);
  const dir = spawnSync(process.execPath, [script, passDir], opts);
  assert.equal(dir.status, 0, dir.stdout);
  const missing = spawnSync(process.execPath, [script, join(here, 'nope')], opts);
  assert.equal(missing.status, 1);
});

test('CLI: default path checks supabase/migrations', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8', cwd: root });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('allowed demo role statements pass; a trailing disallowed role in the same file still fails', () => {
  const ok = 'create role noesis_demo_reader login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 3;';
  assert.deepEqual(inlineRules(ok), []);
  assert.deepEqual(inlineRules(ok + ' create role evil login;'), ['forbidden']);
  assert.deepEqual(inlineRules("alter role noesis_demo_reader set statement_timeout = '10s';"), []);
  assert.deepEqual(inlineRules("alter role noesis_demo_reader set statement_timeout = '10 min';"), ['forbidden']);
  assert.deepEqual(inlineRules('grant usage on schema public to noesis_demo_reader;'), []);
});

test('reviewed exceptions only apply to the pinned content and listed rules', () => {
  const sql = 'create extension if not exists pg_cron with schema pg_catalog;\ncreate table public.evil (x int);';
  const findings = checkSql('x/20990101000000_noesis_pinned.sql', sql);
  const rules = (fs) => [...new Set(fs.map((f) => f.rule))].sort();
  assert.ok(rules(findings).includes('extension'));
  const ex = { '20990101000000_noesis_pinned.sql': { sha256: contentSha256(sql), rules: ['extension'], reason: 'test' } };
  // Listed rule suppressed; unlisted rules on the same file still reported.
  const kept = applyExceptions('x/20990101000000_noesis_pinned.sql', sql, findings, ex);
  assert.ok(!rules(kept).includes('extension'));
  assert.deepEqual(rules(kept), rules(findings).filter((r) => r !== 'extension'));
  // CRLF checkout hashes the same.
  assert.equal(applyExceptions('x/20990101000000_noesis_pinned.sql', sql.replace(/\n/g, '\r\n'), findings, ex).length, kept.length);
  // Any edit voids the exception.
  assert.deepEqual(applyExceptions('x/20990101000000_noesis_pinned.sql', sql + '\n-- edited', findings, ex), findings);
  // Another file name gets nothing.
  assert.deepEqual(applyExceptions('x/20990101000001_noesis_other.sql', sql, findings, ex), findings);
});
