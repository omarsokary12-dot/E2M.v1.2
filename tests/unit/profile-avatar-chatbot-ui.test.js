'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('profile page previews the selected image and refreshes the saved avatar after upload', () => {
  const profile = read('public/js/page-profile.js');
  assert.match(profile, /data-avatar-self="true"/);
  assert.match(profile, /profile-file-picker/);
  assert.match(profile, /previewUrl/);
  assert.match(profile, /E2M\.post\('\/profile\/avatar'/);
  assert.match(profile, /profile:avatar-updated/);
  assert.match(profile, /E2M\.invalidateAvatar\(p\.id\)/);
});

test('own avatar signed URL is read from the current user profile using their session token', () => {
  const route = read('server/routes/profile.js');
  assert.match(route, /router\.get\('\/avatar\/me'/);
  assert.match(route, /req\.session\.user\.id/);
  assert.match(route, /rest\.get\(req\.session\.token/);
  assert.match(route, /storage\.signedUrl\(req\.session\.token, 'avatars'/);
});

test('topbar avatar updates after profile photo upload', () => {
  const shell = read('public/shared/app-shell.js');
  assert.match(shell, /profile:avatar-updated/);
  assert.match(shell, /profileTrigger\.replaceChildren\(avatarNode/);
  assert.match(shell, /E2M\.hydrateAvatars\(profileTrigger\)/);
});

test('Arabic profile file control stays inside the form and has a visible custom label', () => {
  const profile = read('public/js/page-profile.js');
  const css = read('public/styles/components.css');
  assert.match(profile, /class="profile-file-button" for="afile"/);
  assert.match(css, /\.profile-file-button/);
  assert.match(css, /border-radius:999px/);
});

test('dashboard hides internal RLS and permission implementation details from the user', () => {
  const dashboard = read('public/js/features/dashboard/dashboard.js');
  assert.doesNotMatch(dashboard, /Dashboard layouts need analytics access on this server/);
  assert.match(dashboard, /Your default dashboard is ready/);
});

test('S4 has a circular launcher and no legacy assistant branding', () => {
  const widget = read('public/shared/assistant-widget.js');
  const css = read('public/styles/assistant.css');
  assert.match(widget, /S4/);
  assert.match(widget, /makeFlowBlob/);
  assert.match(widget, /drawFlowBlob/);
  assert.doesNotMatch(widget, /E2M Work Assistant|E2M Assistant|A2M Assistant|My Chatbot/);
  assert.match(css, /inline-size:\s*68px/);
  assert.match(css, /border-radius:\s*50%/);
});

test('S4 provides Arabic strings, retryable history, and accessible popup controls', () => {
  const widget = read('public/shared/assistant-widget.js');
  assert.match(widget, /كيف أساعدك في شغلك/);
  assert.match(widget, /loadHistory\(true\)/);
  assert.match(widget, /aria-expanded/);
  assert.match(widget, /role', 'dialog'/);
});

test('task editor keeps essential fields visible and optional fields collapsed', () => {
  const tasks = read('public/js/features/tasks/tasks.js');
  assert.match(tasks, /feat-form--simple/);
  assert.match(tasks, /Task title/);
  assert.match(tasks, /<details class="feat-advanced-fields">/);
  assert.match(tasks, /data-assignee-search/);
  assert.match(tasks, /data-select-all-assignees/);
});
