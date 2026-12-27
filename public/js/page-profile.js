window.E2MPages = window.E2MPages || {};
window.E2MPages['profile'] = async function () {
  const s = await E2M.shell('profile', { title: 'Profile' });
  if (!s) return;
  const el = s.page;
  let p = await E2M.get('/profile');
  const mine = E2M.me;
  const render = () => {
    el.innerHTML = `
      <header class="page-head reveal"><div><h1>Your profile</h1><p>How teammates see you in E2M.</p></div></header>
      <div class="grid g-main">
        <section class="card reveal">
          <form id="pf" novalidate>
            <div class="alert" id="perr" role="alert"></div><div class="alert alert-ok" id="pok" role="status"></div>
            <div class="field"><label for="pname">Full name</label><input id="pname" maxlength="120" value="${E2M.esc(p.full_name)}" required /></div>
            <div class="field"><span class="label">Email</span><input value="${E2M.esc(p.email)}" disabled aria-describedby="email-h" /><span class="hint" id="email-h">Contact your owner to change your company email.</span></div>
            <button class="btn" type="submit">Save changes</button>
          </form>
        </section>
        <aside class="stack">
          <section class="card reveal" style="text-align:center">
            <span class="avatar avatar-lg av-${E2M.hueOf(p.id)}" id="big-avatar">${p.avatar_path ? `<span class="avatar-fallback">${E2M.esc(E2M.initials(p.full_name, p.email))}</span><img alt="" width="96" height="96" data-avatar-self="true" hidden />` : E2M.esc(E2M.initials(p.full_name, p.email))}</span>
            <h2 style="margin-top:.75rem">${E2M.esc(p.full_name)}</h2>
            <p class="muted small">${E2M.esc(mine.jobTitle || 'No job title yet')}${mine.department ? ' · ' + E2M.esc(mine.department) : ''}</p>
            <div style="margin-top:.5rem">${E2M.badge(mine.role)}</div>
            <form id="af" style="margin-top:1rem;text-align:start" novalidate>
              <label for="afile" class="label">Change photo</label>
              <div class="profile-file-picker"><label class="profile-file-button" for="afile"><span aria-hidden="true">＋</span> Choose a new photo</label><span class="profile-file-name" data-file-name>No file chosen</span><input id="afile" class="profile-file-input" type="file" accept="image/jpeg,image/png,image/webp" /></div>
              <div class="alert" id="aerr" role="alert"></div>
              <button class="btn btn-soft btn-block" type="submit" style="margin-top:.5rem">Upload photo</button>
            </form>
          </section>
        </aside>
      </div>`;
    E2M.reveal(el);
    E2M.hydrateAvatars(el);
    el.querySelector('#pf').addEventListener('submit', async (e) => {
      e.preventDefault();
      E2M.hideAlert(el.querySelector('#perr')); E2M.hideAlert(el.querySelector('#pok'));
      try {
        p = await E2M.patch('/profile', { fullName: el.querySelector('#pname').value.trim() });
        E2M.showOk(el.querySelector('#pok'), 'Profile saved.');
        document.querySelector('#me-name') && (document.querySelector('#me-name').textContent = p.email);
      } catch (err) { E2M.showError(el.querySelector('#perr'), err.message); }
    });
    el.querySelector('#afile').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      const label = el.querySelector('[data-file-name]');
      if (label) label.textContent = file ? file.name : 'No file chosen';
      if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) return;
      try {
        const previewUrl = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
        let image = el.querySelector('#big-avatar img[data-avatar-self="true"]');
        if (!image) {
          const avatarHost = el.querySelector('#big-avatar');
          if (!avatarHost.querySelector('.avatar-fallback')) {
            const fallback = document.createElement('span');
            fallback.className = 'avatar-fallback';
            fallback.textContent = E2M.initials(p.full_name, p.email);
            avatarHost.replaceChildren(fallback);
          }
          image = document.createElement('img');
          image.alt = '';
          image.width = 96; image.height = 96;
          image.dataset.avatarSelf = 'true';
          avatarHost.appendChild(image);
        }
        image.src = previewUrl; image.hidden = false;
        const fallback = el.querySelector('#big-avatar .avatar-fallback');
        if (fallback) fallback.hidden = true;
      } catch (_) { E2M.showError(el.querySelector('#aerr'), 'Could not preview this image.'); }
    });
    el.querySelector('#af').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = el.querySelector('#afile').files[0];
      if (!f) return E2M.showError(el.querySelector('#aerr'), 'Choose an image first.');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return E2M.showError(el.querySelector('#aerr'), 'Use a JPG, PNG or WebP image.');
      if (f.size > 2 * 1024 * 1024) return E2M.showError(el.querySelector('#aerr'), 'The photo must be 2 MB or smaller.');
      const btn = e.submitter; E2M.busy(btn, true);
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('The selected image could not be read.'));
          reader.readAsDataURL(f);
        });
        await E2M.post('/profile/avatar', { dataUrl });
        p = await E2M.get('/profile');
        if (E2M.invalidateAvatar) { E2M.invalidateAvatar('__self__'); E2M.invalidateAvatar(p.id); }
        render();
        if (E2M.hydrateAvatars) E2M.hydrateAvatars(document);
        E2M.events.emit('profile:avatar-updated', { avatarPath: p.avatar_path });
        E2M.toast('Photo updated.');
      } catch (err) {
        if (E2M.invalidateAvatar) E2M.invalidateAvatar('__self__');
        render();
        E2M.showError(el.querySelector('#aerr'), err.message || 'Photo upload failed. Please try again.');
      }
    });
  };
  render();
};
