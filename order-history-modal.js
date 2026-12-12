(() => {
  const SESSION_KEY = 'michin_active_user';
  const ORDERS_PREFIX = 'michinOrders_v1_';
  const APPS_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbw2dtmwQtTaKspek88OgvDi6Z-5rqekzj_KVQv031kZ2zU7A_HhP3RzI3ZpcnWQ8FhSVA/exec';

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

  function getLocalOrdersKey(user) {
    const handle = String((user && (user.username || user.email)) || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '_');
    return handle ? `${ORDERS_PREFIX}${handle}` : '';
  }

  function readLocalOrders(user) {
    const key = getLocalOrdersKey(user);
    if (!key) return [];
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function formatOrderItems(ord) {
    if (ord.itemsSummary) return String(ord.itemsSummary);
    if (Array.isArray(ord.items) && ord.items.length) {
      let totalQty = 0;
      const lines = ord.items.map((it, idx) => {
        const qty = Math.max(1, parseInt(it.qty || it.quantity || 1, 10) || 1);
        const size = String(it.size || 'M').toUpperCase();
        const price = Number(it.unitPrice || it.price || 0);
        totalQty += qty;
        return `${idx + 1}. ${it.title || it.name || 'Item'} | Size: ${size} | Qty: ${qty} | ₹${(price * qty).toLocaleString('en-IN')}`;
      });
      lines.push(`Total Qty: ${totalQty}`);
      return lines.join('\n');
    }
    return '';
  }

  function ensureModalExists() {
    if (document.getElementById('michinOrderHistoryOverlay')) return;
    if (!document.body) return;

    const style = document.createElement('style');
    style.id = 'michinOrderHistoryStyle';
    style.textContent = `
      #michinOrderHistoryOverlay {
        position: fixed;
        inset: 0;
        background: rgba(15, 15, 18, 0.58);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
        z-index: 2147483647;
      }
      #michinOrderHistoryOverlay.open {
        display: flex !important;
      }
      #michinOrderHistoryModal {
        width: 100%;
        max-width: 660px;
        max-height: 85vh;
        background: #fff;
        color: #18181b;
        border-radius: 14px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.28);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        font-family: inherit;
      }
      .mch-oh-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 20px;
        border-bottom: 1px solid #ececef;
      }
      .mch-oh-header h3 {
        margin: 0;
        font-size: 18px;
        font-weight: 600;
      }
      .mch-oh-actions {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      .mch-oh-btn {
        border: 1px solid #d4d4d8;
        background: #fff;
        color: #18181b;
        padding: 6px 12px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 13px;
      }
      .mch-oh-btn:hover {
        background: #f4f4f5;
      }
      .mch-oh-body {
        padding: 16px 20px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .mch-oh-meta {
        font-size: 12.5px;
        color: #52525b;
      }
      .mch-oh-card {
        border: 1px solid #e4e4e7;
        border-radius: 10px;
        padding: 12px 14px;
        background: #fafafa;
      }
      .mch-oh-top {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: flex-start;
        flex-wrap: wrap;
      }
      .mch-oh-items {
        margin-top: 8px;
        padding: 8px 10px;
        background: #fff;
        border: 1px solid #ececef;
        border-radius: 8px;
        font-size: 13px;
        white-space: pre-line;
        line-height: 1.45;
      }
      .mch-oh-addr {
        margin-top: 6px;
        font-size: 12.5px;
        color: #52525b;
      }
    `;
    (document.head || document.documentElement).appendChild(style);

    const overlay = document.createElement('div');
    overlay.id = 'michinOrderHistoryOverlay';
    overlay.innerHTML = `
      <div id="michinOrderHistoryModal" role="dialog" aria-modal="true" aria-labelledby="mchOhTitle">
        <div class="mch-oh-header">
          <div>
            <h3 id="mchOhTitle">Order History</h3>
            <div class="mch-oh-meta" id="mchOhSubtitle">Loading orders...</div>
          </div>
          <div class="mch-oh-actions">
            <button type="button" class="mch-oh-btn" id="mchOhRefreshBtn">Refresh</button>
            <button type="button" class="mch-oh-btn" id="mchOhCloseBtn" aria-label="Close Order History">✕</button>
          </div>
        </div>
        <div class="mch-oh-body" id="mchOhList"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay || (e.target.closest && e.target.closest('#mchOhCloseBtn'))) {
        closeModal();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay.classList.contains('open')) {
        closeModal();
      }
    });
    document.getElementById('mchOhRefreshBtn').addEventListener('click', () => {
      loadAndRenderOrders(true);
    });
  }

  function renderOrdersList(user, orders, statusNote = '') {
    const subtitleEl = document.getElementById('mchOhSubtitle');
    const listEl = document.getElementById('mchOhList');

    if (!user) {
      if (subtitleEl) subtitleEl.textContent = 'Not signed in';
      if (listEl) {
        listEl.innerHTML =
          '<p style="margin:0;color:#52525b;">Please <a href="auth.html" style="color:#18181b;font-weight:600;">sign in</a> to view your order history.</p>';
      }
      return;
    }

    if (subtitleEl) {
      const who = `${user.name || user.username || ''} (${user.email || user.mobile || ''})`;
      subtitleEl.textContent = `${who}${statusNote ? ` · ${statusNote}` : ''}`;
    }

    if (!listEl) return;
    if (!Array.isArray(orders) || !orders.length) {
      listEl.innerHTML = '<p style="margin:0;color:#52525b;">No orders found for this account yet.</p>';
      return;
    }

    listEl.innerHTML = orders
      .map((ord) => {
        const itemsText = formatOrderItems(ord);
        const totalNum = Number(ord.total || 0);
        return `
          <div class="mch-oh-card">
            <div class="mch-oh-top">
              <div>
                <strong>#${escapeHtml(ord.orderId || 'ORDER')}</strong>
                <span class="mch-oh-meta"> · ${escapeHtml(ord.createdAt || '')}</span>
                <div class="mch-oh-meta" style="margin-top:3px;">
                  Payment: <strong>${escapeHtml(ord.paymentMethod || 'N/A')}</strong> (${escapeHtml(ord.paymentStatus || '')})
                  · Status: <strong>${escapeHtml(ord.status || 'Order Received')}</strong>
                </div>
              </div>
              <div style="text-align:right;">
                <strong>₹${escapeHtml(totalNum.toLocaleString('en-IN'))}</strong>
              </div>
            </div>
            ${itemsText ? `<div class="mch-oh-items">${escapeHtml(itemsText)}</div>` : ''}
            ${ord.addressLine ? `<div class="mch-oh-addr">Address: ${escapeHtml(ord.addressLine)}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  async function loadAndRenderOrders(showLoadingMsg = false) {
    const user = getActiveUser();
    if (!user) {
      renderOrdersList(null, []);
      return;
    }

    const localList = readLocalOrders(user);
    renderOrdersList(user, localList, showLoadingMsg ? 'Syncing with Sheet...' : 'Loaded');

    const email = encodeURIComponent(String(user.email || '').trim().toLowerCase());
    const mobile = encodeURIComponent(String(user.mobile || '').replace(/\D/g, ''));

    try {
      const url = `${APPS_SCRIPT_URL}?action=getOrders&email=${email}&mobile=${mobile}&t=${Date.now()}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.orders)) {
        const finalOrders = data.orders.length ? data.orders : localList;
        renderOrdersList(
          user,
          finalOrders,
          data.orders.length ? `Synced (${data.orders.length})` : localList.length ? 'Local history' : '0 orders'
        );
        return;
      }
      renderOrdersList(user, localList, 'Local history');
    } catch (_) {
      renderOrdersList(user, localList, 'Local history');
    }
  }

  function openModal() {
    ensureModalExists();
    const overlay = document.getElementById('michinOrderHistoryOverlay');
    if (overlay) overlay.classList.add('open');
    loadAndRenderOrders(true);
  }

  function closeModal() {
    const overlay = document.getElementById('michinOrderHistoryOverlay');
    if (overlay) overlay.classList.remove('open');
  }

  function isOrderHistoryTrigger(el) {
    if (!el || !el.closest) return false;
    const trigger = el.closest('a, button, [role="menuitem"], [role="button"], li, div, span');
    if (!trigger) return false;

    const text = String(trigger.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const href = String(trigger.getAttribute && trigger.getAttribute('href') || '').trim().toLowerCase();
    const id = String(trigger.id || '').trim().toLowerCase();

    if (
      text === 'order history' ||
      href === '#orders' ||
      href.endsWith('#orders') ||
      id.includes('orderhistory') ||
      id.includes('order-history') ||
      trigger.dataset?.openOrderHistory === 'true'
    ) {
      return true;
    }
    return false;
  }

  document.addEventListener(
    'click',
    (e) => {
      if (isOrderHistoryTrigger(e.target)) {
        e.preventDefault();
        openModal();
      }
    },
    true
  );

  window.addEventListener('hashchange', () => {
    if (String(window.location.hash || '').toLowerCase() === '#orders') {
      openModal();
    }
  });

  if (String(window.location.hash || '').toLowerCase() === '#orders') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', openModal);
    } else {
      openModal();
    }
  }

  window.MichinOrderHistory = { open: openModal, close: closeModal, refresh: loadAndRenderOrders };
  window.openOrderHistoryModal = openModal;
})();