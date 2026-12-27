/* S4 work assistant UI. Plain DOM construction; model text is always rendered with textContent. */
(function () {
  'use strict';
  const E2M = window.E2M;
  if (!E2M) return;

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function mount(root) {
    if (!root || root.querySelector('.e2m-assistant')) return;
    if (!E2M.api || !E2M.api.get || !E2M.api.post) return;

    if (!document.getElementById('e2m-assistant-styles')) {
      const link = document.createElement('link');
      link.id = 'e2m-assistant-styles';
      link.rel = 'stylesheet';
      link.href = '/styles/assistant.css';
      document.head.appendChild(link);
    }

    const config = E2M.config && E2M.config.values || {};
    const enabled = config.aiEnabled === true;
    const wrap = node('div', 'e2m-assistant');
    const launcher = node('button', 'e2m-assistant__launcher');
    launcher.type = 'button';
    launcher.setAttribute('aria-label', 'Open S4');
    launcher.setAttribute('title', 'S4');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-controls', 'e2m-assistant-panel');
    const launcherIcon = document.createElement('e2m-icon');
    launcherIcon.setAttribute('name', 'message-circle');
    launcherIcon.setAttribute('aria-hidden', 'true');
    launcher.appendChild(launcherIcon);

    const panel = node('section', 'e2m-assistant__panel');
    panel.id = 'e2m-assistant-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-label', 'S4');

    const header = node('header', 'e2m-assistant__header');
    const identity = node('div', 'e2m-assistant__identity');
    const mark = node('span', 'e2m-assistant__mark', '✦');
    const titles = node('div', 'e2m-assistant__titles');
    const title = node('strong', '', 'S4');
    const subtitle = node('span', '', 'Your E2M work companion');
    titles.append(title, subtitle);
    identity.append(mark, titles);
    const tools = node('div', 'e2m-assistant__tools');
    const clearButton = node('button', 'e2m-assistant__tool', 'Clear');
    clearButton.type = 'button'; clearButton.setAttribute('aria-label', 'Clear chat history');
    const closeButton = node('button', 'e2m-assistant__tool e2m-assistant__close', '×');
    closeButton.type = 'button'; closeButton.setAttribute('aria-label', 'Close chatbot');
    tools.append(clearButton, closeButton);
    header.append(identity, tools);

    const scope = node('div', 'e2m-assistant__scope');
    scope.append(node('span', 'e2m-assistant__scope-dot'), node('span', '', 'Work-only · Uses information your role can access'));
    const messages = node('div', 'e2m-assistant__messages');
    messages.setAttribute('role', 'log'); messages.setAttribute('aria-live', 'polite'); messages.setAttribute('aria-relevant', 'additions text');
    const welcome = node('div', 'e2m-assistant__welcome');
    const welcomeTitle = node('strong', '', 'How can I help with your work?');
    const welcomeText = node('p', '', 'Ask about your tasks, deadlines, priorities, progress or blockers.');
    const quick = node('div', 'e2m-assistant__quick');
    welcome.append(welcomeTitle, welcomeText, quick);
    messages.appendChild(welcome);

    const form = node('form', 'e2m-assistant__composer');
    const input = node('textarea', 'e2m-assistant__input');
    input.name = 'message'; input.rows = 1; input.maxLength = 2000;
    input.placeholder = 'Ask about your tasks or assignments…';
    input.setAttribute('aria-label', 'Ask S4 about your E2M work');
    input.setAttribute('enterkeyhint', 'send');
    const sendButton = node('button', 'e2m-assistant__send', 'Send');
    sendButton.type = 'submit'; sendButton.disabled = true;
    form.append(input, sendButton);
    const foot = node('p', 'e2m-assistant__foot', 'AI can make mistakes. Verify important decisions in E2M.');
    panel.append(header, scope, messages, form, foot);
    wrap.append(panel, launcher);
    root.appendChild(wrap);

    let conversationId = null;
    let loaded = false;
    let loadingHistory = null;
    let sending = false;
    let retryButton = null;

    const isArabic = () => document.documentElement.lang === 'ar';
    const copy = () => isArabic() ? {
      open: 'فتح S4', close: 'إغلاق المحادثة', clear: 'مسح', clearHistory: 'مسح سجل المحادثة',
      subtitle: 'مساعدك داخل E2M', scope: 'للعمل فقط · يستخدم المعلومات المسموح بها لدورك',
      welcome: 'كيف أساعدك في شغلك؟', hint: 'اسأل عن مهامك أو مواعيد التسليم أو الأولويات أو التقدم أو العوائق.',
      prompts: ['ما المهام التي تحتاج اهتمامًا اليوم؟', 'لخص مهامي المفتوحة', 'ما المهام المتأخرة؟'],
      placeholder: 'اسأل عن مهامك أو تكليفاتك…', send: 'إرسال', thinking: 'بفكر…',
      notConfigured: 'المساعد غير مفعّل حاليًا. يحتاج مسؤول النظام إلى إعداد Gemini على السيرفر.',
      historyError: 'تعذر تحميل سجل المحادثة.', retry: 'إعادة المحاولة',
      review: 'براجع بيانات العمل المسموح لك بها…', fallback: 'لم أتمكن من إنشاء إجابة. جرّب مرة أخرى.',
      clearError: 'تعذر مسح سجل المحادثة.', you: 'أنت', assistant: 'S4', foot: 'قد يخطئ الذكاء الاصطناعي. راجع القرارات المهمة داخل E2M.'
    } : {
      open: 'Open S4', close: 'Close chatbot', clear: 'Clear', clearHistory: 'Clear chat history',
      subtitle: 'Your E2M work companion', scope: 'Work-only · Uses information your role can access',
      welcome: 'How can I help with your work?', hint: 'Ask about your tasks, deadlines, priorities, progress or blockers.',
      prompts: ['Which tasks need attention today?', 'Summarise my tasks', 'Which tasks are overdue?'],
      placeholder: 'Ask about your tasks or assignments…', send: 'Send', thinking: 'Thinking…',
      notConfigured: 'The chatbot is not enabled yet. An administrator needs to configure Gemini on the server.',
      historyError: 'Chat history could not be loaded.', retry: 'Try again',
      review: 'Checking the work information you are allowed to see…', fallback: 'I could not create an answer. Please try again.',
      clearError: 'Chat history could not be cleared.', you: 'You', assistant: 'S4', foot: 'AI can make mistakes. Verify important decisions in E2M.'
    };

    function renderLanguage() {
      const t = copy();
      launcher.setAttribute('aria-label', t.open);
      launcher.title = 'S4';
      panel.setAttribute('aria-label', 'S4');
      clearButton.textContent = t.clear;
      clearButton.setAttribute('aria-label', t.clearHistory);
      closeButton.setAttribute('aria-label', t.close);
      subtitle.textContent = t.subtitle;
      scope.lastChild.textContent = t.scope;
      welcomeTitle.textContent = t.welcome;
      welcomeText.textContent = t.hint;
      input.placeholder = t.placeholder;
      input.setAttribute('aria-label', t.placeholder);
      sendButton.textContent = sending ? t.thinking : t.send;
      foot.textContent = t.foot;
      quick.replaceChildren();
      t.prompts.forEach((prompt) => {
        const chip = node('button', 'e2m-assistant__chip', prompt);
        chip.type = 'button'; chip.addEventListener('click', () => send(prompt));
        quick.appendChild(chip);
      });
    }

    function scrollMessages() { messages.scrollTop = messages.scrollHeight; }
    function appendMessage(role, content) {
      welcome.hidden = true;
      const t = copy();
      const row = node('article', 'e2m-assistant__message e2m-assistant__message--' + (role === 'assistant' ? 'assistant' : 'user'));
      row.append(node('span', 'e2m-assistant__role', role === 'assistant' ? t.assistant : t.you));
      row.appendChild(node('p', 'e2m-assistant__text', String(content || '').slice(0, 4000)));
      messages.appendChild(row);
      scrollMessages();
      return row;
    }
    function setSending(value) {
      sending = value;
      input.disabled = value || !enabled;
      sendButton.disabled = value || !enabled || !input.value.trim();
      sendButton.textContent = value ? copy().thinking : copy().send;
      form.setAttribute('aria-busy', value ? 'true' : 'false');
    }
    function showHistoryError(message) {
      welcome.querySelectorAll('.e2m-assistant__notice,.e2m-assistant__retry').forEach((el) => el.remove());
      welcome.hidden = false;
      welcome.appendChild(node('p', 'e2m-assistant__notice', message || copy().historyError));
      retryButton = node('button', 'e2m-assistant__retry', copy().retry);
      retryButton.type = 'button';
      retryButton.addEventListener('click', async () => {
        retryButton.disabled = true;
        retryButton.textContent = copy().thinking;
        await loadHistory(true);
      });
      welcome.appendChild(retryButton);
    }
    async function loadHistory(force) {
      if (loaded && !force) return;
      if (loadingHistory) return loadingHistory;
      if (!enabled) {
        welcome.replaceChildren(node('strong', '', isArabic() ? 'المساعد غير مفعّل' : 'Chatbot is not enabled'), node('p', '', copy().notConfigured));
        quick.hidden = true;
        loaded = true;
        setSending(false);
        return;
      }
      loadingHistory = (async () => {
        try {
          const result = await E2M.api.get('/ai/history');
          const data = result && result.data || {};
          conversationId = data.conversationId || null;
          const history = Array.isArray(data.messages) ? data.messages : [];
          welcome.querySelectorAll('.e2m-assistant__notice,.e2m-assistant__retry').forEach((el) => el.remove());
          if (history.length) {
            messages.querySelectorAll('.e2m-assistant__message').forEach((el) => el.remove());
            welcome.hidden = true;
            history.forEach((item) => appendMessage(item.role, item.content));
          } else {
            welcome.hidden = false;
          }
          loaded = true;
        } catch (err) {
          loaded = false;
          showHistoryError(err && err.message || copy().historyError);
        } finally {
          loadingHistory = null;
        }
      })();
      return loadingHistory;
    }
    async function send(value) {
      const text = String(value || '').trim();
      if (!text || sending || !enabled) return;
      input.value = '';
      sendButton.disabled = true;
      appendMessage('user', text);
      const t = copy();
      const pending = node('article', 'e2m-assistant__message e2m-assistant__message--assistant e2m-assistant__pending');
      pending.append(node('span', 'e2m-assistant__role', t.assistant), node('p', 'e2m-assistant__text', t.review));
      messages.appendChild(pending);
      scrollMessages();
      setSending(true);
      try {
        const result = await E2M.api.post('/ai/chat', { message: text, conversationId: conversationId }, { timeout: 35000 });
        const data = result && result.data || {};
        conversationId = data.conversationId || conversationId;
        pending.remove();
        appendMessage('assistant', data.reply || copy().fallback);
        loaded = true;
      } catch (err) {
        pending.remove();
        appendMessage('assistant', err && err.message || copy().fallback);
      } finally {
        setSending(false);
        input.focus({ preventScroll: true });
      }
    }

    form.addEventListener('submit', (event) => { event.preventDefault(); send(input.value); });
    input.addEventListener('input', () => { sendButton.disabled = sending || !enabled || !input.value.trim(); });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(input.value); }
    });
    launcher.addEventListener('click', async () => {
      const opening = panel.hidden;
      panel.hidden = !opening;
      launcher.setAttribute('aria-expanded', String(opening));
      wrap.classList.toggle('is-open', opening);
      if (opening) { await loadHistory(false); if (enabled) input.focus({ preventScroll: true }); }
    });
    closeButton.addEventListener('click', () => {
      panel.hidden = true; launcher.setAttribute('aria-expanded', 'false'); wrap.classList.remove('is-open'); launcher.focus({ preventScroll: true });
    });
    clearButton.addEventListener('click', async () => {
      if (sending || !enabled) return;
      clearButton.disabled = true;
      try {
        await E2M.api.del('/ai/history');
        conversationId = null; loaded = true;
        messages.replaceChildren(welcome);
        welcome.hidden = false;
        welcome.querySelectorAll('.e2m-assistant__notice,.e2m-assistant__retry').forEach((el) => el.remove());
        quick.hidden = false;
      } catch (err) { appendMessage('assistant', err && err.message || copy().clearError); }
      finally { clearButton.disabled = false; }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) {
        panel.hidden = true; launcher.setAttribute('aria-expanded', 'false'); wrap.classList.remove('is-open');
      }
    });
    document.addEventListener('e2m:languagechange', renderLanguage);
    renderLanguage();
    setSending(false);
  }

  E2M.mountAssistantWidget = mount;
})();
