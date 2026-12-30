/* E2M app shell: builds the authenticated layout inside <div id="e2m-app">.
   Usage in a Part 3 page:
     await E2M.mountAppShell({ activePage: "tasks", title: "Tasks", breadcrumbs: [...] })
   Returns an object described in PART-2-MANIFEST.md (section "mountAppShell"). */
(function () {
  'use strict';
  const E2M = window.E2M;
  if (!E2M) throw new Error('app-shell.js requires core.js');
  const h = function () { return E2M.ui.h.apply(null, arguments); };

  const ICON = {
    home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    tasks: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
    team: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><path d="M16 4.6a3.2 3.2 0 0 1 0 6.2M18 15c1.7.5 2.9 2.2 3 5"/>',
    messages: '<path d="M4 5h16v11H9l-5 4z"/>',
    reports: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    analytics: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    organization: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-4h4v4"/>',
    notifications: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.2l2 1.2M17.8 15.6l2 1.2M4.2 16.8l2-1.2M17.8 8.4l2-1.2"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  };
  function svg(name, cls) {
    const icon = document.createElement('e2m-icon');
    icon.setAttribute('name', name);
    if (cls) icon.className = cls;
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  function t(value) { return E2M.i18n ? E2M.i18n.t(value) : value; }

  /* Navigation. `permission` must be a key from the canonical catalog (GET /api/v1/permissions/catalog)
     or null. Part 2 ships no hard-coded keys: a null permission means the item is shown to every
     member, and the server decides what data each page receives. Set the key once Part 1 publishes it. */
  const NAV = [
    { key: 'dashboard', label: t('Dashboard'), href: './dashboard.html', icon: 'home', permission: 'dashboard' },
    { key: 'tasks', label: t('Tasks'), href: './tasks.html', icon: 'tasks', permission: 'task_management' },
    { key: 'team', label: t('Team'), href: './team.html', icon: 'team', permission: 'team_management' },
    { key: 'messages', label: t('Messages'), href: './messages.html', icon: 'messages', permission: 'messages' },
    { key: 'reports', label: t('Reports'), href: './reports.html', icon: 'reports', permission: 'reports' },
    { key: 'analytics', label: t('Analytics'), href: './analytics.html', icon: 'analytics', permission: 'analytics' },
    { key: 'organization', label: t('Organization'), href: './organization.html', icon: 'organization', permission: 'organization' },
    { key: 'notifications', label: t('Notifications'), href: './notifications.html', icon: 'notifications', permission: 'notifications' },
    { key: 'settings', label: t('Settings'), href: './settings.html', icon: 'settings', permission: 'settings' },
    { key: 'profile', label: t('Profile'), href: './profile.html', icon: 'profile', permission: 'employee_profiles' },
  ];


  function visibleNav(me, catalog, activePage) {
    return NAV.filter(function (item) {
      if (!item.permission) return true;
      if (!me || !me.membership) return false;
      if (me.membership.role === 'owner') return true;
      if (catalog && catalog.keys.indexOf(item.permission) === -1) return false;
      var level = me.permissions && me.permissions[item.permission];
      // Employee department permissions are deliberately empty server-side; also
      // ignore them here so only explicit workspace grants can reveal extra modules.
      var deptLevel = me.membership.role === 'employee' ? null
        : (me.departmentPermissions && me.departmentPermissions[item.permission]);
      return ['view', 'create', 'edit', 'manage'].indexOf(level) !== -1 || ['view', 'create', 'edit', 'manage'].indexOf(deptLevel) !== -1;
    }).map(function (item) {
      return Object.assign({}, item, { current: item.key === activePage });
    });
  }

  function brandNode() {
    return h('a', { class: 'brand', href: './dashboard.html' }, [
      h('img', { class: 'brand-mark', src: './assets/e2m-logo.png', alt: '', width: '40', height: '40' }),
      h('span', { class: 'brand-text', text: 'Employee 2 Manager' }),
    ]);
  }

  function avatarNode(user, cls) {
    const initials = E2M.utils.getInitials(user && user.fullName);
    const host = h('span', { class: 'avatar ' + (cls || ''), 'aria-label': 'Profile photo' });
    if (user && user.avatarPath) {
      host.appendChild(h('span', { class: 'avatar-fallback', text: initials }));
      host.appendChild(h('img', { alt: '', width: '40', height: '40', 'data-avatar-self': 'true', hidden: true }));
    } else {
      host.textContent = initials;
    }
    return host;
  }

  function navLink(item) {
    const a = h('a', { href: item.href, title: item.label, 'data-nav': item.key }, [
      svg(item.icon),
      h('span', { text: item.label }),
    ]);
    if (item.current) a.setAttribute('aria-current', 'page');
    a.addEventListener('click', function () { closeNav(); });
    return a;
  }

  let navOpen = false;
  let sidebarEl = null, toggleEl = null, backdropEl = null;
  function openNav() {
    if (!sidebarEl) return;
    navOpen = true;
    sidebarEl.setAttribute('data-open', 'true');
    toggleEl && toggleEl.setAttribute('aria-expanded', 'true');
    if (!backdropEl) {
      backdropEl = h('div', { class: 'nav-backdrop', on: { click: closeNav } });
      document.body.appendChild(backdropEl);
    }
    const first = sidebarEl.querySelector('a');
    if (first) first.focus({ preventScroll: true });
  }
  function closeNav(returnFocus) {
    if (!sidebarEl || !navOpen) return;
    navOpen = false;
    sidebarEl.setAttribute('data-open', 'false');
    toggleEl && toggleEl.setAttribute('aria-expanded', 'false');
    if (backdropEl && backdropEl.parentNode) backdropEl.parentNode.removeChild(backdropEl);
    backdropEl = null;
    if (returnFocus !== false && toggleEl) toggleEl.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && navOpen) closeNav();
  });
  window.matchMedia('(min-width: 901px)').addEventListener('change', function (e) { if (e.matches) closeNav(false); });

  function renderBreadcrumbs(items) {
    if (!items || !items.length) return null;
    const ol = h('ol', {}, items.map(function (it, i) {
      const last = i === items.length - 1;
      const inner = it.href && !last ? h('a', { href: E2M.utils.safeUrl(it.href, '#'), text: it.label }) : h('span', { text: it.label });
      const li = h('li', {}, [inner]);
      if (last) li.setAttribute('aria-current', 'page');
      return li;
    }));
    return h('nav', { class: 'breadcrumbs', 'aria-label': 'Breadcrumb' }, [ol]);
  }

  function showOfflineStatus(online) {
    const bar = document.getElementById('e2m-status-bar');
    if (!bar) return;
    bar.setAttribute('data-visible', online ? 'false' : 'true');
    bar.textContent = online ? '' : 'You are offline. Changes will not save until the connection returns.';
  }

  E2M.mountAppShell = async function (options) {
    const o = options || {};
    const root = document.getElementById('e2m-app');
    if (!root) throw new Error('mountAppShell: the page needs an element with id "e2m-app".');

    // Public config and the authenticated session are independent requests. Fetch them in
    // parallel so the app shell does not pay two network round-trips on every page navigation.
    const initial = await Promise.all([E2M.config.load(), E2M.auth.requireSession()]);
    const me = initial[1];
    if (!me || !me.membership) {
      window.location.replace('./onboarding.html');
      return new Promise(function () {});
    }
    // Existing accounts complete the one-time first-run questions before entering the app.
    if (!me.profile || !me.profile.onboarding_completed_at) {
      const next = window.location.pathname + window.location.search;
      window.location.replace('./welcome.html?next=' + encodeURIComponent(next));
      return new Promise(function () {});
    }

    const user = Object.assign({}, me.user || {}, { avatarPath: !!(me.profile && me.profile.avatar_path) });
    const membership = me.membership || {};
    const workspaceName = (membership.workspace && membership.workspace.name) || 'Workspace';
    const roleLabel = membership.role === 'owner' ? 'Owner' : membership.role === 'manager' ? 'Manager' : 'Employee';
    // Load the canonical permission catalog once; every navigation item is permission-gated.
    let catalog = E2M.auth.getPermissionCatalog ? E2M.auth.getPermissionCatalog() : null;
    if (NAV.some(function (item) { return !!item.permission; })) {
      try { catalog = await E2M.auth.loadPermissionCatalog(); } catch (e) { catalog = null; }
    }
    const nav = visibleNav(me, catalog, o.activePage);

    root.textContent = '';
    const pageViews = new Map();
    let activeView = null;
    const skip = h('a', { class: 'skip-link', href: '#e2m-content', text: 'Skip to content' });
    const status = h('div', { id: 'e2m-status-bar', class: 'app-status-bar', role: 'status', 'data-visible': 'false' });

    /* Full-width top navigation rail (legacy class name retained for CSS/API compatibility). */
    sidebarEl = h('aside', { class: 'app-sidebar', id: 'e2m-sidebar', 'aria-label': 'Main navigation', 'data-open': 'false' }, [
      brandNode(),
      h('div', { class: 'workspace-chip' }, [
        h('span', { class: 'avatar avatar-sm', 'aria-hidden': 'true', text: E2M.utils.getInitials(workspaceName) }),
        h('div', { class: 'meta' }, [h('strong', { text: workspaceName }), h('span', { text: roleLabel })]),
      ]),
      h('nav', { 'aria-label': 'Primary' }, [
        nav.some(function (n) { return ['dashboard', 'tasks', 'team', 'messages', 'reports', 'analytics'].indexOf(n.key) !== -1; }) ? h('div', { class: 'app-nav-group' }, [
          h('div', { class: 'app-nav-label', text: 'Work' }),
          h('div', { class: 'app-nav' }, nav.filter(function (n) { return ['dashboard', 'tasks', 'team', 'messages', 'reports', 'analytics'].indexOf(n.key) !== -1; }).map(navLink)),
        ]) : null,
        nav.some(function (n) { return ['organization', 'notifications', 'settings', 'profile'].indexOf(n.key) !== -1; }) ? h('div', { class: 'app-nav-group' }, [
          h('div', { class: 'app-nav-label', text: 'Account' }),
          h('div', { class: 'app-nav' }, nav.filter(function (n) { return ['organization', 'notifications', 'settings', 'profile'].indexOf(n.key) !== -1; }).map(navLink)),
        ]) : null,
      ]),
      h('div', { class: 'app-sidebar-foot', text: 'E2M · Evidence-based accountability' }),
    ]);

    /* Profile menu */
    const menuId = E2M.utils.uid('profile-menu');
    const accountItems = [h('div', { class: 'menu-head' }, [h('strong', { text: user.fullName || 'Your account' }), h('span', { text: user.email || '' })])];
    if (nav.some(function (item) { return item.key === 'profile'; })) accountItems.push(h('a', { class: 'menu-item', role: 'menuitem', href: './profile.html' }, [svg('profile'), h('span', { text: 'Profile' })]));
    if (nav.some(function (item) { return item.key === 'settings'; })) accountItems.push(h('a', { class: 'menu-item', role: 'menuitem', href: './settings.html' }, [svg('settings'), h('span', { text: 'Settings' })]));
    accountItems.push(h('div', { class: 'menu-sep', role: 'separator' }));
    accountItems.push(h('button', { class: 'menu-item danger', role: 'menuitem', type: 'button', on: { click: function () { E2M.auth.signOut(); } } }, [svg('logout'), h('span', { text: 'Sign out' })]));
    const profileMenu = h('div', { class: 'menu', id: menuId, role: 'menu', 'aria-label': 'Account' }, accountItems);
    profileMenu.hidden = true;
    const profileTrigger = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Account menu for ' + (user.fullName || 'you'), 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-menu-trigger': '', 'aria-controls': menuId }, [avatarNode(user, 'avatar-sm')]);
    const profileWrap = h('div', { class: 'profile-wrap' }, [profileTrigger, profileMenu]);
    E2M.events.on('profile:avatar-updated', function (event) {
      user.avatarPath = !!(event && event.detail && event.detail.avatarPath);
      profileTrigger.replaceChildren(avatarNode(user, 'avatar-sm'));
      if (typeof E2M.hydrateAvatars === 'function') E2M.hydrateAvatars(profileTrigger);
    });

    /* Page toolbar below the main navigation rail. */
    toggleEl = h('button', { class: 'icon-btn nav-toggle', type: 'button', 'aria-label': 'Open navigation', 'aria-controls': 'e2m-sidebar', 'aria-expanded': 'false', on: { click: function () { navOpen ? closeNav() : openNav(); } } }, [svg('menu')]);
    sidebarEl.insertBefore(toggleEl, sidebarEl.querySelector('nav'));
    /* ---- Workspace search: pages/features + tasks/people the role may see.
     * Relative hrefs throughout, so results work at the server root and under
     * the GitHub Pages subpath /E2M.v1.2/public/. Demo hosting (no server)
     * searches clearly-labelled demo records instead of calling the API. ---- */
    const searchDemo = /(^|\.)github\.io$/i.test(window.location.hostname)
      || window.E2M_DEMO === true || /[?&]demo(=1)?(&|$)/.test(window.location.search);
    const navKeys = new Set(nav.map(function (n) { return n.key; }));
    const FEATURE_INDEX = [
      { title: 'New task', sub: 'Create and assign work', href: './tasks.html', icon: 'tasks', requires: 'tasks', keywords: 'create add assign task' },
      { title: 'Review queue', sub: 'Approve or request changes', href: './review.html', icon: 'reports', requires: 'tasks', keywords: 'approve review evidence submitted' },
      { title: 'Task evidence', sub: 'Proof attached to tasks', href: './tasks.html', icon: 'tasks', requires: 'tasks', keywords: 'evidence proof attachment upload' },
      { title: 'Invite a member', sub: 'Workspace invitation', href: './organization.html', icon: 'organization', requires: 'organization', keywords: 'invite employee member join' },
      { title: 'Export report (CSV)', sub: 'Download task report', href: './reports.html', icon: 'reports', requires: 'reports', keywords: 'export csv download report' },
      { title: 'Terms of Service', sub: 'Legal', href: './terms.html', icon: 'reports', requires: null, keywords: 'legal terms' },
      { title: 'Privacy Policy', sub: 'Legal', href: './privacy.html', icon: 'reports', requires: null, keywords: 'legal privacy data' },
      { title: 'Cookie Policy', sub: 'Legal', href: './cookies.html', icon: 'reports', requires: null, keywords: 'legal cookies' },
      { title: 'Security', sub: 'Legal', href: './security.html', icon: 'reports', requires: null, keywords: 'legal security' },
      { title: 'Data Processing Addendum', sub: 'Legal', href: './dpa.html', icon: 'reports', requires: null, keywords: 'legal dpa data processing' },
      { title: 'Acceptable Use', sub: 'Legal', href: './acceptable-use.html', icon: 'reports', requires: null, keywords: 'legal acceptable use' },
      { title: 'Copyright', sub: 'Legal', href: './copyright.html', icon: 'reports', requires: null, keywords: 'legal copyright' },
    ];
    const pageIndex = nav.map(function (n) {
      return { group: 'Pages', title: n.label, sub: 'Page', href: n.href, icon: n.icon, keywords: n.key };
    }).concat(FEATURE_INDEX
      .filter(function (f) { return !f.requires || navKeys.has(f.requires); })
      .map(function (f) {
        return { group: f.sub === 'Legal' ? 'Legal' : 'Features', title: f.title, sub: f.sub, href: f.href, icon: f.icon, keywords: f.keywords };
      }));

    let searchDataPromise = null;
    function demoSearchData() {
      const provided = window.E2M_DEMO_DATA || {};
      const tasks = Array.isArray(provided.tasks) ? provided.tasks : [
        { id: 'demo-1', title: 'Prepare weekly client report', status: 'in_progress', due_date: '' },
        { id: 'demo-2', title: 'Review new landing page copy', status: 'submitted_for_review', due_date: '' },
        { id: 'demo-3', title: 'Onboard new team member', status: 'assigned', due_date: '' },
      ];
      const people = Array.isArray(provided.people) ? provided.people : [
        { full_name: 'Demo Manager' }, { full_name: 'Demo Employee' },
      ];
      return { tasks: tasks, people: people, demo: true };
    }
    function loadSearchData() {
      if (searchDataPromise) return searchDataPromise;
      if (searchDemo || !E2M.api || !E2M.api.get) {
        searchDataPromise = Promise.resolve(demoSearchData());
        return searchDataPromise;
      }
      const pick = function (data, key) {
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data[key])) return data[key];
        return [];
      };
      searchDataPromise = Promise.allSettled([
        E2M.api.get('/tasks', { limit: 100 }),
        navKeys.has('team') || navKeys.has('messages') ? E2M.api.get('/workspace/people') : Promise.resolve(null),
      ]).then(function (results) {
        const tasks = results[0].status === 'fulfilled' ? pick(results[0].value && results[0].value.data, 'tasks') : [];
        const people = results[1].status === 'fulfilled' && results[1].value ? pick(results[1].value.data, 'people') : [];
        if (!tasks.length && !people.length && results[0].status === 'rejected') {
          searchDataPromise = null; /* retry next open; pages still searchable now */
        }
        return { tasks: tasks, people: people, demo: false };
      });
      return searchDataPromise;
    }
    function searchEntries(data) {
      const entries = pageIndex.slice();
      (data.tasks || []).forEach(function (task) {
        if (!task || !task.title) return;
        const bits = [data.demo ? 'Demo task' : 'Task'];
        if (task.status) bits.push(String(task.status).replace(/_/g, ' '));
        if (task.due_date) bits.push('due ' + task.due_date);
        entries.push({
          group: data.demo ? 'Demo tasks' : 'Tasks', title: String(task.title), sub: bits.join(' · '),
          href: './task.html?id=' + encodeURIComponent(task.id || ''), icon: 'tasks',
          keywords: String(task.status || ''),
        });
      });
      if (navKeys.has('team') || searchDemo) {
        (data.people || []).forEach(function (person) {
          const name = person && (person.full_name || person.fullName || person.name);
          if (!name) return;
          entries.push({
            group: data.demo ? 'Demo people' : 'People', title: String(name),
            sub: data.demo ? 'Demo person' : 'Team member', href: './team.html', icon: 'team', keywords: 'employee member person',
          });
        });
      }
      return entries;
    }
    const normalizeSearch = function (value) {
      return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    };
    function filterEntries(entries, query) {
      const q = normalizeSearch(query);
      if (!q) return entries.slice(0, 14);
      const tokens = q.split(/\s+/);
      return entries.map(function (entry) {
        const hay = normalizeSearch(entry.title + ' ' + entry.sub + ' ' + (entry.keywords || ''));
        if (!tokens.every(function (token) { return hay.includes(token); })) return null;
        const title = normalizeSearch(entry.title);
        const score = (title.startsWith(q) ? 0 : title.includes(q) ? 1 : 2);
        return { entry: entry, score: score };
      }).filter(Boolean)
        .sort(function (a, b) { return a.score - b.score; })
        .slice(0, 14)
        .map(function (r) { return r.entry; });
    }

    let searchOverlay = null;
    let searchInput = null;
    let searchResults = null;
    let searchActive = 0;
    let searchCurrent = [];
    let searchReturnFocus = null;
    function renderSearchResults(entries, query) {
      searchCurrent = entries;
      searchActive = entries.length ? 0 : -1;
      searchResults.textContent = '';
      if (!entries.length) {
        searchResults.appendChild(h('div', { class: 'e2m-search-empty', text: 'No results for “' + query + '”. Try a page, task or person name.' }));
        searchInput.removeAttribute('aria-activedescendant');
        return;
      }
      let lastGroup = null;
      entries.forEach(function (entry, i) {
        if (entry.group !== lastGroup) {
          lastGroup = entry.group;
          searchResults.appendChild(h('div', { class: 'e2m-search-group', text: entry.group }));
        }
        const item = h('button', {
          class: 'e2m-search-item' + (i === searchActive ? ' is-active' : ''),
          type: 'button', role: 'option', id: 'e2m-search-option-' + i,
          'aria-selected': String(i === searchActive),
        }, [
          svg(entry.icon),
          h('span', { class: 'e2m-search-item__text' }, [
            h('span', { class: 'e2m-search-item__title', text: entry.title }),
            h('span', { class: 'e2m-search-item__sub', text: entry.sub }),
          ]),
        ]);
        item.addEventListener('click', function () { goToSearchEntry(entry); });
        item.addEventListener('pointermove', function () { setSearchActive(i); });
        searchResults.appendChild(item);
      });
      searchInput.setAttribute('aria-activedescendant', 'e2m-search-option-0');
    }
    function setSearchActive(index) {
      if (!searchCurrent.length) return;
      searchActive = (index + searchCurrent.length) % searchCurrent.length;
      searchResults.querySelectorAll('.e2m-search-item').forEach(function (el, i) {
        el.classList.toggle('is-active', i === searchActive);
        el.setAttribute('aria-selected', String(i === searchActive));
        if (i === searchActive) el.scrollIntoView({ block: 'nearest' });
      });
      searchInput.setAttribute('aria-activedescendant', 'e2m-search-option-' + searchActive);
    }
    function goToSearchEntry(entry) {
      closeSearch(false);
      window.location.href = entry.href;
    }
    function closeSearch(returnFocus) {
      if (!searchOverlay || searchOverlay.hidden) return;
      searchOverlay.hidden = true;
      if (returnFocus !== false && searchReturnFocus) searchReturnFocus.focus({ preventScroll: true });
    }
    function buildSearchOverlay() {
      searchInput = h('input', {
        class: 'e2m-search-input', type: 'search', autocomplete: 'off', spellcheck: 'false',
        placeholder: 'Search pages, tasks and people…', 'aria-label': 'Search workspace',
        role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'e2m-search-results',
        'aria-autocomplete': 'list',
      });
      searchResults = h('div', { class: 'e2m-search-results', id: 'e2m-search-results', role: 'listbox', 'aria-label': 'Search results' });
      const escButton = h('button', { class: 'e2m-search-esc', type: 'button', 'aria-label': 'Close search', text: 'esc', on: { click: function () { closeSearch(); } } });
      const box = h('div', { class: 'e2m-search-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Search workspace' }, [
        h('div', { class: 'e2m-search-head' }, [svg('search'), searchInput, escButton]),
        searchResults,
        h('div', { class: 'e2m-search-foot' }, [
          h('span', {}, [h('kbd', { text: '↑' }), ' ', h('kbd', { text: '↓' }), ' navigate']),
          h('span', {}, [h('kbd', { text: 'Enter' }), ' open']),
          h('span', {}, [h('kbd', { text: 'Esc' }), ' close']),
          searchDemo ? h('span', { text: 'Demo data' }) : null,
        ]),
      ]);
      searchOverlay = h('div', { class: 'e2m-search-overlay' }, [box]);
      searchOverlay.hidden = true;
      searchOverlay.addEventListener('pointerdown', function (event) {
        if (event.target === searchOverlay) closeSearch();
      });
      searchInput.addEventListener('input', function () {
        loadSearchData().then(function (data) {
          renderSearchResults(filterEntries(searchEntries(data), searchInput.value), searchInput.value);
        });
      });
      searchInput.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowDown') { event.preventDefault(); setSearchActive(searchActive + 1); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setSearchActive(searchActive - 1); }
        else if (event.key === 'Enter') {
          event.preventDefault();
          if (searchCurrent[searchActive]) goToSearchEntry(searchCurrent[searchActive]);
        } else if (event.key === 'Escape') { event.preventDefault(); closeSearch(); }
      });
      document.body.appendChild(searchOverlay);
    }
    const openSearch = function () {
      if (typeof o.onSearch === 'function') return o.onSearch();
      E2M.events.emit('search:open');
      if (!searchOverlay) buildSearchOverlay();
      searchReturnFocus = document.activeElement;
      searchOverlay.hidden = false;
      searchInput.value = '';
      renderSearchResults(filterEntries(pageIndex, ''), '');
      loadSearchData().then(function (data) {
        if (!searchOverlay.hidden) {
          renderSearchResults(filterEntries(searchEntries(data), searchInput.value), searchInput.value);
        }
      });
      searchInput.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', function (event) {
      const target = event.target;
      const typing = target && (target.isContentEditable
        || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || ''));
      if (typing || (searchOverlay && !searchOverlay.hidden)) return;
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        openSearch();
      } else if ((event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 'k') {
        event.preventDefault();
        openSearch();
      }
    });
    const searchEntry = h('button', { class: 'search-entry', type: 'button', 'aria-label': 'Search workspace', on: { click: openSearch } }, [svg('search'), h('span', { text: 'Search' }), h('kbd', { 'aria-hidden': 'true', text: '/' })]);
    const searchMobile = h('button', { class: 'icon-btn search-trigger-mobile', type: 'button', 'aria-label': 'Search workspace', on: { click: openSearch } }, [svg('search')]);
    const notifLink = h('a', { class: 'icon-btn', href: './notifications.html', 'aria-label': 'Notifications' }, [svg('notifications')]);
    if (!nav.some(function (item) { return item.key === 'notifications'; })) notifLink.hidden = true;

    const crumbs = renderBreadcrumbs(o.breadcrumbs);
    const titleEl = h('div', { class: 'topbar-page-title', text: o.title || '' });
    const isCollapsed = false;
    let shell = null;
    const languageToggle = h('button', { class: 'language-toggle language-toggle--app', type: 'button', 'data-language-toggle': '', 'aria-label': 'Switch language to Arabic', text: 'AR' });
    const topbar = h('header', { class: 'app-topbar' }, [
      h('div', { class: 'topbar-title' }, [crumbs, titleEl]),
      h('div', { class: 'topbar-actions' }, [searchEntry, searchMobile, languageToggle, notifLink, profileWrap]),
    ]);

    const main = h('main', { id: 'e2m-content', class: 'app-content', tabindex: '-1', 'data-page-root': '' });
    const col = h('div', { class: 'app-main-col' }, [status, topbar, main]);
    shell = h('div', { class: 'app-shell', 'data-collapsed': String(isCollapsed) }, [sidebarEl, col]);
    root.appendChild(skip);
    root.appendChild(shell);
    if (typeof E2M.hydrateAvatars === 'function') E2M.hydrateAvatars(root);
    if (!document.getElementById('e2m-assistant-styles')) {
      const overlayStyles = document.createElement('link');
      overlayStyles.id = 'e2m-assistant-styles';
      overlayStyles.rel = 'stylesheet';
      overlayStyles.href = './styles/assistant.css';
      document.head.appendChild(overlayStyles);
    }
    if (typeof E2M.mountAssistantWidget === 'function') E2M.mountAssistantWidget(root, { workspaceName: workspaceName });
    /* Light mode only (Omar, 2026-12-30): no theme switching in the app shell. */
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.setAttribute('data-theme-mode', 'light');
    if (E2M.theme) E2M.theme.apply('light');
    if (E2M.i18n && E2M.i18n.refresh) E2M.i18n.refresh();

    window.addEventListener('offline', function () { showOfflineStatus(false); E2M.ui.toast('Connection lost.', 'warn'); });
    window.addEventListener('online', function () { showOfflineStatus(true); E2M.ui.toast('Back online.', 'ok'); });
    if (!navigator.onLine) showOfflineStatus(false);

    E2M.ui.initAll(root);
    const titleSetter = function (title, crumbsItems) {
      titleEl.textContent = title || '';
      document.title = (title ? title + ' · ' : '') + 'E2M';
      const next = renderBreadcrumbs(crumbsItems);
      const existing = topbar.querySelector('.breadcrumbs');
      if (existing) existing.replaceWith(next || h('span'));
      else if (next) topbar.querySelector('.topbar-title').insertBefore(next, titleEl);
    };
    const setActivePage = function (activePage) {
      root.querySelectorAll('[data-nav]').forEach(function (link) {
        if (link.getAttribute('data-nav') === activePage) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    };
    const showPage = function (routeId, activePage, title, crumbsItems) {
      const key = String(routeId || activePage || 'dashboard');
      let view = pageViews.get(key);
      if (!view) {
        view = document.createElement('section');
        view.className = 'e2m-route-view';
        view.setAttribute('data-route-view', key);
        view.setAttribute('aria-label', title || key);
        main.appendChild(view);
        pageViews.set(key, view);
      }
      const changed = activeView !== view;
      if (changed && activeView) {
        const previousKey = activeView.getAttribute('data-route-view') || '';
        E2M.events.emit('route:deactivate', {
          routeId: previousKey,
          activePage: previousKey.split(':')[0],
          key: previousKey,
          nextRouteId: key
        }, root);
      }
      pageViews.forEach(function (candidate, candidateKey) {
        candidate.hidden = candidateKey !== key;
      });
      activeView = view;
      setActivePage(activePage || key.split(':')[0]);
      titleSetter(title || '', crumbsItems);
      if (changed && E2M.motion) E2M.motion.pageEnter(view);
      E2M.events.emit('route:shown', { routeId: key, activePage: activePage || key.split(':')[0] }, root);
      return view;
    };
    document.title = (o.title ? o.title + ' · ' : '') + 'E2M';
    E2M.motion.pageEnter(main);
    E2M.events.emit('shell:ready', { activePage: o.activePage }, root);

    const shellRef = {
      /** Main content container. Part 3 renders page content here. */
      main: main,
      /** The #e2m-app root. */
      root: root,
      /** Sidebar <aside> and its open/close helpers. */
      sidebar: sidebarEl,
      openNav: openNav,
      closeNav: closeNav,
      /** Top header, toggle button and profile menu wrapper. */
      header: topbar,
      /** Toast, modal and drawer containers are created on demand by E2M.ui. */
      toastRoot: document.getElementById('e2m-toast-root'),
      overlayRoot: document.getElementById('e2m-overlay-root'),
      /** Signed-in user and membership as returned by GET /api/v1/me. */
      user: user,
      membership: membership,
      permissions: Object.assign({}, me.permissions || {}),
      departmentPermissions: Object.assign({}, me.departmentPermissions || {}),
      permissionCatalogVersion: catalog ? catalog.version : null,
      navItems: nav,
      setTitle: titleSetter,
      setActivePage: setActivePage,
      showPage: showPage,
      get activePageView() { return activeView; },
      pageViews: pageViews,
      /** Entry point for a Part 3 page to show a loading state for the whole content area. */
      setLoading: function (state) { E2M.ui.setLoading(main, state); },
    };
    window.__E2M_ACTIVE_SHELL = shellRef;
    return shellRef;
  };
})();
