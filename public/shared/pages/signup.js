/* Email-first, four-step account creation with first-run personalization. The final request remains the existing secure signup API. */
(function () {
  'use strict';
  const E2M = window.E2M;
  const F = E2M.forms;
  document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('signup-form');
    if (!form) return;
    const alertEl = document.getElementById('signup-alert');
    const submit = document.getElementById('signup-submit');
    const progressWrap = document.getElementById('signup-progress');
    const progressBar = document.getElementById('signup-progress-bar');
    const progressLabel = document.getElementById('signup-progress-label');
    const photoError = document.getElementById('photo-error');
    const getPhoto = F.bindPhoto(form.photo, document.getElementById('photo-preview'), photoError);
    F.bindPasswordToggles(form);
    F.bindStrength(form.password, document.getElementById('pw-meter'), document.getElementById('pw-label'));
    F.bindRoleSwitch(form);

    const title = document.getElementById('signup-title');
    const subtitle = document.getElementById('signup-subtitle');
    const count = document.getElementById('signup-step-count');
    const emailSummary = document.getElementById('signup-email-summary');
    let currentStep = 1;
    let surveyStep = 1;
    const surveyNext = document.getElementById('signup-survey-next');
    const surveyBack = document.getElementById('signup-survey-back');
    let surveyAdvanceTimer = null;

    function setStep(step) {
      currentStep = step;
      form.querySelectorAll('[data-signup-step]').forEach(function (panel) {
        panel.hidden = Number(panel.getAttribute('data-signup-step')) !== step;
      });
      document.querySelectorAll('[data-signup-progress]').forEach(function (item) {
        const number = Number(item.getAttribute('data-signup-progress'));
        item.classList.toggle('is-active', number === step);
        item.classList.toggle('is-complete', number < step);
      });
      const copy = {
        1: ['Start with your work email', 'Create your E2M account in a few simple steps.'],
        2: ['Create your sign-in details', 'Add your name, a secure password and a profile photo.'],
        3: ['Set up your workspace', 'Tell E2M whether you are creating a company workspace or joining your team.'],
        4: ['Make E2M fit the way you work', 'A few quick choices help us tailor your getting-started experience.'],
      }[step];
      title.textContent = copy[0];
      subtitle.textContent = copy[1];
      count.textContent = 'STEP ' + step + ' OF 4';
      if (step > 1) emailSummary.textContent = form.email.value.trim();
      if (step === 4) {
        setSurveyStep(surveyStep);
        return;
      }
      const first = form.querySelector('[data-signup-step="' + step + '"] input:not([type=radio]):not([type=checkbox]):not([type=file]):not(:disabled)');
      if (first) first.focus({ preventScroll: true });
    }

    const surveyCopy = {
      1: ['What field do you work in?', 'First, tell us about your industry.'],
      2: ['Which option best describes you?', 'Now, your role in the team.'],
      3: ['Is this account for you or your company?', 'Choose who this workspace is for.'],
      4: ['What would you like to focus on?', 'Choose up to four areas that matter most to you.'],
      5: ['How big is your team?', 'This helps us tailor the workspace guidance.'],
      6: ['Where did you hear about E2M?', 'One last question, then your account is ready.'],
    };

    function animateSurveyContent(panel) {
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

    function setSurveyStep(value) {
      if (surveyAdvanceTimer) { window.clearTimeout(surveyAdvanceTimer); surveyAdvanceTimer = null; }
      surveyStep = Math.max(1, Math.min(6, value));
      let activePanel = null;
      form.querySelectorAll('[data-signup-survey-step]').forEach(function (panel) {
        const active = Number(panel.getAttribute('data-signup-survey-step')) === surveyStep;
        panel.hidden = !active;
        panel.inert = !active;
        panel.setAttribute('aria-hidden', active ? 'false' : 'true');
        if (active) activePanel = panel;
      });
      form.querySelectorAll('[data-signup-survey-progress]').forEach(function (item) {
        const n = Number(item.getAttribute('data-signup-survey-progress'));
        item.classList.toggle('is-active', n === surveyStep);
        item.classList.toggle('is-complete', n < surveyStep);
      });
      title.textContent = surveyCopy[surveyStep][0];
      subtitle.textContent = surveyCopy[surveyStep][1];
      count.textContent = 'PERSONALIZE · STEP ' + surveyStep + ' OF 6';
      surveyBack.textContent = surveyStep === 1 ? 'Back' : 'Previous';
      surveyNext.hidden = surveyStep === 6;
      submit.hidden = surveyStep !== 6;
      animateSurveyContent(activePanel);
    }

    E2M.auth.probe(true).then(function (me) {
      if (!me) return;
      const target = me.membership ? '/dashboard.html' : '/onboarding.html';
      if (!me.profile || !me.profile.onboarding_completed_at) {
        window.location.replace('/welcome.html?next=' + encodeURIComponent(target));
        return;
      }
      window.location.replace(target);
    }).catch(function () { /* Do not block registration on a transient session check. */ });

    const preset = new URLSearchParams(window.location.search).get('as');
    if (preset === 'employee') {
      const radio = form.querySelector('input[name="role"][value="employee"]');
      if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change')); }
    }

    function validateEmailStep() {
      E2M.ui.setFieldError(form.email, '');
      if (F.validEmail(form.email.value)) return true;
      E2M.ui.setFieldError(form.email, 'Enter a valid work email address.');
      form.email.focus();
      return false;
    }

    function validateAccountStep() {
      let ok = true;
      let first = null;
      function mark(input, message) {
        E2M.ui.setFieldError(input, message);
        if (message) { ok = false; if (!first) first = input; }
      }
      mark(form.fullName, form.fullName.value.trim().length < 2 ? 'Enter your full name.' : '');
      mark(form.password, F.validPassword(form.password.value) ? '' : F.PASSWORD_HINT);
      mark(form.confirmPassword, form.confirmPassword.value !== form.password.value ? 'The passwords do not match.' : '');
      // Profile photos are optional and must not block an otherwise valid account signup.
      if (!getPhoto()) photoError.textContent = '';
      if (first) first.focus();
      return ok;
    }

    function validateWorkspaceStep() {
      let ok = true;
      let first = null;
      const role = form.role.value;
      const field = role === 'owner' ? form.companyName : form.inviteCode;
      const message = role === 'owner'
        ? (form.companyName.value.trim().length < 2 ? 'Enter your company or workspace name.' : '')
        : (F.validInvite(form.inviteCode.value) ? '' : 'Enter the invitation code exactly as your owner sent it: E2M-XXXX-XXXX-XXXX.');
      E2M.ui.setFieldError(field, message);
      if (message) { ok = false; first = field; }
      if (!form.terms.checked) {
        E2M.ui.setAlert(alertEl, 'Accept the Terms and Privacy Policy to continue.', 'error');
        ok = false;
        if (!first) first = form.terms;
      }
      if (first) first.focus();
      return ok;
    }

    function validatePreferencesStep(value) {
      if (!value) {
        for (let n = 1; n <= 6; n += 1) {
          if (!validatePreferencesStep(n)) { setSurveyStep(n); return false; }
        }
        return true;
      }
      if (value === 1) {
        const valid = Boolean(form.querySelector('input[name="onboardingIndustry"]:checked'));
        if (!valid) E2M.ui.setAlert(alertEl, 'Choose the field you work in.', 'error');
        return valid;
      }
      if (value === 2) {
        const valid = Boolean(form.querySelector('input[name="onboardingPersona"]:checked'));
        if (!valid) E2M.ui.setAlert(alertEl, 'Choose the option that best describes you.', 'error');
        return valid;
      }
      if (value === 3) {
        const valid = Boolean(form.querySelector('input[name="onboardingUseCase"]:checked'));
        if (!valid) E2M.ui.setAlert(alertEl, 'Choose whether this account is for you or your company.', 'error');
        return valid;
      }
      if (value === 4) {
        const interests = form.querySelectorAll('input[name="onboardingInterests"]:checked');
        const interestError = document.getElementById('interest-error');
        const valid = interests.length >= 1 && interests.length <= 4;
        interestError.textContent = valid ? '' : 'Choose at least one and no more than four interests.';
        if (!valid) E2M.ui.setAlert(alertEl, 'Choose between one and four focus areas.', 'error');
        return valid;
      }
      if (value === 5) {
        const valid = Boolean(form.querySelector('input[name="onboardingTeamSize"]:checked'));
        if (!valid) E2M.ui.setAlert(alertEl, 'Choose your team size to continue.', 'error');
        return valid;
      }
      if (value === 6) {
        const valid = Boolean(form.querySelector('input[name="onboardingReferralSource"]:checked'));
        if (!valid) E2M.ui.setAlert(alertEl, 'Choose where you heard about E2M.', 'error');
        return valid;
      }
      return false;
    }

    function queueSurveyAdvance(expectedStep) {
      if (surveyAdvanceTimer) window.clearTimeout(surveyAdvanceTimer);
      surveyAdvanceTimer = window.setTimeout(function () {
        surveyAdvanceTimer = null;
        if (currentStep === 4 && surveyStep === expectedStep && validatePreferencesStep(expectedStep)) {
          E2M.ui.setAlert(alertEl, '', 'error');
          setSurveyStep(expectedStep + 1);
        }
      }, 320);
    }

    function onboardingAnswers() {
      return {
        industry: (form.querySelector('input[name="onboardingIndustry"]:checked') || {}).value,
        persona: (form.querySelector('input[name="onboardingPersona"]:checked') || {}).value,
        useCase: (form.querySelector('input[name="onboardingUseCase"]:checked') || {}).value,
        interests: Array.from(form.querySelectorAll('input[name="onboardingInterests"]:checked')).map(function (input) { return input.value; }),
        teamSize: (form.querySelector('input[name="onboardingTeamSize"]:checked') || {}).value,
        referralSource: (form.querySelector('input[name="onboardingReferralSource"]:checked') || {}).value,
      };
    }

    form.querySelectorAll('input[name="onboardingIndustry"]').forEach(function (input) {
      input.addEventListener('change', function () { queueSurveyAdvance(1); });
    });
    form.querySelectorAll('input[name="onboardingPersona"]').forEach(function (input) {
      input.addEventListener('change', function () { queueSurveyAdvance(2); });
    });
    form.querySelectorAll('input[name="onboardingUseCase"]').forEach(function (input) {
      input.addEventListener('change', function () { queueSurveyAdvance(3); });
    });
    form.querySelectorAll('input[name="onboardingTeamSize"]').forEach(function (input) {
      input.addEventListener('change', function () { queueSurveyAdvance(5); });
    });

    form.querySelectorAll('input[name="onboardingInterests"]').forEach(function (input) {
      input.addEventListener('change', function () {
        const checked = form.querySelectorAll('input[name="onboardingInterests"]:checked');
        if (checked.length > 4) { input.checked = false; document.getElementById('interest-error').textContent = 'You can choose up to four interests.'; }
        else document.getElementById('interest-error').textContent = '';
      });
    });

    form.querySelectorAll('[data-signup-next]').forEach(function (button) {
      button.addEventListener('click', function () {
        E2M.ui.setAlert(alertEl, '', 'error');
        const target = Number(button.getAttribute('data-signup-next')) + 1;
        const valid = currentStep === 1 ? validateEmailStep() : currentStep === 2 ? validateAccountStep() : validateWorkspaceStep();
        if (valid) setStep(target);
      });
    });
    form.querySelectorAll('[data-signup-back]').forEach(function (button) {
      button.addEventListener('click', function () { E2M.ui.setAlert(alertEl, '', 'error'); setStep(Number(button.getAttribute('data-signup-back'))); });
    });

    form.querySelectorAll('input[name="onboardingReferralSource"]').forEach(function (input) { input.addEventListener('change', function () { /* Final step stays visible for an explicit Create account action. */ }); });

    surveyNext.addEventListener('click', function () {
      if (surveyAdvanceTimer) { window.clearTimeout(surveyAdvanceTimer); surveyAdvanceTimer = null; }
      E2M.ui.setAlert(alertEl, '', 'error');
      if (validatePreferencesStep(surveyStep)) setSurveyStep(surveyStep + 1);
    });
    surveyBack.addEventListener('click', function () {
      E2M.ui.setAlert(alertEl, '', 'error');
      if (surveyStep > 1) setSurveyStep(surveyStep - 1);
      else setStep(3);
    });

    function setProgress(pct, label) {
      progressWrap.hidden = false;
      progressBar.classList.add('is-measured');
      progressBar.style.setProperty('--p', String(pct / 100));
      progressBar.setAttribute('aria-valuenow', String(Math.round(pct)));
      progressLabel.textContent = label;
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      E2M.ui.setAlert(alertEl, '', 'error');
      if (currentStep < 4) {
        const valid = currentStep === 1 ? validateEmailStep() : currentStep === 2 ? validateAccountStep() : validateWorkspaceStep();
        if (valid) setStep(currentStep + 1);
        return;
      }
      if (!validatePreferencesStep() || !validateWorkspaceStep()) return;
      if (!validateAccountStep() || !validateEmailStep()) return;

      const role = form.role.value;
      F.busy(submit, true);
      try {
        setProgress(5, 'Preparing your account');
        const selectedPhoto = getPhoto();
        const avatarDataUrl = selectedPhoto ? await F.readDataUrl(selectedPhoto) : null;
        const payload = {
          accountType: role === 'owner' ? 'company' : 'employee',
          email: form.email.value.trim(),
          password: form.password.value,
          fullName: form.fullName.value.trim(),
          consent: true,
          avatarDataUrl: avatarDataUrl,
          onboarding: onboardingAnswers(),
        };
        if (role === 'owner') payload.companyName = form.companyName.value.trim();
        else payload.inviteCode = form.inviteCode.value.trim().toUpperCase();

        setProgress(15, 'Creating your secure account');
        const result = await E2M.auth.signUp(payload, {
          onProgress: function (p) { setProgress(15 + p * 0.8, 'Uploading ' + p + '%'); },
        });
        if (result.signedIn) {
          setProgress(100, 'Done. Opening your workspace');
          window.location.replace(result.redirect || '/dashboard.html');
          return;
        }
        F.showState(document, 'confirm');
        document.getElementById('confirm-email').textContent = result.email || payload.email;
      } catch (err) {
        E2M.ui.setAlert(alertEl, F.friendlyError(err, 'We could not create your account. Try again.'), 'error');
        progressWrap.hidden = true;
        F.busy(submit, false);
      }
    });

    setStep(1);
  });
})();
