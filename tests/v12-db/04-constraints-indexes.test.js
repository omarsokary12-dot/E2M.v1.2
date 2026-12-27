'use strict';
/* v1.2 DB audit — FKs, check constraints, uniqueness, indexes. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { schema } = require('./schema');

const s = schema();
const tables = [...s.tables.values()];
const current = tables.filter((t) => !t.legacy);

/* Columns whose FK column is covered as the leading column of a PK, a
 * unique constraint/index, or a plain index. */
function leadingIndexed(table, column) {
  const t = s.tables.get(table);
  const col = t.columns.get(column);
  if (col.primaryKey || col.unique) return true;
  if (t.compositePk && t.compositePk[0] === column) return true;
  for (const tc of t.tableConstraints) {
    const m = tc.match(/^unique\s*\(([^)]+)\)/i);
    if (m && m[1].split(',')[0].trim() === column) return true;
  }
  for (const ix of s.indexes.values()) {
    if (ix.table === table && ix.columns[0] === column) return true;
  }
  return false;
}

// Reference-key FKs intentionally use NO ACTION: roles/permissions rows are
// seeded reference data that must never be deletable while referenced.
const NO_ACTION_OK = new Set([
  'role_permissions.role_key', 'role_permissions.permission_key',
  'membership_permissions.permission_key', 'workspace_role_permissions.permission_key',
]);

for (const t of current) {
  for (const c of t.columns.values()) {
    if (!c.fk) continue;
    test(`FK ${t.name}.${c.name} -> ${c.fk.target}(${c.fk.targetColumn}): target and delete action`, () => {
      if (c.fk.target === 'auth.users') {
        assert.equal(c.fk.targetColumn, 'id');
      } else {
        assert.match(c.fk.target, /^public\./);
        const target = s.tables.get(c.fk.target.replace('public.', ''));
        assert.ok(target, `FK target ${c.fk.target} must exist`);
        assert.ok(target.columns.has(c.fk.targetColumn),
          `${c.fk.target}.${c.fk.targetColumn} must exist`);
      }
      if (NO_ACTION_OK.has(`${t.name}.${c.name}`)) {
        assert.equal(c.fk.onDelete, 'no action');
      } else {
        assert.ok(c.fk.explicitOnDelete,
          `${t.name}.${c.name} must declare ON DELETE explicitly (no silent NO ACTION blockers)`);
        assert.ok(['cascade', 'set null', 'restrict'].includes(c.fk.onDelete));
        if (c.fk.onDelete === 'set null') {
          assert.equal(c.notNull, false, 'SET NULL requires a nullable column');
        }
        if (c.notNull && c.fk.target === 'auth.users' && c.fk.onDelete === 'cascade') {
          // Deleting the auth user deletes this row: acceptable only for
          // user-owned rows, never for shared tenant structure.
          assert.ok(!['workspaces'].includes(t.name));
        }
      }
    });

    test(`FK ${t.name}.${c.name}: covered by a leading index/PK/unique`, () => {
      assert.ok(leadingIndexed(t.name, c.name),
        `${t.name}.${c.name} has no leading index (slow joins + slow cascade deletes)`);
    });
  }
}

/* Check constraints: enum domains, length bounds, shape rules. */
const checks = [];
for (const t of current) {
  for (const c of t.columns.values()) if (c.check) checks.push({ where: `${t.name}.${c.name}`, expr: c.check });
  for (const tc of t.tableConstraints) if (/check/i.test(tc)) checks.push({ where: t.name, expr: tc });
}
for (const { where, expr } of checks) {
  test(`check constraint on ${where}: well-formed domain/bound`, () => {
    assert.match(expr, /check/i);
    const open = (expr.match(/\(/g) || []).length;
    const close = (expr.match(/\)/g) || []).length;
    assert.ok(open >= close, `unbalanced check: ${expr}`);
    assert.match(expr, /\bin\s*\(|between|char_length|<=|>=|<>|is not null|is null|cardinality|<@/i,
      `check should bound a domain, length, range, or shape: ${expr}`);
    assert.doesNotMatch(expr, /\btrue\b\s*\)\s*$/i, 'a check that is always true is dead weight');
    const enumVals = expr.match(/\bin\s*\(([^)]*)\)/i);
    if (enumVals) {
      const vals = enumVals[1].split(',').map((v) => v.trim());
      assert.ok(vals.length >= 2, 'enum check needs at least two values');
      assert.equal(new Set(vals).size, vals.length, 'enum values must not repeat');
    }
  });
}

for (const ix of s.indexes.values()) {
  test(`index ${ix.name} on ${ix.table}(${ix.columns.join(', ')}): valid target`, () => {
    assert.match(ix.name, /^[a-z][a-z0-9_]*$/);
    const t = s.tables.get(ix.table);
    assert.ok(t, `index ${ix.name} targets missing table ${ix.table}`);
    for (const col of ix.columns) {
      assert.ok(t.columns.has(col), `index ${ix.name} references missing column ${ix.table}.${col}`);
    }
    assert.equal(new Set(ix.columns).size, ix.columns.length, 'no repeated column in one index');
  });
}

test('uniqueness guards that protect invariants exist', () => {
  const names = new Set(s.indexes.keys());
  for (const n of ['workspace_one_owner', 'department_one_per_user',
    'invite_one_active_per_workspace', 'perm_grant_workspace', 'perm_grant_department',
    'task_time_entries_one_active_per_user_idx',
    'account_deletion_one_pending_per_user', 'legal_acceptances_one_per_version']) {
    assert.ok(names.has(n), `missing unique index ${n}`);
    assert.equal(s.indexes.get(n).unique, true, `${n} must be UNIQUE`);
  }
});

test('cascade danger review: workspace delete cascades tenant data, owner delete is restricted', () => {
  // Every workspace_id FK cascades (deleting a company removes its data) —
  // intentional, and the reason workspace deletion must stay owner-only.
  for (const t of current) {
    const c = t.columns.get('workspace_id');
    if (c && c.fk) {
      // audit_logs is the one exception: history survives workspace deletion.
      const expected = t.name === 'audit_logs' ? 'set null' : 'cascade';
      assert.equal(c.fk.onDelete, expected, `${t.name}.workspace_id`);
    }
  }
  assert.equal(s.tables.get('workspaces').columns.get('owner_id').fk.onDelete, 'restrict');
  assert.equal(s.tables.get('tasks').columns.get('department_id').fk.onDelete, 'set null');
});
