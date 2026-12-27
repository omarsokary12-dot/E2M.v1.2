'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

test('login starts with email and keeps password step hidden', () => {
  const html = read('public/login.html');
  assert.match(html, /data-login-step="email"/);
  assert.match(html, /data-login-step="password" hidden/);
  assert.match(html, /Continue with email/);
  assert.match(html, /login-change-email/);
});

test('login flow validates email before revealing password and never bypasses server auth', () => {
  const js = read('public/shared/pages/login.js');
  assert.match(js, /F\.validEmail\(form\.email\.value\)/);
  assert.match(js, /setStep\('password'\)/);
  assert.match(js, /E2M\.auth\.signIn\(form\.email\.value\.trim\(\), form\.password\.value\)/);
  assert.match(js, /E2M\.auth\.loadMe\(true\)/);
});

test('signup is a four-step email-first flow with progress and back navigation', () => {
  const html = read('public/signup.html');
  const js = read('public/shared/pages/signup.js');
  for (const n of [1, 2, 3, 4]) assert.match(html, new RegExp(`data-signup-step="${n}"`));
  assert.match(html, /data-signup-next="1"/);
  assert.match(html, /data-signup-next="2"/);
  assert.match(html, /data-signup-back="1"/);
  assert.match(html, /data-signup-back="2"/);
  assert.match(html, /data-signup-next="3"/);
  assert.match(html, /id="signup-survey-back"/);
  assert.match(html, /id="signup-survey-next"/);
  assert.match(html, /data-signup-survey-step="5"/);
  assert.match(js, /setSurveyStep\(surveyStep \+ 1\)/);
  assert.match(js, /validatePreferencesStep\(surveyStep\)/);
});

test('signup preserves owner workspace creation and employee invitation validation', () => {
  const js = read('public/shared/pages/signup.js');
  assert.match(js, /accountType: role === 'owner' \? 'company' : 'employee'/);
  assert.match(js, /payload\.companyName = form\.companyName\.value\.trim\(\)/);
  assert.match(js, /payload\.inviteCode = form\.inviteCode\.value\.trim\(\)\.toUpperCase\(\)/);
  assert.match(js, /F\.validInvite\(form\.inviteCode\.value\)/);
  assert.match(js, /F\.validPassword\(form\.password\.value\)/);
});

test('signup still requires terms, a validated profile photo, and uses the existing API', () => {
  const js = read('public/shared/pages/signup.js');
  const html = read('public/signup.html');
  assert.match(js, /if \(!form\.terms\.checked\)/);
  assert.match(js, /if \(!getPhoto\(\)\)/);
  assert.match(js, /E2M\.auth\.signUp\(payload/);
  assert.match(html, /id="terms" name="terms" type="checkbox"[^>]*required/);
  assert.match(html, /accept="image\/jpeg,image\/png,image\/webp"/);
});

test('auth flow uses E2M branded clear-glass styling and reduced-motion support', () => {
  const css = read('public/styles/auth-clickup-flow.css');
  assert.match(css, /backdrop-filter:\s*blur\(34px\)/);
  assert.match(css, /rgba\(255,255,255/);
  assert.match(css, /@media \(max-width: 560px\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /#2b2d5d/);
});

test('login and signup load the new flow stylesheet and all local auth scripts exist', () => {
  for (const page of ['public/login.html', 'public/signup.html']) {
    const html = read(page);
    assert.match(html, /\/styles\/auth-clickup-flow\.css\?v=/);
    for (const match of html.matchAll(/(?:src|href)="(\/(?:shared|styles)\/[^"?#]+)/g)) {
      assert.ok(exists('public' + match[1]), `Missing local auth asset ${match[1]} referenced by ${page}`);
    }
  }
});

test('signup no longer presents unpersisted optional company metadata fields', () => {
  const html = read('public/signup.html');
  assert.doesNotMatch(html, /id="website"|id="industry"|id="companySize"/);
  assert.match(html, /Company or workspace name/);
});
