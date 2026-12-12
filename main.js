document.addEventListener('DOMContentLoaded', () => {
  const navLinks = document.querySelectorAll('.nav-link');
  const navMenu = document.getElementById('navMenu');
  const mobileToggle = document.getElementById('mobileToggle');

  const notifBtn = document.getElementById('notifBtn');
  const notifDropdown = document.getElementById('notifDropdown');
  const notifBadge = document.getElementById('notifBadge');
  const markReadBtn = document.getElementById('markReadBtn');
  const notifItems = document.querySelectorAll('.notif-item');

  const profileBtn = document.getElementById('profileBtn');
  const profileDropdown = document.getElementById('profileDropdown');
  const searchInput = document.getElementById('searchInput');

  function closeAllDropdowns() {
    if (notifDropdown) notifDropdown.classList.remove('open');
    if (profileDropdown) profileDropdown.classList.remove('open');
    if (notifBtn) notifBtn.setAttribute('aria-expanded', 'false');
    if (profileBtn) profileBtn.setAttribute('aria-expanded', 'false');
  }

  function closeMobileMenu() {
    if (navMenu) navMenu.classList.remove('open');
    if (mobileToggle) mobileToggle.setAttribute('aria-expanded', 'false');
  }

  navLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      navLinks.forEach((item) => item.classList.remove('active'));
      link.classList.add('active');
      closeMobileMenu();

      const label = link.textContent.trim().toLowerCase();
      const href = (link.getAttribute('href') || '').toLowerCase();
      if (label === 'shop' || href === '#shop') {
        const shopSection = document.getElementById('shop') || document.querySelector('.clothing-shop-section');
        if (shopSection) {
          e.preventDefault();
          shopSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });
  });

  if (navMenu) {
    navMenu.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }

  if (notifBtn && notifDropdown) {
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = notifDropdown.classList.contains('open');
      closeAllDropdowns();
      closeMobileMenu();
      if (!isOpen) {
        notifDropdown.classList.add('open');
        notifBtn.setAttribute('aria-expanded', 'true');
      }
    });
  }

  if (profileBtn && profileDropdown) {
    profileBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = profileDropdown.classList.contains('open');
      closeAllDropdowns();
      closeMobileMenu();
      if (!isOpen) {
        profileDropdown.classList.add('open');
        profileBtn.setAttribute('aria-expanded', 'true');
      }
    });
  }

  if (markReadBtn) {
    markReadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      notifItems.forEach((item) => item.classList.remove('unread'));
      if (notifBadge) {
        notifBadge.textContent = '0';
        notifBadge.classList.add('hidden');
      }
    });
  }

  notifItems.forEach((item) => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      if (item.classList.contains('unread')) {
        item.classList.remove('unread');
        const remaining = document.querySelectorAll('.notif-item.unread').length;
        if (notifBadge) {
          notifBadge.textContent = remaining;
          if (remaining === 0) {
            notifBadge.classList.add('hidden');
          }
        }
      }
    });
  });

  if (mobileToggle && navMenu) {
    mobileToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = navMenu.classList.contains('open');
      closeAllDropdowns();
      navMenu.classList.toggle('open', !isOpen);
      mobileToggle.setAttribute('aria-expanded', String(!isOpen));
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && searchInput && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    }
    if (e.key === 'Escape') {
      closeAllDropdowns();
      closeMobileMenu();
      if (searchInput) searchInput.blur();
    }
  });

  document.addEventListener('click', () => {
    closeAllDropdowns();
    closeMobileMenu();
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900) {
      closeMobileMenu();
    }
  });
});

// Navbar Login/Register (First Visit / Logged Out) vs Profile Menu (After Login)
(() => {
  const SESSION_KEY = 'michin_active_user';
  const guestNavAuth = document.getElementById('guestNavAuth');
  const loggedInProfileMenu = document.getElementById('loggedInProfileMenu');
  const profileAvatar = document.getElementById('profileAvatar');
  const profileDisplayName = document.getElementById('profileDisplayName');
  const profileDisplayEmail = document.getElementById('profileDisplayEmail');
  const signOutLink = document.getElementById('signOutLink');

  if (!guestNavAuth || !loggedInProfileMenu) return;

  let activeUser = null;
  try {
    activeUser = JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    activeUser = null;
  }

  if (activeUser && activeUser.email) {
    guestNavAuth.hidden = true;
    loggedInProfileMenu.hidden = false;

    const fullName = (activeUser.name || 'Michin Member').trim();
    const initials = fullName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'M';

    if (profileAvatar) profileAvatar.textContent = initials;
    if (profileDisplayName) profileDisplayName.textContent = fullName;
    if (profileDisplayEmail) profileDisplayEmail.textContent = activeUser.email;
  } else {
    guestNavAuth.hidden = false;
    loggedInProfileMenu.hidden = true;
  }

  if (signOutLink) {
    signOutLink.addEventListener('click', (e) => {
      e.preventDefault();
      localStorage.removeItem(SESSION_KEY);
      window.location.reload();
    });
  }
})();

// Live Google Sheet Catalog Sync (Add / Edit / Remove synced automatically from Products sheet)
const STOREFRONT_API_URL =
  'https://script.google.com/macros/s/AKfycbxdloxTS--jFr4eSFEDAkncB4UBOCaOAhb8kmJJw5Dfwt9_rgCV22_lwadUXoN6fbCLAg/exec';
const PRODUCTS_SYNC_EVENT_KEY = 'michin_products_updated';

const MICHIN_CATALOG = [];
window.MICHIN_CATALOG = MICHIN_CATALOG;
const catalogListeners = new Set();

function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function formatRupees(n) {
  const num = Number(String(n || '0').replace(/[^\d.]/g, '')) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

function normalizeDriveImageUrl(raw) {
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

function parseSheetImages(rawImg) {
  const list = Array.isArray(rawImg)
    ? rawImg.map((s) => String(s || '').trim()).filter(Boolean)
    : String(rawImg || '')
        .split(/[\n,|]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  return list.map(normalizeDriveImageUrl).filter(Boolean);
}

function mapSheetProductToCatalogItem(p, idx) {
  const imgs = parseSheetImages(p.images && p.images.length ? p.images : p.image);
  const primaryImg = imgs[0] || '../assets/celestialacedenim.jpg';
  const stockQty = Number(p.stock || 0);
  const sizesRaw = String(p.sizes || 'S,M,L,XL').trim();
  const sizes = sizesRaw
    .split(/[,/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const catLabel = String(p.category || 'Bottom Wear').trim() || 'Bottom Wear';
  const itemName = String(p.name || 'Michin Outfit').trim();
  const itemId = String(p.id || `ITM-${idx + 1}`).trim();
  const slug = encodeURIComponent(itemId);
  const nameParam = encodeURIComponent(itemName);

  return {
    id: itemId,
    tag: stockQty <= 0 ? 'SOLD OUT' : idx === 0 ? 'BESTSELLER' : 'NEW DROP',
    category: catLabel,
    categoryLabel: catLabel,
    badge: stockQty <= 0 ? 'Out of Stock' : idx === 0 ? 'Bestseller' : catLabel,
    name: itemName,
    price: formatRupees(p.price),
    numericPrice: Number(p.price || 0),
    stock: stockQty,
    url: `shop.html?item=${slug}&name=${nameParam}`,
    sizes: sizes.length ? sizes : ['S', 'M', 'L', 'XL'],
    desc: String(p.description || '').trim() || `${itemName} — ${catLabel} by Michin Clothing Co.`,
    highlights: [
      `${catLabel} • Stock Available: ${stockQty}`,
      `Available Sizes: ${(sizes.length ? sizes : ['S', 'M', 'L', 'XL']).join(', ')}`,
      'Crafted for Michin Clothing Co.'
    ],
    images: imgs.length ? imgs : [primaryImg],
    image: primaryImg
  };
}

function notifyCatalogUpdated() {
  catalogListeners.forEach((fn) => {
    try {
      fn(MICHIN_CATALOG);
    } catch (_) {}
  });
}

async function refreshCatalogFromSheet() {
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

    const mapped = activeList.map(mapSheetProductToCatalogItem);
    MICHIN_CATALOG.splice(0, MICHIN_CATALOG.length, ...mapped);
    notifyCatalogUpdated();
    return MICHIN_CATALOG;
  } catch (err) {
    console.error('Failed to sync products from Google Sheet:', err);
    notifyCatalogUpdated();
    return MICHIN_CATALOG;
  }
}

window.MichinCatalogSync = {
  refresh: refreshCatalogFromSheet,
  onUpdate(fn) {
    catalogListeners.add(fn);
  }
};

// Fanned Playing-Cards Gallery with Full-Size Lightbox
(() => {
  const products = MICHIN_CATALOG;

  const productTag = document.getElementById('productTag');
  const productCounter = document.getElementById('productCounter');
  const productName = document.getElementById('productName');
  const productPrice = document.getElementById('productPrice');
  const productDesc = document.getElementById('productDesc');
  const productHighlights = document.getElementById('productHighlights');
  const shopNowBtn = document.getElementById('shopNowBtn');

  const deckLeftCard = document.getElementById('deckLeftCard');
  const deckRightCard = document.getElementById('deckRightCard');
  const deckCenterCard = document.getElementById('deckCenterCard');

  const deckLeftImg = document.getElementById('deckLeftImg');
  const deckRightImg = document.getElementById('deckRightImg');
  const deckCenterImg = document.getElementById('deckCenterImg');

  const slideDots = document.getElementById('slideDots');
  const thumbnailRow = document.getElementById('thumbnailRow');

  const prevProductBtn = document.getElementById('prevProductBtn');
  const nextProductBtn = document.getElementById('nextProductBtn');
  const prevImgBtn = document.getElementById('prevImgBtn');
  const nextImgBtn = document.getElementById('nextImgBtn');

  if (!deckCenterImg) return;

  let currentProductindex = 0;
  let currentImageindex = 0;
  let autoSlideTimer = null;

  const lightbox = document.createElement('div');
  lightbox.id = 'galleryLightbox';
  lightbox.style.cssText = `
    position: fixed; inset: 0; background: rgba(24, 15, 11, 0.88);
    display: none; align-items: center; justify-content: center;
    padding: 24px; z-index: 2000;
  `;
  lightbox.innerHTML = `
    <div style="position: relative; max-width: 92vw; max-height: 90vh; background: #fffdfb; padding: 14px; border-radius: 16px; border: 1px solid #eadbd0; box-shadow: 0 24px 60px rgba(0,0,0,0.4);">
      <button type="button" id="closeLightboxBtn" aria-label="Close Full Image" style="position: absolute; top: 10px; right: 10px; width: 34px; height: 34px; border-radius: 50%; border: none; background: #3b2318; color: #fff; font-size: 16px; cursor: pointer;">&#10005;</button>
      <img id="lightboxImg" src="" alt="Full size view" style="display: block; max-width: 85vw; max-height: 82vh; width: auto; height: auto; object-fit: contain; border-radius: 10px;" />
    </div>
  `;
  document.body.appendChild(lightbox);

  const lightboxImg = document.getElementById('lightboxImg');
  const closeLightboxBtn = document.getElementById('closeLightboxBtn');

  function openFullImageLightbox(src, altText) {
    if (!src) return;
    lightboxImg.src = src;
    lightboxImg.alt = altText || 'Full size product image';
    lightbox.style.display = 'flex';
  }

  function closeFullImageLightbox() {
    lightbox.style.display = 'none';
    lightboxImg.src = '';
  }

  closeLightboxBtn.addEventListener('click', closeFullImageLightbox);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeFullImageLightbox();
  });

  function redirectToCurrentProduct() {
    const activeProduct = products[currentProductindex];
    if (activeProduct && activeProduct.url) {
      window.location.href = activeProduct.url;
    }
  }

  function applyImgWithFallback(imgEl, src, altText) {
    if (!imgEl) return;
    imgEl.onerror = () => {
      imgEl.onerror = null;
      imgEl.src = '../assets/logo.png';
    };
    imgEl.src = src;
    imgEl.alt = altText;
  }

  function updateFanCards() {
    if (!products.length) return;
    currentProductindex = Math.min(currentProductindex, products.length - 1);
    const imgs = products[currentProductindex].images || [];
    if (!imgs.length) return;

    currentImageindex = currentImageindex % imgs.length;
    const total = imgs.length;
    const leftIdx = (currentImageindex - 1 + total) % total;
    const rightIdx = (currentImageindex + 1) % total;

    applyImgWithFallback(
      deckCenterImg,
      imgs[currentImageindex],
      `${products[currentProductindex].name} main view`
    );
    applyImgWithFallback(
      deckLeftImg,
      imgs[leftIdx],
      `${products[currentProductindex].name} left view`
    );
    applyImgWithFallback(
      deckRightImg,
      imgs[rightIdx],
      `${products[currentProductindex].name} right view`
    );

    if (slideDots) {
      slideDots.querySelectorAll('.dot').forEach((d, idx) => {
        d.classList.toggle('active', idx === currentImageindex);
      });
    }

    if (thumbnailRow) {
      thumbnailRow.querySelectorAll('.thumb-btn').forEach((t, idx) => {
        t.classList.toggle('active', idx === currentImageindex);
      });
    }
  }

  function renderProduct(index) {
    clearInterval(autoSlideTimer);
    if (!products.length) {
      if (productTag) productTag.textContent = 'INVENTORY';
      if (productCounter) productCounter.textContent = '00 / 00';
      if (productName) productName.textContent = 'No Items in Inventory';
      if (productPrice) productPrice.textContent = '₹0';
      if (productDesc) productDesc.textContent = 'Add products from the Admin Panel to display them here.';
      if (productHighlights) productHighlights.innerHTML = '';
      if (slideDots) slideDots.innerHTML = '';
      if (thumbnailRow) thumbnailRow.innerHTML = '';
      deckCenterImg.src = '../assets/logo.png';
      deckLeftImg.src = '../assets/logo.png';
      deckRightImg.src = '../assets/logo.png';
      return;
    }

    currentProductindex = ((index % products.length) + products.length) % products.length;
    const product = products[currentProductindex];
    currentImageindex = 0;

    if (productTag) productTag.textContent = product.tag;
    if (productCounter) {
      productCounter.textContent = `${String(currentProductindex + 1).padStart(2, '0')} / ${String(products.length).padStart(2, '0')}`;
    }
    if (productName) productName.textContent = product.name;
    if (productPrice) productPrice.textContent = product.price;
    if (productDesc) productDesc.textContent = product.desc;
    if (shopNowBtn) shopNowBtn.href = product.url;

    if (productHighlights) {
      productHighlights.innerHTML = (product.highlights || [])
        .map((item) => `<li>${escapeHtml(item)}</li>`)
        .join('');
    }

    if (slideDots) slideDots.innerHTML = '';
    if (thumbnailRow) thumbnailRow.innerHTML = '';

    (product.images || []).forEach((imgSrc, imgIdx) => {
      if (slideDots) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = `dot ${imgIdx === 0 ? 'active' : ''}`;
        dot.setAttribute('aria-label', `Card ${imgIdx + 1}`);
        dot.addEventListener('click', () => {
          goToImage(imgIdx);
          resetAutoSlide();
        });
        slideDots.appendChild(dot);
      }

      if (thumbnailRow) {
        const thumb = document.createElement('button');
        thumb.type = 'button';
        thumb.className = `thumb-btn ${imgIdx === 0 ? 'active' : ''}`;
        const thumbImg = document.createElement('img');
        thumbImg.alt = `Thumbnail ${imgIdx + 1}`;
        thumbImg.onerror = () => {
          thumbImg.onerror = null;
          thumbImg.src = '../assets/logo.png';
        };
        thumbImg.src = imgSrc;
        thumb.appendChild(thumbImg);
        thumb.addEventListener('click', () => {
          goToImage(imgIdx);
          resetAutoSlide();
        });
        thumbnailRow.appendChild(thumb);
      }
    });

    updateFanCards();
    resetAutoSlide();
  }

  function goToImage(imgIdx) {
    if (!products.length) return;
    const totalImages = (products[currentProductindex].images || []).length;
    if (!totalImages) return;
    currentImageindex = (imgIdx + totalImages) % totalImages;
    updateFanCards();
  }

  function resetAutoSlide() {
    clearInterval(autoSlideTimer);
    if (!products.length) return;
    autoSlideTimer = setInterval(() => {
      goToImage(currentImageindex + 1);
    }, 3200);
  }

  if (deckLeftCard) {
    deckLeftCard.addEventListener('click', () => {
      goToImage(currentImageindex - 1);
      resetAutoSlide();
    });
  }

  if (deckRightCard) {
    deckRightCard.addEventListener('click', () => {
      goToImage(currentImageindex + 1);
      resetAutoSlide();
    });
  }

  if (deckCenterCard) {
    deckCenterCard.addEventListener('click', () => {
      if (products.length) openFullImageLightbox(deckCenterImg.src, deckCenterImg.alt);
    });
  }

  if (productName) productName.addEventListener('click', redirectToCurrentProduct);

  if (prevImgBtn) {
    prevImgBtn.addEventListener('click', () => {
      goToImage(currentImageindex - 1);
      resetAutoSlide();
    });
  }

  if (nextImgBtn) {
    nextImgBtn.addEventListener('click', () => {
      goToImage(currentImageindex + 1);
      resetAutoSlide();
    });
  }

  if (nextProductBtn) {
    nextProductBtn.addEventListener('click', () => {
      if (!products.length) return;
      renderProduct(currentProductindex + 1);
    });
  }

  if (prevProductBtn) {
    prevProductBtn.addEventListener('click', () => {
      if (!products.length) return;
      renderProduct(currentProductindex - 1);
    });
  }

  window.MichinGallery = {
    selectProduct(idx) {
      if (idx >= 0 && idx < products.length) {
        renderProduct(idx);
      }
    }
  };

  window.MichinCatalogSync.onUpdate(() => {
    renderProduct(currentProductindex);
  });

  renderProduct(0);
})();

// Contact Form Submission Feedback
(() => {
  const contactForm = document.getElementById('contactForm');
  const formStatus = document.getElementById('formStatus');

  if (!contactForm) return;

  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('senderName')?.value.trim();
    if (formStatus) {
      formStatus.textContent = `Thank you, ${name || 'friend'}! Your message has been received by Michin Clothing Co.`;
    }
    contactForm.reset();
  });
})();

// Responsive Michin Clothing Shop (Synced Live with Google Sheet)
(() => {
  const outfits = MICHIN_CATALOG;

  const shopGrid = document.getElementById('shopGrid');
  const shopEmpty = document.getElementById('shopEmpty');
  const resetShopFilter = document.getElementById('resetShopFilter');
  const tabs = document.querySelectorAll('.shop-tab');
  const searchInput = document.getElementById('searchInput');
  const mobileSearchInput = document.querySelector('.mobile-search-input');

  if (!shopGrid) return;

  let activeCategory = 'all';
  let searchQuery = '';

  function matchesCategoryTab(item, cat) {
    if (!cat || cat === 'all') return true;
    const c = cat.toLowerCase();
    const itemCat = String(item.category || '').toLowerCase();
    const itemLabel = String(item.categoryLabel || '').toLowerCase();
    const itemName = String(item.name || '').toLowerCase();

    if (c === 'hoodies') {
      return itemCat.includes('bottom') || itemLabel.includes('bottom') || itemCat.includes('hoodie') || itemCat.includes('denim') || itemName.includes('jeans') || itemName.includes('denim');
    }
    if (c === 'knitwear') {
      return itemCat.includes('party') || itemLabel.includes('party') || itemCat.includes('brunch') || itemLabel.includes('brunch') || itemCat.includes('knit');
    }
    if (c === 'coords') {
      return itemCat.includes('co-ord') || itemLabel.includes('co-ord') || itemCat.includes('coord') || itemLabel.includes('coord') || itemCat.includes('set');
    }
    if (c === 'tees') {
      return itemCat.includes('tee') || itemLabel.includes('tee') || itemCat.includes('top') || itemLabel.includes('top');
    }
    return itemCat.includes(c) || itemLabel.includes(c);
  }

  function getFilteredOutfits() {
    return outfits.filter((item) => {
      const matchesCat = matchesCategoryTab(item, activeCategory);
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.desc || '').toLowerCase().includes(q);

      return matchesCat && matchesSearch;
    });
  }

  function renderOutfits() {
    const list = getFilteredOutfits();
    shopGrid.innerHTML = '';

    if (list.length === 0) {
      if (shopEmpty) shopEmpty.hidden = false;
      return;
    }

    if (shopEmpty) shopEmpty.hidden = true;

    list.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'cloth-card';

      const sizesHtml = (item.sizes || [])
        .map((sz) => `<span class="size-pill">${escapeHtml(sz)}</span>`)
        .join('');

      card.innerHTML = `
        <div class="cloth-media" data-url="${escapeHtml(item.url)}">
          <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy" onerror="this.onerror=null;this.src='../assets/logo.png';" />
          <span class="cloth-badge">${escapeHtml(item.badge)}</span>
        </div>
        <div class="cloth-body">
          <span class="cloth-cat">${escapeHtml(item.categoryLabel)}</span>
          <h3 class="cloth-title" data-url="${escapeHtml(item.url)}">${escapeHtml(item.name)}</h3>
          <div class="cloth-sizes">${sizesHtml}</div>
          <div class="cloth-footer">
            <span class="cloth-price">${escapeHtml(item.price)}</span>
            <div class="cloth-actions">
              <a href="${escapeHtml(item.url)}" class="btn-view-cloth">View</a>
              <button type="button" class="btn-add-cloth">Add</button>
            </div>
          </div>
        </div>
      `;

      card.querySelectorAll('[data-url]').forEach((el) => {
        el.addEventListener('click', () => {
          window.location.href = el.getAttribute('data-url');
        });
      });

      const addBtn = card.querySelector('.btn-add-cloth');
      addBtn.addEventListener('click', () => {
        addBtn.textContent = 'Added ✓';
        addBtn.classList.add('added');
        setTimeout(() => {
          addBtn.textContent = 'Add';
          addBtn.classList.remove('added');
        }, 1400);
      });

      shopGrid.appendChild(card);
    });
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      activeCategory = tab.getAttribute('data-category');
      renderOutfits();
    });
  });

  if (resetShopFilter) {
    resetShopFilter.addEventListener('click', () => {
      activeCategory = 'all';
      searchQuery = '';
      if (searchInput) searchInput.value = '';
      if (mobileSearchInput) mobileSearchInput.value = '';
      tabs.forEach((t) => t.classList.toggle('active', t.getAttribute('data-category') === 'all'));
      renderOutfits();
    });
  }

  function handleSearch(val) {
    searchQuery = val || '';
    renderOutfits();
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => handleSearch(e.target.value));
  }
  if (mobileSearchInput) {
    mobileSearchInput.addEventListener('input', (e) => handleSearch(e.target.value));
  }

  window.MichinShopFilter = {
    setQuery(q) {
      searchQuery = q || '';
      renderOutfits();
    }
  };

  window.MichinCatalogSync.onUpdate(renderOutfits);
  renderOutfits();
})();

// Catalog Search (Searches Live MICHIN_CATALOG Items by Name, Description, Category & Price)
(() => {
  const searchInput = document.getElementById('searchInput');
  const mobileSearchInput = document.querySelector('.mobile-search-input');

  const dropdown = document.createElement('div');
  dropdown.className = 'search-results-dropdown';
  dropdown.id = 'globalSearchDropdown';
  dropdown.hidden = true;
  document.body.appendChild(dropdown);

  function runCatalogSearch(rawValue) {
    const query = (rawValue || '').trim();
    const term = query.toLowerCase();

    if (searchInput && searchInput.value !== query) searchInput.value = query;
    if (mobileSearchInput && mobileSearchInput.value !== query) mobileSearchInput.value = query;

    if (window.MichinShopFilter) {
      window.MichinShopFilter.setQuery(query);
    }

    if (!term) {
      dropdown.hidden = true;
      dropdown.innerHTML = '';
      return;
    }

    const matches = MICHIN_CATALOG.map((prod, idx) => ({
      index: idx,
      type: `${prod.categoryLabel || 'Bottom Wear'} • ${prod.tag || 'Item'}`,
      title: prod.name,
      desc: prod.desc,
      price: prod.price,
      image: prod.image || (prod.images && prod.images[0]) || '',
      url: prod.url
    })).filter((entry) => {
      const searchableBlob = `${entry.type} ${entry.title} ${entry.desc} ${entry.price}`.toLowerCase();
      return searchableBlob.includes(term);
    });

    dropdown.hidden = false;

    if (matches.length === 0) {
      dropdown.innerHTML = `<div class="search-no-match">No items found for "<strong>${escapeHtml(query)}</strong>"</div>`;
      return;
    }

    dropdown.innerHTML =
      `<div class="search-result-header">Found ${matches.length} item${matches.length > 1 ? 's' : ''}</div>` +
      matches
        .map(
          (item, i) => `
          <button type="button" class="search-result-item" data-result-idx="${i}">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" class="search-result-thumb" onerror="this.onerror=null;this.src='../assets/logo.png';" />
            <div class="search-result-body">
              <div class="search-result-type">${escapeHtml(item.type)}</div>
              <div class="search-result-title">${escapeHtml(item.title)}</div>
              <div class="search-result-desc">${escapeHtml(item.desc)}</div>
            </div>
            <span class="search-result-price">${escapeHtml(item.price)}</span>
          </button>
        `
        )
        .join('');

    dropdown.querySelectorAll('.search-result-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = matches[Number(btn.getAttribute('data-result-idx'))];
        dropdown.hidden = true;

        if (window.MichinGallery) {
          window.MichinGallery.selectProduct(picked.index);
        }

        if (window.MichinShopFilter) {
          window.MichinShopFilter.setQuery(picked.title);
        }

        const shopSection = document.getElementById('shop') || document.querySelector('.clothing-shop-section');
        if (shopSection) {
          shopSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }

  [searchInput, mobileSearchInput].forEach((input) => {
    if (!input) return;

    input.addEventListener('input', (e) => runCatalogSearch(e.target.value));
    input.addEventListener('focus', (e) => {
      if (e.target.value.trim()) runCatalogSearch(e.target.value);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const firstItem = dropdown.querySelector('.search-result-item');
        if (firstItem) firstItem.click();
      }
      if (e.key === 'Escape') {
        dropdown.hidden = true;
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target) && e.target !== searchInput && e.target !== mobileSearchInput) {
      dropdown.hidden = true;
    }
  });
})();

// Michin Shopping Cart Drawer Logic (Connected to orders.html)
(() => {
  const STORAGE_KEY = 'michin_cart_items';
  const SESSION_KEY = 'michin_active_user';
  const ORDERS_PAGE = 'orders.html';

  let cart = [];

  try {
    cart = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    cart = [];
  }

  const cartBtn = document.getElementById('cartBtn');
  const cartBadge = document.getElementById('cartBadge');
  const cartDrawer = document.getElementById('cartDrawer');
  const cartBackdrop = document.getElementById('cartBackdrop');
  const closeCartBtn = document.getElementById('closeCartBtn');
  const browseShopBtn = document.getElementById('browseShopBtn');

  const cartItemsContainer = document.getElementById('cartItemsContainer');
  const cartEmptyState = document.getElementById('cartEmptyState');
  const cartFooter = document.getElementById('cartFooter');
  const cartCountText = document.getElementById('cartCountText');
  const cartSubtotal = document.getElementById('cartSubtotal');
  const checkoutBtn = document.getElementById('checkoutBtn');
  const clearCartBtn = document.getElementById('clearCartBtn');

  if (!cartDrawer) return;

  function normKey(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }

  function resolveCatalogImage(name, fallbackSrc = '') {
    const target = normKey(name);
    if (Array.isArray(window.MICHIN_CATALOG)) {
      const matched =
        window.MICHIN_CATALOG.find((item) => normKey(item.name) === target) ||
        window.MICHIN_CATALOG.find(
          (item) => target && (normKey(item.name).includes(target) || target.includes(normKey(item.name)))
        );
      if (matched) {
        return matched.image || (Array.isArray(matched.images) && matched.images[0]) || '../assets/celestialacedenim.jpg';
      }
    }
    return normalizeDriveImageUrl(fallbackSrc) || '../assets/celestialacedenim.jpg';
  }

  function isUserLoggedIn() {
    try {
      const activeUser = JSON.parse(localStorage.getItem(SESSION_KEY));
      return Boolean(activeUser && (activeUser.email || activeUser.username));
    } catch {
      return false;
    }
  }

  function redirectToLogin() {
    window.location.href = 'auth.html';
  }

  function parsePrice(priceStr) {
    const numeric = String(priceStr || '0').replace(/[^\d.]/g, '');
    return Number(numeric) || 0;
  }

  function formatINR(amount) {
    return '₹' + amount.toLocaleString('en-IN');
  }

  function saveCart() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  }

  function openCart() {
    cartDrawer.classList.add('open');
    if (cartBackdrop) cartBackdrop.classList.add('open');
    cartDrawer.setAttribute('aria-hidden', 'false');
  }

  function closeCart() {
    cartDrawer.classList.remove('open');
    if (cartBackdrop) cartBackdrop.classList.remove('open');
    cartDrawer.setAttribute('aria-hidden', 'true');
  }

  function renderCart() {
    cart = cart.map((item) => ({
      ...item,
      image: resolveCatalogImage(item.name, item.image)
    }));
    saveCart();

    const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
    const subtotalAmount = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

    if (cartBadge) {
      cartBadge.textContent = totalQty;
      cartBadge.classList.toggle('hidden', totalQty === 0);
    }

    if (cartCountText) {
      cartCountText.textContent = `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;
    }
    if (cartSubtotal) {
      cartSubtotal.textContent = formatINR(subtotalAmount);
    }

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
          (item, index) => `
          <div class="cart-item-row">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="cart-item-img" onerror="this.onerror=null;this.src='../assets/logo.png';" />
            <div class="cart-item-info">
              <h4 class="cart-item-title">${escapeHtml(item.name)}</h4>
              <p class="cart-item-meta">Size: ${escapeHtml(item.size)} &bull; ${formatINR(item.price)}</p>
              <div class="cart-qty-controls">
                <button type="button" class="qty-btn" data-action="dec" data-index="${index}">−</button>
                <span class="qty-value">${item.qty}</span>
                <button type="button" class="qty-btn" data-action="inc" data-index="${index}">+</button>
                <button type="button" class="cart-remove-btn" data-action="remove" data-index="${index}">Remove</button>
              </div>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  function addItemToCart({ name, price, image, size = 'M' }) {
    if (!isUserLoggedIn()) {
      redirectToLogin();
      return false;
    }

    const cleanPrice = typeof price === 'number' ? price : parsePrice(price);
    const resolvedImg = resolveCatalogImage(name, image);
    const existing = cart.find((item) => item.name === name && item.size === size);

    if (existing) {
      existing.qty += 1;
      existing.image = resolvedImg;
    } else {
      cart.push({
        name,
        price: cleanPrice,
        image: resolvedImg,
        size,
        qty: 1
      });
    }

    saveCart();
    renderCart();
    return true;
  }

  window.MichinCart = {
    add: addItemToCart,
    open: openCart,
    goToOrder: () => {
      if (!isUserLoggedIn()) {
        redirectToLogin();
        return;
      }
      saveCart();
      window.location.href = ORDERS_PAGE;
    }
  };

  document.addEventListener('click', (e) => {
    const addBtn = e.target.closest('.btn-add-cloth');
    if (!addBtn) return;

    if (!isUserLoggedIn()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      redirectToLogin();
      return;
    }

    const card = addBtn.closest('.cloth-card');
    if (!card) return;

    const name = card.querySelector('.cloth-title')?.textContent.trim() || 'Michin Outfit';
    const price = card.querySelector('.cloth-price')?.textContent.trim() || '₹999';
    const image = resolveCatalogImage(name, card.querySelector('.cloth-media img')?.getAttribute('src') || '');
    const firstSize = card.querySelector('.size-pill')?.textContent.trim() || 'M';

    addItemToCart({ name, price, image, size: firstSize });
    openCart();
  }, true);

  if (cartItemsContainer) {
    cartItemsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const idx = Number(btn.getAttribute('data-index'));
      const action = btn.getAttribute('data-action');
      if (!cart[idx]) return;

      if (action === 'inc') {
        cart[idx].qty += 1;
      } else if (action === 'dec') {
        cart[idx].qty -= 1;
        if (cart[idx].qty <= 0) cart.splice(idx, 1);
      } else if (action === 'remove') {
        cart.splice(idx, 1);
      }

      saveCart();
      renderCart();
    });
  }

  if (cartBtn) cartBtn.addEventListener('click', openCart);
  if (closeCartBtn) closeCartBtn.addEventListener('click', closeCart);
  if (cartBackdrop) cartBackdrop.addEventListener('click', closeCart);
  if (browseShopBtn) browseShopBtn.addEventListener('click', closeCart);

  if (clearCartBtn) {
    clearCartBtn.addEventListener('click', () => {
      cart = [];
      saveCart();
      renderCart();
    });
  }

  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', () => {
      if (!isUserLoggedIn()) {
        redirectToLogin();
        return;
      }
      if (!cart.length) {
        openCart();
        return;
      }
      saveCart();
      window.location.href = ORDERS_PAGE;
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeCart();
  });

  renderCart();
})();

// Start initial live sync & listen for cross-tab inventory changes
refreshCatalogFromSheet();
window.addEventListener('storage', (e) => {
  if (e.key === PRODUCTS_SYNC_EVENT_KEY) {
    refreshCatalogFromSheet();
  }
});