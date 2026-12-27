const express = require('express');
const crypto = require('crypto');
const { auth, rest, storage, call, ApiError, DbError } = require('../supabase');
const { setSessionCookies, setRecoveryCookie, verifyRecoveryCookie, clearRecoveryCookie, clearSessionCookies, parseCookies, RECOVERY, requireSession } = require('../session');
const { supabaseConfig, appConfig } = require('../config');
const { loadContext } = require('../db');
const { wrap } = require('../utils/async');
const { isEmail, text, bad } = require('../validate');
const { limitMiddleware, LIMITS, ip } = require('../security/rate-limit');
const { parseAvatar, normalizeInvite, sha256Hex } = require('../avatar');
const { signupFailure } = require('../auth-errors');
const { validateOnboardingPreferences, toProfileColumns } = require('../onboarding-preferences');

const router = express.Router();

const { checkPassword } = require('../auth-validation');

// Create account -> store avatar -> link profile. Compensates (deletes the account) if a later step fails.
router.post('/signup', limitMiddleware(LIMITS.signup, ip), wrap(async (req, res) => {
  const b = req.body || {};
  if (!['company', 'employee'].includes(b.accountType)) throw bad('Choose Create a Company or Join a Company as an Employee.');
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (!isEmail(email)) throw bad('Enter a valid email address.');
  const password = checkPassword(b.password);
  const fullName = text(b.fullName, { min: 2, max: 120, field: 'Full name' });
  if (b.consent !== true) throw bad('Please accept the Terms of Service and Privacy Policy to continue.');
  // A profile image is optional: Storage outages must never prevent account creation.
  const avatar = b.avatarDataUrl ? parseAvatar(b.avatarDataUrl) : null;
  const onboarding = validateOnboardingPreferences(b.onboarding, { optional: true });

  const meta = { account_type: b.accountType, full_name: fullName };
  if (onboarding) meta.onboarding_preferences = onboarding;
  if (b.accountType === 'company') {
    meta.company_name = text(b.companyName, { min: 2, max: 120, field: 'Company name' });
  } else {
    const code = normalizeInvite(b.inviteCode);
    if (!/^E2M-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(code)) throw bad('Enter the company invitation code exactly as your manager sent it.');
    // Migration 012 restricts this RPC to service_role; the server checks it
    // so invite codes cannot be probed directly against the database API.
    const check = await rest.rpcService('check_invite_code', { p_code: code });
    if (!check.valid) throw bad('That invitation code is not valid, has expired, or has been revoked.');
    meta.invite_code_hash = sha256Hex(code);
  }
  let created;
  try {
    created = await auth.signup({ email, password, data: meta });
  } catch (err) {
    const failure = signupFailure(err);
    throw new ApiError(failure.status, failure.message);
  }
  const userId = created.user ? created.user.id : created.id;
  if (typeof userId !== 'string' || !userId) {
    throw new ApiError(502, 'The authentication service did not return a valid account. Please try again.');
  }

  // Photo and personalization are supplementary. They must not roll back a valid Auth account
  // merely because an optional Storage bucket, service key, or profile migration is unavailable.
  let avatarSaved = false;
  let preferencesSaved = !onboarding;
  const serviceKeyAvailable = Boolean(supabaseConfig().serviceKey);
  if (serviceKeyAvailable && avatar) {
    const avatarPath = `${userId}/avatar-${crypto.randomBytes(8).toString('hex')}.${avatar.ext}`;
    try {
      await storage.upload(null, 'avatars', avatarPath, avatar.bytes, avatar.mime, true);
      await call(`/rest/v1/profiles?id=eq.${userId}`, {
        method: 'PATCH', service: true, body: { avatar_path: avatarPath }, prefer: 'return=minimal',
      });
      avatarSaved = true;
    } catch {
      await storage.remove(null, 'avatars', [avatarPath], true).catch(() => {});
    }
  }
  if (serviceKeyAvailable && onboarding) {
    try {
      await call(`/rest/v1/profiles?id=eq.${userId}`, {
        method: 'PATCH', service: true, body: toProfileColumns(onboarding), prefer: 'return=minimal',
      });
      preferencesSaved = true;
    } catch {
      // Keep the account. Onboarding can be completed again after the database is repaired.
      preferencesSaved = false;
    }
  }

  const setup = { avatarSaved, preferencesSaved };
  if (created.access_token) {
    setSessionCookies(res, created);
    return res.status(201).json({ ok: true, signedIn: true, redirect: '/onboarding.html', setup });
  }
  res.status(201).json({ ok: true, signedIn: false, needsConfirmation: true, email, setup });
}));

// The limiter key must use the same normalization as the handler (trim +
// lowercase), otherwise whitespace variants of one email get fresh buckets.
router.post('/login', limitMiddleware(LIMITS.login, (req) => `${ip(req)}|${String(req.body && req.body.email || '').trim().toLowerCase()}`), wrap(async (req, res) => {
  const email = typeof (req.body || {}).email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof (req.body || {}).password === 'string' ? req.body.password : '';
  if (!isEmail(email) || !password || password.length > 200) throw bad('Enter your email and password.');
  let s;
  try {
    s = await auth.login(email, password);
  } catch (err) {
    if (err instanceof DbError && err.status === 400) {
      if (/confirm/i.test(err.dbMessage)) throw new ApiError(403, 'Please confirm your email address first. Check your inbox.');
      throw new ApiError(401, 'Email or password is incorrect.');
    }
    throw err;
  }
  setSessionCookies(res, s);
  res.json({ ok: true, user: { id: s.user.id, email: s.user.email } });
}));

router.post('/logout', wrap(async (req, res) => {
  const { parseCookies, AT } = require('../session');
  const token = parseCookies(req.get('cookie'))[AT];
  if (token) await auth.logout(token).catch(() => {});
  clearSessionCookies(res);
  res.json({ ok: true });
}));

router.get('/me', requireSession, wrap(async (req, res) => {
  const ctx = await loadContext(req);
  const profile = (await rest.get(req.session.token, `profiles?select=id,email,full_name,avatar_path,onboarding_completed_at&id=eq.${req.session.user.id}`))[0] || null;
  res.json({
    user: req.session.user,
    profile,
    workspace: ctx ? { id: ctx.workspaceId, name: ctx.me.name, role: ctx.me.role, status: ctx.me.status, jobTitle: ctx.me.job_title, department: ctx.me.department, isLeader: ctx.me.is_leader } : null,
    permissions: ctx ? ctx.perms : {},
    departmentPermissions: ctx ? ctx.deptPerms : {},
  });
}));

// One-time reveal of the company code right after creating a company.
router.get('/onboarding-code', requireSession, wrap(async (req, res) => {
  const code = await rest.rpc(req.session.token, 'get_onboarding_code', {});
  res.json({ code: code || null });
}));

router.post('/password/reset', limitMiddleware(LIMITS.reset, ip), wrap(async (req, res) => {
  const email = typeof (req.body || {}).email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (isEmail(email)) {
    await auth.recover(email, `${appConfig().origin}/reset-password.html`).catch(() => {});
  }
  // Same answer whether or not the account exists.
  res.json({ ok: true, message: 'If an account exists for that email, a reset link is on its way.' });
}));

// The reset link returns tokens in the URL fragment. The page sends them here once and they become an HttpOnly session.
router.post('/password/recovery-session', limitMiddleware(LIMITS.reset, ip), wrap(async (req, res) => {
  const accessToken = (req.body || {}).accessToken;
  const refreshToken = (req.body || {}).refreshToken;
  if (typeof accessToken !== 'string' || !accessToken || accessToken.length > 4000
      || typeof refreshToken !== 'string' || !refreshToken || refreshToken.length > 4000) {
    throw bad('This reset link is not valid. Request a new one.');
  }
  let user;
  try { user = await auth.user(accessToken); } catch { throw new ApiError(401, 'This reset link has expired. Request a new one.'); }
  setSessionCookies(res, { access_token: accessToken, refresh_token: refreshToken, expires_in: 900 });
  setRecoveryCookie(res, user.id);
  res.json({ ok: true, email: user.email });
}));

router.get('/password/recovery-status', wrap(async (req, res) => {
  const cookies = parseCookies(req.get('cookie') || '');
  if (!verifyRecoveryCookie(cookies[RECOVERY])) throw new ApiError(401, 'Open a valid password reset link to continue.');
  res.json({ ok: true });
}));

router.post('/password/update', requireSession, wrap(async (req, res) => {
  const cookies = parseCookies(req.get('cookie') || '');
  if (!verifyRecoveryCookie(cookies[RECOVERY], req.session.user.id)) throw new ApiError(403, 'Open a valid password reset link to change your password.');
  const password = checkPassword((req.body || {}).password);
  await auth.updatePassword(req.session.token, password);
  clearRecoveryCookie(res);
  res.json({ ok: true });
}));

module.exports = router;
