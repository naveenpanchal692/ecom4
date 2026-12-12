document.addEventListener('DOMContentLoaded', () => {
  const SESSION_KEY = 'michin_active_user';

  let activeUser = null;
  try {
    activeUser = JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    activeUser = null;
  }

  function escapeHtml(val) {
    return String(val ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function getInitials(nameStr, fallbackUser = 'M') {
    const clean = String(nameStr || fallbackUser || 'M').trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return (parts[0] || 'M').slice(0, 2).toUpperCase();
  }

  // 1. Purana "My Profile" link fix (wapas add kiya)
  document.querySelectorAll('a').forEach((link) => {
    const text = (link.textContent || '').trim().toLowerCase();
    const href = (link.getAttribute('href') || '').trim();
    if (text === 'my profile' || href === 'profile.html' || href === './profile.html') {
      link.setAttribute('href', 'profile.html');
    }
  });

  if (activeUser && (activeUser.username || activeUser.email)) {
    const displayName = activeUser.name || activeUser.username || activeUser.email;
    const initials = getInitials(displayName, activeUser.username || activeUser.email);

    // 2. Purana avatar, name, email sync (wapas add kiya)
    document.querySelectorAll('[data-user-avatar], .user-avatar, .profile-avatar, #navAvatar').forEach((el) => {
      if (activeUser.profileImg) {
        el.innerHTML = `<img src="${escapeHtml(activeUser.profileImg)}" alt="${escapeHtml(displayName)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
      } else {
        el.textContent = initials;
      }
    });

    document.querySelectorAll('[data-user-name], #navUserName, .dropdown-user-name').forEach((el) => {
      el.textContent = displayName;
    });

    document.querySelectorAll('[data-user-email], #navUserEmail, .dropdown-user-email').forEach((el) => {
      el.textContent = activeUser.email || '';
    });

    // 3. Orders page ke #navUserArea ke liye clean single-line pill
    const navUserArea = document.getElementById('navUserArea');
    if (navUserArea) {
      navUserArea.innerHTML = `
        <a href="profile.html" style="display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;border:1px solid #2b1914;background:#fff;color:#2b1914;font-size:0.86rem;font-weight:600;white-space:nowrap;">
          <span style="width:22px;height:22px;border-radius:50%;background:#2b1914;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:0.7rem;font-weight:700;flex-shrink:0;">${escapeHtml(initials)}</span>
          <span>${escapeHtml(displayName)}</span>
        </a>
        <button type="button" id="navLogoutBtn" style="padding:7px 12px;border-radius:999px;border:1px solid #d6ccc1;background:#f8f4ef;color:#2b1914;font-size:0.85rem;font-weight:600;cursor:pointer;white-space:nowrap;">Logout</button>
      `;
    }
  }

  // 4. Purana + Naya Logout button handler
  document.querySelectorAll('[data-logout], #logoutBtn, #signOutBtn, #navLogoutBtn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      localStorage.removeItem(SESSION_KEY);
      window.location.href = 'auth.html';
    });
  });
});