document.addEventListener('DOMContentLoaded', async () => {
  const SHEET_API_URL = 'https://script.google.com/macros/s/AKfycbwMJ70ttHzpTj23O5MHWWSVlKQ1vbDDFDe0117AddC-WGlZq-Hebr3ULuctrtzn-NPeUg/exec';
  const SESSION_KEY = 'michin_active_user';

  let activeUser = null;
  try {
    activeUser = JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    activeUser = null;
  }

  if (!activeUser || !activeUser.username) {
    window.location.href = 'auth.html';
    return;
  }

  let currentProfileImg = activeUser.profileImg || '';

  const profileAlert = document.getElementById('profileAlert');
  const profileForm = document.getElementById('profileForm');
  const saveProfileBtn = document.getElementById('saveProfileBtn');
  const logoutBtn = document.getElementById('profileLogoutBtn');

  const avatarPreviewImg = document.getElementById('avatarPreviewImg');
  const avatarInitials = document.getElementById('avatarInitials');
  const profileImgInput = document.getElementById('profileImgInput');
  const removePhotoBtn = document.getElementById('removePhotoBtn');

  const heroNameEl = document.getElementById('heroDisplayName');
  const heroSubEl = document.getElementById('heroUsernameEmail');
  const completionEl = document.getElementById('completionStatus');

  const usernameInput = document.getElementById('profUsername');
  const nameInput = document.getElementById('profName');
  const emailInput = document.getElementById('profEmail');
  const dobInput = document.getElementById('profDob');
  const mobileInput = document.getElementById('profMobile');
  const linkInput = document.getElementById('profLink');
  const addressInput = document.getElementById('profAddress');
  const cityStatePinInput = document.getElementById('profCityStatePin');

  function showAlert(msg, type = 'success') {
    profileAlert.textContent = msg;
    profileAlert.className = `profile-alert ${type}`;
    profileAlert.hidden = false;
  }

  function getInitials(nameStr) {
    const parts = String(nameStr || 'M').trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }

  function renderAvatar(imgDataUrl, nameStr) {
    avatarInitials.textContent = getInitials(nameStr);
    if (imgDataUrl) {
      avatarPreviewImg.src = imgDataUrl;
      avatarPreviewImg.hidden = false;
      avatarInitials.hidden = true;
      removePhotoBtn.hidden = false;
    } else {
      avatarPreviewImg.removeAttribute('src');
      avatarPreviewImg.hidden = true;
      avatarInitials.hidden = false;
      removePhotoBtn.hidden = true;
    }
  }

  function updateCompletionBadge(user) {
    const optionalFields = [
      user.profileImg,
      user.dob,
      user.mobile,
      user.socialLink,
      user.address,
      user.cityStatePin
    ];
    const filledCount = optionalFields.filter((val) => String(val || '').trim() !== '').length;
    completionEl.textContent = filledCount === 6
      ? 'Profile Complete (6/6)'
      : `${filledCount}/6 Optional Details Filled`;
  }

  function populateUI(user) {
    currentProfileImg = user.profileImg || '';
    renderAvatar(currentProfileImg, user.name || user.username);
    heroNameEl.textContent = user.name || 'Michin Member';
    heroSubEl.textContent = `@${user.username} · ${user.email || ''}`;
    updateCompletionBadge(user);

    usernameInput.value = user.username || '';
    nameInput.value = user.name || '';
    emailInput.value = user.email || '';
    dobInput.value = user.dob || '';
    mobileInput.value = user.mobile || '';
    linkInput.value = user.socialLink || '';
    addressInput.value = user.address || '';
    cityStatePinInput.value = user.cityStatePin || '';
  }

  // Compress selected photo to 200x200 JPEG (~12KB) so it fits cleanly inside Google Sheets cell
  function compressImageToDataUrl(file, maxSize = 200, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = maxSize;
          canvas.height = maxSize;
          const ctx = canvas.getContext('2d');

          // Center-crop square
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, maxSize, maxSize);

          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });
  }

  profileImgInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showAlert('Please select a valid image file (JPG, PNG, or WebP).', 'error');
      return;
    }

    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      currentProfileImg = compressedDataUrl;
      renderAvatar(currentProfileImg, nameInput.value || activeUser.username);
      showAlert('Photo ready! Click "Save Profile & Photo" below to save it to your account.', 'success');
    } catch {
      showAlert('Could not process this image. Try another photo.', 'error');
    }
  });

  removePhotoBtn.addEventListener('click', () => {
    currentProfileImg = '';
    profileImgInput.value = '';
    renderAvatar('', nameInput.value || activeUser.username);
    showAlert('Photo removed. Click "Save Profile & Photo" to update.', 'success');
  });

  populateUI(activeUser);

  // Sync latest saved profile & photo from MichinUsers sheet
  try {
    const qs = new URLSearchParams({ action: 'getProfile', username: activeUser.username }).toString();
    const res = await fetch(`${SHEET_API_URL}?${qs}`);
    const data = await res.json();
    if (data && data.ok && data.user) {
      activeUser = { ...activeUser, ...data.user };
      localStorage.setItem(SESSION_KEY, JSON.stringify(activeUser));
      populateUI(activeUser);
    }
  } catch {
    // Keep local session if temporarily offline
  }

  // Save profile details + photo via POST (handles image data cleanly)
  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    profileAlert.hidden = true;

    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const dob = dobInput.value.trim();
    const mobile = mobileInput.value.trim();
    const socialLink = linkInput.value.trim();
    const address = addressInput.value.trim();
    const cityStatePin = cityStatePinInput.value.trim();

    if (!name || !email) {
      showAlert('Full Name and Email are required.', 'error');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showAlert('Please enter a valid email address.', 'error');
      return;
    }

    if (mobile && !/^[0-9+\-\s]{7,15}$/.test(mobile)) {
      showAlert('Please enter a valid mobile number.', 'error');
      return;
    }

    saveProfileBtn.disabled = true;
    saveProfileBtn.textContent = 'Saving...';

    try {
      const payload = {
        action: 'updateProfile',
        username: activeUser.username,
        name,
        email,
        dob,
        mobile,
        socialLink,
        address,
        cityStatePin,
        profileImg: currentProfileImg
      };

      const res = await fetch(SHEET_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!data.ok) {
        showAlert(data.error || 'Could not save profile details.', 'error');
        return;
      }

      activeUser = { ...activeUser, ...data.user };
      localStorage.setItem(SESSION_KEY, JSON.stringify(activeUser));
      populateUI(activeUser);
      showAlert('Profile & photo saved to MichinUsers sheet!', 'success');
    } catch {
      showAlert('Network error while saving profile.', 'error');
    } finally {
      saveProfileBtn.disabled = false;
      saveProfileBtn.textContent = 'Save Profile & Photo →';
    }
  });

  logoutBtn.addEventListener('click', () => {
    localStorage.removeItem(SESSION_KEY);
    window.location.href = 'auth.html';
  });
});