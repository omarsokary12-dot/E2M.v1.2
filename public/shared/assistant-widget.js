/* S4 black-orb assistant. Plain DOM; model text is always rendered with textContent.
 * Answers come from the server's defined-answer bank + scoped records (the model only
 * rephrases, server-side). On static hosting (GitHub Pages demo, no server) the orb
 * answers from the local defined bank below and is clearly labelled Demo.
 * No keys or secrets ever reach the browser. */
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

  /* Small satellite orbs arranged around a main orb. Positions/sizes are
   * visual only; CSS floats each ball at its own phase and the orbit wrapper
   * rotates them as a formation (see --orbit-angle in assistant.css). */
  function makeOrbit(configs, factor) {
    const orbit = node('span', 'e2m-assistant__orbit');
    orbit.setAttribute('aria-hidden', 'true');
    orbit.style.setProperty('--orbit-factor', String(factor));
    configs.forEach((cfg) => {
      const orblet = node('span', 'e2m-assistant__orblet');
      orblet.style.setProperty('--x', cfg[0] + 'px');
      orblet.style.setProperty('--y', cfg[1] + 'px');
      orblet.style.setProperty('--size', cfg[2] + 'px');
      orblet.style.setProperty('--depth', String(cfg[3]));
      const ball = node('span', 'e2m-assistant__ball');
      ball.style.setProperty('--dur', cfg[4] + 's');
      ball.style.setProperty('--delay', cfg[5] + 's');
      orblet.appendChild(ball);
      orbit.appendChild(orblet);
    });
    return orbit;
  }

  function isDemoHost() {
    return /(^|\.)github\.io$/i.test(window.location.hostname)
      || window.E2M_DEMO === true
      || /[?&]demo(=1)?(&|$)/.test(window.location.search);
  }

  /* Local defined-answer bank for demo/offline mode. Mirrors the server bank's
   * product facts (server/ai-scope.js); keep answers <=60 words, no prices. */
  const LOCAL_BANK = [
    { k: ['what is e2m', 'employee to manager', 'employee 2 manager', 'ايه e2m', 'ما هو e2m'],
      en: 'E2M (Employee to Manager) is a workspace for assigning tasks, tracking progress with evidence, reviewing submissions, and seeing deadlines and workload in one place.',
      ar: 'E2M (Employee to Manager) مساحة عمل لإسناد المهام ومتابعة التقدم بالأدلة ومراجعة التسليمات ورؤية المواعيد وعبء العمل في مكان واحد.' },
    { k: ['create a task', 'add a task', 'new task', 'انشاء مهمة', 'إنشاء مهمة', 'اضافة مهمة'],
      en: 'Open Tasks, choose New task, add a title, assignees, priority and due date, then save. Only members with task-creation permission see that action.',
      ar: 'افتح المهام واختر مهمة جديدة، ثم أضف العنوان والمسند إليهم والأولوية وموعد التسليم واحفظ.' },
    { k: ['assign', 'reassign', 'اسناد', 'إسناد', 'اسند'],
      en: 'Open the task (or create one), pick assignees from your workspace people, and save. Employees only ever see tasks assigned directly to them.',
      ar: 'افتح المهمة أو أنشئ واحدة، واختر المسند إليهم من أعضاء مساحة العمل ثم احفظ. يرى كل موظف فقط مهامه المسندة إليه مباشرة.' },
    { k: ['evidence', 'proof', 'attach', 'دليل', 'مرفق', 'إثبات'],
      en: 'Open your task and add evidence (a file or update) before submitting for review. Evidence is what the reviewer checks when approving or requesting changes.',
      ar: 'افتح مهمتك وأضف الدليل (ملف أو تحديث) قبل الإرسال للمراجعة. الدليل هو ما يتحقق منه المراجع عند الاعتماد أو طلب التعديلات.' },
    { k: ['approve', 'review', 'اعتماد', 'مراجعة'],
      en: 'When work is ready, submit the task for review. A reviewer with approval permission can approve it or request changes with feedback.',
      ar: 'عند جاهزية العمل أرسل المهمة للمراجعة. يستطيع من لديه صلاحية الاعتماد الموافقة أو طلب تعديلات مع ملاحظات.' },
    { k: ['blocked', 'blocker', 'متعطل', 'واقف', 'عائق'],
      en: 'Open the task and mark it blocked with the reason, so your manager sees the blocker instead of silence.',
      ar: 'افتح المهمة وعلّمها كمتعطلة مع ذكر السبب، ليرى مديرك العائق بدل الصمت.' },
    { k: ['overdue', 'deadline', 'due', 'متأخر', 'موعد التسليم', 'تسليم'],
      en: 'In Demo mode I cannot see your real tasks. In E2M, overdue means the due date passed while the task is still open; the dashboard surfaces those first.',
      ar: 'في وضع العرض التجريبي لا أرى مهامك الحقيقية. في E2M، المتأخرة تعني أن موعد التسليم مر والمهمة ما زالت مفتوحة وتظهر أولًا في لوحة التحكم.' },
    { k: ['my tasks', 'summar', 'workload', 'مهامي', 'شغلي', 'لخص'],
      en: 'In Demo mode I cannot see your real tasks. Sign in to E2M and I will summarise only the tasks your role is allowed to see.',
      ar: 'في وضع العرض التجريبي لا أرى مهامك الحقيقية. سجّل الدخول إلى E2M وسألخص فقط المهام المسموح لدورك برؤيتها.' },
    { k: ['price', 'pricing', 'cost', 'how much', 'السعر', 'بكام', 'الاشتراك'],
      en: 'I have no defined E2M price to quote, so I will not invent one. Ask the workspace owner about current pricing or early-access terms.',
      ar: 'ليس لدي سعر محدد لـE2M لأذكره، ولن أخترع سعرًا. اسأل مالك مساحة العمل عن الأسعار الحالية أو شروط الوصول المبكر.' },
    { k: ['search', 'find', 'بحث', 'ابحث'],
      en: 'Press / or tap Search in the top bar, type a page, task or person name, then use the arrow keys and Enter to open the result.',
      ar: 'اضغط / أو اضغط بحث في الشريط العلوي، واكتب اسم صفحة أو مهمة أو شخص، ثم استخدم الأسهم وEnter لفتح النتيجة.' },
    { k: ['permission', 'role', 'who can see', 'صلاحيات', 'الأدوار'],
      en: 'Access is permission-based: owners manage everything, managers see what they are granted, and employees see only tasks assigned directly to them.',
      ar: 'الوصول قائم على الصلاحيات: المالك يدير كل شيء، والمدير يرى ما مُنح له، والموظف يرى فقط مهامه المسندة إليه مباشرة.' },
    { k: ['what can you do', 'who are you', 's4', 'تقدر تعمل', 'انت مين'],
      en: 'I am S4, read-only inside E2M. I answer from defined E2M guidance and task records you may see; I cannot create, assign, approve or send anything.',
      ar: 'أنا S4، للقراءة فقط داخل E2M. أجيب من إرشادات E2M المحددة وسجلات المهام المسموح لك بها، ولا أستطيع الإنشاء أو الإسناد أو الاعتماد أو الإرسال.' },
  ];

  function localAnswer(message) {
    const ar = /[\u0600-\u06FF]/.test(message);
    const n = ' ' + String(message || '').toLowerCase() + ' ';
    let best = null;
    LOCAL_BANK.forEach((entry) => {
      let score = 0;
      entry.k.forEach((k) => { if (n.includes(k.toLowerCase())) score += k.includes(' ') ? 3 : 2; });
      if (score && (!best || score > best.score)) best = { entry, score };
    });
    if (best) return ar ? best.entry.ar : best.entry.en;
    return ar
      ? 'أقدر أساعد فقط في مواضيع E2M المحددة. جرّب: «كيف أضيف دليلًا؟» أو «كيف أبحث؟»'
      : 'I can only help with defined E2M topics. Try: “How do I add evidence?” or “How does search work?”';
  }

  function mount(root, options) {
    if (!root || document.querySelector('.e2m-assistant')) return;
    const opts = options || {};
    const workspaceName = String(opts.workspaceName || '').trim();

    if (!document.getElementById('e2m-assistant-styles')) {
      const link = document.createElement('link');
      link.id = 'e2m-assistant-styles';
      link.rel = 'stylesheet';
      /* Relative: works at the server root and under /E2M.v1.2/public/ on GitHub Pages. */
      link.href = './styles/assistant.css';
      document.head.appendChild(link);
    }

    let mode = isDemoHost() || !E2M.api ? 'demo' : 'server';
    const wrap = node('div', 'e2m-assistant');
    wrap.dataset.mode = mode;

    /* Black orb cluster launcher: a main glossy sphere ringed by small
     * satellite orbs, subtle coral rim, check on completion. */
    const launcher = node('button', 'e2m-assistant__launcher');
    launcher.type = 'button';
    launcher.setAttribute('aria-label', 'Open S4 assistant');
    launcher.setAttribute('title', 'S4');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-controls', 'e2m-assistant-panel');
    const cluster = node('span', 'e2m-assistant__cluster');
    cluster.setAttribute('aria-hidden', 'true');
    /* [x, y, size, magnetic depth, float seconds, float delay] around centre. */
    const launcherOrbit = makeOrbit([
      [-30, -18, 16, 0.8, 4.6, -0.4], [-12, -34, 12, 0.55, 3.9, -1.7],
      [14, -32, 18, 0.7, 5.2, -2.6], [32, -12, 11, 0.5, 4.1, -0.9],
      [34, 14, 15, 0.75, 4.9, -3.3], [16, 32, 12, 0.6, 3.7, -1.2],
      [-14, 33, 17, 0.7, 5.5, -4.1], [-33, 12, 10, 0.45, 4.3, -2.1],
    ], 1);
    const orb = node('span', 'e2m-assistant__orb');
    orb.setAttribute('aria-hidden', 'true');
    const orbIcon = document.createElement('e2m-icon');
    orbIcon.setAttribute('name', 'message-circle');
    orbIcon.setAttribute('aria-hidden', 'true');
    const orbCheck = node('span', 'e2m-assistant__orb-check');
    orbCheck.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>';
    orb.append(node('span', 'e2m-assistant__orb-ring'), orbIcon, orbCheck);
    cluster.append(launcherOrbit, orb);
    const status = node('span', 'e2m-assistant__status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.hidden = true;
    launcher.append(cluster, status);

    const panel = node('section', 'e2m-assistant__panel');
    panel.id = 'e2m-assistant-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-label', 'S4');

    const header = node('header', 'e2m-assistant__header');
    const identity = node('div', 'e2m-assistant__identity');
    const mark = node('span', 'e2m-assistant__mark');
    mark.setAttribute('aria-hidden', 'true');
    /* Mini cluster in the header, orbiting with the launcher formation. */
    mark.appendChild(makeOrbit([
      [-18, -10, 8, 0.5, 4.2, -0.6], [-6, -20, 6, 0.4, 3.6, -1.9],
      [12, -17, 9, 0.55, 4.8, -2.8], [20, 6, 7, 0.45, 3.9, -1.1],
      [2, 20, 8, 0.5, 5.1, -3.6], [-16, 12, 6, 0.4, 4.4, -2.3],
    ], 1.6));
    const titles = node('div', 'e2m-assistant__titles');
    const title = node('strong', '', workspaceName ? 'S4 · ' + workspaceName : 'S4');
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
    const scopeText = node('span', '');
    scope.append(node('span', 'e2m-assistant__scope-dot'), scopeText);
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
    const foot = node('p', 'e2m-assistant__foot', '');
    /* Ambient environment: drifting particle orbs + shadow pools behind the
     * panel content. Decorative only; CSS keeps it pointer-events: none. */
    const ambience = node('div', 'e2m-assistant__ambience');
    ambience.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 10; i += 1) ambience.appendChild(node('span', 'e2m-assistant__particle'));
    panel.append(ambience, header, scope, messages, form, foot);
    wrap.append(panel, launcher);
    root.appendChild(wrap);

    let conversationId = null;
    let loaded = false;
    let loadingHistory = null;
    let sending = false;
    let retryButton = null;
    let doneTimer = null;

    const isArabic = () => document.documentElement.lang === 'ar';
    const copy = () => isArabic() ? {
      open: 'فتح مساعد S4', close: 'إغلاق المحادثة', clear: 'مسح', clearHistory: 'مسح سجل المحادثة',
      subtitle: 'مساعدك داخل E2M',
      scope: mode === 'demo' ? 'عرض تجريبي · إجابات محددة فقط، بدون بيانات حقيقية' : 'للعمل فقط · إجابات محددة وبيانات مسموح بها لدورك',
      welcome: 'كيف أساعدك في شغلك؟', hint: 'اسأل عن مهامك أو مواعيد التسليم أو الأولويات أو التقدم أو العوائق.',
      prompts: ['ما المهام المتأخرة؟', 'لخص مهامي', 'كيف أضيف دليلًا؟'],
      placeholder: 'اسأل عن مهامك أو تكليفاتك…', send: 'إرسال', thinking: 'بفكر…',
      historyError: 'تعذر تحميل سجل المحادثة.', retry: 'إعادة المحاولة',
      review: 'براجع الإجابات المحددة وبيانات العمل المسموح لك بها…', fallback: 'لم أتمكن من إنشاء إجابة. جرّب مرة أخرى.',
      clearError: 'تعذر مسح سجل المحادثة.', you: 'أنت', assistant: 'S4',
      answerSent: 'تم إرسال الإجابة',
      foot: mode === 'demo' ? 'وضع العرض التجريبي: إجابات محددة فقط، ولا تُرسل أي بيانات.' : 'إجابات محددة ومختصرة. راجع القرارات المهمة داخل E2M.'
    } : {
      open: 'Open S4 assistant', close: 'Close chatbot', clear: 'Clear', clearHistory: 'Clear chat history',
      subtitle: 'Your E2M work companion',
      scope: mode === 'demo' ? 'Demo · Defined answers only, no real data' : 'Work-only · Defined answers + records your role can access',
      welcome: 'How can I help with your work?', hint: 'Ask about your tasks, deadlines, priorities, progress or blockers.',
      prompts: ['Which tasks are overdue?', 'Summarise my tasks', 'How do I add evidence?'],
      placeholder: 'Ask about your tasks or assignments…', send: 'Send', thinking: 'Thinking…',
      historyError: 'Chat history could not be loaded.', retry: 'Try again',
      review: 'Checking defined answers and the work you are allowed to see…', fallback: 'I could not create an answer. Please try again.',
      clearError: 'Chat history could not be cleared.', you: 'You', assistant: 'S4',
      answerSent: 'Answer sent',
      foot: mode === 'demo' ? 'Demo mode: defined answers only; nothing is sent anywhere.' : 'Defined, concise answers. Verify important decisions in E2M.'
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
      scopeText.textContent = t.scope;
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

    function setMode(next) {
      if (mode === next) return;
      mode = next;
      wrap.dataset.mode = mode;
      renderLanguage();
    }

    /* Orb motion: the cluster drifts toward the cursor on hover and its
     * satellite orbs are pulled magnetically (deeper orbs move more), the
     * formation orbits slowly while open and swirls fast while thinking,
     * then settles with a check mark + "Answer sent" after answering.
     * Rotation is driven here with eased velocity so speed changes between
     * states never jump the angle; CSS floats each ball independently. */
    const reduced = () => E2M.prefersReducedMotion && E2M.prefersReducedMotion();
    let orbitAngle = 0;
    let orbitVelocity = 0; /* degrees per second */
    let orbitRaf = null;
    let orbitLast = 0;
    function orbitTargetSpeed() {
      if (reduced()) return 0;
      if (wrap.classList.contains('is-thinking')) return 160;
      if (wrap.classList.contains('is-done')) return 36;
      if (wrap.classList.contains('is-open')) return 22;
      if (wrap.classList.contains('is-hovering')) return 16;
      return 0;
    }
    function orbitStep(now) {
      const dt = Math.min(50, Math.max(0, now - orbitLast));
      orbitLast = now;
      const target = orbitTargetSpeed();
      /* Ease velocity toward the target so spin-up/down feels physical. */
      orbitVelocity += (target - orbitVelocity) * Math.min(1, dt / 420);
      orbitAngle = (orbitAngle + orbitVelocity * dt / 1000) % 360;
      wrap.style.setProperty('--orbit-angle', orbitAngle.toFixed(2) + 'deg');
      if (target > 0 || orbitVelocity > 0.05) {
        orbitRaf = window.requestAnimationFrame(orbitStep);
      } else {
        orbitVelocity = 0;
        orbitRaf = null;
      }
    }
    function ensureOrbit() {
      if (orbitRaf !== null || reduced()) return;
      orbitLast = performance.now();
      orbitRaf = window.requestAnimationFrame(orbitStep);
    }
    launcher.addEventListener('pointermove', (event) => {
      if (reduced() || sending) return;
      const r = launcher.getBoundingClientRect();
      const nx = (event.clientX - r.left) / r.width - 0.5;
      const ny = (event.clientY - r.top) / r.height - 0.5;
      wrap.style.setProperty('--orb-x', (nx * 10).toFixed(1) + 'px');
      wrap.style.setProperty('--orb-y', (ny * 10).toFixed(1) + 'px');
      /* Unitless -1..1 pull; each orblet scales it by its own depth in CSS. */
      wrap.style.setProperty('--pull-x', (nx * 2).toFixed(3));
      wrap.style.setProperty('--pull-y', (ny * 2).toFixed(3));
      wrap.classList.add('is-hovering');
      ensureOrbit();
    });
    launcher.addEventListener('pointerleave', () => {
      wrap.classList.remove('is-hovering');
      wrap.style.setProperty('--orb-x', '0px');
      wrap.style.setProperty('--orb-y', '0px');
      wrap.style.setProperty('--pull-x', '0');
      wrap.style.setProperty('--pull-y', '0');
      ensureOrbit();
    });
    function setThinking(value) {
      wrap.classList.toggle('is-thinking', value);
      launcher.setAttribute('aria-busy', value ? 'true' : 'false');
      ensureOrbit();
    }
    function showDone() {
      clearTimeout(doneTimer);
      wrap.classList.add('is-done');
      status.textContent = copy().answerSent;
      status.hidden = false;
      ensureOrbit();
      doneTimer = setTimeout(() => {
        wrap.classList.remove('is-done');
        status.hidden = true;
        status.textContent = '';
        ensureOrbit();
      }, 1800);
    }

    function scrollMessages() { messages.scrollTop = messages.scrollHeight; }
    function appendMessage(role, content) {
      welcome.hidden = true;
      const t = copy();
      const row = node('article', 'e2m-assistant__message e2m-assistant__message--' + (role === 'assistant' ? 'assistant' : 'user'));
      row.append(node('span', 'e2m-assistant__role', role === 'assistant' ? t.assistant : t.you));
      row.appendChild(node('p', 'e2m-assistant__text', String(content || '').slice(0, 1200)));
      messages.appendChild(row);
      scrollMessages();
      return row;
    }
    function setSending(value) {
      sending = value;
      input.disabled = value;
      sendButton.disabled = value || !input.value.trim();
      sendButton.textContent = value ? copy().thinking : copy().send;
      form.setAttribute('aria-busy', value ? 'true' : 'false');
      setThinking(value);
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
      if (mode === 'demo') { loaded = true; return; }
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
          if (err && (err.status === 0 || err.status === 404)) {
            /* No server behind this page (static demo): local defined bank. */
            setMode('demo');
            loaded = true;
          } else {
            loaded = false;
            showHistoryError(err && err.message || copy().historyError);
          }
        } finally {
          loadingHistory = null;
        }
      })();
      return loadingHistory;
    }
    async function send(value) {
      const text = String(value || '').trim();
      if (!text || sending) return;
      input.value = '';
      sendButton.disabled = true;
      appendMessage('user', text);
      const t = copy();
      const pending = node('article', 'e2m-assistant__message e2m-assistant__message--assistant e2m-assistant__pending');
      pending.append(node('span', 'e2m-assistant__role', t.assistant), node('p', 'e2m-assistant__text', t.review));
      messages.appendChild(pending);
      scrollMessages();
      setSending(true);
      const started = Date.now();
      try {
        let reply;
        if (mode === 'demo') {
          reply = localAnswer(text);
        } else {
          try {
            const result = await E2M.api.post('/ai/chat', { message: text, conversationId: conversationId }, { timeout: 35000 });
            const data = result && result.data || {};
            conversationId = data.conversationId || conversationId;
            reply = data.reply || copy().fallback;
            loaded = true;
          } catch (err) {
            if (err && (err.status === 0 || err.status === 404 || err.status === 503)) {
              setMode('demo');
              reply = localAnswer(text);
            } else {
              throw err;
            }
          }
        }
        /* Let the thinking motion read briefly, even for instant local answers. */
        const wait = reduced() ? 0 : Math.max(0, 650 - (Date.now() - started));
        if (wait) await new Promise((r) => setTimeout(r, wait));
        pending.remove();
        appendMessage('assistant', reply);
        showDone();
      } catch (err) {
        pending.remove();
        appendMessage('assistant', err && err.message || copy().fallback);
      } finally {
        setSending(false);
        input.focus({ preventScroll: true });
      }
    }

    function setOpen(opening) {
      panel.hidden = !opening;
      launcher.setAttribute('aria-expanded', String(opening));
      wrap.classList.toggle('is-open', opening);
      ensureOrbit();
    }
    form.addEventListener('submit', (event) => { event.preventDefault(); send(input.value); });
    input.addEventListener('input', () => { sendButton.disabled = sending || !input.value.trim(); });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(input.value); }
    });
    launcher.addEventListener('click', async () => {
      const opening = panel.hidden;
      setOpen(opening);
      if (opening) { await loadHistory(false); input.focus({ preventScroll: true }); }
    });
    closeButton.addEventListener('click', () => {
      setOpen(false); launcher.focus({ preventScroll: true });
    });
    clearButton.addEventListener('click', async () => {
      if (sending) return;
      clearButton.disabled = true;
      try {
        if (mode === 'server') await E2M.api.del('/ai/history');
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
        setOpen(false);
        launcher.focus({ preventScroll: true });
      }
    });
    document.addEventListener('e2m:languagechange', renderLanguage);
    renderLanguage();
    setSending(false);
  }

  E2M.mountAssistantWidget = mount;

  /* Static demo pages may never mount the app shell; still show the orb there. */
  if (isDemoHost()) {
    const autoMount = () => setTimeout(() => {
      if (!document.querySelector('.e2m-assistant')) mount(document.body, {});
    }, 900);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount);
    else autoMount();
  }
})();
