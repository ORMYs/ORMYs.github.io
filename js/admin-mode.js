(function () {
  'use strict';

  const vaultUrl = document.currentScript.dataset.adminVault;
  const storageKey = 'ormys.admin-mode.v1';
  const sessionLength = 60 * 60 * 1000;
  const entry = document.querySelector('[data-admin-post]');
  const toggle = document.getElementById('admin-mode-toggle');

  function clearSession() {
    sessionStorage.removeItem(storageKey);
  }

  function readSession() {
    try {
      const session = JSON.parse(sessionStorage.getItem(storageKey));
      if (session && typeof session.key === 'string' && typeof session.salt === 'string' &&
          Number.isFinite(session.expiresAt) && Date.now() < session.expiresAt) return session;
      if (session) clearSession();
    } catch {
      return null;
    }
    return null;
  }

  function decodeBase64(value) {
    return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
  }

  async function loadVault() {
    const response = await fetch(vaultUrl, { cache: 'no-cache' });
    if (!response.ok) throw new Error('Password table is unavailable');
    const vault = await response.json();
    if (vault.version !== 1 || vault.iterations !== 600000) throw new Error('Unsupported password table');
    return vault;
  }

  async function deriveVaultKey(password, pattern, vault) {
    const credentials = new TextEncoder().encode(JSON.stringify([password, pattern]));
    const baseKey = await crypto.subtle.importKey('raw', credentials, 'PBKDF2', false, ['deriveBits']);
    return crypto.subtle.deriveBits({
      name: 'PBKDF2',
      salt: decodeBase64(vault.salt),
      iterations: vault.iterations,
      hash: 'SHA-256',
    }, baseKey, 256);
  }

  async function unlockVault(rawKey, vault) {
    const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodeBase64(vault.nonce) },
      key, decodeBase64(vault.ciphertext));
    return JSON.parse(new TextDecoder().decode(plaintext));
  }

  function patternInput(grid, onChange) {
    const buttons = [...grid.querySelectorAll('[data-admin-point]')];
    const canvas = grid.querySelector('canvas');
    const context = canvas.getContext('2d');
    const points = [];
    let pointerId = null;

    function draw(endpoint) {
      const bounds = grid.getBoundingClientRect();
      canvas.width = Math.round(bounds.width * devicePixelRatio);
      canvas.height = Math.round(bounds.height * devicePixelRatio);
      context.scale(devicePixelRatio, devicePixelRatio);
      context.strokeStyle = getComputedStyle(grid).color;
      context.lineWidth = 3;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.beginPath();
      points.forEach((button, index) => {
        const rect = button.getBoundingClientRect();
        const x = rect.left + rect.width / 2 - bounds.left;
        const y = rect.top + rect.height / 2 - bounds.top;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      if (endpoint) context.lineTo(endpoint.clientX - bounds.left, endpoint.clientY - bounds.top);
      context.stroke();
    }

    function add(button) {
      if (!buttons.includes(button) || points.includes(button)) return;
      points.push(button);
      button.setAttribute('aria-pressed', 'true');
      onChange(points.length);
    }

    function reset() {
      points.length = 0;
      buttons.forEach((button) => button.setAttribute('aria-pressed', 'false'));
      onChange(0);
      draw();
    }

    grid.addEventListener('pointerdown', (event) => {
      if (pointerId !== null || event.button !== 0 || !buttons.includes(event.target)) return;
      pointerId = event.pointerId;
      grid.setPointerCapture(pointerId);
      add(event.target);
      draw(event);
    });
    grid.addEventListener('pointermove', (event) => {
      if (event.pointerId !== pointerId) return;
      const samples = event.getCoalescedEvents?.();
      for (const sample of samples?.length ? samples : [event]) {
        add(document.elementFromPoint(sample.clientX, sample.clientY));
      }
      draw(event);
    });
    grid.addEventListener('lostpointercapture', (event) => {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
      draw();
    });
    grid.addEventListener('click', (event) => {
      add(event.target);
      draw();
    });
    window.addEventListener('resize', () => draw());

    return { reset, value: () => points.map((button) => button.dataset.adminPoint).join('') };
  }

  function setupAbout() {
    const dialog = document.getElementById('admin-mode-dialog');
    const form = document.getElementById('admin-mode-form');
    const passwordStep = document.getElementById('admin-password-step');
    const patternStep = document.getElementById('admin-pattern-step');
    const password = document.getElementById('admin-password');
    const submit = document.getElementById('admin-mode-submit');
    const cancel = document.getElementById('admin-mode-cancel');
    const error = document.getElementById('admin-mode-error');
    const status = document.getElementById('admin-mode-status');
    const grid = patternStep.querySelector('.admin-pattern');
    let busy = false;
    let expiryTimer;

    const pattern = patternInput(grid, (length) => {
      if (!patternStep.hidden) submit.disabled = busy || length < 4;
    });

    function updateStatus() {
      clearTimeout(expiryTimer);
      const session = readSession();
      toggle.textContent = session ? '退出管理员模式' : '管理员模式';
      status.textContent = session ? '当前标签页已解锁' : '';
      status.hidden = !session;
      if (session) expiryTimer = setTimeout(updateStatus, session.expiresAt - Date.now());
    }

    function showPasswordStep() {
      form.reset();
      passwordStep.hidden = false;
      patternStep.hidden = true;
      pattern.reset();
      error.textContent = '';
      submit.disabled = false;
      submit.textContent = '下一步';
    }

    toggle.addEventListener('click', () => {
      if (readSession()) {
        clearSession();
        updateStatus();
        return;
      }
      showPasswordStep();
      dialog.showModal();
      password.focus();
      if (!window.crypto?.subtle) error.textContent = '请通过 HTTPS 或 localhost 打开博客。';
    });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', (event) => {
      if (busy) event.preventDefault();
    });
    dialog.addEventListener('close', showPasswordStep);
    document.getElementById('admin-pattern-reset').addEventListener('click', () => pattern.reset());
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy) return;
      if (patternStep.hidden) {
        if (!password.value) {
          error.textContent = '请输入管理员密码。';
          return;
        }
        error.textContent = '';
        passwordStep.hidden = true;
        patternStep.hidden = false;
        submit.textContent = '解锁';
        pattern.reset();
        grid.querySelector('button').focus();
        return;
      }
      if (pattern.value().length < 4) return;

      busy = true;
      cancel.disabled = submit.disabled = true;
      patternStep.inert = true;
      error.textContent = '';
      try {
        const vault = await loadVault();
        const key = await deriveVaultKey(password.value, pattern.value(), vault);
        await unlockVault(key, vault);
        sessionStorage.setItem(storageKey, JSON.stringify({
          key: btoa(String.fromCharCode(...new Uint8Array(key))),
          salt: vault.salt,
          expiresAt: Date.now() + sessionLength,
        }));
        dialog.close();
        updateStatus();
      } catch (failure) {
        showPasswordStep();
        password.focus();
        error.textContent = failure.name === 'OperationError'
          ? '密码或图案不正确，请重试。'
          : '无法解锁管理员模式，请检查连接和浏览器设置。';
      } finally {
        busy = false;
        cancel.disabled = false;
        patternStep.inert = false;
      }
    });

    window.addEventListener('pageshow', updateStatus);
    document.addEventListener('visibilitychange', updateStatus);
    updateStatus();
  }

  function setupArticle(session) {
    const container = entry.querySelector('[data-hbe-format]');
    const form = container?.querySelector('#hbeForm');
    const input = form?.querySelector('#hbePass');
    if (!input || !window.crypto?.subtle) return;

    // The deferred theme script runs before the plug-in initialises at DOMContentLoaded.
    // Keep an administrator unlock out of the plug-in's persistent per-post cache.
    container.dataset.autoSave = 'false';

    function isCurrent() {
      const current = readSession();
      return current?.key === session.key && current.expiresAt === session.expiresAt;
    }

    async function unlockArticle() {
      try {
        const vault = await loadVault();
        if (!isCurrent()) return;
        if (vault.salt !== session.salt) {
          clearSession();
          return;
        }
        const passwords = await unlockVault(decodeBase64(session.key), vault);
        const postPath = entry.dataset.adminPost;
        if (!Object.hasOwn(passwords, postPath) || !isCurrent() || !input.isConnected || input.disabled) return;

        function relock() {
          if (!isCurrent()) location.reload();
        }

        input.value = passwords[postPath];
        form.requestSubmit();
        input.value = '';
        setTimeout(relock, session.expiresAt - Date.now());
        window.addEventListener('pageshow', relock);
        document.addEventListener('visibilitychange', relock);
      } catch {
        // The original password form remains available if automatic unlocking fails.
      }
    }

    document.addEventListener('DOMContentLoaded', unlockArticle, { once: true });
  }

  if (toggle) setupAbout();
  const session = entry && readSession();
  if (session) setupArticle(session);
})();
