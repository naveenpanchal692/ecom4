(() => {
  // Connects Michin cart (michin_cart_items) directly to orders.html
  // Security controls:
  // 1. Verifies active user session before starting checkout.
  // 2. Rejects javascript:/data: image schemes; keeps valid ../assets/ or assets/ paths.
  // 3. Never stores payment secrets or sensitive fields in localStorage.

  const CART_KEY = 'michin_cart_items';
  const SESSION_KEY = 'michin_active_user';
  const ORDERS_PAGE = 'orders.html';

  function getActiveUser() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const user = JSON.parse(raw);
      return user && (user.email || user.username) ? user : null;
    } catch (_) {
      return null;
    }
  }

  function safeImgPath(src) {
    const clean = String(src || '').trim();
    if (/^(?:\.\.\/|assets\/)[a-zA-Z0-9._/-]+$/.test(clean)) {
      return clean;
    }
    return '../assets/celestialacedenim.jpg';
  }

  function readCartSafe() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];

      return parsed.map((item) => ({
        name: String(item.name || item.title || 'Michin Outfit').slice(0, 100),
        price: Math.max(0, Number(String(item.price ?? 0).replace(/[^\d.]/g, '')) || 0),
        image: safeImgPath(item.image || item.img),
        size: String(item.size || 'M').slice(0, 12),
        qty: Math.max(1, Math.min(20, parseInt(item.qty || item.quantity || 1, 10) || 1))
      }));
    } catch (_) {
      return [];
    }
  }

  function redirectToOrders() {
    if (!getActiveUser()) {
      window.location.href = 'auth.html';
      return;
    }

    const items = readCartSafe();
    if (!items.length) {
      const openCartBtn = document.getElementById('cartBtn');
      if (openCartBtn) openCartBtn.click();
      return;
    }

    localStorage.setItem(CART_KEY, JSON.stringify(items));
    window.location.href = ORDERS_PAGE;
  }

  // Expose helper for any page/button
  window.MichinOrderBridge = {
    goToOrders: redirectToOrders
  };

  if (window.MichinCart) {
    window.MichinCart.goToOrder = redirectToOrders;
  }

  // Intercept #checkoutBtn in capture phase so any old alert() listener does not block redirect
  document.addEventListener(
    'click',
    (e) => {
      const btn = e.target.closest('#checkoutBtn, [data-go-order="true"]');
      if (!btn) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      redirectToOrders();
    },
    true
  );
})();