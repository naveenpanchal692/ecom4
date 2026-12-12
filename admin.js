(() => {
  const ADMIN_API_URL =
    'https://script.google.com/macros/s/AKfycbxdloxTS--jFr4eSFEDAkncB4UBOCaOAhb8kmJJw5Dfwt9_rgCV22_lwadUXoN6fbCLAg/exec';
  const ADMIN_SESSION_KEY = 'michin_admin_session';
  const PRODUCTS_SYNC_EVENT_KEY = 'michin_products_updated';

  const ORDER_STAGES = [
    'Order Received',
    'Order Pending',
    'Order Shipped',
    'Out for Delivery',
    'Order Complete'
  ];

  let items = [];
  let orders = [];
  let activeOrderFilter = 'Order Received';
  let isShopPreviewOpen = false;
  let adminSession = loadAdminSession();

  const els = {
    notice: document.getElementById('statusNotice'),
    shopSection: document.getElementById('shopPreviewSection'),
    shopGrid: document.getElementById('shopPreviewGrid'),
    adminWorkspace: document.getElementById('adminWorkspace'),
    toggleShopBtn: document.getElementById('toggleShopPreviewBtn'),
    backToAdminBtn: document.getElementById('backToAdminBtn'),
    signOutBtn: document.getElementById('signOutBtn'),
    countOrders: document.getElementById('countOrders'),
    countInventory: document.getElementById('countInventory'),
    countReplace: document.getElementById('countReplace'),
    countStocks: document.getElementById('countStocks'),
    cntOrderReceived: document.getElementById('cntOrderReceived'),
    cntOrderPending: document.getElementById('cntOrderPending'),
    cntOrderShipped: document.getElementById('cntOrderShipped'),
    cntOutForDelivery: document.getElementById('cntOutForDelivery'),
    cntOrderComplete: document.getElementById('cntOrderComplete'),
    ordersContainer: document.getElementById('ordersContainer'),
    replaceOrdersContainer: document.getElementById('replaceOrdersContainer'),
    stocksContainer: document.getElementById('stocksContainer'),
    inventoryListContainer: document.getElementById('inventoryListContainer'),
    inventoryForm: document.getElementById('inventoryForm'),
    inventoryFormTitle: document.getElementById('inventoryFormTitle'),
    editItemId: document.getElementById('editItemId'),
    itemName: document.getElementById('itemName'),
    itemPrice: document.getElementById('itemPrice'),
    itemOldPrice: document.getElementById('itemOldPrice'),
    itemStock: document.getElementById('itemStock'),
    itemSizes: document.getElementById('itemSizes'),
    itemCategory: document.getElementById('itemCategory'),
    itemImages: document.getElementById('itemImages'),
    itemThumbPreview: document.getElementById('itemThumbPreview'),
    itemDesc: document.getElementById('itemDesc'),
    saveInventoryBtn: document.getElementById('saveInventoryBtn'),
    resetInventoryBtn: document.getElementById('resetInventoryBtn'),
    cancelEditBtn: document.getElementById('cancelEditBtn'),
    addSampleOrderBtn: document.getElementById('addSampleOrderBtn')
  };

  function loadAdminSession() {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function clearAdminSessionAndRedirect() {
    adminSession = null;
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch (_) {}
    window.location.href = 'auth.html';
  }

  function broadcastStorefrontSync() {
    try {
      localStorage.setItem(PRODUCTS_SYNC_EVENT_KEY, String(Date.now()));
    } catch (_) {}
  }

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function fmtINR(n) {
    return `₹${Number(n || 0).toLocaleString('en-IN')}`;
  }

  function parseImageList(val) {
    if (Array.isArray(val)) return val.map((s) => String(s || '').trim()).filter(Boolean);
    return String(val || '')
      .split(/[\n,|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function normalizeImg(src) {
    const s = String(src || '').trim();
    if (!s || /^(?:javascript:|data:text\/html|vbscript:)/i.test(s)) return '';
    if (/^[a-zA-Z]:\\/.test(s)) {
      return 'file:///' + s.replace(/\\/g, '/').replace(/ /g, '%20');
    }
    return s;
  }

  function setNotice(msg, type = 'info') {
    if (!els.notice) return;
    els.notice.textContent = msg;
    els.notice.className = `notice ${type}`;
  }

  async function apiGet(params) {
    const queryObj = { ...params };
    if (adminSession && adminSession.token && !queryObj.token) {
      queryObj.token = adminSession.token;
    }
    queryObj.t = String(Date.now());
    const qs = new URLSearchParams(queryObj).toString();
    const res = await fetch(`${ADMIN_API_URL}?${qs}`, {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store'
    });
    const rawText = await res.text();
    try {
      return JSON.parse(rawText);
    } catch {
      const snippet = rawText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
      return { ok: false, error: snippet || `HTTP ${res.status}: Invalid response from Admin API` };
    }
  }

  async function apiPost(payload) {
    const cleanParams = {};
    Object.keys(payload).forEach((k) => {
      if (payload[k] !== undefined && payload[k] !== null && k !== 'images') {
        cleanParams[k] = String(payload[k]);
      }
    });
    return apiGet(cleanParams);
  }

  function renderThumbnails() {
    if (!els.itemThumbPreview || !els.itemImages) return;
    const imgs = parseImageList(els.itemImages.value).map(normalizeImg).filter(Boolean);
    if (!imgs.length) {
      els.itemThumbPreview.innerHTML = '';
      return;
    }
    els.itemThumbPreview.innerHTML = imgs
      .map((src, i) => `
        <div class="preview-box" title="${esc(src)}">
          <img src="${esc(src)}" alt="Image ${i + 1}" />
        </div>
      `)
      .join('');
  }

  function normalizeOrderStage(status) {
    const st = String(status || '').trim().toLowerCase();
    if (st === 'order pending' || st === 'pending' || st === 'packed') return 'Order Pending';
    if (st === 'order shipped' || st === 'shipped') return 'Order Shipped';
    if (st === 'out for delivery' || st === 'out of delivery' || st === 'out_for_delivery') {
      return 'Out for Delivery';
    }
    if (st === 'order complete' || st === 'complete' || st === 'delivered') return 'Order Complete';
    return 'Order Received';
  }

  function updateCounts() {
    const replaceCount = orders.filter((o) => o.isReplace || String(o.status).toLowerCase().includes('replace')).length;
    const cReceived = orders.filter((o) => normalizeOrderStage(o.status) === 'Order Received').length;
    const cPending = orders.filter((o) => normalizeOrderStage(o.status) === 'Order Pending').length;
    const cShipped = orders.filter((o) => normalizeOrderStage(o.status) === 'Order Shipped').length;
    const cOut = orders.filter((o) => normalizeOrderStage(o.status) === 'Out for Delivery').length;
    const cComplete = orders.filter((o) => normalizeOrderStage(o.status) === 'Order Complete').length;

    if (els.countOrders) els.countOrders.textContent = String(orders.length);
    if (els.countInventory) els.countInventory.textContent = String(items.length);
    if (els.countReplace) els.countReplace.textContent = String(replaceCount);
    if (els.countStocks) els.countStocks.textContent = String(items.length);

    if (els.cntOrderReceived) els.cntOrderReceived.textContent = String(cReceived);
    if (els.cntOrderPending) els.cntOrderPending.textContent = String(cPending);
    if (els.cntOrderShipped) els.cntOrderShipped.textContent = String(cShipped);
    if (els.cntOutForDelivery) els.cntOutForDelivery.textContent = String(cOut);
    if (els.cntOrderComplete) els.cntOrderComplete.textContent = String(cComplete);
  }

  function renderOrders() {
    if (!els.ordersContainer) return;

    document.querySelectorAll('[data-order-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.orderFilter === activeOrderFilter);
    });

    const filtered = orders.filter((o) => normalizeOrderStage(o.status) === activeOrderFilter);
    if (!filtered.length) {
      els.ordersContainer.innerHTML = `<p class="muted">No orders in "${esc(activeOrderFilter)}".</p>`;
      return;
    }

    els.ordersContainer.innerHTML = filtered
      .map((o) => {
        const currentStage = normalizeOrderStage(o.status);
        const opts = ORDER_STAGES
          .map((st) => `<option value="${esc(st)}" ${currentStage === st ? 'selected' : ''}>${esc(st)}</option>`)
          .join('');
        return `
          <div class="row-card">
            <div>
              <strong>#${esc(o.orderId)}</strong>
              <span class="badge">${esc(currentStage)}</span>
              <div class="muted" style="margin-top:4px;">Customer: <strong>${esc(o.customer)}</strong> · ${esc(o.itemSummary)}</div>
            </div>
            <div class="actions-row">
              <strong>${fmtINR(o.total)}</strong>
              <select data-order-status="${esc(o.orderId)}">${opts}</select>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderInventory() {
    if (!els.inventoryListContainer) return;
    if (!items.length) {
      els.inventoryListContainer.innerHTML = '<p class="muted">No items in Google Sheet yet. Add your first item above.</p>';
      return;
    }

    els.inventoryListContainer.innerHTML = items
      .map((item) => {
        const imgs = parseImageList(item.images || item.image).map(normalizeImg).filter(Boolean);
        const thumb = imgs[0]
          ? `<img class="row-thumb" src="${esc(imgs[0])}" alt="${esc(item.name)}" />`
          : `<div class="row-thumb" style="display:flex;align-items:center;justify-content:center;font-size:11px;color:#666;">No Img</div>`;

        return `
          <div class="row-card">
            <div class="row-main">
              ${thumb}
              <div>
                <div>
                  <strong>${esc(item.name)}</strong>
                  <span class="badge">${esc(item.id)}</span>
                  ${item.category ? `<span class="badge">${esc(item.category)}</span>` : ''}
                </div>
                <div class="muted" style="margin-top:4px;">
                  Price: <strong>${fmtINR(item.price)}</strong>
                  ${Number(item.oldPrice) > 0 ? ` · MRP: <del>${fmtINR(item.oldPrice)}</del>` : ''}
                  · Stock: <strong>${esc(item.stock)}</strong>
                  · Sizes: <strong>${esc(item.sizes || 'S,M,L,XL')}</strong>
                </div>
                ${item.description ? `<div class="muted" style="margin-top:4px;">${esc(item.description)}</div>` : ''}
              </div>
            </div>
            <div class="actions-row">
              <button type="button" class="btn-ghost btn-small" data-edit-item="${esc(item.id)}">Edit</button>
              <button type="button" class="btn-danger" data-delete-item="${esc(item.id)}">Remove</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderReplaceOrders() {
    if (!els.replaceOrdersContainer) return;
    const list = orders.filter((o) => o.isReplace || String(o.status).toLowerCase().includes('replace'));
    if (!list.length) {
      els.replaceOrdersContainer.innerHTML = '<p class="muted">No replacement orders right now.</p>';
      return;
    }

    const rStatuses = ['Replace Requested', 'Pickup Scheduled', 'Replacement Shipped', 'Replaced'];
    els.replaceOrdersContainer.innerHTML = list
      .map((o) => {
        const opts = rStatuses
          .map((st) => `<option value="${esc(st)}" ${o.status === st ? 'selected' : ''}>${esc(st)}</option>`)
          .join('');
        return `
          <div class="row-card">
            <div>
              <strong>#${esc(o.orderId)}</strong>
              <span class="badge">${esc(o.status)}</span>
              <div class="muted" style="margin-top:4px;">Customer: <strong>${esc(o.customer)}</strong> · ${esc(o.itemSummary)}</div>
              ${o.replaceNote ? `<div class="muted" style="margin-top:3px;">Note: ${esc(o.replaceNote)}</div>` : ''}
            </div>
            <div class="actions-row">
              <select data-replace-status="${esc(o.orderId)}">${opts}</select>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderStocks() {
    if (!els.stocksContainer) return;
    if (!items.length) {
      els.stocksContainer.innerHTML = '<p class="muted">No stock records available.</p>';
      return;
    }

    els.stocksContainer.innerHTML = items
      .map((item) => {
        const qty = Number(item.stock || 0);
        const stockBadge = qty === 0 ? 'Out of Stock' : qty <= 5 ? 'Low Stock' : 'In Stock';
        return `
          <div class="row-card">
            <div>
              <strong>${esc(item.name)}</strong>
              <span class="badge">${esc(item.id)}</span>
              <span class="badge">${stockBadge}</span>
              <div class="muted" style="margin-top:4px;">Sizes: ${esc(item.sizes || 'S,M,L,XL')}</div>
            </div>
            <div class="actions-row">
              <button type="button" class="btn-ghost btn-small" data-stock-step="${esc(item.id)}" data-delta="-1">−</button>
              <strong style="min-width:34px;text-align:center;">${qty}</strong>
              <button type="button" class="btn-ghost btn-small" data-stock-step="${esc(item.id)}" data-delta="1">+</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderShopPreview() {
    if (!els.shopGrid) return;
    if (!items.length) {
      els.shopGrid.innerHTML = '<p class="muted">No items added to Inventory yet.</p>';
      return;
    }

    els.shopGrid.innerHTML = items
      .map((item) => {
        const imgs = parseImageList(item.images || item.image).map(normalizeImg).filter(Boolean);
        const imgHtml = imgs[0]
          ? `<img src="${esc(imgs[0])}" alt="${esc(item.name)}" />`
          : `<div style="height:100%;display:flex;align-items:center;justify-content:center;color:#666;font-size:13px;">Michin Clothing Co.</div>`;

        return `
          <article class="shop-card">
            <div class="shop-img-wrap">${imgHtml}</div>
            <div class="shop-body">
              <div class="muted">${esc(item.category || 'Collection')}</div>
              <div style="font-weight:700;font-size:15px;">${esc(item.name)}</div>
              <div class="price-line">
                <span>${fmtINR(item.price)}</span>
                ${Number(item.oldPrice) > 0 ? `<span class="old-price">${fmtINR(item.oldPrice)}</span>` : ''}
              </div>
              <div class="muted">Sizes: ${esc(item.sizes || 'S,M,L,XL')} · Stock: ${Number(item.stock || 0)}</div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderAll() {
    updateCounts();
    renderOrders();
    renderInventory();
    renderReplaceOrders();
    renderStocks();
    renderShopPreview();
  }

  async function syncFromSheet() {
    setNotice('Syncing with Google Sheet...', 'info');
    try {
      const [prodRes, ordRes] = await Promise.all([
        apiGet({ action: 'getProducts' }),
        apiGet({ action: 'getAllOrdersAdmin' })
      ]);

      if ((prodRes && prodRes.unauthorized) || (ordRes && ordRes.unauthorized)) {
        clearAdminSessionAndRedirect();
        return;
      }

      items = prodRes && prodRes.ok && Array.isArray(prodRes.products) ? prodRes.products : [];
      orders = ordRes && ordRes.ok && Array.isArray(ordRes.orders) ? ordRes.orders : [];

      renderAll();
      broadcastStorefrontSync();
      setNotice(`Connected to Google Sheet (${items.length} items, ${orders.length} orders synced).`, 'ok');
    } catch (err) {
      renderAll();
      setNotice(
        `Sheet sync blocked (${err && err.message ? err.message : 'Network error'}). VS Code Live Server se chalao.`,
        'warn'
      );
    }
  }

  async function initAdminPage() {
    if (!adminSession || !adminSession.token) {
      clearAdminSessionAndRedirect();
      return;
    }

    setNotice('Verifying admin session...', 'info');
    try {
      const check = await apiGet({ action: 'adminCheckToken', token: adminSession.token });
      if (!check || !check.ok) {
        clearAdminSessionAndRedirect();
        return;
      }
      await syncFromSheet();
    } catch (_) {
      clearAdminSessionAndRedirect();
    }
  }

  function switchTab(tabName) {
    setShopPreview(false);
    document.querySelectorAll('.main-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    const tabOrders = document.getElementById('tab-orders');
    const tabInventory = document.getElementById('tab-inventory');
    const tabReplace = document.getElementById('tab-replace-order');
    const tabStocks = document.getElementById('tab-stocks');

    if (tabOrders) tabOrders.hidden = tabName !== 'orders';
    if (tabInventory) tabInventory.hidden = tabName !== 'inventory';
    if (tabReplace) tabReplace.hidden = tabName !== 'replace-order';
    if (tabStocks) tabStocks.hidden = tabName !== 'stocks';
  }

  function setShopPreview(open) {
    isShopPreviewOpen = open;
    if (els.shopSection) els.shopSection.hidden = !open;
    if (els.adminWorkspace) els.adminWorkspace.hidden = open;
    if (els.toggleShopBtn) els.toggleShopBtn.classList.toggle('active', open);
    if (open) {
      renderShopPreview();
      setNotice('Viewing Home Page Shop preview with live Google Sheet items.', 'info');
    }
  }

  function resetInventoryForm() {
    if (!els.inventoryForm) return;
    els.inventoryForm.reset();
    els.editItemId.value = '';
    els.itemStock.value = '10';
    els.itemSizes.value = 'XS,S,M,L,XL';
    els.inventoryFormTitle.textContent = 'Inventory — Add Item';
    els.saveInventoryBtn.textContent = 'Save Item';
    els.cancelEditBtn.hidden = true;
    renderThumbnails();
  }

  if (els.itemImages) {
    els.itemImages.addEventListener('input', renderThumbnails);
  }

  if (els.inventoryForm) {
    els.inventoryForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = els.editItemId.value.trim();
      const imgList = parseImageList(els.itemImages.value);
      const payload = {
        action: editId ? 'updateProduct' : 'addProduct',
        id: editId || undefined,
        name: els.itemName.value.trim(),
        price: Number(els.itemPrice.value || 0),
        oldPrice: Number(els.itemOldPrice.value || 0),
        stock: Math.max(0, Number(els.itemStock.value || 0)),
        sizes: els.itemSizes.value.trim() || 'XS,S,M,L,XL',
        category: els.itemCategory.value.trim(),
        image: imgList.join(', '),
        images: imgList,
        description: els.itemDesc.value.trim(),
        status: 'Active'
      };

      if (!payload.name) return;

      els.saveInventoryBtn.disabled = true;
      els.saveInventoryBtn.textContent = 'Saving...';
      setNotice('Saving item to Google Sheet...', 'info');

      try {
        const res = await apiPost(payload);
        if (res && res.unauthorized) {
          clearAdminSessionAndRedirect();
          return;
        }
        if (!res || res.ok === false) {
          setNotice((res && res.error) || 'Failed to save item to Google Sheet.', 'warn');
          return;
        }
        resetInventoryForm();
        await syncFromSheet();
        setNotice(editId ? `Updated "${payload.name}" in Google Sheet.` : `Saved "${payload.name}" to Google Sheet.`, 'ok');
      } catch (err) {
        setNotice(`Error saving item: ${err && err.message ? err.message : 'Network error'}`, 'warn');
      } finally {
        els.saveInventoryBtn.disabled = false;
        els.saveInventoryBtn.textContent = els.editItemId.value.trim() ? 'Update Item' : 'Save Item';
      }
    });
  }

  if (els.resetInventoryBtn) {
    els.resetInventoryBtn.addEventListener('click', resetInventoryForm);
  }

  if (els.cancelEditBtn) {
    els.cancelEditBtn.addEventListener('click', resetInventoryForm);
  }

  if (els.toggleShopBtn) {
    els.toggleShopBtn.addEventListener('click', () => setShopPreview(!isShopPreviewOpen));
  }

  if (els.backToAdminBtn) {
    els.backToAdminBtn.addEventListener('click', () => setShopPreview(false));
  }

  if (els.signOutBtn) {
    els.signOutBtn.addEventListener('click', async () => {
      try {
        if (adminSession && adminSession.token) {
          await apiGet({ action: 'adminLogout', token: adminSession.token });
        }
      } catch (_) {}
      clearAdminSessionAndRedirect();
    });
  }

  if (els.addSampleOrderBtn) {
    els.addSampleOrderBtn.addEventListener('click', async () => {
      const firstItem = items[0];
      setNotice('Adding sample order to Google Sheet...', 'info');
      try {
        const res = await apiPost({
          action: 'addOrder',
          customer: 'Test Customer',
          itemSummary: firstItem ? `${firstItem.name} (M) × 1` : 'Michin Tee (M) × 1',
          total: firstItem ? Number(firstItem.price || 999) : 999,
          status: 'Order Received'
        });
        if (res && res.unauthorized) {
          clearAdminSessionAndRedirect();
          return;
        }
        if (res && res.ok) {
          activeOrderFilter = 'Order Received';
          await syncFromSheet();
          setNotice('Sample order saved to Google Sheet.', 'ok');
        }
      } catch (err) {
        setNotice(`Could not add order: ${err && err.message ? err.message : 'Network error'}`, 'warn');
      }
    });
  }

  document.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('.main-tab');
    if (tabBtn) {
      switchTab(tabBtn.dataset.tab);
      return;
    }

    const orderFilterBtn = e.target.closest('[data-order-filter]');
    if (orderFilterBtn) {
      activeOrderFilter = orderFilterBtn.dataset.orderFilter;
      renderOrders();
      return;
    }

    const editBtn = e.target.closest('[data-edit-item]');
    if (editBtn) {
      const found = items.find((i) => i.id === editBtn.dataset.editItem);
      if (!found) return;
      switchTab('inventory');
      els.editItemId.value = found.id;
      els.itemName.value = found.name || '';
      els.itemPrice.value = found.price ?? 0;
      els.itemOldPrice.value = found.oldPrice ?? 0;
      els.itemStock.value = found.stock ?? 0;
      els.itemSizes.value = found.sizes || 'XS,S,M,L,XL';
      els.itemCategory.value = found.category || '';
      els.itemImages.value = parseImageList(found.images || found.image).join(', ');
      els.itemDesc.value = found.description || '';
      els.inventoryFormTitle.textContent = `Inventory — Edit (${found.id})`;
      els.saveInventoryBtn.textContent = 'Update Item';
      els.cancelEditBtn.hidden = false;
      renderThumbnails();
      els.itemName.focus();
      return;
    }

    const delBtn = e.target.closest('[data-delete-item]');
    if (delBtn) {
      const id = delBtn.dataset.deleteItem;
      setNotice(`Removing ${id} from Google Sheet...`, 'info');
      const res = await apiPost({ action: 'deleteProduct', id });
      if (res && res.unauthorized) {
        clearAdminSessionAndRedirect();
        return;
      }
      if (res && res.ok !== false) {
        await syncFromSheet();
        setNotice(`Removed ${id} from Google Sheet.`, 'ok');
      } else {
        setNotice((res && res.error) || 'Delete failed.', 'warn');
      }
      return;
    }

    const stepBtn = e.target.closest('[data-stock-step]');
    if (stepBtn) {
      const id = stepBtn.dataset.stockStep;
      const delta = Number(stepBtn.dataset.delta || 0);
      const found = items.find((i) => i.id === id);
      if (!found) return;
      const nextStock = Math.max(0, Number(found.stock || 0) + delta);
      setNotice(`Updating stock for ${found.name}...`, 'info');
      const res = await apiPost({ action: 'updateProduct', id, stock: nextStock });
      if (res && res.unauthorized) {
        clearAdminSessionAndRedirect();
        return;
      }
      if (res && res.ok !== false) {
        await syncFromSheet();
        setNotice(`Stock updated: ${found.name} → ${nextStock}`, 'ok');
      }
    }
  });

  document.addEventListener('change', async (e) => {
    const ordSel = e.target.closest('[data-order-status]');
    if (ordSel) {
      const oid = ordSel.dataset.orderStatus;
      const nextSt = ordSel.value;
      setNotice(`Updating Order #${oid} → ${nextSt}...`, 'info');
      const res = await apiPost({ action: 'updateOrderStatus', orderId: oid, status: nextSt });
      if (res && res.unauthorized) {
        clearAdminSessionAndRedirect();
        return;
      }
      if (res && res.ok !== false) {
        await syncFromSheet();
        setNotice(`Order #${oid} moved to "${nextSt}".`, 'ok');
      }
      return;
    }

    const repSel = e.target.closest('[data-replace-status]');
    if (repSel) {
      const oid = repSel.dataset.replaceStatus;
      const nextSt = repSel.value;
      setNotice(`Updating Replacement #${oid} → ${nextSt}...`, 'info');
      const res = await apiPost({ action: 'updateOrderStatus', orderId: oid, status: nextSt });
      if (res && res.unauthorized) {
        clearAdminSessionAndRedirect();
        return;
      }
      if (res && res.ok !== false) {
        await syncFromSheet();
        setNotice(`Replacement #${oid} updated to "${nextSt}".`, 'ok');
      }
    }
  });

  initAdminPage();
})();