document.addEventListener('DOMContentLoaded', async () => {
  const STOREFRONT_API_URL =
    'https://script.google.com/macros/s/AKfycbxdloxTS--jFr4eSFEDAkncB4UBOCaOAhb8kmJJw5Dfwt9_rgCV22_lwadUXoN6fbCLAg/exec';
  const SESSION_KEY = 'michin_active_user';
  const CART_KEY = 'michin_cart_items';
  const REVIEWS_KEY = 'michin_product_reviews';
  const FALLBACK_IMG = '../assets/logo.png';

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function normalizeDriveUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';

    const match =
      s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
      s.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/) ||
      s.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);

    if (match && match[1]) {
      return `https://lh3.googleusercontent.com/d/${match[1]}`;
    }
    return s;
  }

  function parseImages(rawImg) {
    const list = Array.isArray(rawImg)
      ? rawImg.map((s) => String(s || '').trim()).filter(Boolean)
      : String(rawImg || '')
          .split(/[\n,|]+/)
          .map((s) => s.trim())
          .filter(Boolean);

    return list.map(normalizeDriveUrl).filter(Boolean);
  }

  function formatINR(amt) {
    const num = Number(String(amt || '0').replace(/[^\d.]/g, '')) || 0;
    return '₹' + num.toLocaleString('en-IN');
  }

  function slugify(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function mapSheetProduct(p, idx) {
    const imgs = parseImages(p.images && p.images.length ? p.images : p.image);
    const stockQty = Number(p.stock || 0);
    const numericPrice = Number(String(p.price || 0).replace(/[^\d.]/g, '')) || 0;
    const oldPriceNum = Number(String(p.oldPrice || 0).replace(/[^\d.]/g, '')) || 0;
    const sizes = String(p.sizes || 'XS,S,M,L,XL')
      .split(/[,/]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const cat = String(p.category || 'Collection').trim() || 'Collection';
    const name = String(p.name || 'Michin Outfit').trim();
    const id = String(p.id || `ITM-${idx + 1}`).trim();

    return {
      id,
      slug: slugify(name),
      tag: stockQty <= 0 ? 'SOLD OUT' : idx === 0 ? 'BESTSELLER' : 'NEW DROP',
      categoryLabel: cat,
      name,
      price: formatINR(numericPrice),
      numericPrice,
      stock: stockQty,
      sizes: sizes.length ? sizes : ['XS', 'S', 'M', 'L', 'XL'],
      desc:
        String(p.description || '').trim() ||
        `${name} — ${cat} by Michin Clothing Co.`,
      highlights: [
        `${cat} • Stock Available: ${stockQty}`,
        `Available Sizes: ${(sizes.length ? sizes : ['XS', 'S', 'M', 'L', 'XL']).join(', ')}`,
        'Crafted for Michin Clothing Co.'
      ],
      specs: [
        { label: 'Item ID', value: id },
        { label: 'Category', value: cat },
        { label: 'Stock', value: stockQty > 0 ? `${stockQty} In Stock` : 'Out of Stock' },
        { label: 'MRP', value: oldPriceNum > 0 ? formatINR(oldPriceNum) : formatINR(numericPrice) }
      ],
      images: imgs.length ? imgs : [FALLBACK_IMG]
    };
  }

  async function fetchSheetCatalog() {
    try {
      const res = await fetch(`${STOREFRONT_API_URL}?action=getProducts&t=${Date.now()}`, {
        method: 'GET',
        redirect: 'follow',
        cache: 'no-store'
      });
      const data = await res.json();
      const rawList = data && data.ok && Array.isArray(data.products) ? data.products : [];
      const activeList = rawList.filter(
        (item) => String(item.status || 'Active').trim().toLowerCase() !== 'inactive'
      );
      return activeList.map(mapSheetProduct);
    } catch (err) {
      console.error('Error loading product from Google Sheet:', err);
      return [];
    }
  }

  const catalog = await fetchSheetCatalog();
  const params = new URLSearchParams(window.location.search);
  const rawItemParam = decodeURIComponent(params.get('item') || '').trim();
  const rawNameParam = decodeURIComponent(params.get('name') || '').trim();
  const itemLower = rawItemParam.toLowerCase();
  const nameLower = rawNameParam.toLowerCase();
  const itemSlug = slugify(rawItemParam);
  const nameSlug = slugify(rawNameParam);

  const product =
    (nameLower &&
      catalog.find(
        (p) => p.name.toLowerCase() === nameLower || (nameSlug && p.slug === nameSlug)
      )) ||
    catalog.find((p) => {
      const pid = p.id.toLowerCase();
      const pname = p.name.toLowerCase();
      return (
        (itemLower && (pid === itemLower || pname === itemLower)) ||
        (itemSlug && (slugify(p.id) === itemSlug || p.slug === itemSlug))
      );
    }) ||
    catalog[0] || {
      id: rawItemParam || 'NO-ITEM',
      slug: 'no-item',
      tag: 'CATALOG',
      categoryLabel: 'Collection',
      name: rawNameParam || (rawItemParam ? `Item not found (${rawItemParam})` : 'No Products Available'),
      price: '₹0',
      numericPrice: 0,
      stock: 0,
      sizes: ['M'],
      desc: 'This product was not found in the live Google Sheet inventory.',
      highlights: ['Check Admin Panel or Google Sheet Products tab'],
      specs: [{ label: 'Status', value: 'Unavailable' }],
      images: [FALLBACK_IMG]
    };

  document.title = `${product.name} | Michin Clothing Co.`;

  // Populate Product Details
  document.getElementById('crumbProductName').textContent = product.name;
  document.getElementById('pdpTag').textContent = product.tag;
  document.getElementById('pdpCategory').textContent = product.categoryLabel;
  document.getElementById('pdpTitle').textContent = product.name;
  document.getElementById('pdpPrice').textContent = product.price;
  document.getElementById('pdpDesc').textContent = product.desc;

  // Populate Images & Thumbnails with fallback
  const mainImg = document.getElementById('pdpMainImage');
  const thumbList = document.getElementById('pdpThumbList');

  function setMainImage(src, altText) {
    mainImg.onerror = () => {
      mainImg.onerror = null;
      mainImg.src = FALLBACK_IMG;
    };
    mainImg.src = src || FALLBACK_IMG;
    mainImg.alt = altText || product.name;
  }

  setMainImage(product.images[0], product.name);

  thumbList.innerHTML = product.images
    .map(
      (src, idx) => `
      <button type="button" class="pdp-thumb-btn ${idx === 0 ? 'active' : ''}" data-src="${esc(src)}">
        <img src="${esc(src)}" alt="${esc(product.name)} view ${idx + 1}" onerror="this.onerror=null;this.src='${FALLBACK_IMG}';" />
      </button>
    `
    )
    .join('');

  thumbList.querySelectorAll('.pdp-thumb-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      thumbList.querySelectorAll('.pdp-thumb-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      setMainImage(btn.getAttribute('data-src'), product.name);
    });
  });

  // Populate Sizes
  let selectedSize = product.sizes.includes('M') ? 'M' : product.sizes[0];
  const sizeGrid = document.getElementById('pdpSizeGrid');
  const selectedSizeLabel = document.getElementById('selectedSizeLabel');
  selectedSizeLabel.textContent = selectedSize;

  sizeGrid.innerHTML = product.sizes
    .map(
      (sz) => `
      <button type="button" class="pdp-size-btn ${sz === selectedSize ? 'active' : ''}" data-size="${esc(sz)}">
        ${esc(sz)}
      </button>
    `
    )
    .join('');

  sizeGrid.querySelectorAll('.pdp-size-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sizeGrid.querySelectorAll('.pdp-size-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedSize = btn.getAttribute('data-size');
      selectedSizeLabel.textContent = selectedSize;
    });
  });

  // Populate Highlights & Specs Table
  document.getElementById('pdpHighlights').innerHTML = product.highlights
    .map((h) => `<li>${esc(h)}</li>`)
    .join('');

  document.getElementById('pdpSpecTable').innerHTML = product.specs
    .map(
      (s) => `
      <div class="spec-cell">
        <span>${esc(s.label)}</span>
        <strong>${esc(s.value)}</strong>
      </div>
    `
    )
    .join('');

  // Auth State in Header
  function getActiveUser() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
      return null;
    }
  }

  const user = getActiveUser();
  const guestNavAuth = document.getElementById('guestNavAuth');
  const loggedInProfileMenu = document.getElementById('loggedInProfileMenu');
  if (user && user.email) {
    if (guestNavAuth) guestNavAuth.hidden = true;
    if (loggedInProfileMenu) loggedInProfileMenu.hidden = false;
    const initials = (user.name || 'M')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
    const avatarEl = document.getElementById('profileAvatar');
    const reviewerInput = document.getElementById('reviewerName');
    if (avatarEl) avatarEl.textContent = initials || 'M';
    if (reviewerInput && !reviewerInput.value) reviewerInput.value = user.name || '';
  }

  // Cart Drawer & Add to Bag
  let cart = [];
  try {
    cart = JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    cart = [];
  }

  const cartDrawer = document.getElementById('cartDrawer');
  const cartBackdrop = document.getElementById('cartBackdrop');
  const cartBadge = document.getElementById('cartBadge');
  const cartItemsContainer = document.getElementById('cartItemsContainer');
  const cartEmptyState = document.getElementById('cartEmptyState');
  const cartFooter = document.getElementById('cartFooter');
  const cartCountText = document.getElementById('cartCountText');
  const cartSubtotal = document.getElementById('cartSubtotal');

  function renderCart() {
    const totalQty = cart.reduce((s, i) => s + i.qty, 0);
    const totalAmt = cart.reduce((s, i) => s + i.price * i.qty, 0);
    if (cartBadge) {
      cartBadge.textContent = totalQty;
      cartBadge.classList.toggle('hidden', totalQty === 0);
    }
    if (cartCountText) cartCountText.textContent = `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;
    if (cartSubtotal) cartSubtotal.textContent = formatINR(totalAmt);

    if (cart.length === 0) {
      if (cartItemsContainer) cartItemsContainer.innerHTML = '';
      if (cartEmptyState) cartEmptyState.hidden = false;
      if (cartFooter) cartFooter.hidden = true;
      return;
    }

    if (cartEmptyState) cartEmptyState.hidden = true;
    if (cartFooter) cartFooter.hidden = false;
    if (cartItemsContainer) {
      cartItemsContainer.innerHTML = cart
        .map(
          (item, idx) => `
          <div class="cart-item-row">
            <img src="${esc(normalizeDriveUrl(item.image) || FALLBACK_IMG)}" alt="${esc(item.name)}" class="cart-item-img" onerror="this.onerror=null;this.src='${FALLBACK_IMG}';" />
            <div class="cart-item-info">
              <h4 class="cart-item-title">${esc(item.name)}</h4>
              <p class="cart-item-meta">Size: ${esc(item.size)} &bull; ${formatINR(item.price)}</p>
              <div class="cart-qty-controls">
                <button type="button" class="qty-btn" data-action="dec" data-index="${idx}">−</button>
                <span class="qty-value">${item.qty}</span>
                <button type="button" class="qty-btn" data-action="inc" data-index="${idx}">+</button>
                <button type="button" class="cart-remove-btn" data-action="remove" data-index="${idx}">Remove</button>
              </div>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  function openCart() {
    if (!cartDrawer) return;
    cartDrawer.classList.add('open');
    if (cartBackdrop) cartBackdrop.classList.add('open');
    cartDrawer.setAttribute('aria-hidden', 'false');
  }

  function closeCart() {
    if (!cartDrawer) return;
    cartDrawer.classList.remove('open');
    if (cartBackdrop) cartBackdrop.classList.remove('open');
    cartDrawer.setAttribute('aria-hidden', 'true');
  }

  const addBagBtn = document.getElementById('pdpAddToBagBtn');
  if (addBagBtn) {
    if (product.stock <= 0 || product.numericPrice <= 0) {
      addBagBtn.disabled = true;
      addBagBtn.textContent = product.stock <= 0 ? 'Out of Stock' : 'Unavailable';
    } else {
      addBagBtn.addEventListener('click', () => {
        const currentUser = getActiveUser();
        if (!currentUser || !currentUser.email) {
          window.location.href = 'auth.html';
          return;
        }

        const existing = cart.find((i) => i.name === product.name && i.size === selectedSize);
        if (existing) {
          existing.qty += 1;
        } else {
          cart.push({
            id: product.id,
            name: product.name,
            price: product.numericPrice,
            image: product.images[0] || FALLBACK_IMG,
            size: selectedSize,
            qty: 1
          });
        }
        localStorage.setItem(CART_KEY, JSON.stringify(cart));
        renderCart();
        openCart();
      });
    }
  }

  if (cartItemsContainer) {
    cartItemsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-index'));
      const action = btn.getAttribute('data-action');
      if (!cart[idx]) return;

      if (action === 'inc') cart[idx].qty += 1;
      if (action === 'dec') {
        cart[idx].qty -= 1;
        if (cart[idx].qty <= 0) cart.splice(idx, 1);
      }
      if (action === 'remove') cart.splice(idx, 1);

      localStorage.setItem(CART_KEY, JSON.stringify(cart));
      renderCart();
    });
  }

  document.getElementById('cartBtn')?.addEventListener('click', openCart);
  document.getElementById('closeCartBtn')?.addEventListener('click', closeCart);
  cartBackdrop?.addEventListener('click', closeCart);
  document.getElementById('clearCartBtn')?.addEventListener('click', () => {
    cart = [];
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    renderCart();
  });
  document.getElementById('checkoutBtn')?.addEventListener('click', () => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    window.location.href = 'orders.html';
  });

  renderCart();

  // Reviews System
  const reviewStorageKey = `${product.id}_${product.slug}`;
  const defaultReviews = [
    {
      author: 'Riya Malhotra',
      rating: 5,
      date: '2 days ago',
      comment: 'The detailing and quality look great in person! Fits comfortably and matches the description.'
    },
    {
      author: 'Sneha Kapoor',
      rating: 5,
      date: '1 week ago',
      comment: 'Clean finish and nice fit for outings and casual wear.'
    }
  ];

  let allReviewsMap = {};
  try {
    allReviewsMap = JSON.parse(localStorage.getItem(REVIEWS_KEY)) || {};
  } catch {
    allReviewsMap = {};
  }

  function getProductReviews() {
    return [...(allReviewsMap[reviewStorageKey] || []), ...defaultReviews];
  }

  function renderReviews() {
    const list = getProductReviews();
    const avg = (list.reduce((s, r) => s + r.rating, 0) / list.length).toFixed(1);

    document.getElementById('reviewBigScore').textContent = avg;
    document.getElementById('pdpRatingSummary').textContent = `(${avg} • ${list.length} Reviews)`;

    document.getElementById('reviewsList').innerHTML = list
      .map(
        (rev) => `
        <article class="review-item">
          <div class="review-top">
            <span class="review-author">${esc(rev.author)}</span>
            <span class="review-date">${esc(rev.date)}</span>
          </div>
          <div class="review-stars">${'★'.repeat(rev.rating)}${'☆'.repeat(5 - rev.rating)}</div>
          <p class="review-body">${esc(rev.comment)}</p>
        </article>
      `
      )
      .join('');
  }

  let chosenRating = 5;
  const starButtons = document.querySelectorAll('.star-btn');
  starButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      chosenRating = Number(btn.getAttribute('data-star'));
      starButtons.forEach((b) => {
        b.classList.toggle('active', Number(b.getAttribute('data-star')) <= chosenRating);
      });
    });
  });

  document.getElementById('reviewForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const author = document.getElementById('reviewerName').value.trim();
    const comment = document.getElementById('reviewComment').value.trim();
    if (!author || !comment) return;

    const existingUserReviews = allReviewsMap[reviewStorageKey] || [];
    existingUserReviews.unshift({
      author,
      rating: chosenRating,
      date: 'Just now',
      comment
    });

    allReviewsMap[reviewStorageKey] = existingUserReviews;
    localStorage.setItem(REVIEWS_KEY, JSON.stringify(allReviewsMap));

    document.getElementById('reviewStatus').textContent = 'Thank you! Your review has been posted.';
    document.getElementById('reviewComment').value = '';
    renderReviews();
  });

  renderReviews();
});