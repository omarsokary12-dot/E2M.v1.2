# E2M — Supabase Auth user deletion repair

## Findings from the shipped SQL source

The release source contained several direct blockers for deleting an Auth user:

1. `public.tasks.created_by` referenced `auth.users` with `ON DELETE RESTRICT`.
2. `public.task_checklist_items.created_by` and `completed_by` referenced `auth.users` with the default `NO ACTION` behavior.
3. `public.audit_logs.actor_id` used `ON DELETE SET NULL`, while `public.audit_logs` had a `BEFORE UPDATE OR DELETE` trigger that rejects all mutations. The FK's automatic `SET NULL` update therefore conflicts with the immutable audit-log trigger.
4. `public.workspaces.owner_id` deliberately uses `ON DELETE RESTRICT`; ownership must be transferred before the owner account is removed.
5. Supabase Storage object ownership is outside ordinary public-schema FK cleanup. Auth deletion fails while the user still owns Storage objects.

## Repair

Apply `supabase/migrations/011_auth_user_delete_compatibility.sql` after migrations 001–010. It drops only the historical-attribution FKs for the three classes of columns above. It does not delete tasks, checklist records, or audit logs; it preserves the historical user UUIDs in those rows. It does not remove the audit immutability trigger or weaken RLS.

The workspace owner FK is intentionally not dropped. Before deleting an owner, use E2M's ownership transfer function / UI with another active workspace member. Deleting the owner without transfer must continue to fail safely.

## Storage preflight

In Supabase Dashboard, inspect Storage buckets `avatars`, `task-evidence`, and `conversation-files` for objects owned by the target user. Delete or transfer the objects through supported Storage operations before deleting the Auth user. Do not manually delete rows from `storage.objects`, because that can leave the underlying stored object inconsistent.

## Diagnostics

Run `supabase/tests/auth-user-delete-diagnostic.sql` in SQL Editor. It is read-only and reports:

- all direct public foreign keys to `auth.users` and their `ON DELETE` actions;
- user-defined triggers on `auth.users`;
- the immutable audit-log trigger;
- the workspace owner foreign key;
- which owner column exists in `storage.objects`.

If deletion still fails after migration 011 and Storage preflight, inspect Supabase **Logs → Auth** and **Logs → Postgres** at the exact failure timestamp. The underlying SQLSTATE and constraint/trigger name determine the remaining cause.

## Verification boundary

This repair was statically checked against the migration source bundled in this release. No live Supabase project was connected, no migration was applied to production, and no real account was deleted during this build. Apply the migration in a test project first, then test deletion of (a) a regular employee with tasks/checklist/audit history, (b) a manager, and (c) an owner after ownership transfer and Storage cleanup.
