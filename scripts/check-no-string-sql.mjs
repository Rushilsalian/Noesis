#!/usr/bin/env node
// Noesis "no string-built SQL" check (CLAUDE.md rule 7, docs/specs/embed-core.md section 10).
// Values are always bound parameters and identifiers come only from allow-lists, so SQL text
// must never be assembled from variables. This is a syntactic (AST) check, not a proof; it
// exists to make the unsafe patterns loud in review and CI.
//
// Usage: node scripts/check-no-string-sql.mjs [file-or-dir ...]
// Default scope: packages/query-engine/src, apps/web/lib/server, apps/web/app/api.
// Output: `file:line: rule: message`. Exit 1 when any finding is reported.
//
// Rules
//   raw-api            sql.raw / sql.lit / sql.literal, or any `.unsafe(` / `.raw(` call.
//   dynamic-argument   a template literal with `${}` or a string concatenation (`+`, `.concat`,
//                      `.join`, `.replace*`, `.format`) passed as the SQL argument of
//                      .query/.execute/.batch/.prepare/.exec/.run/.queryRaw/.executeRaw.
//   sql-interpolation  a template literal with `${}` whose static text looks like SQL, or a
//                      `+` concatenation of a SQL-looking string with a non-literal.
//
//   client-interpolation  (connectors/ only, not Postgres) .query({ sql, values }) or .query(sql, values):
//                      mysql2 query() interpolates values into the SQL text client-side, which a
//                      multibyte session charset can break out of. Use execute() (server-side prepared).
//
// Kysely's tagged `sql` template is the sanctioned way to embed values and identifiers
// (`${value}` becomes a bound parameter, `sql.id()` a quoted identifier) and is not flagged.
//
// Exceptions: `// no-string-sql: allow -- <reason>` on the statement's line or the line above,
// or an entry in ALLOWLIST below (narrow: file + rules + a required guard call in the same function).
// Test files and fixtures are not scanned.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

export const DEFAULT_TARGETS = [
  'packages/query-engine/src',
  'apps/web/lib/server',
  'apps/web/app/api',
];

/** Methods whose first argument is SQL text. */
const SQL_CALLS = new Set([
  'query',
  'execute',
  'batch',
  'prepare',
  'exec',
  'run',
  'queryRaw',
  'executeRaw',
  'queryRawUnsafe',
  'executeRawUnsafe',
]);
const RAW_CALLS = new Set(['unsafe', 'raw', 'queryRawUnsafe', 'executeRawUnsafe']);
const RAW_SQL_MEMBERS = new Set(['raw', 'lit', 'literal']);
const STRING_BUILDERS = new Set(['concat', 'join', 'replace', 'replaceAll', 'format', 'repeat']);

// Statement-shaped SQL (not just the word "select" in prose).
const SQL_SHAPE = new RegExp(
  [
    String.raw`\bselect\b[\s\S]*\bfrom\b`,
    String.raw`\bselect\s+(?:\*|[\w@"'(]+)`,
    String.raw`\binsert\s+into\b`,
    String.raw`\bupdate\s+[\w."\x60\[\]]+\s+set\b`,
    String.raw`\bdelete\s+from\b`,
    String.raw`\b(?:create|alter|drop|truncate)\s+(?:table|index|view|function|procedure|schema|database|role|user|type|trigger|policy|extension)\b`,
    String.raw`\bexec(?:ute)?\s+[\w.\[\]]+`,
    String.raw`\bwhere\b[\s\S]*(?:=|<|>|\blike\b|\bin\b)`,
    String.raw`\b(?:order|group)\s+by\b`,
    String.raw`\bunion\s+(?:all\s+)?select\b`,
    String.raw`\bset\s+(?:local\s+|session\s+)?[\w.]+\s*=`,
  ].join('|'),
  'i',
);

/**
 * Reviewed exceptions. Each must: match the file suffix and rule, and sit inside a function
 * that calls `guard` first (so the interpolated identifier is validated against a strict pattern).
 */
export const ALLOWLIST = [
  {
    file: 'packages/query-engine/src/connectors/postgres.ts',
    rules: ['dynamic-argument', 'sql-interpolation'],
    guard: 'assertProbeName',
    reason: 'DDL probe: table name is generated server-side and validated by assertProbeName',
  },
  {
    file: 'packages/query-engine/src/connectors/mssql.ts',
    rules: ['dynamic-argument', 'sql-interpolation'],
    guard: 'assertProbeName',
    reason: 'DDL probe: table name is generated server-side and validated by assertProbeName',
  },
];

/** Where the client-interpolation rule applies (fixtures use a client_interp_ prefix). */
const CLIENT_INTERP_SCOPE = new RegExp(String.raw`/connectors/|/client_interp_`);
const PG_PROTOCOL_FILE = new RegExp(String.raw`/postgres[^/]*$`);

const isStringLike = (n) =>
  ts.isStringLiteralLike(n) || ts.isTemplateExpression(n) || ts.isNoSubstitutionTemplateLiteral(n);

function unwrap(n) {
  let cur = n;
  while (
    ts.isParenthesizedExpression(cur) ||
    ts.isAsExpression(cur) ||
    ts.isNonNullExpression(cur) ||
    ts.isSatisfiesExpression(cur) ||
    ts.isTypeAssertionExpression(cur)
  ) {
    cur = cur.expression;
  }
  return cur;
}

/** Flattens a `+` chain into its operands. */
function plusOperands(n) {
  const e = unwrap(n);
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return [...plusOperands(e.left), ...plusOperands(e.right)];
  }
  return [e];
}


/** Static text pieces of a template or the literal operands of a concatenation. */
function staticText(e) {
  if (ts.isNoSubstitutionTemplateLiteral(e) || ts.isStringLiteralLike(e)) return e.text;
  if (ts.isTemplateExpression(e)) {
    return [e.head.text, ...e.templateSpans.map((s) => s.literal.text)].join(' ');
  }
  return '';
}


/**
 * An interpolation is "static" when it can only produce compile-time text or numbers:
 * literals, UPPER_SNAKE module constants (naming convention for constants), arithmetic on
 * those, and conditionals choosing between static branches. Anything else (parameters,
 * property reads, calls, template-built values) is treated as variable input.
 */
function isStaticInterpolation(e0) {
  const e = unwrap(e0);
  if (ts.isStringLiteralLike(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isNumericLiteral(e)) return true;
  if (ts.isIdentifier(e)) return /^[A-Z][A-Z0-9_]*$/.test(e.text);
  if (ts.isConditionalExpression(e)) {
    return isStaticInterpolation(e.whenTrue) && isStaticInterpolation(e.whenFalse);
  }
  if (ts.isBinaryExpression(e)) {
    const k = e.operatorToken.kind;
    const arith =
      k === ts.SyntaxKind.PlusToken ||
      k === ts.SyntaxKind.MinusToken ||
      k === ts.SyntaxKind.AsteriskToken;
    return arith && isStaticInterpolation(e.left) && isStaticInterpolation(e.right);
  }
  if (ts.isTemplateExpression(e)) return e.templateSpans.every((sp) => isStaticInterpolation(sp.expression));
  return false;
}

/** True when `e` assembles a string from non-static parts. */
function isDynamicString(e0) {
  const e = unwrap(e0);
  if (ts.isTemplateExpression(e)) return !e.templateSpans.every((sp) => isStaticInterpolation(sp.expression));
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const ops = plusOperands(e);
    return ops.some(isStringLike) && ops.some((o) => !isStaticInterpolation(o));
  }
  if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
    const name = e.expression.name.text;
    if (STRING_BUILDERS.has(name)) {
      const recv = unwrap(e.expression.expression);
      // 'a'.concat(x), [..].join(), 'select ...'.replace(...)
      return isStringLike(recv) || ts.isArrayLiteralExpression(recv) || name === 'concat';
    }
  }
  return false;
}

function enclosingFunction(node) {
  let cur = node.parent;
  while (cur) {
    if (
      ts.isFunctionDeclaration(cur) ||
      ts.isFunctionExpression(cur) ||
      ts.isArrowFunction(cur) ||
      ts.isMethodDeclaration(cur)
    ) {
      return cur;
    }
    cur = cur.parent;
  }
  return null;
}

/** Scans one source text. Returns [{file, line, rule, message}]. */
export function checkSource(file, text) {
  const norm = file.split(sep).join('/');
  const sf = ts.createSourceFile(norm, text, ts.ScriptTarget.Latest, true, scriptKind(norm));
  const lines = text.split(/\r?\n/);
  const findings = [];

  const lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const inlineAllowed = (line) =>
    /no-string-sql:\s*allow\s*--\s*\S/.test(lines[line - 1] ?? '') ||
    /no-string-sql:\s*allow\s*--\s*\S/.test(lines[line - 2] ?? '');

  const report = (node, rule, message) => {
    const line = lineOf(node);
    if (inlineAllowed(line)) return;
    // Multi-line statements: allow a marker above the statement start too.
    const stmt = findStatement(node);
    if (stmt && inlineAllowed(lineOf(stmt))) return;
    const allow = ALLOWLIST.find((a) => norm.endsWith(a.file) && a.rules.includes(rule));
    if (allow) {
      const fn = enclosingFunction(node);
      if (fn && new RegExp(`\\b${allow.guard}\\s*\\(`).test(fn.getText(sf))) return;
    }
    findings.push({ file: norm, line, rule, message });
  };

  function findStatement(node) {
    let cur = node;
    while (cur && !ts.isStatement(cur)) cur = cur.parent;
    return cur ?? null;
  }

  const visit = (node) => {
    // sql.raw / sql.lit / sql.literal
    if (ts.isPropertyAccessExpression(node)) {
      const recv = node.expression;
      if (ts.isIdentifier(recv) && recv.text === 'sql' && RAW_SQL_MEMBERS.has(node.name.text)) {
        report(node, 'raw-api', `sql.${node.name.text} splices text into the query; use bound parameters or sql.id`);
      }
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      if (RAW_CALLS.has(name) && !(name === 'raw' && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'sql')) {
        report(node, 'raw-api', `.${name}() executes or embeds unparameterised SQL`);
      }
      if (name === 'query' && CLIENT_INTERP_SCOPE.test(norm) && !PG_PROTOCOL_FILE.test(norm)) {
        const [a0, a1] = node.arguments;
        const objWithValues =
          a0 && ts.isObjectLiteralExpression(unwrap(a0)) &&
          unwrap(a0).properties.some((p) => p.name && p.name.getText(sf) === 'values');
        if (objWithValues || a1) {
          report(node, 'client-interpolation', '.query() with values interpolates client-side; use .execute() (server-side prepared statement)');
        }
      }
      if (SQL_CALLS.has(name)) {
        const first = node.arguments[0];
        if (first) {
          const arg = unwrap(first);
          const target = ts.isObjectLiteralExpression(arg)
            ? arg.properties.find(
                (p) => ts.isPropertyAssignment(p) && ['text', 'sql', 'query'].includes(p.name.getText(sf)),
              )?.initializer
            : arg;
          if (target && isDynamicString(target)) {
            report(node, 'dynamic-argument', `.${name}() receives a string assembled from variables; pass static text plus parameters`);
          }
        }
      }
    }
    // SQL-looking template with substitutions (not the tagged kysely `sql` template).
    if (ts.isTemplateExpression(node)) {
      const tagged = ts.isTaggedTemplateExpression(node.parent) && node.parent.template === node;
      if (!tagged && !node.templateSpans.every((sp) => isStaticInterpolation(sp.expression)) && SQL_SHAPE.test(staticText(node))) {
        report(node, 'sql-interpolation', 'template literal interpolates values into SQL text');
      }
    }
    // SQL-looking string concatenated with a non-literal.
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const parent = node.parent;
      const isChainRoot = !(
        ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.PlusToken
      );
      if (isChainRoot) {
        const ops = plusOperands(node);
        const sqlish = SQL_SHAPE.test(ops.filter(isStringLike).map(staticText).join(' '));
        if (sqlish && ops.some((o) => !isStaticInterpolation(o))) {
          report(node, 'sql-interpolation', 'SQL text concatenated with a non-literal value');
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  // De-duplicate (a call and its argument can report the same line + rule).
  const seen = new Set();
  return findings.filter((f) => {
    const k = `${f.line}:${f.rule}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function scriptKind(file) {
  if (file.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (file.endsWith('.jsx')) return ts.ScriptKind.JSX;
  if (file.endsWith('.js') || file.endsWith('.mjs') || file.endsWith('.cjs')) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

const SCAN_EXT = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const SKIP_FILE = /\.(?:test|spec|e2e|live\.test)\.[a-z]+$|\.d\.ts$/;
const SKIP_DIR = new Set(['node_modules', '__fixtures__', '__snapshots__', '.next', 'dist']);

export function collectFiles(target, out = []) {
  if (!existsSync(target)) return out;
  const st = statSync(target);
  if (st.isFile()) {
    if (SCAN_EXT.test(target)) out.push(target);
    return out;
  }
  for (const name of readdirSync(target)) {
    if (SKIP_DIR.has(name)) continue;
    const p = join(target, name);
    const s = statSync(p);
    if (s.isDirectory()) collectFiles(p, out);
    else if (SCAN_EXT.test(name) && !SKIP_FILE.test(name)) out.push(p);
  }
  return out;
}

/** Explicit file arguments are always scanned (fixtures are passed explicitly by tests). */
export function checkPaths(paths, { cwd = root } = {}) {
  const findings = [];
  for (const p of paths) {
    const abs = resolve(cwd, p);
    for (const file of collectFiles(abs)) {
      findings.push(...checkSource(relative(cwd, file), readFileSync(file, 'utf8')));
    }
  }
  return findings;
}

function main(argv) {
  const targets = argv.length > 0 ? argv : DEFAULT_TARGETS;
  const missing = argv.length === 0 ? DEFAULT_TARGETS.filter((t) => !existsSync(resolve(root, t))) : [];
  const findings = checkPaths(targets);
  for (const f of findings) console.error(`${f.file}:${f.line}: ${f.rule}: ${f.message}`);
  if (missing.length > 0) console.error(`note: scan target(s) not present: ${missing.join(', ')}`);
  if (findings.length > 0) {
    console.error(`\ncheck-no-string-sql: ${findings.length} finding(s)`);
    process.exit(1);
  }
  console.log(`check-no-string-sql: ok (${targets.join(', ')})`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
