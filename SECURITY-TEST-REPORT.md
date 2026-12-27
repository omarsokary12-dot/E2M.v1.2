# E2M Security and Functional Test Report

Generated: 2026-12-19T14:47:05.358Z

## Summary

- Tests executed: **286**
- PASS: **58**
- FAIL: **0**
- BLOCKED: **228**

## What each status means

- **PASS**: the test ran and the expected behaviour was observed.
- **FAIL**: the test ran and found a defect. It must be fixed before release.
- **BLOCKED**: the test could not run in this environment (usually no local PostgreSQL test database via `TEST_DATABASE_URL`). A blocked test is not a pass.

## Test layers

| Layer | Prefix | What it proves |
|---|---|---|
| Unit | DATE, EMAIL, UUID, TEXT, AVATAR, CSV | Validators and file/CSV handling, without a server |
| Database RLS | SEC-*-DB, STO | Real PostgreSQL 16 with row-level security, run as real users |
| API hardening | HARD, RL | Running Express app: headers, CSRF, input limits, secrets, AI boundaries |
| End-to-end | E2E | Express + real database through a local Supabase stand-in (not live Supabase) |

## Not covered by these automated tests

- Live Supabase projects (real Auth emails, real Storage, real Realtime). Requires your credentials and a test project.
- External penetration testing and load testing.
- Browser visual review at every breakpoint (desktop smoke sweep only, see README).

## E2E

| ID | Test | Status | Note |
|---|---|---|---|
| E2E-01 | company signup succeeds with a profile photo and returns a session | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-01A | duplicate signup email maps Supabase Auth 422 to a clear 409 | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-02 | the company code is revealed only once | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-03 | employee signup with the code joins as an employee | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-04 | the owner directory shows email addresses | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-05 | an employee cannot open the directory with emails | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-06 | colleague list for employees contains names but no email addresses | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-07 | signup without a profile photo is refused before anything is created | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-08 | an employee cannot create a task | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-09 | the owner creates a task assigned to an employee | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-10 | the assignee sees the task and their own assignment | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-11 | the assignee starts, reports progress and submits for review | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-12 | the employee cannot approve their own submission | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-13 | the owner requests changes and the assignee revises and resubmits | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-14 | the owner approves and completes; the task reaches completed | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-15 | task detail includes timeline, comments and assignee progress | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-16 | evidence links must use https | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-17 | a task with an impossible due date is rejected with a clear message | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-18 | direct messages between teammates work and unread counts update | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-19 | a manager cannot read a private conversation between two employees | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-20 | notifications reach the assignee and can be marked read | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-21 | analytics count only what the caller can see | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-22 | CSV export is allowed to the owner and refused to an employee | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-23 | cross-site state changes without the custom header are blocked | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-24 | an invite code can be rotated, and the old code stops working | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-25 | the AI assistant answers, persists both turns and uses only the caller's tasks | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-26 | the AI assistant can be cleared by its owner | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-27 | the Gemini key is never returned by any endpoint | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-28 | sign out clears the session cookie and blocks further access | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-29 | wrong password returns a generic message, not account details | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-30 | security headers are present on the API and pages | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-31 | an assignee uploads a PDF as evidence and it is stored privately | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-32 | a file whose bytes do not match its declared type is refused | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-33 | a non-assignee cannot attach a file; the stored file is removed again | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-34 | the assignee can get a short-lived download link for their file | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-35 | a dependency can be added, shown with its status, and removed | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-36 | a dependency loop is refused with a clear message | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-37 | starting a task is refused until its dependency is complete | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-38 | the owner saves a task template and it appears in the list | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-39 | an employee cannot save or delete a template | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| E2E-40 | sign-up accepts a 1.9 MB profile photo (not refused as too large) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |

## ADMIN

| ID | Test | Status | Note |
|---|---|---|---|
| ADMIN-01 | the admin API is denied when no platform admin is configured | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| ADMIN-02 | only the exact configured Supabase user can view platform metrics and admin page | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |

## HARD

| ID | Test | Status | Note |
|---|---|---|---|
| HARD-01 | CSP forbids inline scripts and any framing | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-02 | Referrer-Policy and Permissions-Policy are set | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-03 | X-Powered-By fingerprint is removed | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-04 | HSTS is not sent over plain HTTP (local development) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-05 | no CORS allowance is granted to a foreign origin | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-06 | a state-changing request from a foreign origin is refused even with the header | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-07 | a state-changing request without the custom header is refused | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-08 | malformed JSON gets a clean 400 with no stack trace | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-09 | an oversized JSON body is refused with 413 | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-10 | unknown API routes return a JSON 404 | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-11 | a method mismatch on a known route is not served | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-12 | dotfiles such as .env are never served | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-13 | the server does not expose secret values in any public response | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-14 | error responses for unauthenticated calls are generic | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-15 | a forged session cookie is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-16 | the session cookie is HttpOnly and SameSite=Strict | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-17 | the AI route refuses an empty message | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-18 | the AI route refuses a message over 2000 characters | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-19 | AI conversation history is read from the database, not from the browser | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-20 | prompt injection in a task title is framed as data in the system instruction | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| HARD-21 | the Gemini upstream error does not leak details to the browser | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |

## RL

| ID | Test | Status | Note |
|---|---|---|---|
| RL-01 | a limiter allows up to its maximum then blocks | PASS |  |
| RL-02 | limits are per key (one user does not block another) | PASS |  |
| RL-03 | the window resets after it expires | PASS |  |

## SEC

| ID | Test | Status | Note |
|---|---|---|---|
| SEC-A-DB-01 | company signup creates exactly one workspace with the creator as owner | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-02 | company signup seeds the required job titles including CEO and Employee | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-03 | employee signup with a valid code joins that company as employee | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-04 | employee signup with an unknown code creates no account | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-05 | employee signup with a revoked code fails | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-06 | employee signup with an expired code fails | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-07 | employee signup fails once a code reaches its usage limit | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-08 | the one-time onboarding code can be read exactly once | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-09 | anonymous visitors cannot call get_onboarding_code | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-10 | check_invite_code is callable by anonymous visitors and reports validity only | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-11 | check_invite_code rejects a random code for anonymous visitors | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-12 | invite code matching ignores case and whitespace (variant 1) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-13 | invite code matching ignores case and whitespace (variant 2) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-14 | invite code matching ignores case and whitespace (variant 3) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-15 | generated invite codes follow the E2M-XXXX-XXXX-XXXX format (sampled 25 times) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-16 | the raw invitation code is never stored; only a SHA-256 hash and a 4-character hint | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-17 | rotating the code revokes the previous code immediately | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-18 | an employee cannot rotate the company invitation code | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-19 | a company name shorter than two characters is rejected at signup | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-20 | an account can belong to only one company (second membership is rejected) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-21 | a user cannot change their own profile id or email | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-A-DB-22 | a user can update their own display name | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-01 | an employee cannot read another company's workspace row | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-02 | an owner cannot read another company's tasks | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-03 | an employee cannot read another company's team directory | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-04 | an owner cannot read a profile belonging to another company | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-05 | an owner cannot read another company's invitation codes | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-06 | an owner cannot read another company's audit log | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-07 | an owner cannot create a task in another company | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-08 | a task cannot be assigned to a user from another company | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-09 | a conversation cannot include a user from another company | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-10 | a message cannot be inserted into a conversation from another workspace | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-11 | a task cannot be moved to another workspace by updating its workspace_id | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-12 | a task cannot be reassigned to another creator by updating created_by | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-13 | a suspended member loses access to company data immediately | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-14 | a suspended member cannot send messages | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-15 | notifications belong to their recipient only | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-16 | a user cannot mark another user's notification as read | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-17 | an employee cannot read another employee's assignments without a task permission | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-18 | a department from another company cannot be used on a task | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-19 | anonymous visitors see zero tasks (fail closed: permission denied or zero rows) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-B-DB-20 | anonymous visitors see zero profiles and zero workspaces | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-01 | the company creator holds the owner role | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-02 | an employee cannot create a task | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-03 | an employee cannot assign a task to colleagues even with task creation | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-04 | an employee cannot promote themselves by updating their membership row | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-05 | an employee cannot change their own job title by direct update | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-06 | an employee cannot change any role through set_member_role | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-07 | a delegated manager cannot promote anyone | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-08 | the owner can promote an employee to delegated manager | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-09 | a manager with no explicit grants cannot create tasks | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-10 | a manager with a task-creation grant can create tasks | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-11 | a manager cannot grant permissions without permission-management rights | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-12 | a delegated grant manager cannot delegate beyond their own level | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-13 | nobody can grant permissions to the owner | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-14 | a user cannot grant permissions to themselves | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-15 | a job title named CEO grants no database permission | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-16 | changing job titles requires team-management edit rights | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-17 | deleting a job title in use clears it from members instead of failing | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-18 | an owner's job title can be changed only by the owner | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-19 | the owner cannot be suspended by anyone | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-20 | ownership can only be transferred by the current owner, and it moves the role | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-21 | an unknown permission key is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-22 | an unknown permission level is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-23 | explicit grants cannot be written directly, only through grant_permission | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-24 | setting a grant to none overrides the role default | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-25 | demoting a manager to employee removes their explicit grants | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-26 | an employee cannot read other members' explicit grants | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-27 | a department-scoped grant allows task management only inside that department | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-28 | a department leader can approve submitted work in their department | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-29 | a regular employee cannot read the team directory | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-30 | a manager with team-management view sees the directory with email addresses | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-C-DB-31 | the colleague list used by employees never includes emails or security roles | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-01 | one task with two assignees creates two independent assignment rows | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-02 | a task cannot be assigned to a user from another workspace | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-03 | a task cannot be assigned to an arbitrary UUID that is not a member | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-04 | duplicate assignees are de-duplicated | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-05 | an employee cannot start another employee's assignment | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-06 | starting work moves the assignment to in progress and records the start time | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-07 | approving before submission is an invalid transition | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-08 | progress is accepted only while in progress | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-09 | progress must be a whole number between 0 and 99 while in progress | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-10 | blocking requires a reason and unblocking returns the work to in progress | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-11 | submitting sets progress to 100 and moves the task to review | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-12 | an assignee cannot approve their own submission | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-13 | an employee without approval rights cannot approve another employee's work | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-14 | requesting changes requires written feedback | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-15 | changes requested can be restarted and resubmitted | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-16 | approve then complete drives the task to completed | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-17 | under the all-assignees rule, one completed assignee does not complete the task | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-18 | under the any-assignee rule, one completed assignee completes the task | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-19 | per-assignee progress is independent for each assignee | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-20 | the task-level status cannot be written directly | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-21 | reassignment requires a reason and records a handoff | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-22 | an employee cannot reassign a task | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-23 | assignments cannot be inserted directly, bypassing the workflow | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-24 | activity history is recorded with the real actor and cannot be forged directly | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-25 | comments are attributed to their author and cannot be spoofed | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-26 | a comment cannot be added to a task the author cannot see | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-27 | a due date before the start date is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-28 | impossible calendar date 2026-02-31 is rejected by the database | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-28 | impossible calendar date 2026-13-01 is rejected by the database | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-28 | impossible calendar date 2026-00-10 is rejected by the database | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-28 | impossible calendar date 2026-04-31 is rejected by the database | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-29 | an unknown priority is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-30 | a title longer than 160 characters is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-31 | an employee cannot delete a task they do not manage | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-32 | evidence cannot be attached by someone who is not an assignee or manager | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-33 | a file evidence row must reference a storage path | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-34 | a dependency cannot link tasks from different workspaces | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-35 | a manager with task-management view sees every task; an employee sees only their own | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-01 | a direct conversation is created once and reused | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-02 | a direct conversation with more than one other person is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-03 | a group conversation can be created by an employee (baseline messaging) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-04 | a non-member cannot read a conversation or its messages | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-05 | a sender cannot be spoofed when inserting a message | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-06 | a message cannot be sent into a conversation the sender is not part of | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-07 | a removed member immediately loses access to the conversation history | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-08 | a manager cannot read a private conversation between two employees | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-09 | read receipts and unread counts update when a conversation is marked read | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-10 | a read receipt cannot be recorded for a message the user cannot see | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-11 | a message longer than 2000 characters is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-12 | message notifications go to the other members and never to the sender | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-13 | a group title is trimmed to 80 characters | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-14 | a group cannot contain members from another company | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-F-DB-15 | message bodies are stored verbatim as text, never interpreted as SQL | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-01 | notifications are visible only to their recipient | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-02 | a recipient can mark their own notification as read | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-03 | the audit log is visible to the owner | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-04 | the audit log is hidden from employees | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-05 | audit log rows cannot be updated, even by the owner | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-06 | audit log rows cannot be deleted | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-07 | granting a permission writes an audit event attributed to the granter | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-08 | a role change writes an audit event with before and after values | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-09 | invitation rotation is audited without storing the raw code | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-10 | saved dashboards are owned by one user and hidden from everyone else | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-11 | an employee without analytics rights cannot save a dashboard layout | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-12 | legal acceptances are recorded for and visible to the user only | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-13 | account deletion requests are private to their owner | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-14 | AI conversations and messages are private to their user | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-15 | every SECURITY DEFINER function pins a safe search_path | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-16 | every tenant table has row level security enabled | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-17 | legacy MVP tables are archived, not dropped, and unreachable to clients | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-18 | the MVP global profile policy (USING true) no longer exists | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-19 | a user cannot read another user's profile unless they are a team viewer in the same company | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-J-DB-20 | SQL injection in a task title is stored as plain text and the table survives | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-36 | a dependency loop (A needs B, B needs A) is rejected | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-37 | a task cannot depend on itself | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-38 | starting a task is refused while a task it depends on is not completed | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-D-DB-39 | once the upstream task is completed, the downstream task can start | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-T-DB-01 | an employee cannot create a task template | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-T-DB-02 | the owner can create a template that all company members can read | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-T-DB-03 | templates from one company are invisible to another company | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| SEC-T-DB-04 | an employee cannot delete a template | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |

## STO

| ID | Test | Status | Note |
|---|---|---|---|
| STO-01 | avatar buckets are private with a 2 MB limit and image MIME allow-list only | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-02 | evidence bucket allows PDF and images but never executables or HTML | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-03 | direct authenticated avatar object insertion is denied (server-mediated upload only) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-04 | a user cannot write an avatar into another user's folder | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-05 | a colleague can read a teammate's avatar; an outsider cannot | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-06 | a non-assignee cannot attach evidence to a task | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-07 | direct assignee evidence object insertion is denied; trusted server mediation is required | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-08 | a workspace owner can read trusted evidence while an outsider cannot | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-09 | a malformed folder name never causes an error in the policy (fails closed) | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |
| STO-10 | direct conversation-file object insertion is denied even for a conversation member | BLOCKED | BLOCKED: TEST_DATABASE_URL not set |

## CSV

| ID | Test | Status | Note |
|---|---|---|---|
| CSV-A-01 | formula prefix "=1+1" is neutralised | PASS |  |
| CSV-A-02 | formula prefix "+SUM(A1)" is neutralised | PASS |  |
| CSV-A-03 | formula prefix "-2+3" is neutralised | PASS |  |
| CSV-A-04 | formula prefix "@cmd" is neutralised | PASS |  |
| CSV-A-05 | formula prefix "\|calc" is neutralised | PASS |  |
| CSV-A-06 | formula prefix "%cmd" is neutralised | PASS |  |
| CSV-B-01 | formula after whitespace or control prefix is neutralised | PASS |  |
| CSV-B-02 | formula after whitespace or control prefix is neutralised | PASS |  |
| CSV-B-03 | formula after whitespace or control prefix is neutralised | PASS |  |
| CSV-B-04 | formula after whitespace or control prefix is neutralised | PASS |  |
| CSV-B-05 | formula after whitespace or control prefix is neutralised | PASS |  |
| CSV-B-06 | formula after whitespace or control prefix is neutralised | PASS |  |
| CSV-B-07 | formula after whitespace or control prefix is neutralised | PASS |  |
| CSV-C-01 | ordinary value "plain text" is not altered beyond CSV quoting | PASS |  |
| CSV-C-02 | ordinary value "Quarterly report" is not altered beyond CSV quoting | PASS |  |
| CSV-C-03 | ordinary value "123" is not altered beyond CSV quoting | PASS |  |
| CSV-C-04 | ordinary value "hello=world" is not altered beyond CSV quoting | PASS |  |
| CSV-C-05 | ordinary value "a,b" is not altered beyond CSV quoting | PASS |  |
| CSV-C-06 | ordinary value "say \\"hi\\"" is not altered beyond CSV quoting | PASS |  |
| CSV-C-07 | ordinary value "line1\\nline2" is not altered beyond CSV quoting | PASS |  |
| CSV-C-08 | commas, quotes and newlines are quoted and quotes doubled | PASS |  |
| CSV-C-09 | CSV output starts with a UTF-8 BOM so spreadsheets read Arabic correctly | PASS |  |
| CSV-C-10 | null and undefined become empty cells | PASS |  |

## DATE

| ID | Test | Status | Note |
|---|---|---|---|
| DATE-01 | real calendar date 2026-02-28 is accepted | PASS |  |
| DATE-01 | real calendar date 2024-02-29 is accepted | PASS |  |
| DATE-01 | real calendar date 2026-12-31 is accepted | PASS |  |
| DATE-01 | real calendar date 2026-01-01 is accepted | PASS |  |
| DATE-02 | impossible or malformed date 2026-02-31 is rejected | PASS |  |
| DATE-02 | impossible or malformed date 2023-02-29 is rejected | PASS |  |
| DATE-02 | impossible or malformed date 2026-13-01 is rejected | PASS |  |
| DATE-02 | impossible or malformed date 2026-00-10 is rejected | PASS |  |
| DATE-02 | impossible or malformed date 2026-04-31 is rejected | PASS |  |
| DATE-02 | impossible or malformed date 2026-1-1 is rejected | PASS |  |
| DATE-02 | impossible or malformed date 31/12/2026 is rejected | PASS |  |
| DATE-02 | impossible or malformed date tomorrow is rejected | PASS |  |
| DATE-02 | impossible or malformed date 2026-02-30 is rejected | PASS |  |

## EMAIL

| ID | Test | Status | Note |
|---|---|---|---|
| EMAIL-01 | accepts a@b.co | PASS |  |
| EMAIL-01 | accepts first.last@company.example | PASS |  |
| EMAIL-02 | rejects "a@" | PASS |  |
| EMAIL-02 | rejects "@b.co" | PASS |  |
| EMAIL-02 | rejects "a b@c.co" | PASS |  |
| EMAIL-02 | rejects "x\\"@y.co" | PASS |  |
| EMAIL-02 | rejects "x'@y.co" | PASS |  |
| EMAIL-02 | rejects "a@b" | PASS |  |

## UUID

| ID | Test | Status | Note |
|---|---|---|---|
| UUID-01 | accepts a v4 UUID and rejects SQL-looking ids | PASS |  |

## TEXT

| ID | Test | Status | Note |
|---|---|---|---|
| TEXT-01 | text() trims and enforces the limit | PASS |  |

## AVATAR

| ID | Test | Status | Note |
|---|---|---|---|
| AVATAR-01 | a real PNG is accepted | PASS |  |
| AVATAR-02 | a text file renamed to .png is rejected by its bytes | PASS |  |
| AVATAR-03 | an SVG (script-capable) is rejected by MIME allow-list | PASS |  |
| AVATAR-04 | an oversized photo is rejected | PASS |  |
| AVATAR-05 | a missing photo is rejected | PASS |  |
| AVATAR-06 | non-canonical base64 photo input is rejected | PASS |  |

## EVIDENCE

| ID | Test | Status | Note |
|---|---|---|---|
| EVIDENCE-01 | a real PDF signature is accepted | PASS |  |
| EVIDENCE-02 | image MIME with mismatched bytes is rejected | PASS |  |
| EVIDENCE-03 | non-canonical base64 evidence is rejected | PASS |  |
