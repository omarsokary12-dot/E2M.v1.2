/* E2M guide tour — Sara walks with the user section by section.
   Self-contained plain DOM, no external assets/fonts/CDN.
   Sara's SVG art and life animations are taken from the approved
   "Sara Pro" character sheet (guide-character-options-v2.html).
   All guide text is English. Dynamic text is rendered with textContent;
   the only markup parsed is Sara's own static SVG below.
   Auto-starts once on the dashboard (localStorage e2m-guide-sara-done);
   a "Guide" button replays it. Exit is Next / Back / Skip / Finish
   (Esc counts as Skip). ?guide=1 forces a start for testing. */
(function () {
  'use strict';
  if (window.E2MGuide) return;

  var DONE_KEY = 'e2m-guide-sara-done';
  var reduced = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Sara Pro art, verbatim from the character sheet (gradient ids renamed
     with a guide prefix so they can never collide with page SVG ids). */
  var SARA_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" ' +
    'role="img" aria-label="Sara, your E2M guide">' +
    '<defs>' +
    '<linearGradient id="e2m-guide-hair" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#5a3a2a"/><stop offset="100%" stop-color="#241610"/></linearGradient>' +
    '<linearGradient id="e2m-guide-blazer" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="#22385c"/><stop offset="100%" stop-color="#0e1b2e"/></linearGradient>' +
    '<radialGradient id="e2m-guide-skin" cx="38%" cy="30%" r="85%">' +
    '<stop offset="0%" stop-color="#ffd9bd"/><stop offset="100%" stop-color="#eda97c"/></radialGradient>' +
    '</defs>' +
    '<ellipse class="shadowA" cx="110" cy="206" rx="46" ry="9" fill="#000"/>' +
    '<g class="bob">' +
    '<path d="M88 168 h17 l-3 34 h-15zM116 168 h17 l4 34 h-15z" fill="#16233a"/>' +
    '<path d="M82 202 h24 q6 0 5 6 h-30 q-4 -6 1 -6zM118 202 h24 q6 0 5 6 h-30 q-4 -6 1 -6z" fill="#ff6b57"/>' +
    '<path class="waveArm" d="M146 112 q36 -18 40 -56" stroke="url(#e2m-guide-skin)" stroke-width="15" fill="none" stroke-linecap="round"/>' +
    '<circle cx="188" cy="52" r="10" fill="#f4bd93"/>' +
    '<path d="M74 114 q-30 12 -32 40" stroke="url(#e2m-guide-skin)" stroke-width="15" fill="none" stroke-linecap="round"/>' +
    '<g transform="rotate(-8 44 168)">' +
    '<rect x="18" y="140" width="52" height="66" rx="9" fill="#0b0b0c"/>' +
    '<rect x="23" y="146" width="42" height="54" rx="6" fill="#16233a"/>' +
    '<rect class="barGrow" x="29" y="176" width="7" height="18" rx="2" fill="#8fc1a9"/>' +
    '<rect class="barGrow" style="animation-delay:.3s" x="40" y="168" width="7" height="26" rx="2" fill="#ff6b57"/>' +
    '<rect class="barGrow" style="animation-delay:.6s" x="51" y="172" width="7" height="22" rx="2" fill="#ffc46b"/>' +
    '</g>' +
    '<path d="M70 176 v-46 q0 -30 40 -30 t40 30 v46z" fill="url(#e2m-guide-blazer)"/>' +
    '<path d="M92 102 h36 l-18 42z" fill="#f7f1e5"/>' +
    '<path d="M101 104 h18 l-9 24z" fill="#ff6b57"/>' +
    '<circle cx="132" cy="122" r="5" fill="#ffc46b"/>' +
    '<g class="headTilt">' +
    '<path class="hairSway" d="M66 84 q-6 -52 44 -54 t44 54 q4 40 -10 56 l-12 -8 q8 -30 4 -52 h-52 q-4 22 4 52 l-12 8 q-14 -16 -10 -56z" fill="url(#e2m-guide-hair)"/>' +
    '<ellipse cx="110" cy="80" rx="37" ry="40" fill="url(#e2m-guide-skin)"/>' +
    '<path d="M73 72 q4 -42 37 -42 t37 42 q-10 -24 -37 -24 t-37 24z" fill="url(#e2m-guide-hair)"/>' +
    '<path d="M84 66 q8 -5 15 -1 M121 65 q8 -4 15 1" stroke="#3a2418" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
    '<g class="blink">' +
    '<ellipse cx="94" cy="82" rx="6" ry="7.68" fill="#fff"/>' +
    '<ellipse cx="126" cy="82" rx="6" ry="7.68" fill="#fff"/>' +
    '</g>' +
    '<g class="pupil"><circle cx="94" cy="83" r="3.12" fill="#0b0b0c"/>' +
    '<circle cx="95.32" cy="80.2" r="1.2" fill="#fff"/></g>' +
    '<g class="pupil"><circle cx="126" cy="83" r="3.12" fill="#0b0b0c"/>' +
    '<circle cx="127.32" cy="80.2" r="1.2" fill="#fff"/></g>' +
    '<path d="M79 74 l-5 -4 M141 74 l5 -4" stroke="#241610" stroke-width="3" stroke-linecap="round"/>' +
    '<ellipse class="mouthTalk" cx="110" cy="102" rx="8" ry="5" fill="#c25b4a"/>' +
    '<circle cx="84" cy="97" r="7.5" fill="#ff9d85" opacity=".65"/>' +
    '<circle cx="136" cy="97" r="7.5" fill="#ff9d85" opacity=".65"/>' +
    '<circle cx="72" cy="92" r="4" fill="#ffc46b"/><circle cx="148" cy="92" r="4" fill="#ffc46b"/>' +
    '<path d="M70 78 a42 42 0 0 1 80 0" fill="none" stroke="#0b0b0c" stroke-width="5" opacity=".85"/>' +
    '<path d="M148 96 q2 16 -18 20" stroke="#0b0b0c" stroke-width="4" fill="none" stroke-linecap="round"/>' +
    '<circle cx="127" cy="117" r="4.5" fill="#ff6b57"/>' +
    '</g></g></svg>';

  var STEPS = [
    {
      title: "Hi, I'm Sara",
      text: "Welcome to E2M. I'll walk with you through the main sections, " +
        'one step at a time. Press Next to continue, or Skip whenever you like.',
      selectors: [], keywords: []
    },
    {
      title: 'Dashboard',
      text: 'Your whole team at a glance: the work in motion, evidence waiting ' +
        'for your review, and the decisions that need you first.',
      selectors: ['#dashboard-root h1', '#dashboard-root h2', '.topbar-page-title',
        '[data-nav="dashboard"]'],
      keywords: ['dashboard', 'overview']
    },
    {
      title: 'Tasks',
      text: 'Assign work here. When a task is done, your team submits proof, ' +
        'and you approve it or ask for changes. No chasing people in chat.',
      selectors: ['[data-nav="tasks"]'],
      keywords: ['tasks']
    },
    {
      title: 'Team',
      text: 'Every employee, their role, and exactly who is carrying what, ' +
        'so workloads stay fair, clear, and easy to rebalance.',
      selectors: ['[data-nav="team"]'],
      keywords: ['team', 'employees']
    },
    {
      title: 'Reports',
      text: 'Progress and accountability in one place. Problems show up here ' +
        'early, long before your customers ever feel them.',
      selectors: ['[data-nav="reports"]', '[data-nav="analytics"]'],
      keywords: ['reports', 'analytics']
    },
    {
      title: 'Search',
      text: 'Find any page, task, or person in seconds. You can also press ' +
        'the / key or Ctrl+K from anywhere in E2M.',
      selectors: ['.search-entry', '.search-trigger-mobile'],
      keywords: ['search']
    },
    {
      title: 'Your AI assistant',
      text: 'This orb is your assistant. Ask it about your workspace and it ' +
        'answers from only what you are allowed to see. That is the tour.',
      selectors: ['.e2m-assistant__launcher', '.e2m-assistant__orb'],
      keywords: ['assistant']
    }
  ];
  var FINISH_TITLE = "You're all set";
  var FINISH_TEXT = 'You know your way around now. If you ever want a refresher, ' +
    'tap the Guide button and I will walk with you again.';

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function storageGet() {
    try { return window.localStorage.getItem(DONE_KEY); } catch (e) { return null; }
  }
  function storageSet() {
    try { window.localStorage.setItem(DONE_KEY, '1'); } catch (e) { /* private mode */ }
  }
  function isVisible(node) {
    if (!node || node.closest('.e2m-guide')) return false;
    var r = node.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    var style = window.getComputedStyle(node);
    return style.display !== 'none' && style.visibility !== 'hidden' &&
      Number(style.opacity) > 0;
  }
  function findTarget(step) {
    var i, node;
    for (i = 0; i < step.selectors.length; i++) {
      node = document.querySelector(step.selectors[i]);
      if (isVisible(node)) return node;
    }
    if (!step.keywords.length) return null;
    var candidates = document.querySelectorAll(
      'a, button, h1, h2, h3, [class*="card"], [role="button"]');
    var best = null, bestArea = Infinity;
    for (i = 0; i < candidates.length; i++) {
      node = candidates[i];
      if (!isVisible(node)) continue;
      var label = ((node.getAttribute('aria-label') || '') + ' ' +
        (node.textContent || '')).trim().toLowerCase();
      if (!label || label.length > 90) continue;
      var hit = step.keywords.some(function (k) { return label.indexOf(k) !== -1; });
      if (!hit) continue;
      var r = node.getBoundingClientRect();
      var area = r.width * r.height;
      if (area < bestArea) { bestArea = area; best = node; }
    }
    return best;
  }

  var replayBtn = null;
  var tour = null; /* live tour state, null when closed */

  function ensureReplayButton() {
    if (replayBtn && document.body.contains(replayBtn)) return replayBtn;
    replayBtn = el('button', 'e2m-guide-replay', '✦ Guide');
    replayBtn.type = 'button';
    replayBtn.setAttribute('aria-label', 'Replay the E2M guide tour with Sara');
    replayBtn.addEventListener('click', function () { start(); });
    document.body.appendChild(replayBtn);
    return replayBtn;
  }

  function celebrate() {
    if (!tour) return;
    var sara = tour.sara;
    sara.classList.remove('celebrate');
    void sara.offsetWidth; /* restart the animation */
    sara.classList.add('celebrate');
    if (reduced) return;
    var r = sara.getBoundingClientRect();
    var glyphs = ['✦', '★', '✧', '●', '✦'];
    glyphs.forEach(function (glyph, i) {
      var spark = el('span', 'e2m-guide__spark', glyph);
      spark.style.left = (r.left + r.width / 2) + 'px';
      spark.style.top = (r.top + 26) + 'px';
      spark.style.setProperty('--dx', ((i - 2) * 54) + 'px');
      spark.style.setProperty('--dy', (-72 - (i % 3) * 22) + 'px');
      tour.root.appendChild(spark);
      window.setTimeout(function () { spark.remove(); }, 1050);
    });
  }

  function typeText(text) {
    window.clearInterval(tour.typeTimer);
    tour.typing = false;
    tour.textEl.textContent = '';
    if (reduced) { tour.textEl.textContent = text; return; }
    var caret = el('span', 'e2m-guide__caret');
    caret.setAttribute('aria-hidden', 'true');
    var shown = el('span');
    tour.textEl.append(shown, caret);
    tour.sara.classList.add('talking');
    tour.typing = true;
    tour.fullText = text;
    var n = 0;
    tour.typeTimer = window.setInterval(function () {
      n += 2;
      if (n >= text.length) { finishTyping(); return; }
      shown.textContent = text.slice(0, n);
    }, 18);
  }
  function finishTyping() {
    if (!tour) return;
    window.clearInterval(tour.typeTimer);
    tour.typing = false;
    tour.sara.classList.remove('talking');
    tour.textEl.textContent = tour.fullText || '';
  }

  function place() {
    if (!tour) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    var stageW = tour.stage.offsetWidth, stageH = tour.stage.offsetHeight;
    var target = tour.target;
    var mobile = vw <= 680;
    if (!target || !isVisible(target)) {
      tour.spot.classList.remove('is-on');
      tour.backdrop.style.clipPath = '';
      if (!mobile) {
        tour.stage.style.transform = 'translate(' +
          Math.max(12, (vw - stageW) / 2) + 'px,' +
          Math.max(12, (vh - stageH) / 2) + 'px)';
      }
      tour.stage.classList.remove('is-flipped');
      tour.sara.classList.remove('is-flipped');
      return;
    }
    var r = target.getBoundingClientRect();
    var pad = 8;
    var sx = Math.max(2, r.left - pad), sy = Math.max(2, r.top - pad);
    var sw = Math.min(vw - 4, r.width + pad * 2);
    var sh = Math.min(vh - 4, r.height + pad * 2);
    tour.spot.style.width = sw + 'px';
    tour.spot.style.height = sh + 'px';
    tour.spot.style.transform = 'translate(' + sx + 'px,' + sy + 'px)';
    tour.spot.classList.add('is-on');
    /* Spotlight cutout in the blurred/darkened backdrop. */
    tour.backdrop.style.clipPath = 'polygon(evenodd,' +
      '0 0,' + vw + 'px 0,' + vw + 'px ' + vh + 'px,0 ' + vh + 'px,0 0,' +
      sx + 'px ' + sy + 'px,' + (sx + sw) + 'px ' + sy + 'px,' +
      (sx + sw) + 'px ' + (sy + sh) + 'px,' + sx + 'px ' + (sy + sh) + 'px,' +
      sx + 'px ' + sy + 'px)';
    if (mobile) return; /* bottom sheet stays put; spotlight still moves */

    var gap = 20, margin = 12;
    var midY = r.top + r.height / 2 - stageH / 2;
    var midX = r.left + r.width / 2 - stageW / 2;
    var candidates = [
      { x: r.right + gap, y: midY, flip: false },          /* right of target */
      { x: midX, y: r.bottom + gap, flip: false },          /* below */
      { x: r.left - gap - stageW, y: midY, flip: true },    /* left */
      { x: midX, y: r.top - gap - stageH, flip: false }     /* above */
    ];
    var chosen = null;
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (c.x >= margin && c.y >= margin &&
          c.x + stageW <= vw - margin && c.y + stageH <= vh - margin) {
        chosen = c; break;
      }
    }
    if (!chosen) {
      /* Nothing fits cleanly (e.g. the orb in the bottom corner): clamp
         each side into the viewport and take the first, in below/above/
         left/right order, that does not cover the highlighted section. */
      var order = [candidates[1], candidates[3], candidates[2], candidates[0]];
      for (var j = 0; j < order.length; j++) {
        var c2 = order[j];
        c2.x = Math.min(Math.max(margin, c2.x), Math.max(margin, vw - stageW - margin));
        c2.y = Math.min(Math.max(margin, c2.y), Math.max(margin, vh - stageH - margin));
        var overlaps = c2.x < r.right && c2.x + stageW > r.left &&
          c2.y < r.bottom && c2.y + stageH > r.top;
        if (!overlaps || j === order.length - 1) { chosen = c2; break; }
      }
    }
    tour.stage.style.transform = 'translate(' + chosen.x + 'px,' + chosen.y + 'px)';
    /* Sara turns to face/point at the section she is explaining. */
    tour.stage.classList.toggle('is-flipped', chosen.flip);
    tour.sara.classList.toggle('is-flipped', chosen.flip);
  }

  function renderStep() {
    var step = STEPS[tour.index];
    var last = tour.index === STEPS.length - 1;
    tour.titleEl.textContent = step.title;
    tour.countEl.textContent = 'Step ' + (tour.index + 1) + ' of ' + STEPS.length;
    tour.progressEl.style.width = ((tour.index + 1) / STEPS.length * 100) + '%';
    Array.prototype.forEach.call(tour.dotsEl.children, function (dot, i) {
      dot.classList.toggle('is-on', i <= tour.index);
    });
    tour.backBtn.hidden = tour.index === 0;
    tour.skipBtn.hidden = false;
    tour.nextBtn.textContent = last ? 'Finish ✓' : 'Next →';
    tour.target = findTarget(step);
    if (tour.target) {
      tour.target.scrollIntoView({
        block: 'center', inline: 'nearest',
        behavior: reduced ? 'auto' : 'smooth'
      });
    }
    place();
    /* Re-place once the smooth scroll settles so Sara lands beside it. */
    window.clearTimeout(tour.placeTimer);
    tour.placeTimer = window.setTimeout(place, reduced ? 30 : 480);
    typeText(step.text);
    tour.nextBtn.focus({ preventScroll: true });
  }

  function close() {
    if (!tour) return;
    var root = tour.root;
    window.clearInterval(tour.typeTimer);
    window.clearTimeout(tour.placeTimer);
    document.removeEventListener('keydown', tour.onKey, true);
    document.removeEventListener('pointermove', tour.onPointer);
    window.removeEventListener('resize', tour.onResize);
    root.classList.add('is-leaving');
    root.classList.remove('is-open');
    tour = null;
    window.setTimeout(function () { root.remove(); }, reduced ? 30 : 480);
    if (replayBtn) { replayBtn.hidden = false; replayBtn.focus({ preventScroll: true }); }
  }

  function finish() {
    /* Final beat: celebrate, say goodbye, one clear way out. */
    storageSet();
    tour.finished = true;
    tour.target = null;
    tour.titleEl.textContent = FINISH_TITLE;
    tour.countEl.textContent = 'Done';
    tour.progressEl.style.width = '100%';
    Array.prototype.forEach.call(tour.dotsEl.children, function (dot) {
      dot.classList.add('is-on');
    });
    tour.backBtn.hidden = true;
    tour.skipBtn.hidden = true;
    tour.nextBtn.textContent = "Let's go →";
    place();
    typeText(FINISH_TEXT);
    celebrate();
    tour.nextBtn.focus({ preventScroll: true });
  }

  function skip() {
    if (!tour || tour.finished) { close(); return; }
    storageSet();
    celebrate();
    window.setTimeout(close, reduced ? 30 : 650);
  }

  function start() {
    if (tour) return;
    ensureReplayButton();
    replayBtn.hidden = true;

    var root = el('div', 'e2m-guide');
    root.setAttribute('lang', 'en');
    root.setAttribute('dir', 'ltr');
    var backdrop = el('div', 'e2m-guide__backdrop');
    var spot = el('div', 'e2m-guide__spot');
    spot.setAttribute('aria-hidden', 'true');

    var stage = el('div', 'e2m-guide__stage');
    var sara = el('div', 'e2m-guide__sara');
    sara.title = 'Sara';
    var parsed = new DOMParser().parseFromString(SARA_SVG, 'image/svg+xml');
    sara.appendChild(document.importNode(parsed.documentElement, true));

    var bubble = el('section', 'e2m-guide__bubble');
    bubble.setAttribute('role', 'dialog');
    bubble.setAttribute('aria-modal', 'true');
    bubble.setAttribute('aria-label', 'E2M guide tour with Sara');
    var name = el('p', 'e2m-guide__name', 'Sara · your E2M guide');
    var title = el('h2', 'e2m-guide__title');
    var text = el('p', 'e2m-guide__text');
    text.setAttribute('aria-live', 'polite');

    var meta = el('div', 'e2m-guide__meta');
    var progress = el('div', 'e2m-guide__progress');
    var progressBar = el('i');
    progress.appendChild(progressBar);
    var dots = el('div', 'e2m-guide__dots');
    dots.setAttribute('aria-hidden', 'true');
    STEPS.forEach(function () { dots.appendChild(el('i')); });
    var count = el('span', 'e2m-guide__count');
    meta.append(progress, dots, count);

    var actions = el('div', 'e2m-guide__actions');
    var skipBtn = el('button', 'e2m-guide__btn e2m-guide__btn--skip', 'Skip');
    var backBtn = el('button', 'e2m-guide__btn e2m-guide__btn--back', '← Back');
    var nextBtn = el('button', 'e2m-guide__btn e2m-guide__btn--next', 'Next →');
    [skipBtn, backBtn, nextBtn].forEach(function (b) { b.type = 'button'; });
    actions.append(skipBtn, backBtn, nextBtn);

    bubble.append(name, title, text, meta, actions);
    stage.append(sara, bubble);
    root.append(backdrop, spot, stage);
    document.body.appendChild(root);

    tour = {
      root: root, backdrop: backdrop, spot: spot, stage: stage, sara: sara,
      titleEl: title, textEl: text, progressEl: progressBar, dotsEl: dots,
      countEl: count, skipBtn: skipBtn, backBtn: backBtn, nextBtn: nextBtn,
      index: 0, target: null, finished: false, typing: false, fullText: '',
      typeTimer: null, placeTimer: null, raf: 0,
      onKey: null, onPointer: null, onResize: null
    };

    nextBtn.addEventListener('click', function () {
      if (tour.finished) { close(); return; }
      if (tour.index < STEPS.length - 1) { tour.index += 1; renderStep(); }
      else finish();
    });
    backBtn.addEventListener('click', function () {
      if (tour.index > 0) { tour.index -= 1; renderStep(); }
    });
    skipBtn.addEventListener('click', skip);
    bubble.addEventListener('click', function (event) {
      if (tour.typing && !event.target.closest('button')) finishTyping();
    });
    sara.addEventListener('click', celebrate);
    /* The page behind Sara is not reachable: only Next/Back/Skip/Finish. */
    root.addEventListener('wheel', function (e) { e.preventDefault(); },
      { passive: false });
    root.addEventListener('touchmove', function (e) { e.preventDefault(); },
      { passive: false });

    tour.onKey = function (event) {
      if (!tour) return;
      if (event.key === 'Escape') { event.preventDefault(); skip(); }
      else if (event.key === 'ArrowRight' && !tour.finished) {
        event.preventDefault(); nextBtn.click();
      } else if (event.key === 'ArrowLeft' && tour.index > 0 && !tour.finished) {
        event.preventDefault(); backBtn.click();
      } else if (event.key === 'Tab') {
        var buttons = [skipBtn, backBtn, nextBtn].filter(function (b) {
          return !b.hidden;
        });
        var i = buttons.indexOf(document.activeElement);
        event.preventDefault();
        var next = event.shiftKey
          ? buttons[(i <= 0 ? buttons.length : i) - 1]
          : buttons[(i + 1) % buttons.length];
        next.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', tour.onKey, true);

    /* Sara's pupils follow the pointer, like on the character sheet. */
    tour.onPointer = function (event) {
      if (!tour || reduced) return;
      sara.querySelectorAll('.pupil').forEach(function (pupil) {
        var r = pupil.getBoundingClientRect();
        var dx = event.clientX - (r.left + r.width / 2);
        var dy = event.clientY - (r.top + r.height / 2);
        var d = Math.hypot(dx, dy) || 1;
        var lim = 3.2;
        pupil.style.transform =
          'translate(' + (dx / d * lim) + 'px,' + (dy / d * lim) + 'px)';
      });
    };
    document.addEventListener('pointermove', tour.onPointer);

    tour.onResize = function () {
      if (!tour || tour.raf) return;
      tour.raf = window.requestAnimationFrame(function () {
        if (tour) tour.raf = 0;
        place();
      });
    };
    window.addEventListener('resize', tour.onResize);

    /* Start centered, then walk to the first highlighted section. */
    var vw = window.innerWidth, vh = window.innerHeight;
    stage.style.transform = 'translate(' +
      Math.max(12, (vw - stage.offsetWidth) / 2) + 'px,' +
      Math.max(12, (vh - stage.offsetHeight) / 2) + 'px)';
    window.requestAnimationFrame(function () {
      root.classList.add('is-open');
      renderStep();
    });
  }

  function maybeAutoStart() {
    ensureReplayButton();
    var forced = /[?&]guide=1(&|$)/.test(window.location.search);
    var onDashboard = /\/dashboard\.html$/.test(window.location.pathname);
    if (!forced && (!onDashboard || storageGet())) return;
    /* Wait for the app shell (nav/search/orb) so Sara has real sections
       to point at; if it never mounts (e.g. a sign-in redirect), the
       Guide button still works and nothing flashes over the skeleton. */
    var waited = 0;
    (function poll() {
      var ready = document.querySelector('[data-nav="dashboard"], .app-shell, ' +
        '.e2m-assistant__launcher');
      if (ready || forced) {
        window.setTimeout(start, reduced ? 60 : 650);
        return;
      }
      waited += 250;
      if (waited <= 10000) window.setTimeout(poll, 250);
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', maybeAutoStart);
  } else {
    maybeAutoStart();
  }

  window.E2MGuide = { start: start, skip: skip };
})();
