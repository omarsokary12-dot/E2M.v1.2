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
const { signupFailure } = require('../../server/auth-errors');
const { normalizeInvite } = require('../../server/avatar');
const { parseCookies } = require('../../server/session');
const { validateOnboardingPreferences } = require('../../server/onboarding-preferences');

const browser = { window: { E2M: { utils: { qsa: () => [] } } }, document: {} };
vm.runInNewContext(read('public/shared/pages/form-common.js'), browser, { filename: 'form-common.js' });
const forms = browser.window.E2M.forms;

// 01–63: every valid password length accepted by both browser and server.
for (let length = 10; length <= 72; length += 1) {
  test(`AUTH-150-${String(length - 9).padStart(3, '0')} accepts a valid ${length}-character password`, () => {
    const value = 'A'.repeat(length - 1) + '7';
    assert.equal(checkPassword(value), value);
    assert.equal(forms.validPassword(value), true);
  });
}

// 64–80: invalid password types, boundaries, and missing character classes.
const invalidPasswords = [
  null, undefined, 1234567890, '', 'Abc123456', '1234567890', 'abcdefghij',
  'ABCDEFGHIJ', '!!!!!!!!!!', 'A'.repeat(73) + '1', '          ', 'abcdefgh1',
  'ABCDEFGHIJK', '123456789012', 'short7', 'A'.repeat(72), '7'.repeat(73),
];
for (let i = 0; i < invalidPasswords.length; i += 1) {
  test(`AUTH-150-${String(64 + i).padStart(3, '0')} rejects invalid password variant ${i + 1}`, () => {
    assert.throws(() => checkPassword(invalidPasswords[i]), { status: 400 });
    assert.equal(forms.validPassword(invalidPasswords[i]), false);
  });
}

// 81–90: accepted work-email formats, with client/server parity.
const validEmails = [
  'a@example.com', 'first.last@example.co', 'user+tag@example.org',
  'name_1@sub.example.com', 'UPPER@EXAMPLE.COM', 'a-b@example.net',
  'x@y.io', 'person123@company.sa', 'hello.world@domain.info',
  'support@e2m-workspace.com',
];
for (let i = 0; i < validEmails.length; i += 1) {
  test(`AUTH-150-${String(81 + i).padStart(3, '0')} accepts valid email ${i + 1}`, () => {
    assert.equal(isEmail(validEmails[i]), true);
    assert.equal(forms.validEmail(validEmails[i]), true);
  });
}

// 91–100: malformed and unsafe email strings must be rejected on both sides.
const invalidEmails = [
  '', 'plainaddress', '@example.com', 'person@', 'person@example',
  'person example@example.com', 'person<bad>@example.com', 'a@b.c',
  'person\\@example.com', 'x'.repeat(250) + '@example.com',
];
for (let i = 0; i < invalidEmails.length; i += 1) {
  test(`AUTH-150-${String(91 + i).padStart(3, '0')} rejects invalid email ${i + 1}`, () => {
    assert.equal(isEmail(invalidEmails[i]), false);
    assert.equal(forms.validEmail(invalidEmails[i]), false);
  });
}

// 101–110: invitation code case/whitespace normalization must match the client format.
const validInvites = [
  'E2M-ABCD-2345-EFGH', 'E2M-JKLM-6789-NPQR', 'e2m-abcd-2345-efgh',
  ' E2M-ABCD-2345-EFGH ', 'E2M-2222-3333-4444', 'E2M-AAAA-BBBB-CCCC',
  'e2m-jklm-6789-npqr', 'E2M-9876-ZYXW-5432', 'E2M-BCDF-HJKL-MNPQ',
  'E2M-2345-6789-ABCD',
];
for (let i = 0; i < validInvites.length; i += 1) {
  test(`AUTH-150-${String(101 + i).padStart(3, '0')} accepts invitation format ${i + 1}`, () => {
    const normalized = normalizeInvite(validInvites[i]);
    assert.equal(forms.validInvite(validInvites[i]), true);
    assert.match(normalized, /^E2M-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });
}

// 111–120: invalid invite prefixes, separators, ambiguous letters and lengths.
const invalidInvites = [
  '', 'E2M-ABCI-2345-EFGH', 'E2M-ABCO-2345-EFGH', 'E2M-ABC-2345-EFGH',
  'E2M-ABCD-2345-EFG', 'E2M-ABCD2345EFGH', 'BAD-ABCD-2345-EFGH',
  'E2M-ABCD-2345-EFGH-9999', 'E2M-ABCD-1234-EFGH', 'E2M-ABCD-2345-!FGH',
];
for (let i = 0; i < invalidInvites.length; i += 1) {
  test(`AUTH-150-${String(111 + i).padStart(3, '0')} rejects invalid invitation ${i + 1}`, () => {
    assert.equal(forms.validInvite(invalidInvites[i]), false);
    assert.doesNotMatch(normalizeInvite(invalidInvites[i]), /^E2M-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });
}

// 121–130: stable, safe signup error translation for expected Supabase failures.
const signupErrors = [
  [{ dbCode: 'USER_ALREADY_EXISTS', status: 422 }, 409],
  [{ dbMessage: 'User already registered', status: 422 }, 409],
  [{ message: 'Email already exists', status: 400 }, 409],
  [{ dbCode: '23505', status: 409 }, 409],
  [{ status: 429, message: 'Too many requests' }, 429],
  [{ dbCode: 'RATE_LIMITED', status: 400 }, 429],
  [{ dbMessage: 'Password is too weak', status: 422 }, 400],
  [{ message: 'Password should be at least 10 characters', status: 422 }, 400],
  [{ status: 500, message: 'upstream details must not leak' }, 502],
  [{ status: 400, message: 'unknown auth provider response' }, 502],
];
for (let i = 0; i < signupErrors.length; i += 1) {
  test(`AUTH-150-${String(121 + i).padStart(3, '0')} maps signup failure safely (${i + 1})`, () => {
    const result = signupFailure(signupErrors[i][0]);
    assert.equal(result.status, signupErrors[i][1]);
    assert.equal(typeof result.message, 'string');
    assert.ok(result.message.length > 8);
    assert.doesNotMatch(result.message, /upstream details must not leak/i);
  });
}

// 131–137: session-cookie parser keeps accepted sessions strict and rejects ambiguous cookies.
const cookieCases = [
  ['e2m_at=access; e2m_rt=refresh', 'access', 'refresh'],
  ['e2m_at=token%2Fwith%2Fslashes', 'token/with/slashes', undefined],
  ['theme=dark; e2m_at=abc; language=ar', 'abc', undefined],
  ['', undefined, undefined],
  ['e2m_rt=refresh-only', undefined, 'refresh-only'],
  ['e2m_at=one; e2m_rt=two; e2m_recovery=1', 'one', 'two'],
  ['other=value; e2m_at=abc%2B123', 'abc+123', undefined],
];
for (let i = 0; i < cookieCases.length; i += 1) {
  test(`AUTH-150-${String(131 + i).padStart(3, '0')} parses valid cookie arrangement ${i + 1}`, () => {
    const parsed = parseCookies(cookieCases[i][0]);
    assert.equal(parsed.e2m_at, cookieCases[i][1]);
    assert.equal(parsed.e2m_rt, cookieCases[i][2]);
  });
}

test('AUTH-150-138 rejects duplicate authentication cookies', () => {
  assert.throws(() => parseCookies('e2m_at=one; e2m_at=two'), { status: 400 });
});
test('AUTH-150-139 rejects invalid percent encoding in auth cookies', () => {
  assert.throws(() => parseCookies('e2m_at=%ZZ'), { status: 400 });
});
test('AUTH-150-140 rejects oversized cookie headers', () => {
  assert.throws(() => parseCookies('e2m_at=' + 'x'.repeat(9000)), { status: 400 });
});

// 141–145: onboarding answers are constrained but remain separate from authorization.
const validOnboarding = {
  persona: 'founder_owner', useCase: 'company', interests: ['task_tracking', 'reports', 'task_tracking'],
  teamSize: '2_10', referralSource: 'search',
};
test('AUTH-150-141 accepts the valid onboarding payload and deduplicates interests', () => {
  const result = validateOnboardingPreferences(validOnboarding);
  assert.deepEqual(result.interests, ['task_tracking', 'reports']);
});
test('AUTH-150-142 accepts omitted optional onboarding data', () => {
  assert.equal(validateOnboardingPreferences(null, { optional: true }), null);
});
test('AUTH-150-143 rejects unsupported onboarding persona', () => {
  assert.throws(() => validateOnboardingPreferences({ ...validOnboarding, persona: 'super_admin' }), { status: 400 });
});
test('AUTH-150-144 rejects more than four onboarding interests', () => {
  assert.throws(() => validateOnboardingPreferences({ ...validOnboarding, interests: ['task_tracking', 'daily_updates', 'reports', 'permissions', 'deadlines'] }), { status: 400 });
});
test('AUTH-150-145 rejects unsupported team-size values', () => {
  assert.throws(() => validateOnboardingPreferences({ ...validOnboarding, teamSize: 'unlimited' }), { status: 400 });
});

// 146–150: regression checks for the actual browser route, optional media, and theme contrast.
const authRoute = read('server/routes/auth.js');
const v1Routes = read('server/api-v1/index.js');
const currentUser = read('server/api-v1/adapters.js');
const signupUi = read('public/shared/pages/signup.js');
const signupHtml = read('public/signup.html');
const loginUi = read('public/shared/pages/login.js');
const theme = read('public/styles/lumina-theme.css');
function luminance(hex) {
  const values = hex.replace('#', '').match(/.{2}/g).map((v) => parseInt(v, 16) / 255);
  const linear = values.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('AUTH-150-146 signup can create Auth users without a service key or avatar bucket', () => {
  assert.match(authRoute, /const avatar = b\.avatarDataUrl \? parseAvatar\(b\.avatarDataUrl\) : null/);
  assert.match(authRoute, /rest\.rpcService\('check_invite_code'/); // v1.2: migration 012 restricts invite checks to service_role
  assert.doesNotMatch(authRoute, /if \(!supabaseConfig\(\)\.serviceKey\)/);
  assert.match(authRoute, /if \(serviceKeyAvailable && avatar\)/);
});
test('AUTH-150-147 optional avatar/profile persistence never deletes the newly created Auth account', () => {
  assert.match(authRoute, /Photo and personalization are supplementary/);
  assert.doesNotMatch(authRoute, /auth\/v1\/admin\/users\/\$\{userId\}.*DELETE/);
  assert.match(authRoute, /preferencesSaved = false/);
});
test('AUTH-150-148 v1 routes forward signup and login to the shared server auth handlers', () => {
  assert.match(v1Routes, /router\.post\('\/auth\/signup', forward\(auth, \{ method: 'POST', to: '\/signup' \}\)\)/);
  assert.match(v1Routes, /router\.post\('\/auth\/login', forward\(auth, \{ method: 'POST', to: '\/login' \}\)\)/);
  assert.match(v1Routes, /router\.get\('\/auth\/me', requireSession, wrap\(A\.currentUser\)\)/);
});
test('AUTH-150-149 /auth/me returns membership and onboarding completion data needed after login', () => {
  assert.match(currentUser, /membership: ctx \?/);
  assert.match(currentUser, /onboarding_completed_at/);
  assert.match(loginUi, /E2M\.auth\.loadMe\(true\)/);
  assert.match(loginUi, /credentialsAccepted/);
});
test('AUTH-150-150 signup controls stay optional and selected-card copy has readable cream-surface contrast', () => {
  assert.match(signupHtml, /Profile photo <span class="optional">optional<\/span>/);
  assert.doesNotMatch(signupHtml, /id="photo"[^>]*required/);
  assert.match(signupUi, /selectedPhoto \? await F\.readDataUrl\(selectedPhoto\) : null/);
  assert.match(theme, /\.auth-survey-choice strong\s*\{\s*color: #17243A !important/s);
  assert.match(theme, /select option\s*\{[\s\S]{0,100}color: #17243A !important/);
  assert.ok(contrast('#17243A', '#F6F1E8') >= 7, 'dark choice title must exceed WCAG AA contrast');
  assert.ok(contrast('#596575', '#F6F1E8') >= 4.5, 'choice description must exceed WCAG AA contrast');
});
