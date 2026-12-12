document.addEventListener('DOMContentLoaded', () => {
  // Customer Users Sheet API
  const SHEET_API_URL =
    'https://script.google.com/macros/s/AKfycbw2dtmwQtTaKspek88OgvDi6Z-5rqekzj_KVQv031kZ2zU7A_HhP3RzI3ZpcnWQ8FhSVA/exec';
  const SESSION_KEY = 'michin_active_user';

  // Admin Inventory & OTP API (Latest Active Deployment)
  const ADMIN_API_URL =
    'https://script.google.com/macros/s/AKfycbxdloxTS--jFr4eSFEDAkncB4UBOCaOAhb8kmJJw5Dfwt9_rgCV22_lwadUXoN6fbCLAg/exec';
  const ADMIN_SESSION_KEY = 'michin_admin_session';
  const ADMIN_IDENTIFIERS = ['michin5655@gmail.com', 'michin.label.np'];

  const loginTabBtn = document.getElementById('loginTabBtn');
  const registerTabBtn = document.getElementById('registerTabBtn');
  const updatePassTabBtn = document.getElementById('updatePassTabBtn');

  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const updatePasswordForm = document.getElementById('updatePasswordForm');

  const toRegisterLink = document.getElementById('toRegisterLink');
  const toLoginLink = document.getElementById('toLoginLink');
  const openUpdatePassLink = document.getElementById('openUpdatePassLink');
  const authAlert = document.getElementById('authAlert');

  // Ensure Admin OTP Form exists in DOM even if HTML was cached
  function ensureAdminOtpForm() {
    let form = document.getElementById('adminOtpForm');
    if (!form && loginForm && loginForm.parentElement) {
      form = document.createElement('form');
      form.id = 'adminOtpForm';
      form.className = 'auth-form';
      form.hidden = true;
      form.noValidate = true;
      form.innerHTML = `
        <div class="form-intro">
          <h2>Admin OTP Verification</h2>
          <p id="adminOtpHint">Enter the 6-digit OTP sent to michin5655@gmail.com.</p>
        </div>
        <div class="field-group">
          <label for="adminOtpInput">6-Digit Gmail OTP</label>
          <input type="text" id="adminOtpInput" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="Enter 6-digit OTP" required />
        </div>
        <button type="submit" class="btn-auth-primary" id="adminVerifyOtpBtn">Verify &amp; Open Admin Panel &#8594;</button>
        <p class="switch-prompt">
          Entered wrong details?
          <button type="button" class="inline-switch-btn" id="adminBackToLoginBtn">Back to Sign In</button>
        </p>
      `;
      loginForm.insertAdjacentElement('afterend', form);
    }
    return {
      form,
      hint: document.getElementById('adminOtpHint'),
      input: document.getElementById('adminOtpInput'),
      verifyBtn: document.getElementById('adminVerifyOtpBtn'),
      backBtn: document.getElementById('adminBackToLoginBtn')
    };
  }

  const adminOtpUI = ensureAdminOtpForm();
  let pendingAdminIdentifier = '';

  let activeSession = null;
  try {
    activeSession = JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    activeSession = null;
  }

  const updUsernameInput = document.getElementById('updUsername');
  if (activeSession && activeSession.username && updUsernameInput) {
    updUsernameInput.value = activeSession.username;
    updUsernameInput.readOnly = true;
  }

  function showAlert(message, type = 'error') {
    if (!authAlert) return;
    authAlert.textContent = message;
    authAlert.className = `auth-alert ${type}`;
    authAlert.hidden = false;
  }

  function clearAlert() {
    if (!authAlert) return;
    authAlert.hidden = true;
    authAlert.textContent = '';
  }

  function switchTab(mode) {
    clearAlert();
    pendingAdminIdentifier = '';
    const isLogin = mode === 'login';
    const isRegister = mode === 'register';
    const isUpdate = mode === 'update';

    loginTabBtn.classList.toggle('active', isLogin);
    loginTabBtn.setAttribute('aria-selected', String(isLogin));

    registerTabBtn.classList.toggle('active', isRegister);
    registerTabBtn.setAttribute('aria-selected', String(isRegister));

    updatePassTabBtn.classList.toggle('active', isUpdate);
    updatePassTabBtn.setAttribute('aria-selected', String(isUpdate));

    loginForm.hidden = !isLogin;
    registerForm.hidden = !isRegister;
    updatePasswordForm.hidden = !isUpdate;
    if (adminOtpUI.form) adminOtpUI.form.hidden = true;
  }

  loginTabBtn.addEventListener('click', () => switchTab('login'));
  registerTabBtn.addEventListener('click', () => switchTab('register'));
  updatePassTabBtn.addEventListener('click', () => switchTab('update'));
  toRegisterLink.addEventListener('click', () => switchTab('register'));
  toLoginLink.addEventListener('click', () => switchTab('login'));
  openUpdatePassLink.addEventListener('click', (e) => {
    e.preventDefault();
    switchTab('update');
  });

  if (adminOtpUI.backBtn) {
    adminOtpUI.backBtn.addEventListener('click', () => {
      pendingAdminIdentifier = '';
      if (adminOtpUI.input) adminOtpUI.input.value = '';
      switchTab('login');
    });
  }

  if (window.location.hash === '#register') {
    switchTab('register');
  } else if (window.location.hash === '#update-password') {
    switchTab('update');
  }

  document.querySelectorAll('.toggle-pass-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.getAttribute('data-target'));
      if (!input) return;
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.textContent = isHidden ? 'Hide' : 'Show';
    });
  });

  async function fetchJsonSafe(url) {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store'
    });
    const rawText = await res.text();
    try {
      return JSON.parse(rawText);
    } catch {
      const snippet = rawText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
      return { ok: false, error: snippet || `HTTP ${res.status}: Invalid response from Apps Script` };
    }
  }

  async function callApi(params) {
    const query = new URLSearchParams({ ...params, t: String(Date.now()) }).toString();
    return fetchJsonSafe(`${SHEET_API_URL}?${query}`);
  }

  async function callAdminApi(params) {
    const query = new URLSearchParams({ ...params, t: String(Date.now()) }).toString();
    return fetchJsonSafe(`${ADMIN_API_URL}?${query}`);
  }

  function isAdminIdentifier(val) {
    return ADMIN_IDENTIFIERS.includes(String(val || '').trim().toLowerCase());
  }

  // CUSTOMER REGISTRATION
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();

    const username = document.getElementById('regUsername').value.trim().toLowerCase();
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim().toLowerCase();
    const password = document.getElementById('regPassword').value;
    const confirm = document.getElementById('regConfirm').value;
    const agreed = document.getElementById('agreeTerms').checked;

    if (!username || !name || !email || !password) {
      showAlert('Please fill in all required fields.');
      return;
    }
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      showAlert('Username must be 3-20 chars (lowercase letters, numbers, or _ only).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showAlert('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      showAlert('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      showAlert('Passwords do not match.');
      return;
    }
    if (!agreed) {
      showAlert('Please accept the Terms of Service & Privacy Policy.');
      return;
    }

    const submitBtn = registerForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating Account...';

    try {
      const data = await callApi({ action: 'register', username, name, email, password });
      if (!data.ok) {
        showAlert(data.error || 'Could not register.');
        return;
      }

      localStorage.setItem(SESSION_KEY, JSON.stringify(data.user));
      window.MichinNotifications?.notifyAccountCreated(data.user);

      showAlert(`Account created for @${data.user.username}! Redirecting...`, 'success');
      setTimeout(() => {
        window.location.href = 'index.html';
      }, 800);
    } catch (err) {
      showAlert(`Register error: ${err && err.message ? err.message : 'Network error'}`);
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = 'Create Account &#8594;';
    }
  });

  // LOGIN (ADMIN OTP + CUSTOMER)
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();

    const identifier = document.getElementById('loginIdentifier').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;

    if (!identifier || !password) {
      showAlert('Please enter username/email and password.');
      return;
    }

    const submitBtn = loginForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;

    // 1. ADMIN LOGIN FLOW
    if (isAdminIdentifier(identifier)) {
      submitBtn.textContent = 'Sending OTP...';
      showAlert('Sending 6-digit OTP to michin5655@gmail.com...', 'success');
      try {
        const adminRes = await callAdminApi({
          action: 'adminLoginStart',
          identifier,
          password: password.trim()
        });

        if (!adminRes || !adminRes.ok) {
          showAlert((adminRes && adminRes.error) || 'Incorrect admin password.');
          return;
        }

        if (adminRes.role === 'admin_otp_required' || adminRes.otpRequired === true) {
          pendingAdminIdentifier = identifier;
          loginForm.hidden = true;
          if (adminOtpUI.form) {
            adminOtpUI.form.hidden = false;
            if (adminOtpUI.hint) {
              adminOtpUI.hint.textContent = `Enter the 6-digit OTP sent to ${adminRes.adminEmail || 'michin5655@gmail.com'} (valid for 5 mins).`;
            }
            if (adminOtpUI.input) {
              adminOtpUI.input.value = '';
              adminOtpUI.input.focus();
            }
          }
          showAlert(adminRes.message || '6-digit OTP sent to michin5655@gmail.com.', 'success');
        } else {
          showAlert(`Server reply: ${JSON.stringify(adminRes)}`);
        }
      } catch (err) {
        showAlert(`Admin OTP error: ${err && err.message ? err.message : 'Check internet / Apps Script deployment'}`);
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'Sign In &#8594;';
      }
      return;
    }

    // 2. CUSTOMER LOGIN FLOW
    submitBtn.textContent = 'Signing In...';
    try {
      const data = await callApi({ action: 'verifyLogin', identifier, password });
      if (!data.ok || !data.user) {
        showAlert(data.error || 'Invalid credentials.');
        return;
      }

      localStorage.setItem(SESSION_KEY, JSON.stringify(data.user));
      window.MichinNotifications?.notifyLoggedIn(data.user);

      showAlert(`Welcome back, ${data.user.name} (@${data.user.username})! Redirecting...`, 'success');
      setTimeout(() => {
        window.location.href = 'index.html';
      }, 800);
    } catch (err) {
      showAlert(`Login error: ${err && err.message ? err.message : 'Network error'}`);
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = 'Sign In &#8594;';
    }
  });

  // ADMIN 6-DIGIT OTP VERIFICATION
  if (adminOtpUI.form) {
    adminOtpUI.form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();

      const otp = adminOtpUI.input ? adminOtpUI.input.value.trim() : '';
      if (!/^\d{6}$/.test(otp)) {
        showAlert('Please enter a valid 6-digit numeric OTP.');
        return;
      }

      if (adminOtpUI.verifyBtn) {
        adminOtpUI.verifyBtn.disabled = true;
        adminOtpUI.verifyBtn.textContent = 'Verifying OTP...';
      }

      try {
        const res = await callAdminApi({
          action: 'adminVerifyOtp',
          identifier: pendingAdminIdentifier,
          otp
        });

        if (!res || !res.ok || !res.token) {
          showAlert((res && res.error) || 'Invalid or expired OTP.');
          return;
        }

        sessionStorage.setItem(
          ADMIN_SESSION_KEY,
          JSON.stringify({
            token: res.token,
            email: res.email || 'michin5655@gmail.com',
            userId: res.userId || 'michin.label.np'
          })
        );

        showAlert('Admin verified! Opening Admin Panel...', 'success');
        setTimeout(() => {
          window.location.href = 'admin.html';
        }, 600);
      } catch (err) {
        showAlert(`OTP verify error: ${err && err.message ? err.message : 'Network error'}`);
      } finally {
        if (adminOtpUI.verifyBtn) {
          adminOtpUI.verifyBtn.disabled = false;
          adminOtpUI.verifyBtn.innerHTML = 'Verify &amp; Open Admin Panel &#8594;';
        }
      }
    });
  }

  // UPDATE PASSWORD
  updatePasswordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();

    const username = document.getElementById('updUsername').value.trim().toLowerCase();
    const currentPassword = document.getElementById('updCurrentPassword').value;
    const newPassword = document.getElementById('updNewPassword').value;
    const confirmNew = document.getElementById('updConfirmPassword').value;

    if (!username || !currentPassword || !newPassword) {
      showAlert('Please fill in username, current password, and new password.');
      return;
    }
    if (newPassword.length < 6) {
      showAlert('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNew) {
      showAlert('New passwords do not match.');
      return;
    }

    const submitBtn = updatePasswordForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Updating...';

    try {
      const data = await callApi({
        action: 'updatePassword',
        username,
        currentPassword,
        newPassword
      });

      if (!data.ok) {
        showAlert(data.error || 'Could not update password.');
        return;
      }

      const targetUser =
        activeSession && activeSession.username === username
          ? activeSession
          : { username };
      window.MichinNotifications?.notifyPasswordChanged(targetUser);

      showAlert(data.message || 'Password updated successfully!', 'success');
      updatePasswordForm.reset();
      if (activeSession && activeSession.username && updUsernameInput) {
        updUsernameInput.value = activeSession.username;
      }
    } catch (err) {
      showAlert(`Password update error: ${err && err.message ? err.message : 'Network error'}`);
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = 'Update Password &#8594;';
    }
  });
});