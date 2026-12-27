'use strict';
/*
 * Static (text-only) simulator of the E2M Supabase schema.
 *
 * It replays the migration files IN THE DOCUMENTED APPLY ORDER and builds the
 * final schema state (tables, columns, FKs, checks, RLS flags, policies,
 * functions, grants, indexes) without ever connecting to a database.
 * Nothing here executes SQL.
 *
 * Apply order (from the file headers):
 *   001, 002, policies/storage.sql, 003, policies/storage-conversations.sql,
 *   004, 005, 006, 007, 008, 009, 010, 011, 012
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const APPLY_ORDER = [
  'supabase/migrations/001_init.sql',
  'supabase/migrations/002_multi_tenant.sql',
  'supabase/policies/storage.sql',
  'supabase/migrations/003_v1_api_extensions.sql',
  'supabase/policies/storage-conversations.sql',
  'supabase/migrations/004_security_hardening.sql',
  'supabase/migrations/005_ai_assistant_performance.sql',
  'supabase/migrations/006_strict_member_permissions.sql',
  'supabase/migrations/007_task_checklists_time_tracking.sql',
  'supabase/migrations/008_employee_tasks_only.sql',
  'supabase/migrations/009_owner_managed_employee_access.sql',
  'supabase/migrations/010_onboarding_personalization.sql',
  'supabase/migrations/011_auth_user_delete_compatibility.sql',
  'supabase/migrations/012_v12_hardening.sql',
];

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const normSig = (s) => s.replace(/\s+/g, '').toLowerCase();
/* Canonical function key: name(type,type) — arg names/defaults stripped, so
 * a definition `f(p_ws uuid, p_note text default '')` matches a grant on
 * `f(uuid, text)`. */
function fnKey(name, args) {
  const types = !args.trim() ? [] : splitTopLevel(args).map((a) => {
    const noDefault = a.replace(/\bdefault\b[\s\S]*$/i, '').trim();
    const parts = noDefault.split(/\s+/);
    return parts[parts.length - 1].toLowerCase();
  });
  return `${name.toLowerCase()}(${types.join(',')})`;
}

/* Split a parenthesised body on top-level commas (quote/paren aware). */
function splitTopLevel(body) {
  const parts = [];
  let depth = 0; let cur = ''; let inStr = false;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (inStr) {
      cur += ch;
      if (ch === "'") { if (body[i + 1] === "'") { cur += body[i + 1]; i += 1; } else inStr = false; }
      continue;
    }
    if (ch === "'") { inStr = true; cur += ch; continue; }
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/* Balanced-paren slice starting at the '(' at index `open`. */
function parenSlice(text, open) {
  let depth = 0; let inStr = false;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) { if (ch === "'") inStr = false; continue; }
    if (ch === "'") inStr = true;
    else if (ch === '(') depth += 1;
    else if (ch === ')') { depth -= 1; if (depth === 0) return { body: text.slice(open + 1, i), end: i }; }
  }
  throw new Error('unbalanced parentheses');
}

const TYPES = ['uuid', 'text', 'integer', 'bigint', 'boolean', 'date', 'timestamptz', 'jsonb', 'text[]'];

function parseColumn(def) {
  const m = def.match(/^(\w+)\s+(\S+)\s*([\s\S]*)$/);
  if (!m) return null;
  const [, name, rawType, rest] = m;
  const type = rawType.toLowerCase();
  const fk = rest.match(/references\s+([\w.]+)\s*\((\w+)\)(?:\s+on\s+delete\s+(cascade|set null|restrict|set default|no action))?/i);
  return {
    name,
    type,
    raw: norm(def),
    notNull: /\bnot\s+null\b/i.test(rest) || /\bprimary\s+key\b/i.test(rest),
    primaryKey: /\bprimary\s+key\b/i.test(rest),
    unique: /\bunique\b/i.test(rest),
    hasDefault: /\bdefault\b/i.test(rest),
    check: (rest.match(/\bcheck\s*\(/i) || null) && norm(rest.slice(rest.search(/\bcheck\b/i))),
    fk: fk ? { target: fk[1].toLowerCase(), targetColumn: fk[2], onDelete: (fk[3] || 'no action').toLowerCase(), explicitOnDelete: Boolean(fk[3]) } : null,
  };
}

function buildSchema() {
  const tables = new Map(); // name -> {name, columns:Map, tableConstraints:[], rls, source}
  const policies = new Map(); // schema.table|name -> {schema,table,name,op,to,using,withCheck,source}
  const functions = new Map(); // normSig(name(args)) -> {name,args,secdef,searchPath,returnsTrigger,source,grants:Set}
  const indexes = new Map(); // name -> {name,table,columns,unique,where,source}
  const tableGrants = new Map(); // table -> {anon:Set, authenticated:Set}
  const events = []; // human-readable replay log for diagnostics
  const files = APPLY_ORDER.map((rel) => ({ rel, sql: read(rel) }));

  const grantRow = (t) => {
    if (!tableGrants.has(t)) tableGrants.set(t, { anon: new Set(), authenticated: new Set() });
    return tableGrants.get(t);
  };

  for (const { rel, sql } of files) {
    const src = path.basename(rel);
    // Strip -- line comments (none of the migrations put -- inside a string
    // literal on a code line that matters for the constructs parsed here).
    const text = sql.split('\n').map((l) => {
      const i = l.indexOf('--');
      return i === -1 ? l : l.slice(0, i);
    }).join('\n');

    // 002 archives the MVP tables: rename + drop their policies + drop is_admin.
    if (src.startsWith('002')) {
      for (const t of ['profiles', 'tasks', 'messages']) {
        if (tables.has(t) && !tables.has(`legacy_${t}`)) {
          const tbl = tables.get(t); tables.delete(t);
          tbl.name = `legacy_${t}`; tbl.legacy = true;
          tables.set(tbl.name, tbl);
          for (const [k, p] of [...policies]) if (p.table === t) policies.delete(k);
          for (const ix of indexes.values()) if (ix.table === t) ix.table = `legacy_${t}`;
          events.push(`${src}: renamed ${t} -> legacy_${t}, dropped its policies`);
        }
      }
      functions.delete('is_admin()');
      functions.delete('handle_new_user()');
    }

    // --- CREATE TABLE ---
    for (const m of text.matchAll(/create table if not exists public\.(\w+)\s*\(/gi)) {
      const name = m[1];
      if (tables.has(name)) continue; // IF NOT EXISTS: re-run is a no-op
      const { body } = parenSlice(text, m.index + m[0].length - 1);
      const tbl = { name, columns: new Map(), tableConstraints: [], rls: false, source: src, legacy: false };
      for (const part of splitTopLevel(body)) {
        if (/^(primary key|unique|check|constraint|foreign key)\b/i.test(part)) {
          tbl.tableConstraints.push(norm(part));
          const pk = part.match(/^primary key\s*\(([^)]+)\)/i);
          if (pk) tbl.compositePk = pk[1].split(',').map((s) => s.trim());
          continue;
        }
        const col = parseColumn(part);
        if (col) tbl.columns.set(col.name, col);
      }
      tables.set(name, tbl);
    }

    // --- ADD COLUMN (003 custom_role_id, 010 onboarding_*) ---
    for (const m of text.matchAll(/alter table public\.(\w+)\s+add column if not exists\s+([\s\S]*?);/gi)) {
      const tbl = tables.get(m[1]);
      if (!tbl) continue;
      // A single statement may add several columns separated by top-level
      // ", add column if not exists".
      for (const chunk of m[2].split(/,\s*add column if not exists\s+/i)) {
        const col = parseColumn(chunk.trim());
        if (col && !tbl.columns.has(col.name)) tbl.columns.set(col.name, col);
      }
    }
    // 010 also adds named check constraints via ALTER TABLE ... ADD CONSTRAINT.
    for (const m of text.matchAll(/add constraint (\w+)\s+check\s*\(/gi)) {
      events.push(`${src}: add constraint ${m[1]}`);
    }

    // --- 011 / 012: drop named-class FKs (historical attribution) ---
    if (src.startsWith('011')) {
      for (const [t, c] of [['tasks', 'created_by'], ['audit_logs', 'actor_id']]) {
        const col = tables.get(t)?.columns.get(c);
        if (col) { col.fk = null; col.historicalUuid = true; }
      }
    }
    if (src.startsWith('012')) {
      for (const c of ['created_by', 'completed_by']) {
        const col = tables.get('task_checklist_items')?.columns.get(c);
        if (col) { col.fk = null; col.historicalUuid = true; }
      }
    }

    // --- RLS enable ---
    for (const m of text.matchAll(/alter table public\.(\w+) enable row level security/gi)) {
      const tbl = tables.get(m[1]);
      if (tbl) tbl.rls = true;
    }

    // --- Policies (sequential drop/create) ---
    const polRe = /(drop policy if exists|create policy)\s+"([^"]+)"\s+on\s+(public|storage)\.(\w+)([\s\S]*?);/gi;
    for (const m of text.matchAll(polRe)) {
      const [, kind, name, schema, table, restRaw] = m;
      const key = `${schema}.${table}|${name}`;
      if (/^drop/i.test(kind)) { policies.delete(key); continue; }
      const rest = norm(restRaw);
      const op = (rest.match(/\bfor\s+(select|insert|update|delete|all)\b/i) || [, 'all'])[1].toLowerCase();
      const to = (rest.match(/\bto\s+(\w+)/i) || [, 'public'])[1].toLowerCase();
      const usingM = rest.match(/\busing\s*\(/i);
      const checkM = rest.match(/\bwith\s+check\s*\(/i);
      const slice = (mm) => (mm ? norm(parenSlice(rest, mm.index + mm[0].length - 1).body) : null);
      policies.set(key, {
        schema, table, name, op, to,
        using: slice(usingM), withCheck: slice(checkM),
        source: src, raw: rest,
      });
    }

    // --- Functions (create or replace; header up to AS $...$) ---
    const fnRe = /create or replace function public\.(\w+)\s*\(([^)]*)\)([\s\S]*?)\bas\s+\$\w*\$|drop function if exists public\.(\w+)\s*\(([^)]*)\)/gi;
    for (const m of text.matchAll(fnRe)) {
      if (m[4]) { functions.delete(fnKey(m[4], m[5])); continue; }
      const [, name, args, header] = m;
      const key = fnKey(name, args);
      const sp = header.match(/set\s+search_path\s*=\s*([a-z_,\s]+?)(?:\s+as\s*$|\s*$)/i)
        || header.match(/set\s+search_path\s*=\s*([a-z_,\s]+)/i);
      const prev = functions.get(key);
      functions.set(key, {
        name,
        args: norm(args),
        key,
        secdef: /security\s+definer/i.test(header),
        searchPath: sp ? norm(sp[1]).replace(/\s*,\s*/g, ',') : null,
        returnsTrigger: /returns\s+trigger/i.test(header),
        volatility: (/stable/i.test(header) && 'stable') || (/immutable/i.test(header) && 'immutable') || 'volatile',
        source: src,
        grants: prev ? prev.grants : new Set(),
      });
    }

    // --- Dynamic privilege/search_path sweeps (004 §1/§6, 012 §1/§2) ---
    if (/revoke all on routine %s from public, anon, authenticated, service_role/.test(text)) {
      for (const f of functions.values()) f.grants.clear();
      events.push(`${src}: revoked EXECUTE on all public functions`);
    }
    if (/alter routine %s set search_path = pg_catalog, public, extensions, pg_temp/.test(text)) {
      for (const f of functions.values()) if (f.secdef) f.searchPath = 'pg_catalog,public,extensions,pg_temp';
      events.push(`${src}: re-pinned search_path on all SECURITY DEFINER functions`);
    }
    if (src.startsWith('012')) {
      // 012 §2 allow-list / internal arrays.
      const arrays = [...text.matchAll(/'(public\.[\w]+\([^']*\))'/g)].map((x) => x[1]);
      const splitAt = text.indexOf('internal text[]');
      const allowed = [...text.slice(0, splitAt).matchAll(/'(public\.[\w]+\([^']*\))'/g)].map((x) => x[1]);
      const internal = [...text.slice(splitAt).matchAll(/'(public\.[\w]+\([^']*\))'/g)].map((x) => x[1]);
      void arrays;
      for (const f of functions.values()) { f.grants.delete('public'); f.grants.delete('anon'); }
      for (const sig of allowed) {
        const f = functions.get(sig.replace(/^public\./, '').toLowerCase());
        if (f) f.grants.add('authenticated');
      }
      for (const sig of internal) {
        const f = functions.get(sig.replace(/^public\./, '').toLowerCase());
        if (f) { f.grants.delete('authenticated'); f.internal = true; }
      }
      const ci = functions.get('check_invite_code(text)');
      if (ci) ci.grants.add('service_role');
    }

    // --- Explicit function grants/revokes ---
    for (const m of text.matchAll(/\b(grant execute|revoke all) on function public\.(\w+)\s*\(([^)]*)\)\s+(to|from)\s+([\w,\s]+?);/gi)) {
      const f = functions.get(fnKey(m[2], m[3]));
      if (!f) { events.push(`${src}: ${m[1]} on MISSING function ${m[2]}(${m[3]})`); continue; }
      const roles = m[5].split(',').map((s) => s.trim().toLowerCase());
      for (const r of roles) {
        if (/^grant/i.test(m[1])) f.grants.add(r); else f.grants.delete(r);
      }
    }
    if (/grant execute on all functions in schema public to authenticated/.test(text)) {
      for (const f of functions.values()) f.grants.add('authenticated');
    }
    if (/revoke all on all functions in schema public from public/.test(text)) {
      for (const f of functions.values()) f.grants.delete('public');
    }
    // Storage helper is granted in its own file (parsed as explicit grant above).

    // --- Indexes ---
    for (const m of text.matchAll(/create (unique )?index if not exists (\w+)\s+on public\.(\w+)\s*\(([^)]*)\)([^;]*);/gi)) {
      indexes.set(m[2], {
        name: m[2], table: m[3],
        columns: m[4].split(',').map((s) => s.trim().split(/\s+/)[0]),
        unique: Boolean(m[1]),
        where: /where/i.test(m[5]) ? norm(m[5]) : null,
        source: src,
      });
    }

    // --- Table grants/revokes (explicit + broad) ---
    const verbs = (s) => (/^all$/i.test(s.trim()) ? ['select', 'insert', 'update', 'delete']
      : s.split(',').map((x) => x.trim().toLowerCase()).filter((x) => ['select', 'insert', 'update', 'delete'].includes(x)));
    if (/grant select, insert, update, delete on all tables in schema public to authenticated/.test(text)) {
      for (const t of tables.keys()) for (const v of verbs('all')) grantRow(t).authenticated.add(v);
    }
    if (/revoke all on all tables in schema public from anon/.test(text)) {
      for (const t of tables.keys()) grantRow(t).anon.clear();
    }
    for (const m of text.matchAll(/\b(grant|revoke)\s+((?:all|select|insert|update|delete)(?:\s*,\s*(?:select|insert|update|delete))*)\s+on\s+(?:table\s+)?public\.(\w+(?:\s*,\s*public\.\w+)*)\s+(to|from)\s+([\w,\s]+?);/gi)) {
      const [, kind, verbList, tableList, , roleList] = m;
      const tbls = tableList.split(',').map((s) => s.trim().replace(/^public\./, ''));
      const roles = roleList.split(',').map((s) => s.trim().toLowerCase());
      for (const t of tbls) for (const r of roles) {
        if (!['anon', 'authenticated'].includes(r)) continue;
        for (const v of verbs(verbList)) {
          if (kind.toLowerCase() === 'grant') grantRow(t)[r].add(v); else grantRow(t)[r].delete(v);
        }
      }
    }
    // 012 column-level SELECT on invitation_codes (code_hash excluded).
    if (src.startsWith('012')) {
      const g = grantRow('invitation_codes');
      g.authenticated.delete('select'); // table-level select revoked...
      g.columnSelect = ['id', 'workspace_id', 'code_hint', 'created_by', 'created_at', 'expires_at', 'max_uses', 'uses_count', 'revoked_at'];
    }
  }

  return { tables, policies, functions, indexes, tableGrants, events, files, ROOT, read, APPLY_ORDER, TYPES, norm, normSig };
}

let cached = null;
const schema = () => { if (!cached) cached = buildSchema(); return cached; };

module.exports = { schema, ROOT, APPLY_ORDER, read };
