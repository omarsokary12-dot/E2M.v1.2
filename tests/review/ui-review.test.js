'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('UI-01 login and signup expose real labelled forms and validation feedback', () => {
  const login = read('public/login.html');
  const signup = read('public/signup.html');
  assert.match(login, /id="login-form"/);
  assert.match(login, /id="login-alert"[^>]*role="alert"/);
  assert.match(login, /autocomplete="current-password"/);
  assert.match(signup, /id="signup-form"/);
  assert.match(signup, /id="photo"[^>]*type="file"/);
  assert.match(signup, /id="signup-alert"[^>]*role="alert"/);
});

test('UI-02 auth forms use the compact responsive premium layout and readable dark fields', () => {
  const css = read('public/styles/premium.css');
  assert.match(css, /auth-card:has\(#login-form\)\s*\{\s*width:min\(100%,470px\)/);
  assert.match(css, /auth-card:has\(#signup-form\)\s*\{\s*width:min\(100%,680px\)/);
  assert.match(css, /\[data-theme="dark"\] \.auth-card input/);
  assert.match(css, /@media \(max-width:560px\)/);
});

test('UI-03 Analytics charts animate on entry and replay their value-rise motion on selection', () => {
  const page = read('public/js/page-analytics.js');
  assert.match(page, /duration: 950/);
  assert.match(page, /chart\.reset\(\);\s*chart\.update\(\);/);
  assert.match(page, /id="replay-charts"/);
  assert.match(page, /onHover/);
});

test('UI-04 authenticated pages mount an accessible E2M assistant widget', () => {
  const widget = read('public/shared/assistant-widget.js');
  const shell = read('public/shared/app-shell.js');
  assert.match(shell, /E2M\.mountAssistantWidget\(root\)/);
  assert.match(widget, /aria-controls', 'e2m-assistant-panel/);
  assert.match(widget, /role', 'dialog/);
  assert.match(widget, /role', 'log/);
  assert.match(widget, /textContent/);
  for (const page of ['dashboard','tasks','team','messages','reports','analytics','organization','notifications','settings','profile','task','review']) {
    assert.match(read(`public/${page}.html`), /shared\/assistant-widget\.js/);
  }
});

test('UI-05 assistant provides task-scoped quick prompts and handles narrow screens', () => {
  const widget = read('public/shared/assistant-widget.js');
  const css = read('public/styles/assistant.css');
  assert.match(widget, /Which tasks need attention today\?/);
  assert.match(widget, /Summarise my tasks/);
  assert.match(css, /@media \(max-width:600px\)/);
  assert.match(css, /\[data-theme="dark"\] \.e2m-assistant__panel/);
});

test('UI-06 login uses the white liquid-glass executive layout and keeps the brand at the top left', () => {
  const login = read('public/login.html');
  const css = read('public/styles/premium.css');
  assert.match(login, /class="auth-login-brandbar"/);
  assert.match(login, /class="auth-card auth-login-card[ "]/);
  assert.match(login, /id="login-form"/);
  assert.match(css, /body:has\(\.auth-page\)[\s\S]*?background: #edf2fb/);
  assert.match(css, /backdrop-filter: blur\(38px\) saturate\(190%\)/);
  assert.match(css, /auth-login-card/);
});

test('UI-07 task detail provides secure checklists and time tracking controls', () => {
  const page = read('public/js/page-task.js');
  const css = read('public/styles/premium.css');
  assert.match(page, /Checklist/);
  assert.match(page, /time-start/);
  assert.match(page, /time-stop/);
  assert.match(page, /task-time-log/);
  assert.match(css, /task-checklist__item/);
  assert.match(css, /task-time-actions/);
});

test('UI-08 assistant uses the S4 name and allows a longer Gemini response window', () => {
  const widget = read('public/shared/assistant-widget.js');
  assert.match(widget, /S4/);
  assert.doesNotMatch(widget, /E2M Work Assistant/);
  assert.match(widget, /timeout: 35000/);
});
