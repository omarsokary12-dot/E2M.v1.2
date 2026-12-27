const safeLink = (l) => { try { const u = new URL(l || '#', location.href); return u.origin === location.origin && ['http:', 'https:'].includes(u.protocol) ? u.pathname + u.search + u.hash : '#'; } catch (_) { return '#'; } };
window.E2MPages = window.E2MPages || {};
window.E2MPages['notifications'] = async function () {
  const s = await E2M.shell('notifications', { title: 'Notifications' });
  if (!s) return;
  const el = s.page;
  el.innerHTML = `
    <header class="page-head notification-page-head reveal">
      <div><span class="notification-kicker">YOUR UPDATES</span><h1>Notifications</h1><p>Important task assignments, reviews and workspace updates in one place.</p></div>
      <button class="btn btn-ghost" type="button" id="all">Mark all as read</button>
    </header>
    <section class="notification-center reveal" aria-label="Notification center">
      <div class="notification-toolbar"><div class="notification-filter" role="group" aria-label="Filter notifications">
        <button type="button" class="is-active" data-filter="all" aria-pressed="true">All</button>
        <button type="button" data-filter="unread" aria-pressed="false">Unread</button>
      </div><p class="notification-count" id="notification-count" aria-live="polite">Loading updates…</p></div>
      <div id="list" class="notification-list" aria-live="polite">${E2M.skeleton(4, 72)}</div>
    </section>
    <section class="notification-preferences card reveal">
      <div><span class="notification-kicker">PREFERENCES</span><h2>Choose how updates reach you</h2><p class="muted small">Email delivery is available when your company enables it.</p></div>
      <div class="notification-preference-controls"><label class="check"><input type="checkbox" id="pref-in" checked /> <span>Show in E2M</span></label><label class="check"><input type="checkbox" id="pref-mail" /> <span>Email me (when enabled)</span></label><button class="btn btn-soft btn-sm" id="pref-save" type="button">Save preferences</button></div>
    </section>`;
  E2M.reveal(el);
  let items = [];
  let currentFilter = 'all';
  const count = el.querySelector('#notification-count');
  const box = el.querySelector('#list');
  const icons = { task_assigned: '✓', submitted_for_review: '↗', review_decision: '◎', message: '✉', file: '↥', deadline: '◷' };
  const typeLabel = (kind) => ({ task_assigned: 'TASK ASSIGNED', submitted_for_review: 'REVIEW', review_decision: 'TASK UPDATE', message: 'MESSAGE', file: 'FILE UPDATE', deadline: 'DEADLINE' })[kind] || 'WORKSPACE UPDATE';
  const render = () => {
    const unreadCount = items.filter((n) => !n.read_at).length;
    const visible = currentFilter === 'unread' ? items.filter((n) => !n.read_at) : items;
    count.textContent = unreadCount ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}` : 'You are all caught up';
    const allButton = el.querySelector('#all');
    allButton.disabled = unreadCount === 0;
    if (!visible.length) {
      box.innerHTML = E2M.empty(currentFilter === 'unread' ? 'No unread updates' : 'Nothing new right now', currentFilter === 'unread' ? 'You have read all your notifications.' : 'New assignments and workspace updates will appear here.');
      return;
    }
    box.innerHTML = `<ul class="notification-cards">${visible.map((n) => {
      const href = safeLink(n.link);
      const icon = icons[n.kind] || '✦';
      const title = E2M.esc(n.title || 'Workspace update');
      const destination = href !== '#' ? `<a class="notification-open" href="${E2M.esc(href)}">Open update <span aria-hidden="true">→</span></a>` : '';
      const markRead = n.read_at ? '' : `<button class="notification-read" type="button" data-read="${E2M.esc(n.id)}">Mark as read</button>`;
      return `<li class="notification-card${n.read_at ? '' : ' is-unread'}">
        <span class="notification-icon" aria-hidden="true">${icon}</span>
        <div class="notification-content"><div class="notification-meta"><span>${typeLabel(n.kind)}</span><time datetime="${E2M.esc(n.created_at || '')}">${E2M.esc(E2M.relTime(n.created_at))}</time></div>
          ${href !== '#' ? `<a class="notification-title" href="${E2M.esc(href)}">${title}</a>` : `<strong class="notification-title">${title}</strong>`}
          ${n.body ? `<p>${E2M.esc(n.body)}</p>` : ''}<div class="notification-actions">${destination}${markRead}</div>
        </div>${n.read_at ? '' : '<span class="notification-unread-dot" aria-label="Unread"></span>'}
      </li>`;
    }).join('')}</ul>`;
  };
  const load = async () => {
    box.innerHTML = E2M.skeleton(4, 72);
    try { const r = await E2M.get('/notifications?limit=60'); items = Array.isArray(r.items) ? r.items : []; render(); }
    catch (err) { E2M.showError(box, err.message); }
  };
  el.addEventListener('click', async (e) => {
    const read = e.target.closest('[data-read]');
    if (read) { read.disabled = true; try { await E2M.post('/notifications/read', { ids: [read.dataset.read] }); await load(); } catch (err) { read.disabled = false; E2M.toast(err.message, 'error'); } return; }
    const filter = e.target.closest('[data-filter]');
    if (filter) { currentFilter = filter.dataset.filter; el.querySelectorAll('[data-filter]').forEach((b) => { const active = b.dataset.filter === currentFilter; b.classList.toggle('is-active', active); b.setAttribute('aria-pressed', String(active)); }); render(); }
  });
  el.querySelector('#all').addEventListener('click', async () => {
    try { await E2M.post('/notifications/read', { all: true }); E2M.toast('All notifications marked as read.'); await load(); }
    catch (err) { E2M.toast(err.message, 'error'); }
  });
  el.querySelector('#pref-save').addEventListener('click', async () => {
    try { await E2M.put('/notifications/preferences', { inApp: el.querySelector('#pref-in').checked, email: el.querySelector('#pref-mail').checked }); E2M.toast('Preferences saved.'); }
    catch (err) { E2M.toast(err.message, 'error'); }
  });
  const p = await E2M.get('/notifications/preferences').catch(() => null);
  if (p) { el.querySelector('#pref-in').checked = p.in_app; el.querySelector('#pref-mail').checked = p.email; }
  await load();
};
