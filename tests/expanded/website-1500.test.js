'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { can, LEVEL } = require('../../server/db');

const roles = ['employee', 'manager', 'delegated_manager'];
const permissions = [
  'dashboard', 'team_management', 'employee_profiles', 'task_management', 'task_creation',
  'task_assignment', 'task_approval', 'messages', 'reports', 'analytics', 'departments',
  'organization', 'notifications', 'settings', 'invitation_codes', 'permission_management', 'audit_log',
];
const levels = ['none', 'view', 'create', 'edit', 'manage'];
const rank = (level) => LEVEL[level] ?? 0;
let cases = 0;

// 1,275 workspace-grant matrix cases: 3 roles × 17 modules × 5 grant levels × 5 required levels.
for (const role of roles) {
  for (const key of permissions) {
    for (const grant of levels) {
      for (const required of levels) {
        cases += 1;
        test(`WEB-ACCESS-${String(cases).padStart(4, '0')} ${role} ${key} grant=${grant} needs=${required}`, () => {
          const ctx = { me: { role }, perms: { [key]: grant }, deptPerms: {} };
          assert.equal(can(ctx, key, required), rank(grant) >= rank(required));
        });
      }
    }
  }
}

// 225 additional department-scope cases: employees must ignore all department grants;
// managers/delegated managers may use a department level at or above View.
for (const role of roles) {
  for (const key of permissions.slice(0, 15)) {
    for (const departmentGrant of levels) {
      cases += 1;
      test(`WEB-ACCESS-${String(cases).padStart(4, '0')} dept-boundary ${role} ${key}=${departmentGrant}`, () => {
        const ctx = { me: { role }, perms: {}, deptPerms: { [key]: departmentGrant } };
        const expected = role !== 'employee' && rank(departmentGrant) >= rank('view');
        assert.equal(can(ctx, key, 'view'), expected);
      });
    }
  }
}

assert.equal(cases, 1500, 'The generated website permission matrix must contain exactly 1,500 cases.');
