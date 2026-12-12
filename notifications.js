(() => {
  const SESSION_KEY = 'michin_active_user';
  const NOTIF_PREFIX = 'michin_notifications_v1_';
  const SEEN_PRODUCTS_PREFIX = 'michin_seen_products_v1_';

  function escapeHtml(val) {
    return String(val ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function getActiveUser() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && (parsed.email || parsed.username) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function getUserHandle(user = getActiveUser()) {
    const raw = (user && (user.username || user.email)) || 'guest';
    return String(raw).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '_');
  }

  function getNotifStorageKey(user = getActiveUser()) {
    return `${NOTIF_PREFIX}${getUserHandle(user)}`;
  }

  function getSeenProductsKey(user = getActiveUser()) {
    return `${SEEN_PRODUCTS_PREFIX}${getUserHandle(user)}`;
  }

  function readNotifications(user = getActiveUser()) {
    try {
      const parsed = JSON.parse(localStorage.getItem(getNotifStorageKey(user)) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveNotifications(list, user = getActiveUser()) {
    localStorage.setItem(getNotifStorageKey(user), JSON.stringify(list.slice(0, 40)));
    updateBellBadge();
    renderPanelList();
  }

  function formatTimeLabel(isoStr) {
    try {
      const dt = new Date(isoStr);
      if (Number.isNaN(dt.getTime())) return '';
      return dt.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return '';
    }
  }

  function pushNotification({ type = 'info', title, message, dedupeKey = '', user = null }) {
    const targetUser = user || getActiveUser();
    if (!targetUser) return null;

    const list = readNotifications(targetUser);
    if (dedupeKey && list.some((n) => n.dedupeKey === dedupeKey)) {
      return null;
    }

    const item = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      title: String(title || 'Notification').trim(),
      message: String(message || '').trim(),
      dedupeKey: String(dedupeKey || ''),
      createdAt: new Date().toISOString(),
      read: false
    };

    saveNotifications([item, ...list], targetUser);
    return item;
  }

  function checkNewCatalogItems() {
    const user = getActiveUser();
    if (!user) return;

    const catalog = Array.isArray(window.MICHIN_CATALOG) ? window.MICHIN_CATALOG : [];
    if (!catalog.length) return;

    let seenIds = [];
    try {
      seenIds = JSON.parse(localStorage.getItem(getSeenProductsKey(user)) || '[]');
      if (!Array.isArray(seenIds)) seenIds = [];
    } catch (_) {
      seenIds = [];
    }

    const currentIds = catalog
      .map((p, idx) => String(p.id || p.slug || p.name || `item_${idx}`).trim().toLowerCase())
      .filter(Boolean);

    if (!seenIds.length) {
      localStorage.setItem(getSeenProductsKey(user), JSON.stringify(currentIds));
      return;
    }

    let addedAny = false;
    catalog.forEach((p, idx) => {
      const pid = String(p.id || p.slug || p.name || `item_${idx}`).trim().toLowerCase();
      if (!pid || seenIds.includes(pid)) return;

      seenIds.push(pid);
      addedAny = true;

      const priceText = p.price ? ` · ₹${Number(String(p.price).replace(/[^\d.]/g, '')).toLocaleString('en-IN')}` : '';
      pushNotification({
        type: 'launch',
        title: 'New Item Launched',
        message: `${p.name || 'New Arrival'}${priceText} is now live in the Michin collection.`,
        dedupeKey: `launch_${pid}`,
        user
      });
    });

    if (addedAny) {
      localStorage.setItem(getSeenProductsKey(user), JSON.stringify(seenIds));
    }
  }

  function findBellButton() {
    return (
      document.querySelector('[data-notif-bell]') ||
      document.getElementById('notifBellBtn') ||
      document.getElementById('notificationBtn') ||
      Array.from(document.querySelectorAll('button, a')).find((el) => {
        const label = `${el.getAttribute('aria-label') || ''} ${el.title || ''} ${el.id || ''} ${el.className || ''}`.toLowerCase();
        return label.includes('notif') || label.includes('bell');
      })
    );
  }

  function updateBellBadge() {
    const user = getActiveUser();
    const list = user ? readNotifications(user) : [];
    const unreadCount = list.filter((n) => !n.read).length;

    const bell = findBellButton();
    if (!bell) return;

    let badge =
      bell.querySelector('.notif-badge, .badge, [data-notif-count]') ||
      document.getElementById('notifBadgeCount');

    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'mch-notif-badge';
      if (getComputedStyle(bell).position === 'static') {
        bell.style.position = 'relative';
      }
      bell.appendChild(badge);
    }

    if (unreadCount > 0) {
      badge.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
      badge.style.display = 'inline-flex';
    } else {
      badge.textContent = '0';
      badge.style.display = 'none';
    }
  }

  function ensurePanelExists() {
    if (document.getElementById('mchNotifPanel')) return;

    const style = document.createElement('style');
    style.id = 'mchNotifStyle';
    style.textContent = `
      .mch-notif-badge {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 17px;
        height: 17px;
        padding: 0 4px;
        border-radius: 999px;
        background: #dc2626;
        color: #fff;
        font-size: 10.5px;
        font-weight: 700;
        align-items: center;
        justify-content: center;
        line-height: 1;
        pointer-events: none;
      }
      #mchNotifPanel {
        position: fixed;
        top: 68px;
        right: 24px;
        width: 340px;
        max-width: calc(100vw - 24px);
        max-height: 440px;
        background: #fff;
        color: #18181b;
        border: 1px solid #e4e4e7;
        border-radius: 14px;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.16);
        display: none;
        flex-direction: column;
        overflow: hidden;
        z-index: 2147483646;
      }
      #mchNotifPanel.open {
        display: flex;
      }
      .mch-np-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 14px;
        border-bottom: 1px solid #ececef;
      }
      .mch-np-head strong {
        font-size: 14.5px;
      }
      .mch-np-actions {
        display: flex;
        gap: 8px;
      }
      .mch-np-link {
        border: none;
        background: none;
        color: #52525b;
        font-size: 12px;
        cursor: pointer;
        padding: 2px 4px;
      }
      .mch-np-link:hover {
        color: #18181b;
        text-decoration: underline;
      }
      .mch-np-body {
        overflow-y: auto;
        padding: 10px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .mch-np-item {
        border: 1px solid #ececef;
        border-radius: 10px;
        padding: 10px 12px;
        background: #fafafa;
        font-size: 13px;
      }
      .mch-np-item.unread {
        background: #fff7ed;
        border-color: #fed7aa;
      }
      .mch-np-top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        align-items: center;
      }
      .mch-np-time {
        font-size: 11px;
        color: #71717a;
      }
      .mch-np-msg {
        margin-top: 4px;
        color: #3f3f46;
        line-height: 1.4;
      }
    `;
    (document.head || document.documentElement).appendChild(style);

    const panel = document.createElement('div');
    panel.id = 'mchNotifPanel';
    panel.innerHTML = `
      <div class="mch-np-head">
        <strong>Notifications</strong>
        <div class="mch-np-actions">
          <button type="button" class="mch-np-link" id="mchNotifMarkReadBtn">Mark all read</button>
          <button type="button" class="mch-np-link" id="mchNotifClearBtn">Clear</button>
        </div>
      </div>
      <div class="mch-np-body" id="mchNotifList"></div>
    `;
    document.body.appendChild(panel);

    document.getElementById('mchNotifMarkReadBtn').addEventListener('click', () => {
      const user = getActiveUser();
      if (!user) return;
      const updated = readNotifications(user).map((n) => ({ ...n, read: true }));
      saveNotifications(updated, user);
    });

    document.getElementById('mchNotifClearBtn').addEventListener('click', () => {
      const user = getActiveUser();
      if (!user) return;
      saveNotifications([], user);
    });
  }

  function renderPanelList() {
    const listEl = document.getElementById('mchNotifList');
    if (!listEl) return;

    const user = getActiveUser();
    if (!user) {
      listEl.innerHTML = '<p style="margin:8px;font-size:13px;color:#52525b;">Sign in to see your account notifications.</p>';
      return;
    }

    const list = readNotifications(user);
    if (!list.length) {
      listEl.innerHTML = '<p style="margin:8px;font-size:13px;color:#52525b;">No notifications yet.</p>';
      return;
    }

    listEl.innerHTML = list
      .map(
        (n) => `
          <div class="mch-np-item ${n.read ? '' : 'unread'}">
            <div class="mch-np-top">
              <strong>${escapeHtml(n.title)}</strong>
              <span class="mch-np-time">${escapeHtml(formatTimeLabel(n.createdAt))}</span>
            </div>
            <div class="mch-np-msg">${escapeHtml(n.message)}</div>
          </div>
        `
      )
      .join('');
  }

  function togglePanel() {
    ensurePanelExists();
    const panel = document.getElementById('mchNotifPanel');
    if (!panel) return;
    const willOpen = !panel.classList.contains('open');
    panel.classList.toggle('open', willOpen);
    if (willOpen) {
      renderPanelList();
      const user = getActiveUser();
      if (user) {
        const marked = readNotifications(user).map((n) => ({ ...n, read: true }));
        setTimeout(() => saveNotifications(marked, user), 600);
      }
    }
  }

  document.addEventListener(
    'click',
    (e) => {
      const bell = findBellButton();
      if (bell && (e.target === bell || bell.contains(e.target))) {
        e.preventDefault();
        e.stopPropagation();
        togglePanel();
        return;
      }

      const panel = document.getElementById('mchNotifPanel');
      if (panel && panel.classList.contains('open') && !panel.contains(e.target)) {
        panel.classList.remove('open');
      }
    },
    true
  );

  window.MichinNotifications = {
    push: pushNotification,
    notifyAccountCreated: (user) =>
      pushNotification({
        type: 'register',
        title: 'Account Created',
        message: `Welcome to Michin, ${(user && (user.name || user.username)) || 'Member'}! Your account is ready.`,
        dedupeKey: `acct_created_${getUserHandle(user)}`,
        user
      }),
    notifyLoggedIn: (user) =>
      pushNotification({
        type: 'login',
        title: 'Signed In',
        message: `You signed in to your Michin account (${(user && (user.email || user.username)) || ''}).`,
        user
      }),
    notifyPasswordChanged: (user) =>
      pushNotification({
        type: 'password',
        title: 'Password Changed',
        message: 'Your account password was updated successfully.',
        user
      }),
    notifyOrderPlaced: (orderId, total, user) =>
      pushNotification({
        type: 'order',
        title: 'Order Placed',
        message: `Order #${orderId} (₹${Number(total || 0).toLocaleString('en-IN')}) has been received.`,
        dedupeKey: `order_${orderId}`,
        user
      }),
    refresh: () => {
      checkNewCatalogItems();
      updateBellBadge();
      renderPanelList();
    }
  };

  function init() {
    ensurePanelExists();
    checkNewCatalogItems();
    updateBellBadge();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();