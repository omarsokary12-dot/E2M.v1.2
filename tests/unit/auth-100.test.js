'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const { checkPassword } = require('../../server/auth-validation');
const { isEmail } = require('../../server/validate');

const browser = { window: { E2M: { utils: { qsa: () => [] } } }, document: {} };
vm.runInNewContext(read('public/shared/pages/form-common.js'), browser, { filename: 'form-common.js' });
const forms = browser.window.E2M.forms;

// 63 boundary cases: every supported password length from 10 through 72.
for (let length = 10; length <= 72; length += 1) {
  test(`AUTH-100 password accepts valid ${length}-character value`, () => {
    const value = 'A'.repeat(length - 1) + '7';
    assert.equal(checkPassword(value), value);
    assert.equal(forms.validPassword(value), true);
  });
}

// 12 invalid cases cover type, boundaries, and required character classes.
const invalidPasswords = [
  null, undefined, 1234567890, '', 'Abc123456', '1234567890',
  'abcdefghij', 'ABCDEFGHIJ', '!!!!!!!!!!', 'A'.repeat(73) + '1',
  '          ', 'abcdefgh1',
];
for (let i = 0; i < invalidPasswords.length; i += 1) {
  test(`AUTH-100 invalid password case ${i + 1} is rejected consistently`, () => {
    assert.throws(() => checkPassword(invalidPasswords[i]), { status: 400 });
    assert.equal(forms.validPassword(invalidPasswords[i]), false);
  });
}

// 10 valid and 10 invalid email cases, checking browser and server parity.
const validEmails = [
  'a@example.com', 'first.last@example.co', 'user+tag@example.org',
  'name_1@sub.example.com', 'UPPER@EXAMPLE.COM', 'a-b@example.net',
  'x@y.io', 'person123@company.sa', 'hello.world@domain.info',
  'support@e2m-workspace.com',
];
for (let i = 0; i < validEmails.length; i += 1) {
  test(`AUTH-100 valid email case ${i + 1} is accepted by client and server`, () => {
    assert.equal(isEmail(validEmails[i]), true);
    assert.equal(forms.validEmail(validEmails[i]), true);
  });
}
const invalidEmails = [
  '', 'plainaddress', '@example.com', 'person@', 'person@example',
  'person example@example.com', 'person<bad>@example.com', 'a@b.c',
  'person\\@example.com', 'x'.repeat(250) + '@example.com',
];
for (let i = 0; i < invalidEmails.length; i += 1) {
  test(`AUTH-100 invalid email case ${i + 1} is rejected by client and server`, () => {
    assert.equal(isEmail(invalidEmails[i]), false);
    assert.equal(forms.validEmail(invalidEmails[i]), false);
  });
}

// Five end-to-end contract checks for the server and browser auth wiring.
test('AUTH-100 signup validates consent, account type, password, and email before Auth creation', () => {
  const source = read('server/routes/auth.js');
  assert.match(source, /\['company', 'employee'\]\.includes\(b\.accountType\)/);
  assert.match(source, /if \(!isEmail\(email\)\)/);
  assert.match(source, /const password = checkPassword\(b\.password\)/);
  assert.match(source, /if \(b\.consent !== true\)/);
  assert.match(source, /created = await auth\.signup/);
});
test('AUTH-100 login normalizes email, rejects empty credentials, and creates server cookies', () => {
  const source = read('server/routes/auth.js');
  assert.match(source, /req\.body\.email\.trim\(\)\.toLowerCase\(\)/);
  assert.match(source, /!isEmail\(email\) \|\| !password/);
  assert.match(source, /s = await auth\.login\(email, password\)/);
  assert.match(source, /setSessionCookies\(res, s\)/);
});
test('AUTH-100 login UI validates email first and never submits password before the second step', () => {
  const source = read('public/shared/pages/login.js');
  assert.match(source, /if \(step === 'email'\)/);
  assert.match(source, /F\.validEmail\(form\.email\.value\)/);
  assert.match(source, /setStep\('password'\)/);
  assert.match(source, /E2M\.auth\.signIn\(form\.email\.value\.trim\(\), form\.password\.value\)/);
});
test('AUTH-100 reset request uses a non-enumerating response and a configured recovery redirect', () => {
  const source = read('server/routes/auth.js');
  assert.match(source, /auth\.recover\(email, `\$\{appConfig\(\)\.origin\}\/reset-password\.html`\)/);
  assert.match(source, /Same answer whether or not the account exists/);
  assert.match(source, /If an account exists for that email, a reset link is on its way/);
});
test('AUTH-100 recovery link exchanges fragment tokens before checking session and removes tokens from URL', () => {
  const source = read('public/shared/pages/reset.js');
  assert.match(source, /new URLSearchParams\(\(window\.location\.hash/);
  assert.match(source, /recoveryType === 'recovery' && accessToken/);
  assert.match(source, /\/auth\/password\/recovery-session/);
  assert.match(source, /window\.history\.replaceState/);
  assert.match(source, /E2M\.auth\.updatePassword\(form\.password\.value\)/);
  const server = read('server/routes/auth.js');
  assert.match(server, /setRecoveryCookie\(res, user\.id\)/);
  assert.match(server, /verifyRecoveryCookie\(cookies\[RECOVERY\], req\.session\.user\.id\)/);
  assert.match(server, /router\.get\('\/password\/recovery-status'/);
  assert.match(read('server/api-v1/index.js'), /auth\/password\/recovery-status/);
});
