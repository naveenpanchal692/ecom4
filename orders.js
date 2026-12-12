(() => {
  const CART_KEY = 'michin_cart_items';
  const SESSION_KEY = 'michin_active_user';
  const ORDERS_PREFIX = 'michinOrders_v1_';
  const COD_DELIVERY_FEE = 199;
  const SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL'];
  const APPS_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbw2dtmwQtTaKspek88OgvDi6Z-5rqekzj_KVQv031kZ2zU7A_HhP3RzI3ZpcnWQ8FhSVA/exec';

  const CANONICAL_ITEMS = [
    { match: 'lumierepearlflarejeans', name: 'Lumière Pearl Flare Jeans', price: 2499, image: '../assets/celestialacedenim.jpg' },
    { match: 'roseblossomdenim', name: 'Rosé Blossom Denim', price: 3999, image: '../assets/PastelFlower-AdornedDenim1.png' },
    { match: 'avelorabowdenim', name: 'Avelora Bow Denim', price: 2999, image: '../assets/avelorabowdenim.jpg' }
  ];

  let cartItems = [];
  let confirmedLocation = null;
  let isSubmittingOrder = false;

  const els = {
    alert: document.getElementById('orderAlert'),
    cartContainer: document.getElementById('cartItemsContainer'),
    savedBox: document.getElementById('savedAddressBox'),
    savedPreview: document.getElementById('savedAddressPreview'),
    useSavedRadio: document.getElementById('useSavedAddress'),
    useCustomRadio: document.getElementById('useCustomAddress'),
    recipientName: document.getElementById('recipientName'),
    recipientPhone: document.getElementById('recipientPhone'),
    streetAddress: document.getElementById('streetAddress'),
    cityName: document.getElementById('cityName'),
    stateName: document.getElementById('stateName'),
    pinCode: document.getElementById('pinCode'),
    confirmLocationBtn: document.getElementById('confirmLocationBtn'),
    step3Card: document.getElementById('step3Card'),
    paymentLockBadge: document.getElementById('paymentLockBadge'),
    locationSummary: document.getElementById('selectedLocationSummary'),
    proceedPaymentBtn: document.getElementById('proceedPaymentBtn'),
    subtotalText: document.getElementById('subtotalText'),
    shippingText: document.getElementById('shippingText'),
    totalText: document.getElementById('totalText'),
    ordersContainer: document.getElementById('ordersListContainer')
  };

  function escapeHtml(val) {
    return String(val ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function normKey(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function parsePriceNum(val) {
    const n = Number(String(val ?? '0').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  function findCatalogProduct(title) {
    const k = normKey(title);
    if (Array.isArray(window.MICHIN_CATALOG)) {
      const fromGlobal = window.MICHIN_CATALOG.find((p) => normKey(p.name) === k);
      if (fromGlobal) {
        return { name: fromGlobal.name, price: parsePriceNum(fromGlobal.price), image: fromGlobal.image || (Array.isArray(fromGlobal.images) && fromGlobal.images[0]) || '' };
      }
    }
    return CANONICAL_ITEMS.find((p) => k.includes(p.match) || p.match.includes(k)) || null;
  }

  function isSafeRelativeAsset(src) {
    const clean = String(src || '').trim();
    if (!clean || /^(?:https?:|data:|javascript:|blob:)/i.test(clean)) return false;
    return /^(?:\.\.\/|assets\/)[a-zA-Z0-9._/-]+$/.test(clean);
  }

  function resolveItemImage(item, cat) {
    if (cat && isSafeRelativeAsset(cat.image)) return String(cat.image).trim();
    const raw = item && (item.image || item.img);
    if (isSafeRelativeAsset(raw)) return String(raw).trim();
    return '../assets/celestialacedenim.jpg';
  }

  function normalizeSize(val) {
    const clean = String(val || 'M').trim().toUpperCase();
    return SIZE_OPTIONS.includes(clean) ? clean : 'M';
  }

  function formatItemsDetail(items) {
    if (!Array.isArray(items) || !items.length) return '';
    let totalQty = 0;

    const lines = items.map((i, idx) => {
      const size = normalizeSize(i.size);
      const qty = Math.max(1, parseInt(i.qty || 1, 10) || 1);
      const unitPrice = parsePriceNum(i.unitPrice || i.price);
      const lineAmount = unitPrice * qty;
      totalQty += qty;

      return `${idx + 1}. ${i.title} | Size: ${size} | Qty: ${qty} | ₹${lineAmount.toLocaleString('en-IN')}`;
    });

    lines.push(`Total Qty: ${totalQty}`);
    return lines.join('\n');
  }

  function isCodModeSelected() {
    const checked = document.querySelector('input[name="paymentMethod"]:checked');
    if (!checked) return false;
    return String(checked.value || '').trim().toUpperCase() === 'COD';
  }

  function getSelectedPaymentMethod() {
    if (isCodModeSelected()) return 'COD';
    const checked = document.querySelector('input[name="paymentMethod"]:checked');
    return checked ? String(checked.value || 'UPI').trim().toUpperCase() : 'UPI';
  }

  function calculatePricing(subtotal, forceCod = null) {
    const sub = Math.max(0, Number(subtotal) || 0);
    const cod = typeof forceCod === 'boolean' ? forceCod : isCodModeSelected();
    if (sub === 0) return { subtotal: 0, shipping: 0, total: 0, isCod: cod };
    const shipping = cod ? COD_DELIVERY_FEE : sub >= 1999 ? 0 : 99;
    return { subtotal: sub, shipping, total: sub + shipping, isCod: cod };
  }

  function showAlert(msg, type = 'error') {
    if (!els.alert) return;
    els.alert.textContent = msg;
    els.alert.className = `order-alert ${type}`;
    els.alert.hidden = false;
  }

  function clearAlert() {
    if (!els.alert) return;
    els.alert.hidden = true;
    els.alert.textContent = '';
  }

  function getActiveUser() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && (parsed.email || parsed.username) ? parsed : null;
    } catch (_) { return null; }
  }

  function getOrdersStorageKey() {
    const user = getActiveUser();
    const handle = String((user && (user.username || user.email)) || 'guest').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '_');
    return `${ORDERS_PREFIX}${handle}`;
  }

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item, idx) => {
        const title = String(item.name || item.title || 'Michin Outfit').slice(0, 100);
        const qty = Math.max(1, Math.min(20, parseInt(item.qty || item.quantity || 1, 10) || 1));
        const cat = findCatalogProduct(title);
        const unitPrice = cat && cat.price > 0 ? cat.price : parsePriceNum(item.price || item.unitPrice);
        return {
          id: String(item.id || `${title}-${idx}`).slice(0, 60),
          title,
          size: normalizeSize(item.size),
          qty,
          unitPrice,
          image: resolveItemImage(item, cat)
        };
      });
    } catch (_) { return []; }
  }

  function saveCart() {
    localStorage.setItem(
      CART_KEY,
      JSON.stringify(
        cartItems.map((i) => ({
          name: i.title,
          price: i.unitPrice,
          image: i.image,
          size: i.size,
          qty: i.qty
        }))
      )
    );
  }

  function resetLocationLockOnCartChange() {
    confirmedLocation = null;
    if (els.proceedPaymentBtn) els.proceedPaymentBtn.disabled = true;
    if (els.step3Card) els.step3Card.classList.add('is-locked');
    if (els.locationSummary) els.locationSummary.hidden = true;
    setStep(2);
  }

  function setStep(stepNum) {
    document.querySelectorAll('.step-pill').forEach((pill) => {
      pill.classList.toggle('active', Number(pill.dataset.step) <= stepNum);
    });
  }

  function updateSummaryNumbers(overrideCod = null) {
    const subtotal = cartItems.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
    const pricing = calculatePricing(subtotal, overrideCod);
    if (els.subtotalText) els.subtotalText.textContent = `₹${pricing.subtotal.toLocaleString('en-IN')}`;
    if (els.shippingText) {
      if (pricing.subtotal === 0) els.shippingText.textContent = '₹0';
      else if (pricing.isCod) els.shippingText.textContent = `₹${pricing.shipping} (COD)`;
      else els.shippingText.textContent = pricing.shipping === 0 ? 'FREE' : `₹${pricing.shipping}`;
    }
    if (els.totalText) els.totalText.textContent = `₹${pricing.total.toLocaleString('en-IN')}`;
  }

  function renderCartAndSummary() {
    if (!cartItems.length) {
      if (els.cartContainer) {
        els.cartContainer.innerHTML =
          '<p>Your cart is empty. <a href="shop.html" class="link-subtle">Browse collection</a> to add items.</p>';
      }
      if (els.confirmLocationBtn) els.confirmLocationBtn.disabled = true;
      updateSummaryNumbers();
      return;
    }

    if (els.confirmLocationBtn) els.confirmLocationBtn.disabled = false;
    if (els.cartContainer) {
      els.cartContainer.innerHTML = cartItems
        .map((item, idx) => {
          const lineTotal = item.unitPrice * item.qty;
          const sizeOptionsHtml = SIZE_OPTIONS.map(
            (sz) => `<option value="${sz}" ${item.size === sz ? 'selected' : ''}>${sz}</option>`
          ).join('');

          return `
            <div class="order-item-row">
              <div class="order-item-left">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" />
                <div>
                  <strong>${escapeHtml(item.title)}</strong>
                  <div style="margin-top:6px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <label style="font-size:13px;">
                      Size:
                      <select data-size-idx="${idx}" aria-label="Select size for ${escapeHtml(item.title)}" style="margin-left:4px;padding:3px 6px;">
                        ${sizeOptionsHtml}
                      </select>
                    </label>
                    <span style="display:inline-flex;align-items:center;gap:6px;font-size:13px;">
                      Qty:
                      <button type="button" data-qty-idx="${idx}" data-delta="-1" class="btn-outline" style="padding:2px 8px;" ${item.qty <= 1 ? 'disabled' : ''}>-</button>
                      <strong>${escapeHtml(item.qty)}</strong>
                      <button type="button" data-qty-idx="${idx}" data-delta="1" class="btn-outline" style="padding:2px 8px;" ${item.qty >= 20 ? 'disabled' : ''}>+</button>
                    </span>
                  </div>
                </div>
              </div>
              <div>
                <strong>₹${escapeHtml(lineTotal.toLocaleString('en-IN'))}</strong>
                <button type="button" data-remove-idx="${idx}" class="btn-outline" style="margin-left:8px;padding:4px 8px;">Remove</button>
              </div>
            </div>
          `;
        })
        .join('');
    }
    updateSummaryNumbers();
  }

  function fillSavedProfileFields() {
    const user = getActiveUser();
    if (!user) return;
    if (user.name && els.recipientName) els.recipientName.value = String(user.name).slice(0, 80);
    if (user.mobile && els.recipientPhone) els.recipientPhone.value = String(user.mobile).replace(/\D/g, '').slice(0, 15);
    const savedAddr = String(user.address || '').trim();
    const savedCityPin = String(user.cityStatePin || '').trim();
    if (savedAddr || savedCityPin) {
      if (els.savedBox) els.savedBox.hidden = false;
      if (els.savedPreview) els.savedPreview.textContent = `${user.name || 'Member'} — ${savedAddr} ${savedCityPin}`.trim();
      if (savedAddr && els.streetAddress) els.streetAddress.value = savedAddr.slice(0, 180);
      if (savedCityPin) {
        const parts = savedCityPin.split(',').map((s) => s.trim()).filter(Boolean);
        if (parts[0] && els.cityName) els.cityName.value = parts[0].slice(0, 60);
        if (parts[1] && els.stateName) els.stateName.value = parts[1].replace(/\b\d{6}\b/g, '').trim().slice(0, 60);
        const pinMatch = savedCityPin.match(/\b\d{6}\b/);
        if (pinMatch && els.pinCode) els.pinCode.value = pinMatch[0];
      }
    } else if (els.useCustomRadio) {
      els.useCustomRadio.checked = true;
    }
  }

  function validateAddress() {
    const name = (els.recipientName && els.recipientName.value.trim()) || '';
    const phone = ((els.recipientPhone && els.recipientPhone.value) || '').replace(/\D/g, '');
    const street = (els.streetAddress && els.streetAddress.value.trim()) || '';
    const city = (els.cityName && els.cityName.value.trim()) || '';
    const state = (els.stateName && els.stateName.value.trim()) || '';
    const pin = ((els.pinCode && els.pinCode.value) || '').replace(/\D/g, '');
    if (name.length < 2) return { ok: false, error: 'Please enter a valid recipient full name.' };
    if (!/^[6-9]\d{9}$/.test(phone)) return { ok: false, error: 'Please enter a valid 10-digit mobile number.' };
    if (street.length < 5) return { ok: false, error: 'Please enter a complete delivery address.' };
    if (city.length < 2 || state.length < 2) return { ok: false, error: 'Please enter both City and State.' };
    if (!/^\d{6}$/.test(pin)) return { ok: false, error: 'Please enter a valid 6-digit Pincode.' };
    return { ok: true, data: { name, phone, street, city, state, pin } };
  }

  function onConfirmLocation() {
    clearAlert();
    if (!cartItems.length) { showAlert('Your cart is empty.', 'error'); return; }
    const res = validateAddress();
    if (!res.ok) {
      confirmedLocation = null;
      if (els.proceedPaymentBtn) els.proceedPaymentBtn.disabled = true;
      if (els.step3Card) els.step3Card.classList.add('is-locked');
      showAlert(res.error, 'error');
      return;
    }
    confirmedLocation = res.data;
    if (els.step3Card) els.step3Card.classList.remove('is-locked');
    if (els.paymentLockBadge) {
      els.paymentLockBadge.textContent = 'Ready for Payment';
      els.paymentLockBadge.className = 'badge-secure';
    }
    if (els.proceedPaymentBtn) els.proceedPaymentBtn.disabled = false;
    setStep(3);
    updateSummaryNumbers();
    if (els.locationSummary) {
      const itemsText = escapeHtml(formatItemsDetail(cartItems));
      els.locationSummary.hidden = false;
      els.locationSummary.innerHTML = `
        <strong>Delivering to:</strong> ${escapeHtml(confirmedLocation.name)} (${escapeHtml(confirmedLocation.phone)})<br />
        <span>${escapeHtml(confirmedLocation.street)}, ${escapeHtml(confirmedLocation.city)}, ${escapeHtml(confirmedLocation.state)} - ${escapeHtml(confirmedLocation.pin)}</span><br />
        <div style="margin-top:6px;white-space:pre-line;"><strong>Items to dispatch:</strong>\n${itemsText}</div>
      `;
    }
    showAlert('Delivery location confirmed. Now choose payment and proceed.', 'success');
  }

  function renderRecentOrders() {
    if (!els.ordersContainer) return;
    let list = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(getOrdersStorageKey()) || '[]');
      if (Array.isArray(parsed)) list = parsed;
    } catch (_) {}
    if (!list.length) {
      els.ordersContainer.innerHTML = '<p>No orders placed yet.</p>';
      return;
    }
    els.ordersContainer.innerHTML = list
      .map((ord) => {
        const itemsLine = ord.itemsSummary || formatItemsDetail(ord.items);
        return `
          <div class="order-history-item">
            <div>
              <strong>Order #${escapeHtml(ord.orderId)}</strong> · <span>${escapeHtml(ord.paymentMethod)}</span> · <span>${escapeHtml(ord.paymentStatus || '')}</span>
              ${itemsLine ? `<div style="margin-top:4px;white-space:pre-line;"><strong>Items:</strong>\n${escapeHtml(itemsLine)}</div>` : ''}
              <div style="margin-top:4px;">${escapeHtml(ord.addressLine)}</div>
            </div>
            <div>
              <strong>₹${escapeHtml(Number(ord.total || 0).toLocaleString('en-IN'))}</strong>
              <div>${escapeHtml(ord.status)}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  async function pushOrderToGoogleSheet(payload) {
    const fallbackId = `MCH-LOCAL-${Date.now().toString().slice(-4)}`;
    try {
      const response = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const text = await response.text();
      const parsed = JSON.parse(text);
      if (parsed && parsed.ok) return { ok: true, orderId: parsed.orderId || fallbackId };
      return { ok: false, orderId: fallbackId, error: (parsed && parsed.error) || 'Sheet save failed' };
    } catch (err) {
      return { ok: false, orderId: fallbackId, error: err && err.message ? err.message : 'Fetch error' };
    }
  }

  async function onProceedPayment() {
    if (isSubmittingOrder) return;
    clearAlert();
    if (!cartItems.length) { showAlert('Your cart is empty.', 'error'); return; }
    if (!confirmedLocation) { showAlert('Please confirm your delivery location first.', 'error'); return; }

    const activeUser = getActiveUser();
    const paymentMethod = getSelectedPaymentMethod();
    const subtotal = cartItems.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    const pricing = calculatePricing(subtotal, paymentMethod === 'COD');
    const paymentStatus = paymentMethod === 'COD' ? 'Pay on Delivery' : 'Pending Verification';
    const orderStatus = 'Order Received';
    const fullAddress = `${confirmedLocation.street}, ${confirmedLocation.city}, ${confirmedLocation.state} - ${confirmedLocation.pin}`;
    const itemsSummary = formatItemsDetail(cartItems);

    const sheetPayload = {
      action: 'saveOrder',
      customerName: confirmedLocation.name,
      mobile: confirmedLocation.phone,
      email: (activeUser && activeUser.email) || '',
      items: cartItems.map((i) => ({ title: i.title, size: i.size, qty: i.qty, unitPrice: i.unitPrice })),
      itemsSummary,
      subtotal: pricing.subtotal,
      deliveryFee: pricing.shipping,
      total: pricing.total,
      paymentMethod,
      paymentStatus,
      fullAddress,
      orderStatus
    };

    isSubmittingOrder = true;
    const origBtnText = els.proceedPaymentBtn ? els.proceedPaymentBtn.textContent : 'Proceed to Payment →';
    if (els.proceedPaymentBtn) {
      els.proceedPaymentBtn.disabled = true;
      els.proceedPaymentBtn.textContent = 'Saving Order to Sheet...';
    }

    const sheetResult = await pushOrderToGoogleSheet(sheetPayload);
    const finalOrderId = sheetResult.orderId;

    const record = {
      orderId: finalOrderId,
      createdAt: new Date().toISOString(),
      paymentMethod,
      paymentStatus,
      status: orderStatus,
      subtotal: pricing.subtotal,
      deliveryFee: pricing.shipping,
      total: pricing.total,
      addressLine: fullAddress,
      itemsSummary,
      items: cartItems.map((i) => ({ id: i.id, title: i.title, size: i.size, qty: i.qty, unitPrice: i.unitPrice, image: i.image }))
    };

    try {
      const prev = JSON.parse(localStorage.getItem(getOrdersStorageKey()) || '[]');
      const updated = [record, ...(Array.isArray(prev) ? prev : [])].slice(0, 25);
      localStorage.setItem(getOrdersStorageKey(), JSON.stringify(updated));
    } catch (_) {}

    window.MichinNotifications?.notifyOrderPlaced(finalOrderId, pricing.total, activeUser);

    cartItems = [];
    confirmedLocation = null;
    isSubmittingOrder = false;
    localStorage.removeItem(CART_KEY);

    if (els.proceedPaymentBtn) {
      els.proceedPaymentBtn.disabled = true;
      els.proceedPaymentBtn.textContent = origBtnText;
    }
    if (els.step3Card) els.step3Card.classList.add('is-locked');
    if (els.locationSummary) els.locationSummary.hidden = true;
    setStep(1);

    renderCartAndSummary();
    renderRecentOrders();

    if (sheetResult.ok) {
      showAlert(`Order ${finalOrderId} received & saved to Orders sheet (${paymentMethod} · Total: ₹${pricing.total.toLocaleString('en-IN')}).`, 'success');
    } else {
      showAlert(`Order saved locally, but Google Sheet sync had an issue: ${sheetResult.error}.`, 'error');
    }
  }

  document.addEventListener('change', (e) => {
    const sizeSelect = e.target && e.target.closest && e.target.closest('[data-size-idx]');
    if (sizeSelect) {
      const idx = Number(sizeSelect.dataset.sizeIdx);
      if (!Number.isNaN(idx) && idx >= 0 && idx < cartItems.length) {
        cartItems[idx].size = normalizeSize(sizeSelect.value);
        saveCart();
        resetLocationLockOnCartChange();
        renderCartAndSummary();
      }
      return;
    }

    if (e.target && e.target.name === 'paymentMethod') {
      updateSummaryNumbers();
    }
  });

  document.addEventListener('click', (e) => {
    const qtyBtn = e.target.closest('[data-qty-idx]');
    if (qtyBtn) {
      const idx = Number(qtyBtn.dataset.qtyIdx);
      const delta = Number(qtyBtn.dataset.delta || 0);
      if (!Number.isNaN(idx) && idx >= 0 && idx < cartItems.length && delta) {
        const nextQty = Math.max(1, Math.min(20, cartItems[idx].qty + delta));
        if (nextQty !== cartItems[idx].qty) {
          cartItems[idx].qty = nextQty;
          saveCart();
          resetLocationLockOnCartChange();
          renderCartAndSummary();
        }
      }
      return;
    }

    const removeBtn = e.target.closest('[data-remove-idx]');
    if (removeBtn) {
      const idx = Number(removeBtn.dataset.removeIdx);
      if (!Number.isNaN(idx) && idx >= 0 && idx < cartItems.length) {
        cartItems.splice(idx, 1);
        saveCart();
        resetLocationLockOnCartChange();
        renderCartAndSummary();
      }
      return;
    }

    const payCard = e.target.closest('#step3Card .radio-card');
    if (payCard) {
      const radio = payCard.querySelector('input[name="paymentMethod"]');
      if (radio) {
        radio.checked = true;
        updateSummaryNumbers();
      }
    }
  });

  if (els.useSavedRadio) els.useSavedRadio.addEventListener('change', () => { if (els.useSavedRadio.checked) fillSavedProfileFields(); });
  if (els.useCustomRadio) els.useCustomRadio.addEventListener('change', () => {
    if (els.useCustomRadio.checked) {
      if (els.streetAddress) els.streetAddress.value = '';
      if (els.cityName) els.cityName.value = '';
      if (els.stateName) els.stateName.value = '';
      if (els.pinCode) els.pinCode.value = '';
    }
  });
  if (els.confirmLocationBtn) els.confirmLocationBtn.addEventListener('click', onConfirmLocation);
  if (els.proceedPaymentBtn) els.proceedPaymentBtn.addEventListener('click', onProceedPayment);

  cartItems = loadCart();
  saveCart();
  fillSavedProfileFields();
  renderCartAndSummary();
  renderRecentOrders();
})();