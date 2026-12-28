/* Progressive, email-first sign-in. The server still owns credential checks and session cookies. */
(function () {
  'use strict';
  const E2M = window.E2M;
  const F = E2M.forms;
  document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('login-form');
    if (!form) return;
    const alertEl = document.getElementById('login-alert');
    const submit = document.getElementById('login-submit');
    const submitLabel = document.querySelector('[data-login-submit-label]');
    const emailPanel = form.querySelector('[data-login-step="email"]');
    const passwordPanel = form.querySelector('[data-login-step="password"]');
    const emailSummary = document.getElementById('login-email-summary');
    const changeEmail = document.getElementById('login-change-email');
    const subtitle = document.getElementById('login-subtitle');
    let step = 'email';
    F.bindPasswordToggles(document);

    function destinationAfterAuth(me) {
      const target = me && me.membership ? F.nextTarget('/dashboard.html') : E2M.pageUrl('/onboarding.html');
      if (!me || !me.profile || !me.profile.onboarding_completed_at) {
        return E2M.pageUrl('/welcome.html') + '?next=' + encodeURIComponent(target);
      }
      return target;
    }

    function setStep(next) {
      step = next;
      emailPanel.hidden = next !== 'email';
      passwordPanel.hidden = next !== 'password';
      document.querySelectorAll('[data-login-progress]').forEach(function (item) {
        const current = item.getAttribute('data-login-progress') === next;
        item.classList.toggle('is-active', current);
        item.classList.toggle('is-complete', next === 'password' && item.getAttribute('data-login-progress') === 'email');
      });
      if (next === 'password') {
        emailSummary.textContent = form.email.value.trim();
        subtitle.textContent = 'Enter your password to securely open your workspace.';
        submitLabel.textContent = 'Sign in to E2M';
        form.password.focus();
      } else {
        subtitle.textContent = 'Enter your work email to continue to E2M.';
        submitLabel.textContent = 'Continue with email';
        form.email.focus();
      }
    }

    changeEmail.addEventListener('click', function () {
      E2M.ui.setAlert(alertEl, '', 'error');
      form.password.value = '';
      E2M.ui.setFieldError(form.password, '');
      setStep('email');
    });

    // Restore an existing server-managed session automatically. Tokens stay in HttpOnly cookies.
    // Demo mode has a synthetic session; never bounce away from sign-in there.
    if (!E2M.demoMode) E2M.auth.probe(true).then(function (me) {
      if (!me) return;
      window.location.replace(destinationAfterAuth(me));
    }).catch(function () { /* Keep sign-in available during transient outages. */ });

    const params = new URLSearchParams(window.location.search);
    if (params.get('expired') === '1') E2M.ui.setAlert(document.getElementById('login-info'), 'Your session ended. Sign in again to continue.', 'info');
    if (params.get('reset') === '1') E2M.ui.setAlert(document.getElementById('login-info'), 'Your password was updated. Sign in with your new password.', 'info');

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      E2M.ui.setAlert(alertEl, '', 'error');
      if (step === 'email') {
        E2M.ui.setFieldError(form.email, '');
        if (!F.validEmail(form.email.value)) {
          E2M.ui.setFieldError(form.email, 'Enter a valid work email address.');
          form.email.focus();
          return;
        }
        setStep('password');
        return;
      }

      E2M.ui.setFieldError(form.password, '');
      if (!form.password.value) {
        E2M.ui.setFieldError(form.password, 'Enter your password.');
        form.password.focus();
        return;
      }

      F.busy(submit, true);
      let credentialsAccepted = false;
      try {
        await E2M.auth.signIn(form.email.value.trim(), form.password.value);
        credentialsAccepted = true;
        const me = await E2M.auth.loadMe(true);
        if (!me || !me.user) throw new Error('account_context_unavailable');
        window.location.replace(destinationAfterAuth(me));
      } catch (err) {
        const message = credentialsAccepted
          ? 'Your email and password were accepted, but E2M could not load your workspace. Check that the Supabase migrations are applied, then refresh this page.'
          : F.friendlyError(err, 'We could not sign you in. Try again.');
        E2M.ui.setAlert(alertEl, message, 'error');
        F.busy(submit, false);
        form.password.value = '';
        form.password.focus();
      }
    });
  });
})();
