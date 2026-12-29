#!/usr/bin/env node
// Noesis migration checker: every database object a Noesis migration touches
// must carry the `noesis_` prefix (shared Supabase project). See
// docs/specs/foundation.md section 5. Zero dependencies.
//
// Usage: node scripts/check-migration-prefix.mjs [file-or-dir ...]
// Default: supabase/migrations. Output: `file:line: rule: message`.
// Rules starting with `warn-` are warnings and never fail the run.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const FILENAME_RE = /^\d{14}_noesis_[a-z0-9_]+\.sql$/;
const NAME_RE = /^noesis_[a-z0-9_]+$/;
const EXTENSION_ALLOW = new Set(['postgis']);
const EXTENSION_SCHEMAS = new Set(['extensions', 'public']);
const KINDS =
  'table|type|function|procedure|index|trigger|policy|view|sequence|domain|schema|rule|aggregate|operator';
const KIND_SET = new Set(KINDS.split('|'));
const NO_LIST_KINDS = new Set(['function', 'procedure', 'aggregate', 'operator']);

// Narrow exceptions:
// - `noesis_demo_reader` (Phase 2 embed-core): read-only role for built-in demo datasets.
// - `noesis_app` (Phase 5.2 custom-auth): NOLOGIN, NOBYPASSRLS role used by server transactions.
const ALLOWED_ROLE_STATEMENTS = new Set([
  'create role noesis_demo_reader login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 3',
  'alter role noesis_demo_reader set default_transaction_read_only = on',
  "alter role noesis_demo_reader set statement_timeout = '10s'",
  "alter role noesis_demo_reader set idle_in_transaction_session_timeout = '15s'",
  'create role noesis_app nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls',
]);
const ALLOWED_GRANT_STATEMENTS = new Set([
  'grant usage on schema public to noesis_demo_reader',
  'grant usage on schema public to noesis_app',
  'grant noesis_app to postgres with set true',
]);
const normStmt = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

const IDENT = '(?:"(?:[^"]|"")+"|[a-z_][a-z0-9_$]*)';
const NAME_STICKY = new RegExp(`${IDENT}(?:\\s*\\.\\s*${IDENT}){0,2}`, 'iy');
const DYN_STICKY = new RegExp(`(?:${IDENT}\\s*\\.\\s*)?%[IsL]`, 'iy');
const WS_STICKY = /\s*/y;
const IDENT_G = new RegExp(IDENT, 'gi');

// ---------------------------------------------------------------------------
// Tokeniser
// ---------------------------------------------------------------------------

const isIdentChar = (c) => c !== undefined && /[A-Za-z0-9_$\u0080-\uffff]/.test(c);
const DOLLAR_TAG = /\$(?:[A-Za-z_\u0080-\uffff][A-Za-z0-9_\u0080-\uffff]*)?\$/y;

/**
 * Returns `{ code, raw }`, both the same length as `src` (line numbers and
 * offsets are preserved). Comments are blanked in both. In `code`, the
 * contents of string literals outside dollar-quoted bodies are blanked with
 * `_` (so keywords in strings never match). Dollar-quoted bodies are left
 * intact so DDL/DML inside plpgsql and `execute` strings is scanned.
 */
export function tokenise(src) {
  const n = src.length;
  const code = src.split('');
  const raw = code.slice();
  const stack = [];
  const blank = (arr, a, b, ch = ' ') => {
    for (let k = a; k < b; k++) if (arr[k] !== '\n' && arr[k] !== '\r') arr[k] = ch;
  };
  let i = 0;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '-' && d === '-') {
      let j = i;
      while (j < n && src[j] !== '\n') j++;
      blank(code, i, j);
      blank(raw, i, j);
      i = j;
    } else if (c === '/' && d === '*') {
      let depth = 1;
      let j = i + 2;
      while (j < n && depth > 0) {
        if (src[j] === '/' && src[j + 1] === '*') {
          depth++;
          j += 2;
        } else if (src[j] === '*' && src[j + 1] === '/') {
          depth--;
          j += 2;
        } else j++;
      }
      blank(code, i, j);
      blank(raw, i, j);
      i = j;
    } else if (c === "'") {
      const isE = /[eE]/.test(src[i - 1] ?? '') && !isIdentChar(src[i - 2]);
      let j = i + 1;
      for (; j < n; j++) {
        if (isE && src[j] === '\\') {
          j++;
          continue;
        }
        if (src[j] === "'") {
          if (src[j + 1] === "'") {
            j++;
            continue;
          }
          break;
        }
      }
      if (stack.length === 0) blank(code, i + 1, Math.min(j, n), '_');
      i = j + 1;
    } else if (c === '"') {
      let j = i + 1;
      for (; j < n; j++) {
        if (src[j] === '"') {
          if (src[j + 1] === '"') {
            j++;
            continue;
          }
          break;
        }
      }
      i = j + 1;
    } else if (c === '$' && !isIdentChar(src[i - 1])) {
      DOLLAR_TAG.lastIndex = i;
      const m = DOLLAR_TAG.exec(src);
      if (m) {
        if (stack.length > 0 && stack[stack.length - 1] === m[0]) stack.pop();
        else stack.push(m[0]);
        i += m[0].length;
      } else i++;
    } else i++;
  }
  return { code: code.join(''), raw: raw.join('') };
}

// ---------------------------------------------------------------------------
// Name helpers
// ---------------------------------------------------------------------------

const norm = (tok) => (tok.startsWith('"') ? tok.slice(1, -1).replace(/""/g, '"') : tok.toLowerCase());

/** Read a possibly-qualified name at `pos`. Returns null, {dyn:true} or {parts,start,end}. */
function readName(code, pos) {
  WS_STICKY.lastIndex = pos;
  WS_STICKY.exec(code);
  const start = WS_STICKY.lastIndex;
  DYN_STICKY.lastIndex = start;
  if (DYN_STICKY.exec(code)) return { dyn: true };
  NAME_STICKY.lastIndex = start;
  const m = NAME_STICKY.exec(code);
  if (!m) return null;
  const parts = [...m[0].matchAll(IDENT_G)].map((x) => norm(x[0]));
  return { parts, start, end: start + m[0].length };
}

/** Read `name {, name}` (used by drop/truncate/revoke lists). */
function readNameList(code, pos, single) {
  const out = [];
  let at = pos;
  for (;;) {
    const r = readName(code, at);
    if (!r) {
      if (out.length === 0) out.push(null);
      break;
    }
    out.push(r);
    if (r.dyn || single) break;
    const m = /^\s*,/.exec(code.slice(r.end));
    if (!m) break;
    at = r.end + m[0].length;
  }
  return out;
}

/** Validate a parsed name; returns an error message or null. */
function validateName(r, { requireSchema = false, column = false } = {}) {
  let parts = r.parts;
  if (column && parts.length === 3) parts = parts.slice(0, 2);
  if (parts.length > 2) return `too many name parts "${parts.join('.')}"`;
  const name = parts[parts.length - 1];
  const schema = parts.length === 2 ? parts[0] : null;
  if (schema !== null && schema !== 'public') return `schema "${schema}" is not "public" (object "${parts.join('.')}")`;
  if (requireSchema && schema === null) return `"${name}" must be schema-qualified as public.noesis_*`;
  if (!NAME_RE.test(name)) return `name "${name}" does not match ^noesis_[a-z0-9_]+$`;
  return null;
}

const isTable = (parts, schema, name) => parts.length === 2 && parts[0] === schema && parts[1] === name;

// ---------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------

function splitTop(str) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'") {
      let j = i + 1;
      for (; j < str.length; j++) {
        if (str[j] === "'") {
          if (str[j + 1] === "'") {
            j++;
            continue;
          }
          break;
        }
      }
      cur += str.slice(i, j + 1);
      i = j;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    if (ch === ')' || ch === ']' || ch === '}') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim() !== '' || out.length) out.push(cur.trim());
  return out;
}

/** Parse `values (..), (..)` after a column list. Returns array of arrays, or null. */
function parseTuples(s) {
  const tuples = [];
  let i = 0;
  for (;;) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (s[i] !== '(') return tuples.length ? tuples : null;
    let depth = 0;
    let j = i;
    for (; j < s.length; j++) {
      if (s[j] === "'") {
        j++;
        while (j < s.length && !(s[j] === "'" && s[j + 1] !== "'")) j += s[j] === "'" ? 2 : 1;
      } else if (s[j] === '(') depth++;
      else if (s[j] === ')' && --depth === 0) break;
    }
    if (j >= s.length) return null;
    tuples.push(splitTop(s.slice(i + 1, j)));
    i = j + 1;
    while (i < s.length && /\s/.test(s[i])) i++;
    if (s[i] === ',') i++;
    else return tuples;
  }
}

/**
 * Check one migration. `file` is used for the filename rule and output.
 * Returns findings: { file, line, rule, message }.
 */
export function checkSql(file, text) {
  const findings = [];
  const { code, raw } = tokenise(text);
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lineStarts.push(i + 1);
  const lineAt = (idx) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= idx) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const add = (idx, rule, message) => findings.push({ file, line: lineAt(idx), rule, message });
  const stmtEnd = (idx) => {
    const e = code.indexOf(';', idx);
    return e === -1 ? code.length : e;
  };
  const stmtStart = (idx) => code.lastIndexOf(';', idx - 1) + 1;

  // Rule 8: filename.
  if (!FILENAME_RE.test(basename(file))) {
    findings.push({
      file,
      line: 1,
      rule: 'filename',
      message: `file name must match ${FILENAME_RE} (<14-digit timestamp>_noesis_<change>.sql)`,
    });
  }

  const createdTables = [];
  const rlsEnabled = new Set();

  // Always-fail statements.
  const forbidden = [
    [/\balter\s+default\s+privileges\b/gi, 'alter default privileges is not allowed'],
    [/\b(?:create|alter|drop)\s+(?:role|user|group)\b/gi, 'role management is not allowed'],
    [/\balter\s+(?:database|system|extension)\b/gi, 'altering database/system/extension is not allowed'],
    [/\b(?:set|reset)\s+(?:(?:session|local)\s+)?(?:role\b|"role"|session\s+authorization\b)/gi, 'set/reset role and session authorization are not allowed'],
    [/\bdrop\s+extension\b/gi, 'drop extension is not allowed'],
    [/\bdrop\s+schema\b/gi, 'drop schema is not allowed'],
    [/\b(?:drop|reassign)\s+owned\b/gi, 'drop/reassign owned is not allowed'],
  ];
  for (const [re, msg] of forbidden) {
    for (const m of code.matchAll(re)) {
      if (msg.startsWith('set/reset role')) {
        // `update t set role = ...` is a column assignment, not a session role switch.
        const before = code.slice(stmtStart(m.index), m.index);
        const after = code.slice(m.index + m[0].length);
        const inUpdate =
          /\bupdate\s+(?:only\s+)?(?:"(?:[^"]|"")+"|[\w$]+)(?:\s*\.\s*(?:"(?:[^"]|"")+"|[\w$]+))*(?:\s+(?:as\s+)?[\w$]+)?\s*$/i.test(before) ||
          /\bdo\s+update\s*$/i.test(before);
        if (inUpdate && /^\s*=/.test(after)) continue;
      }
      if (msg === 'role management is not allowed' && ALLOWED_ROLE_STATEMENTS.has(normStmt(raw.slice(m.index, stmtEnd(m.index))))) continue;
      add(m.index, 'forbidden', msg);
    }
  }

  // set_config() can switch role / session authorization; it has no place in migrations.
  for (const m of raw.matchAll(/"?set_config"?\s*\(/gi)) add(m.index, 'forbidden', 'set_config() is not allowed in migrations');

  // Dynamic SQL: plpgsql `execute` must take a single string literal or format() with a literal
  // template that uses only %I, %L, %% and positional %n$I / %n$L (never %s, in any form).
  const STR = "'((?:[^']|'')*)'";
  const execLiteral = new RegExp(String.raw`^\s*${STR}\s*(?:;|\binto\b|\busing\b)`, 'i');
  const execFormat = new RegExp(String.raw`^\s*(?:pg_catalog\s*\.\s*)?format\s*\(\s*${STR}\s*[,)]`, 'i');
  for (const m of code.matchAll(/\bexecute\b/gi)) {
    const rest = code.slice(m.index + m[0].length);
    if (/^\s*(?:function|procedure|on)\b/i.test(rest)) continue; // trigger / grant syntax
    if (execLiteral.test(rest)) continue;
    const f = execFormat.exec(rest);
    if (f && f[1].replace(/%%|%(?:\d+\$)?[IL]/g, '').indexOf('%') === -1) continue;
    add(m.index, 'dynamic-sql', 'execute must take a single string literal or format() with a literal template using only %I, %L, %%');
  }

  // Rules 3 and 5: create.
  const createRe =
    /\bcreate\s+(?:or\s+replace\s+)?((?:(?:unique|temp|temporary|unlogged|materialized|constraint|event|foreign|global|local|recursive|trusted|procedural)\s+)*)([a-z_]+)/gi;
  for (const m of code.matchAll(createRe)) {
    const before = code.slice(stmtStart(m.index), m.index);
    if (/^\s*(?:grant|revoke)\b/i.test(before) || /,\s*$/.test(before)) continue;
    const mods = m[1].toLowerCase();
    const kind = m[2].toLowerCase();
    const after = m.index + m[0].length;
    if (['role', 'user', 'group'].includes(kind)) continue; // forbidden above
    if (kind === 'extension') {
      const mm = /^\s*(if\s+not\s+exists\s+)?/i.exec(code.slice(after));
      const r = readName(code, after + mm[0].length);
      if (!mm[1]) add(m.index, 'extension', 'create extension requires "if not exists"');
      if (!r || r.dyn || r.parts.length !== 1) add(m.index, 'extension', 'create extension: unreadable extension name');
      else if (!EXTENSION_ALLOW.has(r.parts[0]))
        add(m.index, 'extension', `extension "${r.parts[0]}" is not in the allow-list {${[...EXTENSION_ALLOW].join(', ')}}`);
      const sch = /\bschema\s+/i.exec(code.slice(r?.end ?? after, stmtEnd(after)));
      if (sch) {
        const s = readName(code, (r?.end ?? after) + sch.index + sch[0].length);
        if (!s || s.dyn || !EXTENSION_SCHEMAS.has(s.parts[0]))
          add(m.index, 'extension', `extension schema must be one of {${[...EXTENSION_SCHEMAS].join(', ')}}`);
      }
      continue;
    }
    if (!KIND_SET.has(kind)) {
      add(m.index, 'create-kind', `"create ${mods}${kind}" is not an allowed statement`);
      continue;
    }
    const tail = /^\s*(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?/i.exec(code.slice(after));
    const nameAt = after + tail[0].length;
    const r = readName(code, nameAt);
    const label = `create ${kind}`;
    let nameEnd = nameAt;
    let ok = true;
    if (!r || (kind === 'index' && r.parts?.length === 1 && r.parts[0] === 'on' && !r.dyn)) {
      add(m.index, 'create-name', `${label}: missing object name`);
      ok = kind === 'index'; // keep going to check the target
    } else if (r.dyn) {
      nameEnd = nameAt;
    } else {
      nameEnd = r.end;
      const err = validateName(r);
      if (err) add(m.index, 'create-name', `${label}: ${err}`);
      if (kind === 'table' && !/\b(?:temp|temporary)\b/.test(mods) && !err)
        createdTables.push({ name: r.parts[r.parts.length - 1], idx: m.index });
    }
    if (!ok) continue;
    const end = stmtEnd(m.index);
    if (kind === 'index' || kind === 'trigger' || kind === 'policy' || kind === 'rule') {
      const targetRe = kind === 'rule' ? /\bto\s+/gi : /\bon\s+(?:only\s+)?/gi;
      targetRe.lastIndex = nameEnd;
      const tm = targetRe.exec(code);
      if (!tm || tm.index >= end) {
        add(m.index, 'create-target', `${label}: cannot find target table`);
      } else {
        const t = readName(code, tm.index + tm[0].length);
        if (!t) add(m.index, 'create-target', `${label}: unreadable target`);
        else if (!t.dyn) {
          if (kind === 'policy' && isTable(t.parts, 'storage', 'objects')) {
            if (!/bucket_id\s*=\s*'noesis-/i.test(raw.slice(m.index, end)))
              add(m.index, 'create-target', "policy on storage.objects must contain bucket_id = 'noesis-...'");
          } else {
            const err = validateName(t, { requireSchema: true });
            if (err) add(m.index, 'create-target', `${label} target: ${err}`);
          }
        }
      }
    }
    if (kind === 'trigger') {
      const fm = /\bexecute\s+(?:function|procedure)\s+/i.exec(code.slice(nameEnd, end));
      if (fm) {
        const f = readName(code, nameEnd + fm.index + fm[0].length);
        if (f && !f.dyn) {
          const err = validateName(f);
          if (err) add(m.index, 'create-target', `trigger function: ${err}`);
        }
      }
    }
  }

  // Rule 4: alter / drop.
  const adRe = new RegExp(
    `\\b(alter|drop)\\s+(materialized\\s+view|foreign\\s+table|${KINDS})\\s+(?:concurrently\\s+)?(?:if\\s+exists\\s+)?(?:only\\s+)?`,
    'gi',
  );
  for (const m of code.matchAll(adRe)) {
    const verb = m[1].toLowerCase();
    const kind = m[2].toLowerCase().replace(/\s+/g, ' ');
    if (verb === 'drop' && kind === 'schema') continue; // forbidden above
    const last = kind.split(' ').pop();
    const list = readNameList(code, m.index + m[0].length, NO_LIST_KINDS.has(last));
    for (const r of list) {
      if (r === null) add(m.index, `${verb}-name`, `${verb} ${kind}: missing object name`);
      else if (!r.dyn) {
        const err = validateName(r);
        if (err) add(m.index, `${verb}-name`, `${verb} ${kind}: ${err}`);
      }
    }
    if (['trigger', 'policy', 'rule'].includes(kind) && list[0] && !list[0].dyn) {
      const end = stmtEnd(m.index);
      const onRe = /\bon\s+/gi;
      onRe.lastIndex = list[0].end;
      const tm = onRe.exec(code);
      if (tm && tm.index < end) {
        const t = readName(code, tm.index + tm[0].length);
        if (t && !t.dyn) {
          if (kind === 'policy' && isTable(t.parts, 'storage', 'objects')) continue;
          const err = validateName(t, { requireSchema: true });
          if (err) add(m.index, `${verb}-name`, `${verb} ${kind} target: ${err}`);
        }
      }
    }
  }
  // Renames, schema moves and constraint names.
  for (const m of code.matchAll(/\brename\s+to\s+/gi)) {
    const r = readName(code, m.index + m[0].length);
    if (!r) add(m.index, 'rename-name', 'rename to: missing new name');
    else if (!r.dyn) {
      const name = r.parts[r.parts.length - 1];
      if (r.parts.length !== 1 || !NAME_RE.test(name))
        add(m.index, 'rename-name', `rename to: new name "${r.parts.join('.')}" must be unqualified and match ^noesis_[a-z0-9_]+$`);
    }
  }
  for (const m of code.matchAll(/\bset\s+schema\s+/gi)) {
    const r = readName(code, m.index + m[0].length);
    if (!r) add(m.index, 'set-schema', 'set schema: missing schema name');
    else if (!r.dyn && !(r.parts.length === 1 && r.parts[0] === 'public'))
      add(m.index, 'set-schema', `set schema: target schema "${r.parts.join('.')}" must be "public"`);
  }
  for (const m of code.matchAll(/\b(?:add\s+constraint\s+(?:if\s+not\s+exists\s+)?|rename\s+constraint\s+(?:if\s+exists\s+)?\S+\s+to\s+)/gi)) {
    const r = readName(code, m.index + m[0].length);
    if (!r || r.dyn) continue;
    if (r.parts.length !== 1 || !NAME_RE.test(r.parts[0]))
      add(m.index, 'constraint-name', `constraint name "${r.parts.join('.')}" must match ^noesis_[a-z0-9_]+$`);
  }
  for (const m of code.matchAll(/\btruncate\s+(?:table\s+)?(?:only\s+)?/gi)) {
    for (const r of readNameList(code, m.index + m[0].length, false)) {
      if (r === null) add(m.index, 'truncate-name', 'truncate: missing table name');
      else if (!r.dyn) {
        const err = validateName(r, { requireSchema: true });
        if (err) add(m.index, 'truncate-name', `truncate: ${err}`);
      }
    }
  }
  for (const m of code.matchAll(/\bcomment\s+on\s+(materialized\s+view|foreign\s+table|\w+)\s+/gi)) {
    const kind = m[1].toLowerCase().replace(/\s+/g, ' ');
    const r = readName(code, m.index + m[0].length);
    if (!r) {
      add(m.index, 'comment-name', `comment on ${kind}: missing object name`);
      continue;
    }
    if (r.dyn) continue;
    if (['constraint', 'policy', 'trigger', 'rule'].includes(kind)) {
      const end = stmtEnd(m.index);
      const onRe = /\bon\s+/gi;
      onRe.lastIndex = r.end;
      const tm = onRe.exec(code);
      const t = tm && tm.index < end ? readName(code, tm.index + tm[0].length) : null;
      if (!t) add(m.index, 'comment-name', `comment on ${kind}: cannot find target table`);
      else if (!t.dyn) {
        const err = validateName(t, { requireSchema: true });
        if (err) add(m.index, 'comment-name', `comment on ${kind} target: ${err}`);
      }
      continue;
    }
    const err = validateName(r, { column: kind === 'column' });
    if (err) add(m.index, 'comment-name', `comment on ${kind}: ${err}`);
  }

  // Rule 6: DML.
  const dmlTarget = (idx, r, verb) => {
    if (r === null) return add(idx, 'dml-target', `${verb}: missing target`);
    if (r.dyn) return null;
    if (isTable(r.parts, 'storage', 'buckets')) return 'buckets';
    const err = validateName(r, { requireSchema: true });
    if (err) add(idx, 'dml-target', `${verb}: ${err}`);
    return null;
  };
  const bucketLiteral = /^'noesis-[a-z0-9-]+'$/;
  const bucketWhere = /\bwhere\s+(?:\w+\.)?id\s*=\s*'noesis-[a-z0-9-]+'/i;
  const checkBucketWrite = (idx, verb, end) => {
    const body = raw.slice(idx, end);
    const w = bucketWhere.exec(body);
    if (!w || /\bor\b/i.test(body.slice(w.index)))
      add(idx, 'bucket-where', `${verb} on storage.buckets requires "where id = 'noesis-...'" (no "or")`);
  };
  for (const m of code.matchAll(/\b(?:insert\s+into|merge\s+into)\s+(?:only\s+)?/gi)) {
    const verb = m[0].trim().toLowerCase().split(/\s+/)[0];
    const r = readName(code, m.index + m[0].length);
    const t = dmlTarget(m.index, r, verb);
    if (t !== 'buckets') continue;
    const end = stmtEnd(m.index);
    const rest = raw.slice(r.end, end);
    const cm = /^\s*\(([^)]*)\)\s*values\s*/i.exec(rest);
    if (verb !== 'insert' || !cm) {
      add(m.index, 'bucket-literal', 'storage.buckets insert needs an explicit column list and a values clause');
      continue;
    }
    const cols = cm[1].split(',').map((c) => norm(c.trim()));
    const idI = cols.indexOf('id');
    const nameI = cols.indexOf('name');
    if (idI < 0 || nameI < 0) {
      add(m.index, 'bucket-literal', 'storage.buckets insert must set both id and name');
      continue;
    }
    const tuples = parseTuples(rest.slice(cm[0].length));
    if (!tuples) {
      add(m.index, 'bucket-literal', 'storage.buckets insert: cannot parse values tuples');
      continue;
    }
    for (const tup of tuples) {
      if (tup.length !== cols.length) add(m.index, 'bucket-literal', 'storage.buckets insert: column/value count mismatch');
      else
        for (const [label, ix] of [['id', idI], ['name', nameI]]) {
          if (!bucketLiteral.test(tup[ix]))
            add(m.index, 'bucket-literal', `storage.buckets ${label} must be a literal matching ^noesis-[a-z0-9-]+$ (got ${tup[ix]})`);
        }
    }
  }
  for (const m of code.matchAll(/\bdelete\s+from\s+(?:only\s+)?/gi)) {
    const r = readName(code, m.index + m[0].length);
    if (dmlTarget(m.index, r, 'delete') === 'buckets') checkBucketWrite(m.index, 'delete', stmtEnd(m.index));
  }
  for (const m of code.matchAll(/\bupdate\s+(?:only\s+)?/gi)) {
    const before = code.slice(stmtStart(m.index), m.index);
    const atStart =
      /^\s*(?:(?:\$[A-Za-z0-9_]*\$|begin|then|else|loop|do|declare)\s*)*$/i.test(before) ||
      /'\s*$/.test(before) ||
      /\bas\s*\(\s*(?:not\s+)?(?:materialized\s+)?$/i.test(before);
    if (!atStart) continue;
    const r = readName(code, m.index + m[0].length);
    if (dmlTarget(m.index, r, 'update') === 'buckets') checkBucketWrite(m.index, 'update', stmtEnd(m.index));
  }

  // Grants and revokes must stay on Noesis objects.
  for (const m of code.matchAll(/\b(grant|revoke)\b/gi)) {
    if (/\bwith\s+$/i.test(code.slice(Math.max(0, m.index - 12), m.index))) continue;
    if (/\balter\s+default\s+privileges\b/i.test(code.slice(stmtStart(m.index), m.index))) continue; // already forbidden
    if (/^\s*option\b/i.test(code.slice(m.index + m[0].length))) continue;
    const end = stmtEnd(m.index);
    if (ALLOWED_GRANT_STATEMENTS.has(normStmt(raw.slice(m.index, end)))) continue;
    // Role-membership grants/revokes (`grant r to u`) have no ON clause before TO/FROM.
    const maskQuoted = (t) => t.replace(/"(?:[^"]|"")*"/g, (q) => '_'.repeat(q.length));
    const first = /\b(on|to|from)\b/i.exec(maskQuoted(code.slice(m.index + m[0].length, end)));
    if (!first || first[1].toLowerCase() !== 'on') {
      add(m.index, 'grant-role', `${m[1].toLowerCase()} without an ON clause (role membership) is not allowed`);
      continue;
    }
    const onRe = /\bon\s+(?:(all\s+\w+\s+in\s+schema)|(schema|database|tablespace|language|foreign\s+(?:data\s+wrapper|server)|large\s+object|parameter)\b|(?:(?:table|sequence|function|procedure|routine|type|domain)\s+)?)/gi;
    onRe.lastIndex = m.index;
    const om = onRe.exec(code);
    if (!om || om.index >= end) continue;
    if (om[1] || om[2]) {
      add(m.index, 'grant-target', `${m[1].toLowerCase()} on "${(om[1] || om[2]).replace(/\s+/g, ' ')}" scope touches non-Noesis objects`);
      continue;
    }
    for (const r of readNameList(code, om.index + om[0].length, false)) {
      if (r === null || r.dyn) continue;
      const err = validateName(r);
      if (err) add(m.index, 'grant-target', `${m[1].toLowerCase()}: ${err}`);
    }
  }

  // Rule 7: RLS per created table; revoke-from-anon warning.
  for (const m of code.matchAll(/\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?/gi)) {
    const r = readName(code, m.index + m[0].length);
    if (!r || r.dyn) continue;
    const end = stmtEnd(m.index);
    if (/\benable\s+row\s+level\s+security\b/i.test(code.slice(r.end, end))) rlsEnabled.add(r.parts[r.parts.length - 1]);
  }
  const revokes = [...code.matchAll(/\brevoke\b[^;]*/gi)].map((x) => x[0]).filter((s) => /\bfrom\b[\s\S]*\banon\b/i.test(s));
  const dynamicRevoke = revokes.some((s) => /%I/.test(s));
  for (const t of createdTables) {
    if (!rlsEnabled.has(t.name))
      add(t.idx, 'rls-missing', `table ${t.name} has no "alter table ${t.name} enable row level security" in this file`);
    const covered = dynamicRevoke || revokes.some((s) => new RegExp(`\\b${t.name}\\b`, 'i').test(s) || /\ball\s+tables\s+in\s+schema\b/i.test(s));
    if (!covered) add(t.idx, 'warn-revoke-anon', `table ${t.name}: no "revoke ... from anon" found (warning)`);
  }

  // Rule 9: dynamic identifiers are not verified.
  const seen = new Set();
  for (const m of code.matchAll(/%I/g)) {
    const line = lineAt(m.index);
    if (seen.has(line)) continue;
    seen.add(line);
    add(m.index, 'warn-dynamic-identifier', "format('%I') identifier is built at run time and was not verified");
  }

  findings.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
  return findings;
}

export const isWarning = (f) => f.rule.startsWith('warn-');

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

export function collectFiles(paths) {
  const files = [];
  for (const p of paths) {
    if (!existsSync(p)) throw new Error(`path not found: ${p}`);
    if (statSync(p).isDirectory()) {
      for (const f of readdirSync(p).sort()) if (f.toLowerCase().endsWith('.sql')) files.push(join(p, f));
    } else files.push(p);
  }
  return files;
}

// Reviewed exceptions for migrations that are ALREADY APPLIED and cannot be rewritten. Each entry
// pins the file's exact content (sha256 of the LF-normalised text) and lists only the rule codes it
// may break. Editing the file, or breaking any other rule, makes the findings errors again.
// New migrations must pass the rules; do not add entries for unapplied files.
export const REVIEWED_EXCEPTIONS = {
  '20261206000700_noesis_reports_cron.sql': {
    sha256: '83db6fa56d88f24eb8f13e6601e0cb25a88df95a9633d7697571a8b245c18e07',
    rules: ['extension'],
    reason: 'pg_cron (Supabase requires schema pg_catalog) and pg_net for the hourly reports cron; applied 2026-12-06',
  },
  '20261210000100_noesis_drop_patchwire.sql': {
    sha256: '9f834eb85fc939c9c4a4d74ccbbc7de8515bb41a01fbdfcc407dfd60fe44db7f',
    rules: ['drop-name', 'dynamic-sql'],
    reason: 'one-off drop of noesis_patchwire_* objects listed from pg_catalog with format(%I); security-reviewed, applied 2026-12-10',
  },
  '20261211000100_noesis_lineage_billing_guard.sql': {
    sha256: '0585236a96c01e6305715dcc1b2b5691ddf9a1f1eb2dbde423d75d166a20e200',
    rules: ['dynamic-sql'],
    reason: 'two execute statements that join fixed string literals with || (no identifiers or input in the SQL text; values bound with using $1/$2), guarded by to_regclass for a table created later; applied 2026-12-11',
  },
};

export const contentSha256 = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');

export function applyExceptions(file, text, findings, exceptions = REVIEWED_EXCEPTIONS) {
  const ex = exceptions[basename(file)];
  if (!ex || contentSha256(text) !== ex.sha256) return findings;
  return findings.filter((f) => !ex.rules.includes(f.rule));
}

export function checkPaths(paths) {
  const files = collectFiles(paths);
  const findings = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    findings.push(...applyExceptions(f, text, checkSql(f, text)));
  }
  return { files, findings };
}

export function formatFinding(f, cwd = process.cwd()) {
  const rel = relative(cwd, resolve(f.file)).split('\\').join('/');
  return `${rel.startsWith('..') ? f.file.split('\\').join('/') : rel}:${f.line}: ${f.rule}: ${f.message}`;
}

function main(argv) {
  const paths = argv.length ? argv : ['supabase/migrations'];
  let result;
  try {
    result = checkPaths(paths);
  } catch (e) {
    console.error(`check-migration-prefix: ${e.message}`);
    return 1;
  }
  for (const f of result.findings) console.log(formatFinding(f));
  const errors = result.findings.filter((f) => !isWarning(f)).length;
  const warnings = result.findings.length - errors;
  console.error(`check-migration-prefix: ${result.files.length} file(s), ${errors} error(s), ${warnings} warning(s)`);
  return errors > 0 ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
