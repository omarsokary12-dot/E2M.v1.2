/* One-time first-run preferences for accounts created before or outside the guided signup flow. */
(function () {
  'use strict';
  const E2M = window.E2M;
  const F = E2M.forms;

  document.addEventListener('DOMContentLoaded', async function () {
    const form = document.getElementById('welcome-form');
    if (!form) return;
    const alertEl = document.getElementById('welcome-alert');
    const title = document.getElementById('welcome-title');
    const subtitle = document.getElementById('welcome-subtitle');
    const count = document.getElementById('welcome-step-count');
    const next = document.getElementById('welcome-next');
    const back = document.getElementById('welcome-back');
    const submit = document.getElementById('welcome-submit');
    let me;
    let step = 1;
    let advanceTimer = null;

    function finishTarget(user) {
      return user && user.membership ? F.nextTarget('/dashboard.html') : E2M.pageUrl('/onboarding.html');
    }

    try {
      me = await E2M.auth.requireSession();
      if (me.profile && me.profile.onboarding_completed_at) {
        window.location.replace(finishTarget(me));
        return;
      }
      const existingPersona = me.profile && me.profile.onboarding_persona;
      const defaultPersona = existingPersona || (me.membership && me.membership.role === 'owner' ? 'founder_owner'
        : me.membership && me.membership.role === 'manager' ? 'manager'
          : me.membership ? 'employee' : null);
      if (defaultPersona) {
        const radio = form.querySelector('input[name="persona"][value="' + defaultPersona + '"]');
        if (radio) radio.checked = true;
      }
      if (me.profile && me.profile.onboarding_use_case) {
        const radio = form.querySelector('input[name="useCase"][value="' + me.profile.onboarding_use_case + '"]');
        if (radio) radio.checked = true;
      }
      if (me.profile && Array.isArray(me.profile.onboarding_interests)) {
        form.querySelectorAll('input[name="interests"]').forEach(function (input) {
          input.checked = me.profile.onboarding_interests.includes(input.value);
        });
      }
      if (me.profile && me.profile.onboarding_team_size) form.teamSize.value = me.profile.onboarding_team_size;
      if (me.profile && me.profile.onboarding_referral_source) form.referralSource.value = me.profile.onboarding_referral_source;
      F.showState(document, 'form');
    } catch (err) {
      F.showState(document, 'error');
      return;
    }

    const copy = {
      1: ['Which option best describes you?', 'Tell us a little about your role.'],
      2: ['What will you mainly use E2M for?', 'Choose the work you want to organize with E2M.'],
      3: ['What would you like to focus on?', 'Pick up to four areas that matter most to you.'],
      4: ['How big is your team?', 'This helps us make your first steps more relevant.'],
      5: ['Where did you hear about E2M?', 'One last question, then you are ready to go.'],
    };

    function animateStepContent(panel) {
      if (!panel) return;
      panel.classList.remove('is-step-entering');
      void panel.offsetWidth;
      panel.classList.add('is-step-entering');
      panel.addEventListener('animationend', function () { panel.classList.remove('is-step-entering'); }, { once: true });
      [title, subtitle, count].forEach(function (element) {
        if (!element) return;
        element.classList.remove('is-copy-entering');
        void element.offsetWidth;
        element.classList.add('is-copy-entering');
        element.addEventListener('animationend', function () { element.classList.remove('is-copy-entering'); }, { once: true });
      });
    }

    function setStep(value) {
      if (advanceTimer) { window.clearTimeout(advanceTimer); advanceTimer = null; }
      step = value;
      let activePanel = null;
      form.querySelectorAll('[data-welcome-step]').forEach(function (panel) {
        const active = Number(panel.getAttribute('data-welcome-step')) === value;
        panel.hidden = !active;
        panel.inert = !active;
        panel.setAttribute('aria-hidden', active ? 'false' : 'true');
        if (active) activePanel = panel;
      });
      document.querySelectorAll('[data-welcome-progress]').forEach(function (item) {
        const n = Number(item.getAttribute('data-welcome-progress'));
        item.classList.toggle('is-active', n === value);
        item.classList.toggle('is-complete', n < value);
      });
      title.textContent = copy[value][0];
      subtitle.textContent = copy[value][1];
      count.textContent = 'STEP ' + value + ' OF 5';
      back.hidden = value === 1;
      next.hidden = value === 5;
      submit.hidden = value !== 5;
      animateStepContent(activePanel);
      const focusTarget = form.querySelector('[data-welcome-step="' + value + '"] input:not([type=radio]):not([type=checkbox]), [data-welcome-step="' + value + '"] select');
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    }

    function queueAutoAdvance(expectedStep) {
      if (advanceTimer) window.clearTimeout(advanceTimer);
      advanceTimer = window.setTimeout(function () {
        advanceTimer = null;
        if (step === expectedStep && validate(expectedStep)) {
          E2M.ui.setAlert(alertEl, '', 'error');
          setStep(Math.min(5, expectedStep + 1));
        }
      }, 320);
    }

    function validate(value) {
      if (value === 1 && !form.querySelector('input[name="persona"]:checked')) {
        E2M.ui.setAlert(alertEl, 'Choose the option that best describes you.', 'error');
        return false;
      }
      if (value === 2 && !form.querySelector('input[name="useCase"]:checked')) {
        E2M.ui.setAlert(alertEl, 'Choose how you plan to use E2M.', 'error');
        return false;
      }
      if (value === 3) {
        const selected = form.querySelectorAll('input[name="interests"]:checked');
        if (selected.length < 1 || selected.length > 4) {
          document.getElementById('welcome-interest-error').textContent = 'Choose at least one and no more than four interests.';
          return false;
        }
        document.getElementById('welcome-interest-error').textContent = '';
      }
      if (value === 4) {
        const valid = Boolean(form.teamSize.value);
        E2M.ui.setFieldError(form.teamSize, valid ? '' : 'Choose your team size.');
        if (!valid) E2M.ui.setAlert(alertEl, 'Choose your team size to continue.', 'error');
        return valid;
      }
      if (value === 5) {
        const valid = Boolean(form.referralSource.value);
        E2M.ui.setFieldError(form.referralSource, valid ? '' : 'Choose how you heard about E2M.');
        if (!valid) E2M.ui.setAlert(alertEl, 'Choose where you heard about E2M.', 'error');
        return valid;
      }
      return true;
    }

    function answers() {
      return {
        persona: (form.querySelector('input[name="persona"]:checked') || {}).value,
        useCase: (form.querySelector('input[name="useCase"]:checked') || {}).value,
        interests: Array.from(form.querySelectorAll('input[name="interests"]:checked')).map(function (input) { return input.value; }),
        teamSize: form.teamSize.value,
        referralSource: form.referralSource.value,
      };
    }

    form.querySelectorAll('input[name="persona"]').forEach(function (input) {
      input.addEventListener('change', function () { queueAutoAdvance(1); });
    });
    form.querySelectorAll('input[name="useCase"]').forEach(function (input) {
      input.addEventListener('change', function () { queueAutoAdvance(2); });
    });
    form.teamSize.addEventListener('change', function () { queueAutoAdvance(4); });

    form.querySelectorAll('input[name="interests"]').forEach(function (input) {
      input.addEventListener('change', function () {
        const selected = form.querySelectorAll('input[name="interests"]:checked');
        if (selected.length > 4) {
          input.checked = false;
          document.getElementById('welcome-interest-error').textContent = 'You can choose up to four interests.';
        } else document.getElementById('welcome-interest-error').textContent = '';
      });
    });

    form.referralSource.addEventListener('change', function () { /* Keep the final choice visible before saving. */ });

    next.addEventListener('click', function () {
      if (advanceTimer) { window.clearTimeout(advanceTimer); advanceTimer = null; }
      E2M.ui.setAlert(alertEl, '', 'error');
      if (validate(step)) setStep(Math.min(5, step + 1));
    });
    back.addEventListener('click', function () {
      E2M.ui.setAlert(alertEl, '', 'error');
      setStep(Math.max(1, step - 1));
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      E2M.ui.setAlert(alertEl, '', 'error');
      if (step !== 5 || !validate(5)) return;
      F.busy(submit, true);
      try {
        await E2M.api.patch('/me/onboarding', answers());
        E2M.auth.loadMe(true).catch(function () {});
        window.location.replace(finishTarget(me));
      } catch (err) {
        E2M.ui.setAlert(alertEl, F.friendlyError(err, 'We could not save these answers. Please try again.'), 'error');
        F.busy(submit, false);
      }
    });

    setStep(1);
  });
})();
