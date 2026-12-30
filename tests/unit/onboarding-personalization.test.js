'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const { validateOnboardingPreferences, toProfileColumns } = require('../../server/onboarding-preferences');

const valid = {
  persona: 'manager',
  useCase: 'company',
  interests: ['task_tracking', 'daily_updates'],
  teamSize: '11_50',
  referralSource: 'colleague',
};

test('onboarding preference validator accepts the supported E2M persona and use-case answers', () => {
  assert.deepEqual(validateOnboardingPreferences(valid), { industry: null, ...valid });
});

test('onboarding preference validator rejects unsupported persona and use-case values', () => {
  assert.throws(() => validateOnboardingPreferences({ ...valid, persona: 'superadmin' }), /valid role/i);
  assert.throws(() => validateOnboardingPreferences({ ...valid, useCase: 'unlisted' }), /valid use case/i);
});

test('onboarding preference validator rejects empty, unsupported and oversized interest selections', () => {
  assert.throws(() => validateOnboardingPreferences({ ...valid, interests: [] }), /one and four/i);
  assert.throws(() => validateOnboardingPreferences({ ...valid, interests: ['task_tracking', 'not_real'] }), /one and four/i);
  assert.throws(() => validateOnboardingPreferences({ ...valid, interests: ['task_tracking', 'daily_updates', 'reports', 'permissions', 'deadlines'] }), /one and four/i);
});

test('onboarding preference validator deduplicates repeated interests', () => {
  const result = validateOnboardingPreferences({ ...valid, interests: ['reports', 'reports', 's4_assistant'] });
  assert.deepEqual(result.interests, ['reports', 's4_assistant']);
});

test('onboarding preference validator requires team size and referral source', () => {
  assert.throws(() => validateOnboardingPreferences({ ...valid, teamSize: '' }), /valid team size/i);
  assert.throws(() => validateOnboardingPreferences({ ...valid, referralSource: 'unknown' }), /valid referral source/i);
});

test('profile mapping stores only allowlisted onboarding fields and a completion timestamp', () => {
  const mapped = toProfileColumns(valid);
  assert.equal(mapped.onboarding_persona, 'manager');
  assert.equal(mapped.onboarding_use_case, 'company');
  assert.deepEqual(mapped.onboarding_interests, ['task_tracking', 'daily_updates']);
  assert.equal(mapped.onboarding_team_size, '11_50');
  assert.equal(mapped.onboarding_referral_source, 'colleague');
  assert.ok(Number.isFinite(Date.parse(mapped.onboarding_completed_at)));
  assert.equal(Object.hasOwn(mapped, 'security_role'), false);
  assert.equal(Object.hasOwn(mapped, 'permissions'), false);
});

test('signup has four steps and includes role, use case, interests, team-size and referral questions', () => {
  const html = read('public/signup.html');
  const js = read('public/shared/pages/signup.js');
  for (const n of [1, 2, 3, 4]) assert.match(html, new RegExp(`data-signup-step="${n}"`));
  for (const name of ['onboardingPersona', 'onboardingUseCase', 'onboardingInterests', 'onboardingTeamSize', 'onboardingReferralSource']) assert.match(html, new RegExp(`name="${name}"`));
  assert.match(js, /onboarding:\s*onboardingAnswers\(\)/);
  assert.match(js, /validatePreferencesStep\(\)/);
  assert.match(html, /Choose up to 4/);
  assert.doesNotMatch(html, /name="onboardingPersona" value="founder_owner" checked/);
  assert.doesNotMatch(html, /name="onboardingUseCase" value="company" checked/);
  assert.match(js, /Choose whether this account is for you or your company/);
});

test('existing users get one-time onboarding after successful sign-in, not on every visit', () => {
  const login = read('public/shared/pages/login.js');
  const signup = read('public/shared/pages/signup.js');
  const shell = read('public/shared/app-shell.js');
  assert.match(login, /onboarding_completed_at/);
  assert.match(login, /welcome\.html/);
  assert.match(signup, /onboarding_completed_at/);
  assert.match(shell, /onboarding_completed_at/);
  assert.match(shell, /welcome\.html/);
});

test('first-run page saves answers through the authenticated profile endpoint', () => {
  const html = read('public/welcome.html');
  const js = read('public/shared/pages/welcome.js');
  assert.match(html, /id="welcome-form"/);
  assert.match(html, /Where did you hear about E2M\?/);
  assert.match(js, /E2M\.api\.patch\('\/me\/onboarding'/);
  assert.match(js, /finishTarget\(me\)/);
});


test('signup personalization asks one question per screen with five independent substeps', () => {
  const html = read('public/signup.html');
  const js = read('public/shared/pages/signup.js');
  for (const n of [1, 2, 3, 4, 5]) assert.match(html, new RegExp(`data-signup-survey-step=\"${n}\"`));
  assert.match(js, /function setSurveyStep\(value\)/);
  assert.match(js, /surveyNext\.hidden = surveyStep === 6/);
  assert.match(js, /submit\.hidden = surveyStep !== 6/);
  assert.match(html, /id=\"signup-survey-next\"/);
  assert.match(html, /id=\"signup-survey-back\"/);
});

test('first-run personalization presents five separate questions and advances through all of them', () => {
  const html = read('public/welcome.html');
  const js = read('public/shared/pages/welcome.js');
  for (const n of [1, 2, 3, 4, 5]) assert.match(html, new RegExp(`data-welcome-step=\"${n}\"`));
  assert.match(js, /count\.textContent = 'STEP ' \+ value \+ ' OF 6'/);
  assert.match(js, /setStep\(Math\.min\(6, step \+ 1\)\)/);
  assert.match(js, /queueAutoAdvance\(1\)/);
  assert.match(js, /queueAutoAdvance\(2\)/);
  assert.match(js, /if \(step !== 6 \|\| !validate\(6\)\) return/);
  assert.match(js, /function animateStepContent\(panel\)/);
  assert.match(js, /panel\.inert = !active/);
  assert.match(html, /id="welcome-title" aria-live="polite"/);
});

test('existing-user prefill does not gate or duplicate the question change listeners', () => {
  const js = read('public/shared/pages/welcome.js');
  const prefillBlock = js.slice(js.indexOf('if (me.profile && Array.isArray(me.profile.onboarding_interests))'), js.indexOf("F.showState(document, 'form')"));
  assert.doesNotMatch(prefillBlock, /addEventListener\('change'/);
  assert.equal((js.match(/queueAutoAdvance\(1\)/g) || []).length, 1);
  assert.equal((js.match(/queueAutoAdvance\(2\)/g) || []).length, 1);
});

test('onboarding visual treatment uses dark glass, clear contrast, spacious options and reduced-motion support', () => {
  const css = read('public/styles/onboarding-dark-flow.css');
  assert.match(css, /linear-gradient\(135deg, #10172c/);
  assert.match(css, /backdrop-filter: blur\(34px\)/);
  assert.match(css, /color: #f7f8ff/);
  assert.match(css, /gap: 13px/);
  assert.match(css, /:has\(input:checked\)/);
  assert.match(css, /e2m-onboarding-choice-select/);
  assert.match(css, /e2m-onboarding-panel-enter/);
  assert.match(css, /overflow-x: clip/);
  assert.match(css, /auth-flow-actions:has\(\.auth-flow-back\[hidden\]\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  for (const page of ['public/signup.html', 'public/welcome.html']) {
    assert.match(read(page), /first-run-onboarding\.css\?v=/);
    assert.match(read(page), /onboarding-dark-flow\.css\?v=/);
  }
});

test('API enforces allowlisted onboarding values and returns onboarding status to the browser', () => {
  const adapters = read('server/api-v1/adapters.js');
  const routes = read('server/api-v1/index.js');
  assert.match(adapters, /validateOnboardingPreferences\(bodyOf\(req\)\)/);
  assert.match(adapters, /onboarding_completed_at/);
  assert.match(adapters, /onboarding_persona,onboarding_use_case,onboarding_interests/);
  assert.match(routes, /router\.patch\('\/me\/onboarding'/);
});

test('onboarding database migration keeps preferences informational and does not add grants', () => {
  const sql = read('supabase/migrations/010_onboarding_personalization.sql');
  assert.match(sql, /onboarding_persona/);
  assert.match(sql, /onboarding_interests/);
  assert.match(sql, /onboarding_completed_at/);
  assert.doesNotMatch(sql, /insert\s+into\s+public\.(role_permissions|member_permissions|workspace_module_grants)/i);
});
