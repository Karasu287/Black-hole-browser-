const { ipcRenderer, webFrame, contextBridge } = require('electron');

const isInternalPage = (() => {
  try {
    return window.location.protocol === 'eclipse:' ||
           window.location.protocol === 'blackhole:' ||
           (window.location.protocol === 'file:' && (
             window.location.pathname.includes('renderer') ||
             window.location.pathname.endsWith('history.html') ||
             window.location.pathname.endsWith('downloads.html') ||
             window.location.pathname.endsWith('settings.html') ||
             window.location.pathname.endsWith('newtab.html') ||
             window.location.pathname.endsWith('incognito.html') ||
             window.location.pathname.endsWith('error.html')
           ));
  } catch (e) {
    return false;
  }
})();

// Expose safe Electron API for internal browser pages (eclipse://, blackhole://, internal file pages)
try {
  if (isInternalPage && contextBridge && typeof contextBridge.exposeInMainWorld === 'function') {
    contextBridge.exposeInMainWorld('electronAPI', {
      getHistory: (limit) => ipcRenderer.invoke('history-get', limit),
      clearHistory: () => ipcRenderer.invoke('history-clear'),
      removeHistoryItem: (idOrUrl) => ipcRenderer.invoke('history-remove-item', idOrUrl),
      getDownloads: (limit) => ipcRenderer.invoke('downloads-get', limit),
      clearDownloads: () => ipcRenderer.invoke('downloads-clear'),
      removeDownloadItem: (id) => ipcRenderer.invoke('downloads-remove-item', id),
      openDownloadFile: (filePath) => ipcRenderer.invoke('downloads-open-file', filePath),
      showDownloadInFolder: (filePath) => ipcRenderer.invoke('downloads-show-in-folder', filePath),
      openDownloadsFolder: () => ipcRenderer.invoke('downloads-open-folder'),
      getDownloadFileIcon: (filePath) => ipcRenderer.invoke('downloads-get-file-icon', filePath),
      startDownloadDrag: (filePath) => ipcRenderer.send('downloads-start-drag', filePath),
      endDownloadDrag: () => ipcRenderer.send('downloads-end-drag'),
      onDownloadUpdated: (callback) => {
        ipcRenderer.on('download-updated', (event, data) => callback(data));
      },
      getSettings: () => ipcRenderer.invoke('settings-get'),
      updateSettings: (settings) => ipcRenderer.invoke('settings-update', settings),
      onThemeChanged: (callback) => {
        ipcRenderer.on('theme-changed', (event, data) => callback(data));
      },
      onNeonThemeChanged: (callback) => {
        ipcRenderer.on('neon-theme-changed', (event, data) => callback(data));
      },
      onSettingsChanged: (callback) => {
        ipcRenderer.on('settings-changed', (event, data) => callback(data));
      },
      onNewtabActivated: (callback) => {
        ipcRenderer.on('newtab-activated', () => callback());
      },
      selectBackgroundImage: () => ipcRenderer.invoke('select-background-image'),
      navigate: (url) => ipcRenderer.invoke('nav-navigate', url),
      createTab: (options) => ipcRenderer.invoke('tabs-create', options),
      closeTab: (id) => ipcRenderer.invoke('tabs-close', id),
      openExternal: (url) => ipcRenderer.invoke('open-external', url),
      openSettings: (section) => ipcRenderer.invoke('open-settings-modal', section),
      setVerticalTabs: (opts) => ipcRenderer.invoke('vertical-tabs-set', opts),
      getSttStatus: () => ipcRenderer.invoke('stt-get-status'),
      checkIsDefaultBrowser: () => ipcRenderer.invoke('check-is-default-browser'),
      setAsDefaultBrowser: () => ipcRenderer.invoke('set-as-default-browser'),
      getDpiStatus: () => ipcRenderer.invoke('dpi-get-status'),
      toggleDpi: (enable) => ipcRenderer.invoke('dpi-toggle', enable),
      getDnsStatus: () => ipcRenderer.invoke('dns-get-status'),
      getAdblockStatus: () => ipcRenderer.invoke('adblock-get-status'),
      toggleAdblock: (enable) => ipcRenderer.invoke('adblock-toggle', enable),
      resetAdblockStats: () => ipcRenderer.invoke('adblock-reset-stats'),
      clearCache: () => ipcRenderer.invoke('settings-clear-cache'),
      getShortcuts: () => ipcRenderer.invoke('shortcuts-get'),
      updateShortcut: (id, accelerator) => ipcRenderer.invoke('shortcuts-update', id, accelerator),
      toggleShortcut: (id, enabled) => ipcRenderer.invoke('shortcuts-toggle', id, enabled),
      resetShortcuts: () => ipcRenderer.invoke('shortcuts-reset'),
      checkForUpdates: (manual) => ipcRenderer.invoke('check-for-updates', { manual }),
      downloadUpdate: (url) => ipcRenderer.invoke('download-update', url),
      installUpdate: (installerPath) => ipcRenderer.invoke('install-update', installerPath),
      getVersionInfo: () => ipcRenderer.invoke('get-version-info'),
      saveUpdateSettings: (s) => ipcRenderer.invoke('save-update-settings', s),
      getZapretInfo: () => ipcRenderer.invoke('zapret-get-info'),
      checkZapretUpdates: (manual, autoInstall) => ipcRenderer.invoke('zapret-check-updates', { manual, autoInstall }),
      installZapretUpdate: (url, version) => ipcRenderer.invoke('zapret-install-update', url, version),
      onUpdateProgress: (cb) => ipcRenderer.on('update-download-progress', (_ev, d) => cb(d)),
      onZapretProgress: (cb) => ipcRenderer.on('zapret-update-progress', (_ev, d) => cb(d)),
      checkVirusTotal: (filePathOrUrl) => ipcRenderer.invoke('check-virustotal', filePathOrUrl),
      resolveFavicon: (url, forceRefresh) => ipcRenderer.invoke('resolve-shortcut-favicon', url, forceRefresh)
    });
  }
} catch (e) {
  console.warn('Failed to expose internal electronAPI:', e);
}

// Shield: Block guest web pages from calling window.close() to kill tabs/browser
try {
  if (!window.opener) {
    window.close = function() {
      console.warn('[Black hole Shield] Blocked isolated window.close() call');
    };
  }
} catch (e) {}

// Neon theme sync for tabs and floating PiP
let currentTabNeonColor = '#a855f7';
let currentTabNeonEnabled = true;

function applyTabNeonColor(hexColor, glowEnabled = currentTabNeonEnabled) {
  if (hexColor && typeof hexColor === 'string') {
    currentTabNeonColor = hexColor;
  }
  currentTabNeonEnabled = glowEnabled !== false;

  const targetHex = currentTabNeonColor || '#a855f7';
  let c = targetHex.trim().replace('#', '');
  if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  if (c.length !== 6) return;
  const num = parseInt(c, 16);
  if (isNaN(num)) return;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const hoverR = Math.min(255, Math.floor(r * 1.18));
  const hoverG = Math.min(255, Math.floor(g * 1.18));
  const hoverB = Math.min(255, Math.floor(b * 1.18));
  const hoverHex = `#${((1 << 24) + (hoverR << 16) + (hoverG << 8) + hoverB).toString(16).slice(1)}`;

  const setVars = () => {
    const root = document.documentElement;
    if (root && root.style) {
      if (currentTabNeonEnabled) {
        root.style.setProperty('--pip-neon-color', targetHex);
        root.style.setProperty('--pip-neon-hover', hoverHex);
        root.style.setProperty('--pip-neon-glow', `rgba(${r}, ${g}, ${b}, 0.5)`);
        root.style.setProperty('--pip-neon-glow-strong', `rgba(${r}, ${g}, ${b}, 0.8)`);
      } else {
        root.style.setProperty('--pip-neon-color', 'rgba(255, 255, 255, 0.25)');
        root.style.setProperty('--pip-neon-hover', 'rgba(255, 255, 255, 0.5)');
        root.style.setProperty('--pip-neon-glow', 'transparent');
        root.style.setProperty('--pip-neon-glow-strong', 'transparent');
      }
    }
  };
  if (document.documentElement) {
    setVars();
  } else {
    document.addEventListener('DOMContentLoaded', setVars, { once: true });
  }
}

try {
  ipcRenderer.on('neon-theme-changed', (event, data) => {
    if (data && data.neonThemeColor) {
      applyTabNeonColor(data.neonThemeColor, currentTabNeonEnabled);
    }
  });
  ipcRenderer.on('settings-changed', (event, s) => {
    if (s) {
      const enabled = s.neonGlowEnabled !== undefined ? (s.neonGlowEnabled !== false) : currentTabNeonEnabled;
      applyTabNeonColor(s.neonThemeColor || currentTabNeonColor, enabled);
    }
  });
  ipcRenderer.invoke('settings-get').then(s => {
    if (s) {
      applyTabNeonColor(s.neonThemeColor || currentTabNeonColor, s.neonGlowEnabled !== false);
    }
  }).catch(() => {});
} catch (e) {}

// Internal browser pages (newtab, incognito, history, downloads, error) do not need guest web hooks
if (isInternalPage) {
  return;
}

let googleAuthHelper = null;
try {
  googleAuthHelper = require('../main/googleAuthHelper');
} catch (e) {}

const isGoogleAuthHost = (() => {
  try {
    const href = (window.location && window.location.href) || '';
    const h = (window.location && window.location.hostname || '').toLowerCase();
    if (googleAuthHelper && typeof googleAuthHelper.isGoogleAuthUrl === 'function') {
      return googleAuthHelper.isGoogleAuthUrl(href) || googleAuthHelper.isGoogleAuthHost(h);
    }
    return (
      h === 'accounts.google.com' ||
      h.endsWith('.accounts.google.com') ||
      /^accounts\.google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(h) ||
      h === 'accounts.youtube.com' ||
      h === 'consent.google.com' ||
      h === 'consent.youtube.com' ||
      h === 'myaccount.google.com'
    );
  } catch (e) {
    return false;
  }
})();

const isAntiBotOrChallengeHost = (() => {
  try {
    const h = (window.location && window.location.hostname || '').toLowerCase();
    if (googleAuthHelper && typeof googleAuthHelper.isAntiBotOrChallengeHost === 'function') {
      return googleAuthHelper.isAntiBotOrChallengeHost(h);
    }
    return (
      h === 'k.twitchcdn.net' ||
      h === 'challenges.cloudflare.com' ||
      h.endsWith('.arkoselabs.com') ||
      h === 'arkoselabs.com' ||
      h.endsWith('.hcaptcha.com') ||
      h === 'hcaptcha.com' ||
      h.endsWith('.recaptcha.net') ||
      h === 'recaptcha.net'
    );
  } catch (e) {
    return false;
  }
})();

// Keep page environment genuinely native (no fake navigator/chrome/Function.prototype.toString spoofing).
// Only attach Chrome Web Store install bridges on the Web Store itself and protect non-opener tabs from window.close().
function initStealthAndAntiDetection() {
  if (isGoogleAuthHost || isAntiBotOrChallengeHost) {
    return;
  }

  const currentHost = ((window.location && window.location.hostname) || '').toLowerCase();
  const currentPath = ((window.location && window.location.pathname) || '').toLowerCase();
  const isGoogleSorryPage = /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(currentHost) && currentPath.startsWith('/sorry');
  if (isGoogleSorryPage) {
    return;
  }

  const isChromeWebStore = currentHost === 'chromewebstore.google.com' || (currentHost === 'chrome.google.com' && currentPath.startsWith('/webstore'));

  const guardScript = `
    (function() {
      if (window.__eclipse_page_guard__) return;
      window.__eclipse_page_guard__ = true;

      if (${isChromeWebStore ? 'true' : 'false'}) {
        try {
          if (!window.chrome) window.chrome = {};

          function triggerWebstoreInstall(extId, details) {
            if (!extId) {
              var match = window.location.pathname.match(/\\/detail\\/(?:[^\\/]+\\/)?([a-z]{32})/i) ||
                          window.location.href.match(/([a-z]{32})/i);
              if (match) extId = match[1];
            }
            if (extId) {
              window.dispatchEvent(new CustomEvent('eclipse-webstore-install', {
                detail: { id: extId, details: details }
              }));
            }
          }

          if (!window.chrome.management) {
            window.chrome.management = {
              get: function(id, cb) { if (typeof cb === 'function') { try { cb(null); } catch (e) {} } return Promise.resolve(null); },
              getAll: function(cb) { if (typeof cb === 'function') { try { cb([]); } catch (e) {} } return Promise.resolve([]); },
              getSelf: function(cb) { if (typeof cb === 'function') { try { cb(null); } catch (e) {} } return Promise.resolve(null); },
              setEnabled: function(id, enabled, cb) { if (typeof cb === 'function') { try { cb(); } catch (e) {} } return Promise.resolve(); },
              uninstall: function(id, options, cb) { if (typeof cb === 'function') { try { cb(); } catch (e) {} } return Promise.resolve(); }
            };
          }

          if (!window.chrome.webstore) {
            window.chrome.webstore = {
              install: function install(url, successCb, failureCb) {
                var match = (url || '').match(/([a-z]{32})/i) || window.location.href.match(/([a-z]{32})/i);
                var extId = match ? match[1] : null;
                if (extId) {
                  triggerWebstoreInstall(extId, null);
                  if (typeof successCb === 'function') { try { successCb(); } catch (e) {} }
                } else if (typeof failureCb === 'function') {
                  try { failureCb('No extension ID found'); } catch (e) {}
                }
              },
              onInstallStageChanged: { addListener: function() {}, removeListener: function() {}, hasListener: function() { return false; } },
              onDownloadProgress: { addListener: function() {}, removeListener: function() {}, hasListener: function() { return false; } }
            };
          }

          if (!window.chrome.webstorePrivate) {
            window.chrome.webstorePrivate = {
              getExtensionStatus: function getExtensionStatus(extId, manifestOrCb, maybeCb) {
                var cb = typeof maybeCb === 'function' ? maybeCb : (typeof manifestOrCb === 'function' ? manifestOrCb : null);
                if (cb) { try { cb('can_install'); } catch (err) {} }
                return Promise.resolve('can_install');
              },
              beginInstallWithManifest3: function beginInstallWithManifest3(details, cb) {
                var extId = (details && details.id) ? details.id : details;
                triggerWebstoreInstall(extId, details);
                if (typeof cb === 'function') { try { cb(''); } catch (err) {} }
                return Promise.resolve('');
              },
              install: function install(extId, cb) {
                triggerWebstoreInstall(extId, null);
                if (typeof cb === 'function') { try { cb(''); } catch (err) {} }
                return Promise.resolve('');
              },
              completeInstall: function completeInstall(id, cb) {
                if (typeof cb === 'function') { try { cb(''); } catch (err) {} }
                return Promise.resolve('');
              },
              enableAppList: function enableAppList(cb) { if (typeof cb === 'function') { try { cb(); } catch (err) {} } return Promise.resolve(); },
              getIsLauncherEnabled: function getIsLauncherEnabled(cb) { if (typeof cb === 'function') { try { cb(false); } catch (err) {} } return Promise.resolve(false); },
              getReferrerChain: function getReferrerChain(cb) { if (typeof cb === 'function') { try { cb('EgIIAA=='); } catch (err) {} } return Promise.resolve('EgIIAA=='); },
              isExtensionInstalled: function isExtensionInstalled(extId, cb) { if (typeof cb === 'function') { try { cb(false); } catch (err) {} } return Promise.resolve(false); },
              isInIncognitoMode: function isInIncognitoMode(cb) { if (typeof cb === 'function') { try { cb(false); } catch (err) {} } return Promise.resolve(false); },
              getWebGLStatus: function getWebGLStatus(cb) { if (typeof cb === 'function') { try { cb('webgl_allowed'); } catch (err) {} } return Promise.resolve('webgl_allowed'); },
              getBrowserLogin: function getBrowserLogin(cb) { var res = { login: '' }; if (typeof cb === 'function') { try { cb(res); } catch (err) {} } return Promise.resolve(res); },
              getStoreLogin: function getStoreLogin(cb) { if (typeof cb === 'function') { try { cb(''); } catch (err) {} } return Promise.resolve(''); },
              setStoreLogin: function setStoreLogin(login, cb) { if (typeof cb === 'function') { try { cb(); } catch (err) {} } return Promise.resolve(); }
            };
          }
        } catch (e) {}
      }

      try {
        if (!window.opener) {
          window.close = function() {
            console.warn('[Black hole Shield] Blocked main world window.close() call');
          };
        }
      } catch (e) {}
    })();
  `;

  try {
    webFrame.executeJavaScript(guardScript).catch(() => {});
  } catch (e) {}
}

initStealthAndAntiDetection();

// 1. Listen for autofill command from main process
ipcRenderer.on('fill-credentials', (event, credentials) => {
  if (!credentials || !credentials.length) return;
  const cred = credentials[0];

  function tryFill() {
    const passwordInputs = Array.from(document.querySelectorAll('input[type="password"]'));
    if (passwordInputs.length === 0) return false;

    const pwdInput = passwordInputs[0];
    let userInput = null;
    const form = pwdInput.closest('form');
    if (form) {
      userInput = form.querySelector('input[type="text"], input[type="email"], input[name*="user" i], input[name*="login" i], input[name*="email" i], input[autocomplete="username"]');
    }
    if (!userInput) {
      const allInputs = Array.from(document.querySelectorAll('input[type="text"], input[type="email"]'));
      userInput = allInputs.find(i => i.compareDocumentPosition(pwdInput) & Node.DOCUMENT_POSITION_FOLLOWING) || allInputs[0];
    }

    if (userInput && cred.username && !userInput.value) {
      userInput.value = cred.username;
      userInput.dispatchEvent(new Event('input', { bubbles: true }));
      userInput.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (pwdInput && cred.password && !pwdInput.value) {
      pwdInput.value = cred.password;
      pwdInput.dispatchEvent(new Event('input', { bubbles: true }));
      pwdInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }

  if (!tryFill()) {
    setTimeout(tryFill, 500);
    setTimeout(tryFill, 1500);
  }
});

// 2. Listen for login / password form submission
function captureAndSend(form, pwdInput) {
  if (!pwdInput || !pwdInput.value) return;

  let userInput = null;
  if (form) {
    userInput = form.querySelector('input[type="text"], input[type="email"], input[name*="user" i], input[name*="login" i], input[name*="email" i], input[autocomplete="username"]');
  }
  if (!userInput) {
    const allInputs = Array.from(document.querySelectorAll('input[type="text"], input[type="email"]'));
    userInput = allInputs.find(i => i.compareDocumentPosition(pwdInput) & Node.DOCUMENT_POSITION_FOLLOWING) || allInputs[0];
  }

  const username = userInput ? userInput.value.trim() : '';
  const password = pwdInput.value;
  const origin = window.location.origin;

  if (password && origin && origin.startsWith('http')) {
    ipcRenderer.send('detected-credentials', { origin, username, password });
  }
}

document.addEventListener('submit', (e) => {
  const form = e.target;
  if (!form || typeof form.querySelectorAll !== 'function') return;
  const pwdInput = form.querySelector('input[type="password"]');
  captureAndSend(form, pwdInput);
}, true);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.type === 'password') {
    const pwdInput = e.target;
    captureAndSend(pwdInput.closest('form'), pwdInput);
  }
}, true);

// 3. Chrome Web Store Native API Bridge & Universal Installer Engine
function initChromeWebStoreBridge() {
  function isWebStorePage() {
    try {
      const host = (window.location.hostname || '').toLowerCase();
      const href = (window.location.href || '').toLowerCase();
      return host.includes('chromewebstore.google.com') ||
             host.includes('chrome.google.com') ||
             href.includes('chromewebstore.google.com') ||
             href.includes('chrome.google.com');
    } catch (e) {
      return false;
    }
  }

  // Zero-overhead guard: do not attach body MutationObserver or intervals on non-WebStore pages!
  if (!isWebStorePage()) return;

  function getExtensionIdFromUrl() {
    try {
      const match = (window.location.pathname || '').match(/\/detail\/(?:[^\/]+\/)?([a-z]{32})/i) ||
                    (window.location.href || '').match(/([a-z]{32})/i);
      return match ? match[1] : null;
    } catch (e) {
      return null;
    }
  }

  // Toast Notification Helper
  function showToast(message, type = 'info') {
    try {
      let toast = document.getElementById('eclipse-cws-toast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'eclipse-cws-toast';
        toast.style.cssText = `
          position: fixed;
          top: 24px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 2147483647;
          background: #0f111a;
          color: #f8fafc;
          border: 1px solid rgba(255,255,255,0.18);
          padding: 12px 24px;
          border-radius: 12px;
          box-shadow: 0 12px 36px rgba(0,0,0,0.85), 0 0 20px rgba(168, 85, 247, 0.4);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 14px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 10px;
          pointer-events: none;
          transition: opacity 0.3s ease, transform 0.3s ease;
        `;
        (document.body || document.documentElement).appendChild(toast);
      }

      if (type === 'success') {
        toast.style.borderColor = '#10b981';
        toast.style.boxShadow = '0 12px 36px rgba(0,0,0,0.85), 0 0 20px rgba(16, 185, 129, 0.5)';
      } else if (type === 'error') {
        toast.style.borderColor = '#ef4444';
        toast.style.boxShadow = '0 12px 36px rgba(0,0,0,0.85), 0 0 20px rgba(239, 68, 68, 0.5)';
      } else {
        toast.style.borderColor = '#a855f7';
        toast.style.boxShadow = '0 12px 36px rgba(0,0,0,0.85), 0 0 20px rgba(168, 85, 247, 0.5)';
      }

      toast.innerHTML = message;
      toast.style.opacity = '1';

      if (toast._timer) clearTimeout(toast._timer);
      toast._timer = setTimeout(() => {
        if (toast) {
          toast.style.opacity = '0';
          setTimeout(() => { toast.remove(); }, 300);
        }
      }, 5000);
    } catch (e) {}
  }

  let isInstalling = false;
  async function performInstall(extId) {
    if (isInstalling || !extId) return;
    isInstalling = true;

    showToast('⏳ Скачивание и установка расширения...', 'info');

    try {
      const res = await ipcRenderer.invoke('extensions-install-from-webstore', extId);
      if (res && res.success) {
        const extName = (res.extension && res.extension.name) || 'Расширение';
        showToast(`🎉 <strong>${extName}</strong> успешно установлено в Black hole Browser!`, 'success');
        updateInjectedButtons(true);
      } else {
        showToast(`❌ Ошибка установки: ${(res && res.error) || 'Неизвестная ошибка'}`, 'error');
      }
    } catch (err) {
      showToast(`❌ Ошибка: ${err.message}`, 'error');
    } finally {
      setTimeout(() => { isInstalling = false; }, 2000);
    }
  }

  // 1. Listen for install events dispatched from chrome.webstorePrivate in Main World
  window.addEventListener('eclipse-webstore-install', (e) => {
    const extId = (e.detail && e.detail.id) || getExtensionIdFromUrl();
    if (extId) {
      performInstall(extId);
    }
  });

  function hideAlertSafely(el) {
    if (!el || el === document.body || el === document.documentElement || el.tagName === 'MAIN' || el.tagName === 'BODY' || el.tagName === 'HTML' || el.id === 'eclipse-cws-injected-bar') return;
    if (el.querySelector('h1, cws-install-button, #eclipse-cws-injected-bar')) return;
    
    el.style.setProperty('display', 'none', 'important');
    el.style.setProperty('visibility', 'hidden', 'important');
    el.style.setProperty('height', '0px', 'important');
    el.style.setProperty('min-height', '0px', 'important');
    el.style.setProperty('max-height', '0px', 'important');
    el.style.setProperty('padding', '0px', 'important');
    el.style.setProperty('margin', '0px', 'important');
    el.style.setProperty('overflow', 'hidden', 'important');
  }

  // 2. Safe Shadow DOM scanner & banner suppressor & button enabler
  function scanNodeAndShadows(root) {
    if (!root) return;
    try {
      // 1. Hide only exact alert custom elements if present and not containing main headers
      const alerts = root.querySelectorAll('cws-alert, [role="alert"]');
      for (const a of alerts) {
        hideAlertSafely(a);
      }

      // 2. Target specific red banner containers containing "Открыть руководство", "Open guide", or unavailable warnings
      const candidates = root.querySelectorAll('div, section, aside, a, button, span, p');
      for (const el of candidates) {
        if (el.id === 'eclipse-cws-injected-bar') continue;
        const txt = (el.textContent || '').trim();
        const isAlertText = (
          txt.includes('Открыть руководство') ||
          txt.includes('Open guide') ||
          txt.includes('руководством по устранению') ||
          txt.includes('руководство') && (txt.includes('устранени') || txt.includes('неполадок')) ||
          txt.includes('Продукт недоступен') ||
          txt.includes('не поддерживается в вашем браузере') ||
          txt.includes('troubleshoot')
        );

        if (isAlertText && txt.length < 320) {
          // Find outermost wrapper for this alert/guide banner that does NOT include h1 or install buttons
          let targetToHide = el;
          let p = el.parentElement;
          while (p && p !== document.body && p !== document.documentElement && p.tagName !== 'MAIN' && !p.querySelector('h1, cws-install-button')) {
            if (p.tagName.toLowerCase().includes('alert') || p.getAttribute('role') === 'alert' || (p.offsetHeight > 0 && p.offsetHeight < 140)) {
              targetToHide = p;
            }
            p = p.parentElement;
          }
          hideAlertSafely(targetToHide);
        }
      }

      // 3. Enable disabled install buttons in shadow roots & attach click listener
      const buttons = root.querySelectorAll('button, [role="button"], cws-install-button');
      for (const btn of buttons) {
        const txt = (btn.textContent || '').trim();
        const aria = btn.getAttribute('aria-label') || '';
        if (
          txt === 'Установить' ||
          txt === 'Add to Chrome' ||
          txt === 'Установить в Chrome' ||
          txt === 'Добавить в Chrome' ||
          aria.includes('Установить') ||
          aria.includes('Add to Chrome')
        ) {
          if (btn.hasAttribute('disabled')) btn.removeAttribute('disabled');
          if (btn.getAttribute('aria-disabled') === 'true') btn.setAttribute('aria-disabled', 'false');
          btn.style.pointerEvents = 'auto';
          btn.style.cursor = 'pointer';
          btn.style.opacity = '1';

          if (!btn._eclipseClickAttached) {
            btn._eclipseClickAttached = true;
            btn.addEventListener('click', () => {
              const curId = getExtensionIdFromUrl();
              if (curId) performInstall(curId);
            });
          }
        }
      }

      // 4. Recurse into open shadow roots
      const all = root.querySelectorAll('*');
      for (const el of all) {
        if (el.shadowRoot) {
          scanNodeAndShadows(el.shadowRoot);
        }
      }
    } catch (e) {}
  }

  function suppressErrorBanners() {
    if (!isWebStorePage()) return;
    scanNodeAndShadows(document);
  }

  // 3. Inject custom "Install in Black hole Browser" button on detail pages
  function updateInjectedButtons(isInstalled = false) {
    if (!isWebStorePage()) {
      const existingBar = document.getElementById('eclipse-cws-injected-bar');
      if (existingBar) existingBar.remove();
      return;
    }

    try {
      const extId = getExtensionIdFromUrl();
      if (!extId) {
        const existingBar = document.getElementById('eclipse-cws-injected-bar');
        if (existingBar) existingBar.remove();
        return;
      }

      let customBar = document.getElementById('eclipse-cws-injected-bar');
      if (!customBar) {
        customBar = document.createElement('div');
        customBar.id = 'eclipse-cws-injected-bar';
        customBar.style.cssText = `
          position: fixed;
          bottom: 24px;
          right: 24px;
          z-index: 2147483646;
          display: flex;
          align-items: center;
          gap: 12px;
          background: rgba(11, 13, 20, 0.95);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(168, 85, 247, 0.4);
          padding: 10px 18px;
          border-radius: 14px;
          box-shadow: 0 12px 36px rgba(0,0,0,0.8), 0 0 20px rgba(168, 85, 247, 0.25);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        `;

        const btn = document.createElement('button');
        btn.id = 'eclipse-cws-install-btn';
        btn.style.cssText = `
          background: linear-gradient(135deg, #a855f7 0%, #7c3aed 100%);
          color: #ffffff;
          border: none;
          padding: 10px 20px;
          border-radius: 10px;
          font-weight: 700;
          font-size: 14px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          box-shadow: 0 4px 15px rgba(168, 85, 247, 0.4);
          transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
        `;
        btn.innerHTML = `<span>⚡</span><span>Установить в Black Hole</span>`;
        btn.addEventListener('mouseenter', () => {
          btn.style.filter = 'brightness(1.1)';
          btn.style.transform = 'translateY(-1px)';
        });
        btn.addEventListener('mouseleave', () => {
          btn.style.filter = 'none';
          btn.style.transform = 'none';
        });
        btn.addEventListener('click', () => {
          const currentId = getExtensionIdFromUrl();
          if (currentId) {
            btn.innerHTML = `<span>⏳</span><span>Установка...</span>`;
            performInstall(currentId);
          }
        });

        customBar.appendChild(btn);
        (document.body || document.documentElement).appendChild(customBar);
      } else {
        const btn = document.getElementById('eclipse-cws-install-btn');
        if (btn && isInstalled) {
          btn.innerHTML = `<span>✓</span><span>Установлено</span>`;
          btn.style.background = '#10b981';
          btn.style.boxShadow = '0 4px 15px rgba(16, 185, 129, 0.4)';
        }
      }
    } catch (e) {}
  }

  // 4. Fallback click capture: if a user clicks ANY button that says "Установить" or "Add to Chrome", start installation
  document.addEventListener('click', (e) => {
    if (!isWebStorePage()) return;
    const target = e.target;
    if (!target) return;
    const btn = target.closest('button, div[role="button"], a[role="button"], cws-install-button');
    if (!btn || btn.id === 'eclipse-cws-install-btn') return;

    const text = (btn.textContent || '').trim();
    const ariaLabel = btn.getAttribute('aria-label') || '';

    const isInstallBtn = (
      text === 'Установить' ||
      text === 'Add to Chrome' ||
      text === 'Установить в Chrome' ||
      text === 'Добавить в Chrome' ||
      ariaLabel.includes('Установить') ||
      ariaLabel.includes('Add to Chrome') ||
      ariaLabel.includes('Добавить в Chrome')
    );

    if (isInstallBtn) {
      const extId = getExtensionIdFromUrl();
      if (extId) {
        setTimeout(() => {
          if (!isInstalling) {
            performInstall(extId);
          }
        }, 50);
      }
    }
  }, true);

  // 5. MutationObserver & Periodic Check
  const observer = new MutationObserver(() => {
    suppressErrorBanners();
    updateInjectedButtons();
  });

  function startObserver() {
    suppressErrorBanners();
    updateInjectedButtons();
    const target = document.body || document.documentElement;
    if (target) {
      observer.observe(target, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }

  setInterval(() => {
    suppressErrorBanners();
    updateInjectedButtons();
  }, 250);

  // SPA navigation handling
  window.addEventListener('popstate', () => {
    setTimeout(updateInjectedButtons, 200);
  });
}

initChromeWebStoreBridge();

// 4. YouTube Theater Mode (Широкий экран) Preference Engine
function initYouTubeTheaterMode() {
  try {
    const host = window.location.hostname.toLowerCase();
    const isYouTube = host.includes('youtube.com') || host.includes('youtu.be');
    if (!isYouTube) return;

    let persistentPref = true;
    try {
      persistentPref = ipcRenderer.sendSync('get-yt-theater-mode-sync');
    } catch (e) {
      try {
        const local = localStorage.getItem('eclipse_yt_theater_mode');
        persistentPref = local === null ? true : (local === 'true');
      } catch (err) {}
    }

    const ytTheaterScript = `
      (function() {
        if (window.__eclipse_yt_theater_injected__) return;
        window.__eclipse_yt_theater_injected__ = true;

        const STORAGE_KEY = 'eclipse_yt_theater_mode';

        try {
          const desired = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'true' : 'false';
          if (localStorage.getItem('yt-dark-mode-pref') !== desired) {
            localStorage.setItem('yt-dark-mode-pref', desired);
          }
        } catch (e) {}

        function savePref(isTheater) {
          try {
            localStorage.setItem(STORAGE_KEY, isTheater ? 'true' : 'false');
            localStorage.setItem('wide', isTheater ? '1' : '0');
            
            try {
              let sticky = localStorage.getItem('yt-player-sticky-settings');
              let obj = sticky ? JSON.parse(sticky) : { values: {} };
              if (!obj.values) obj.values = {};
              obj.values.wide = Boolean(isTheater);
              localStorage.setItem('yt-player-sticky-settings', JSON.stringify(obj));
            } catch (err) {}

            window.dispatchEvent(new CustomEvent('eclipse-yt-theater-changed', {
              detail: { isTheater: Boolean(isTheater) }
            }));
      } catch (e) {}
        }

        // Listen for user clicks on size button or 't' key
        document.addEventListener('click', (e) => {
          const btn = e.target && e.target.closest('button.ytp-size-button');
          if (btn) {
            setTimeout(() => {
              const watchFlexy = document.querySelector('ytd-watch-flexy, ytd-watch-grid');
              const isTheater = watchFlexy && (watchFlexy.hasAttribute('theater') || watchFlexy.theater === true);
              savePref(Boolean(isTheater));
            }, 100);
          }
        }, true);

        document.addEventListener('keydown', (e) => {
          if (e.key === 't' || e.key === 'T') {
            const tag = (e.target && e.target.tagName) || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
            if (document.fullscreenElement || document.webkitFullscreenElement) return;
            setTimeout(() => {
              const watchFlexy = document.querySelector('ytd-watch-flexy, ytd-watch-grid');
              const isTheater = watchFlexy && (watchFlexy.hasAttribute('theater') || watchFlexy.theater === true);
              savePref(Boolean(isTheater));
            }, 100);
          }
        }, true);
      })();
    `;

    webFrame.executeJavaScript(ytTheaterScript);

    // Forward preference changes to main process
    window.addEventListener('eclipse-yt-theater-changed', (e) => {
      const isTheater = e.detail && e.detail.isTheater;
      ipcRenderer.send('set-yt-theater-mode', isTheater);
    });
  } catch (e) {
    console.warn('Failed to inject YouTube theater mode engine:', e);
  }
}

// 5. YouTube Comment Like & Anti-Scroll Jump Engine
function initYouTubeCommentFixEngine() {
  try {
    const host = window.location.hostname.toLowerCase();
    const isYouTube = host.includes('youtube.com') || host.includes('youtu.be');
    if (!isYouTube) return;

    const ytCommentFixScript = `
      (function() {
        if (window.__eclipse_yt_comment_fix_injected__) return;
        window.__eclipse_yt_comment_fix_injected__ = true;

        let targetScrollY = 0;
        let lockScrollUntil = 0;

        // User intentional scrolling (mouse wheel, touch gesture) releases lock
        window.addEventListener('wheel', () => { lockScrollUntil = 0; }, { passive: true, capture: true });
        window.addEventListener('touchmove', () => { lockScrollUntil = 0; }, { passive: true, capture: true });

        function isCommentAction(target) {
          if (!target || typeof target.closest !== 'function') return false;
          return Boolean(
            target.closest('ytd-comments, #comments, ytd-comment-view-model, ytd-comment-renderer, ytd-comment-thread-renderer, ytd-comment-action-buttons-renderer, #like-button, #dislike-button, ytd-toggle-button-renderer') ||
            target.closest('[aria-label*="Нравится" i], [aria-label*="Like" i], [aria-label*="дизлайк" i], [aria-label*="Dislike" i], [aria-label*="Ответить" i], [aria-label*="Reply" i]')
          );
        }

        function armScrollLock(e) {
          if (isCommentAction(e.target)) {
            targetScrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
            lockScrollUntil = Date.now() + 1000;
          }
        }

        document.addEventListener('pointerdown', armScrollLock, true);
        document.addEventListener('mousedown', armScrollLock, true);
        document.addEventListener('click', armScrollLock, true);

        // Override HTMLElement.prototype.focus to prevent YouTube focus management from jumping viewport
        const origFocus = HTMLElement.prototype.focus;
        HTMLElement.prototype.focus = function(options) {
          if (Date.now() < lockScrollUntil) {
            if (typeof options === 'object' && options !== null) {
              options.preventScroll = true;
            } else {
              options = { preventScroll: true };
            }
          }
          return origFocus.call(this, options);
        };

        // Override Element.prototype.scrollIntoView to prevent snapping to #header or #comments
        const origScrollIntoView = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function() {
          if (Date.now() < lockScrollUntil) {
            const id = (this.id || '').toLowerCase();
            const tag = (this.tagName || '').toLowerCase();
            if (
              id === 'header' || id === 'comments' || tag === 'ytd-comments' || id === 'title' ||
              (typeof this.closest === 'function' && this.closest('ytd-comments, #comments'))
            ) {
              return;
            }
          }
          return origScrollIntoView.apply(this, arguments);
        };

        // If viewport jumps significantly while locked, immediately restore scroll position
        window.addEventListener('scroll', function() {
          if (Date.now() < lockScrollUntil && targetScrollY > 0) {
            const curY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
            if (Math.abs(curY - targetScrollY) > 20) {
              window.scrollTo({
                top: targetScrollY,
                left: window.scrollX,
                behavior: 'instant'
              });
            }
          }
        }, { passive: false });
      })();
    `;

    webFrame.executeJavaScript(ytCommentFixScript);
  } catch (e) {
    console.warn('[Eclipse] Failed to inject YouTube comment fix engine:', e);
  }
}

// 6. Universal Picture-in-Picture (PiP Pro) Engine
function initPictureInPictureEngine() {
  // --- A. Main World PiP & MediaSession Injection Script ---
  const mainWorldPipScript = `
    (function() {
      if (window.__eclipse_pip_main_world_injected__) return;
      window.__eclipse_pip_main_world_injected__ = true;

      // 0. Passive YouTube /api/timedtext XHR & Fetch Capture (preserves pot= signature)
      var _bhTimedTextStore = window.__bh_timedtext_store__ = window.__bh_timedtext_store__ || [];
      function _bhGetVideoIdFromUrl(u) {
        try {
          var parsed = new URL(u, window.location.origin);
          return parsed.searchParams.get('v') || '';
        } catch (e) {
          var m = String(u || '').match(/[?&]v=([^&#]+)/);
          return m ? m[1] : '';
        }
      }
      function _bhRecordTimedText(reqUrl, bodyText) {
        try {
          if (!reqUrl || String(reqUrl).indexOf('/api/timedtext') === -1) return;
          if (typeof bodyText !== 'string' || !bodyText.trim()) return;
          var parsed = new URL(reqUrl, window.location.origin);
          var videoId = parsed.searchParams.get('v') || _bhGetVideoIdFromUrl(window.location.href);
          var lang = parsed.searchParams.get('lang') || '';
          var tlang = parsed.searchParams.get('tlang') || '';
          var fmt = parsed.searchParams.get('fmt') || '';
          var entry = {
            url: reqUrl,
            body: bodyText,
            videoId: videoId,
            lang: lang,
            tlang: tlang,
            fmt: fmt,
            ts: Date.now()
          };
          var replaced = false;
          for (var i = 0; i < _bhTimedTextStore.length; i++) {
            var it = _bhTimedTextStore[i];
            if (it.videoId === videoId && it.lang === lang && it.tlang === tlang) {
              _bhTimedTextStore[i] = entry;
              replaced = true;
              break;
            }
          }
          if (!replaced) {
            _bhTimedTextStore.push(entry);
            if (_bhTimedTextStore.length > 25) _bhTimedTextStore.shift();
          }
          window.postMessage({
            source: 'bh-yt-main',
            action: 'timedtext-captured',
            entry: entry
          }, '*');
        } catch (e) {}
      }
      var _bhIsYouTubeHost = /(?:^|\.)youtube(?:-nocookie)?\.com$/i.test((window.location && window.location.hostname) || '');
      if (_bhIsYouTubeHost) {
        try {
          var origXhrOpen = XMLHttpRequest.prototype.open;
          var origXhrSend = XMLHttpRequest.prototype.send;
          XMLHttpRequest.prototype.open = function(method, url) {
            try {
              if (typeof url === 'string' && url.indexOf('/api/timedtext') !== -1) {
                this.__bh_tt_url = url;
              } else {
                this.__bh_tt_url = null;
              }
        } catch (e) {}
            return origXhrOpen.apply(this, arguments);
          };
          XMLHttpRequest.prototype.send = function() {
            if (this.__bh_tt_url && !this.__bh_tt_hooked) {
              this.__bh_tt_hooked = true;
              var xhr = this;
              xhr.addEventListener('load', function() {
                try {
                  var rt = xhr.responseType || '';
                  var txt = '';
                  if (!rt || rt === 'text') {
                    txt = xhr.responseText;
                  } else if (rt === 'json' && xhr.response) {
                    txt = JSON.stringify(xhr.response);
                  }
                  if (txt) _bhRecordTimedText(xhr.__bh_tt_url, txt);
            } catch (e) {}
              });
            }
            return origXhrSend.apply(this, arguments);
          };
        } catch (e) {}
        try {
          if (typeof window.fetch === 'function') {
            var origFetch = window.fetch;
            window.fetch = function(input) {
              var reqUrl = '';
              try {
                reqUrl = typeof input === 'string' ? input : (input && input.url) || '';
          } catch (e) {}
              var p = origFetch.apply(this, arguments);
              if (reqUrl && reqUrl.indexOf('/api/timedtext') !== -1) {
                p.then(function(resp) {
                  try {
                    if (resp && resp.ok && typeof resp.clone === 'function') {
                      resp.clone().text().then(function(txt) {
                        _bhRecordTimedText(reqUrl, txt);
                      }).catch(function() {});
                    }
              } catch (e) {}
                }).catch(function() {});
              }
              return p;
            };
          }
        } catch (e) {}
      }

      // 1. Helper to find active video
      function getActiveVideo() {
        if (document.pictureInPictureElement && document.pictureInPictureElement.tagName === 'VIDEO') {
          return document.pictureInPictureElement;
        }
        const ytPlayer = document.getElementById('movie_player') || document.querySelector('.html5-video-player');
        if (ytPlayer) {
          const v = ytPlayer.querySelector('video');
          if (v) return v;
        }
        const videos = Array.from(document.querySelectorAll('video'));
        return videos.find(v => !v.paused && v.currentTime > 0 && !v.ended) ||
               videos.find(v => !v.paused) ||
               videos.sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight))[0] ||
               null;
      }

      // 2. Safe Seek Functions (calls YouTube native player API if present)
      function doSeek(offsetSeconds) {
        try {
          const ytPlayer = document.getElementById('movie_player');
          if (ytPlayer && typeof ytPlayer.seekBy === 'function') {
            ytPlayer.seekBy(offsetSeconds);
            syncMediaSessionState();
            return;
          }
        } catch (e) {}
        const v = getActiveVideo();
        if (v) {
          const maxTime = v.duration || Infinity;
          v.currentTime = Math.max(0, Math.min(maxTime, v.currentTime + offsetSeconds));
          syncMediaSessionState();
        }
      }

      function doSeekTo(seekTime) {
        try {
          const ytPlayer = document.getElementById('movie_player');
          if (ytPlayer && typeof ytPlayer.seekTo === 'function') {
            ytPlayer.seekTo(seekTime, true);
            syncMediaSessionState();
            return;
          }
        } catch (e) {}
        const v = getActiveVideo();
        if (v) {
          v.currentTime = Math.max(0, Math.min(v.duration || seekTime, seekTime));
          syncMediaSessionState();
        }
      }

      // 3. Complete MediaSession Synchronizer (PlaybackState, Metadata, PositionState)
      let _lastMediaSyncTime = 0;
      function syncMediaSessionState(force = false) {
        try {
          if (!('mediaSession' in navigator)) return;
          const now = Date.now();
          if (!force && (now - _lastMediaSyncTime < 1000)) return;
          _lastMediaSyncTime = now;

          const v = getActiveVideo();
          if (!v) return;

          // A. Keep playbackState updated ('playing' / 'paused') - NEVER let it stay 'none'
          navigator.mediaSession.playbackState = v.paused ? 'paused' : 'playing';

          // B. Set position state for scrubbable timeline
          if (typeof navigator.mediaSession.setPositionState === 'function') {
            try {
              const dur = v.duration;
              if (typeof dur === 'number' && !isNaN(dur) && isFinite(dur) && dur > 0) {
                const cur = v.currentTime || 0;
                const pos = Math.max(0, Math.min(cur, dur));
                const rate = (typeof v.playbackRate === 'number' && v.playbackRate > 0) ? v.playbackRate : 1;
                navigator.mediaSession.setPositionState({
                  duration: dur,
                  playbackRate: rate,
                  position: pos
                });
              }
            } catch (posErr) {}
          }

          // C. Ensure MediaMetadata is populated
          try {
            if (!navigator.mediaSession.metadata || !navigator.mediaSession.metadata.title) {
              let title = document.title ? document.title.replace(/ - YouTube$/, '').trim() : 'Video';
              let artist = 'Black Hole Browser';
              const ytPlayer = document.getElementById('movie_player');
              if (ytPlayer && typeof ytPlayer.getVideoData === 'function') {
                const data = ytPlayer.getVideoData();
                if (data && data.title) title = data.title;
                if (data && data.author) artist = data.author;
              }
              navigator.mediaSession.metadata = new MediaMetadata({
                title: title,
                artist: artist,
                album: 'Black Hole Browser'
              });
            }
          } catch (mErr) {}
        } catch (e) {}
      }

      // 4. Register complete MediaSession handlers on Chromium MediaSession
      const origSetActionHandler = (navigator.mediaSession && typeof navigator.mediaSession.setActionHandler === 'function')
        ? navigator.mediaSession.setActionHandler.bind(navigator.mediaSession)
        : null;

      function registerPipMediaHandlers() {
        if (!origSetActionHandler) return;
        try {
          // Play / Pause
          origSetActionHandler('play', () => {
            const v = getActiveVideo();
            if (v && v.paused) v.play().catch(() => {});
            syncMediaSessionState();
          });
          origSetActionHandler('pause', () => {
            const v = getActiveVideo();
            if (v && !v.paused) v.pause();
            syncMediaSessionState();
          });

          // Seek Backward (-10s) & Seek Forward (+10s)
          origSetActionHandler('seekbackward', (details) => {
            const offset = (details && details.seekOffset) || 10;
            doSeek(-offset);
          });
          origSetActionHandler('seekforward', (details) => {
            const offset = (details && details.seekOffset) || 10;
            doSeek(offset);
          });

          // Previous / Next track в PiP Chromium работают как кнопки перемотки на -10с и +10с
          origSetActionHandler('previoustrack', () => {
            doSeek(-10);
          });
          origSetActionHandler('nexttrack', () => {
            doSeek(10);
          });

          // Seek To (Scrubber timeline)
          origSetActionHandler('seekto', (details) => {
            if (details && typeof details.seekTime === 'number') {
              doSeekTo(details.seekTime);
            }
          });
        } catch (e) {}
      }

      if (navigator.mediaSession && origSetActionHandler) {
        navigator.mediaSession.setActionHandler = function(action, handler) {
          // Не даем YouTube затереть наши обработчики перемотки
          if (action === 'seekbackward' || action === 'seekforward' || action === 'seekto' || action === 'previoustrack' || action === 'nexttrack') {
            return;
          }

          return origSetActionHandler.call(this, action, handler);
        };

        registerPipMediaHandlers();
        setInterval(() => {
          if (document.hidden && !document.pictureInPictureElement) return;
          syncMediaSessionState();
        }, 1500);
      }

      // 4.1. Вспомогательная функция регулировки громкости видео
      function adjustVideoVolume(delta) {
        const v = getActiveVideo();
        try {
          const ytPlayer = document.getElementById('movie_player') || document.querySelector('.html5-video-player');
          if (ytPlayer && typeof ytPlayer.getVolume === 'function' && typeof ytPlayer.setVolume === 'function') {
            if (delta > 0 && typeof ytPlayer.isMuted === 'function' && ytPlayer.isMuted()) {
              ytPlayer.unMute();
            }
            const current = ytPlayer.getVolume();
            const target = Math.max(0, Math.min(100, Math.round(current + delta * 100)));
            ytPlayer.setVolume(target);
            if (target === 0 && typeof ytPlayer.mute === 'function') {
              ytPlayer.mute();
            }
            if (v) v.volume = target / 100;
            return;
          }
        } catch (e) {}
        if (v) {
          if (delta > 0 && v.muted) v.muted = false;
          const target = Math.max(0, Math.min(1, Math.round((v.volume + delta) * 100) / 100));
          v.volume = target;
          if (target === 0) v.muted = true;
        }
      }

      function isUserTyping(target) {
        const active = document.activeElement;
        const elements = [target, active].filter(Boolean);
        for (const el of elements) {
          const tag = (el.tagName || '').toUpperCase();
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
          if (el.isContentEditable) return true;
          if (typeof el.closest === 'function') {
            if (el.closest('input, textarea, select, [contenteditable="true"], #search-input, ytd-commentbox, yt-formatted-string[contenteditable], [role="textbox"]')) {
              return true;
            }
          }
        }
        return false;
      }

      // Жесткая привязка стрелок на клавиатуре:
      // Влево / Вправо — ВСЕГДА и ТОЛЬКО перемотка видео на 5 секунд.
      // Вверх / Вниз — ВСЕГДА и ТОЛЬКО громкость (+5% / -5%).
      // Никаких случайных подмен громкости при фокусе на ползунке громкости YouTube!
      window.addEventListener('keydown', (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;

        if (isUserTyping(e.target)) return;

        const v = getActiveVideo();
        if (!v) return;

        const isYouTube = window.location.hostname.includes('youtube.com');
        const isPip = document.pictureInPictureElement === v;
        const isFullscreen = Boolean(document.fullscreenElement && (document.fullscreenElement.contains(v) || document.fullscreenElement === v));
        const isPlayerFocused = Boolean(document.activeElement && (document.activeElement.closest && (document.activeElement.closest('#movie_player') || document.activeElement.closest('.html5-video-player'))));

        if (!isYouTube && !isPip && !isFullscreen && !isPlayerFocused) {
          return;
        }

        // Перехватываем событие в фазе capture, чтобы YouTube не перепутал стрелки при фокусе на слайдере громкости
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        // Снимаем фокус с элементов управления громкостью, если пользователь на них кликал
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          if (document.activeElement.closest && (document.activeElement.closest('.ytp-volume-area') || document.activeElement.closest('.ytp-volume-panel') || document.activeElement.closest('.ytp-mute-button'))) {
            document.activeElement.blur();
          }
        }

        if (e.key === 'ArrowLeft') {
          doSeek(-5);
        } else if (e.key === 'ArrowRight') {
          doSeek(5);
        } else if (e.key === 'ArrowUp') {
          adjustVideoVolume(0.05);
        } else if (e.key === 'ArrowDown') {
          adjustVideoVolume(-0.05);
        }
      }, true);

      // Регулировка громкости колесиком мыши полностью отключена,
      // чтобы прокрутка страницы на YouTube (включая полноэкранный режим, PiP и область плеера)
      // никогда не меняла громкость видео. Для громкости используются клавиши Вверх / Вниз.

      // 5. Hook all video elements
      function hookVideo(video) {
        if (!video || video.__eclipse_pip_hooked__) return;
        video.__eclipse_pip_hooked__ = true;

        try {
          if (video.disablePictureInPicture) {
            video.disablePictureInPicture = false;
          }
        } catch (e) {}

        const events = ['play', 'pause', 'playing', 'seeking', 'seeked', 'ratechange', 'durationchange'];
        events.forEach(evt => {
          video.addEventListener(evt, () => {
            syncMediaSessionState(true);
          }, { passive: true });
        });
        video.addEventListener('timeupdate', () => {
          syncMediaSessionState(false);
        }, { passive: true });

        video.addEventListener('enterpictureinpicture', () => {
          registerPipMediaHandlers();
          syncMediaSessionState(true);
          const pipTimer = setInterval(() => {
            if (!document.pictureInPictureElement) {
              clearInterval(pipTimer);
              return;
            }
            syncMediaSessionState(false);
          }, 1000);
        }, { passive: true });
      }

      document.querySelectorAll('video').forEach(hookVideo);
      try {
        let _videoScanTimer = null;
        const obs = new MutationObserver(() => {
          if (_videoScanTimer) return;
          _videoScanTimer = setTimeout(() => {
            _videoScanTimer = null;
            document.querySelectorAll('video').forEach(hookVideo);
          }, 600);
        });
        const root = document.documentElement || document.body;
        if (root) obs.observe(root, { childList: true, subtree: true });
      } catch (e) {}

      // 6. Custom Black Hole Picture-in-Picture Engine
      async function toggleCustomPip(video) {
        if (!video) return;
        try {
          if (video.disablePictureInPicture) {
            video.disablePictureInPicture = false;
          }
          registerPipMediaHandlers();
          syncMediaSessionState();

          if (document.pictureInPictureElement) {
            await document.exitPictureInPicture();
          } else {
            await video.requestPictureInPicture();
          }
          syncMediaSessionState();
        } catch (err) {
          console.warn('[Eclipse] toggleCustomPip error:', err);
        }
      }

      window.__eclipse_toggle_pip__ = function() {
        const v = getActiveVideo();
        if (v) toggleCustomPip(v);
      };

      // 7. Dedicated YouTube Top-Center PiP Floating Button
      function getYouTubePlayer() {
        return document.getElementById('movie_player') ||
               document.querySelector('.html5-video-player') ||
               document.querySelector('ytd-player') ||
               document.querySelector('#player');
      }

      let pipHideTimer = null;

      let _bhCaptionWasOnBeforeTranslate = null;
      let _bhVoiceProfile = 'adaptive';
      let _bhSpeedMode = 'fixed';

      function _bhSyncVoicePopoverUI() {
        const pop = document.getElementById('yt-vtr-voice-popover');
        if (!pop) return;
        const vItems = pop.querySelectorAll('[data-vtr-voice]');
        for (let i = 0; i < vItems.length; i++) {
          const item = vItems[i];
          const isSel = item.getAttribute('data-vtr-voice') === _bhVoiceProfile;
          item.classList.toggle('selected', isSel);
          const mark = item.querySelector('.vtr-check');
          if (mark) mark.textContent = isSel ? '\u2713' : '';
        }
        const sItems = pop.querySelectorAll('[data-vtr-speed]');
        for (let i = 0; i < sItems.length; i++) {
          const sp = sItems[i];
          sp.classList.toggle('selected', sp.getAttribute('data-vtr-speed') === _bhSpeedMode);
        }
      }

      function updateTranslateBtnState(btn, state, customText) {
        if (!btn) return;
        btn.classList.remove('vtr-active', 'vtr-loading');
        if (state === 'active') {
          btn.classList.add('vtr-active');
          btn.title = customText || 'Остановить перевод видео';
        } else if (state === 'loading') {
          btn.classList.add('vtr-loading');
          btn.title = customText || 'Переводим...';
        } else {
          btn.title = customText || 'Перевести видео (озвучка)';
        }
        btn.setAttribute('aria-label', btn.title);
      }

      window.addEventListener('message', (ev) => {
        if (!ev || !ev.data || ev.data.source !== 'bh-vtr-preload') return;
        if (ev.data.action === 'sync-voice-settings') {
          if (ev.data.voiceProfile) _bhVoiceProfile = ev.data.voiceProfile;
          if (ev.data.speedMode) _bhSpeedMode = ev.data.speedMode;
          _bhSyncVoicePopoverUI();
          return;
        }
        if (ev.data.action === 'ensure-yt-captions') {
          try {
            const vid = ev.data.videoId || _bhGetVideoIdFromUrl(window.location.href);
            const matches = [];
            for (let i = 0; i < _bhTimedTextStore.length; i++) {
              const it = _bhTimedTextStore[i];
              if ((!vid || it.videoId === vid) && it.body && it.body.trim()) {
                matches.push(it);
              }
            }
            if (matches.length > 0) {
              window.postMessage({
                source: 'bh-yt-main',
                action: 'timedtext-captured',
                entry: matches[matches.length - 1],
                videoId: vid
              }, '*');
            }
            const ccBtn = document.querySelector('.ytp-subtitles-button');
            const p = getYouTubePlayer();
            if (_bhCaptionWasOnBeforeTranslate === null) {
              _bhCaptionWasOnBeforeTranslate = ccBtn ? (ccBtn.getAttribute('aria-pressed') === 'true') : false;
            }
            if (p && typeof p.loadModule === 'function') {
              try { p.loadModule('captions'); } catch (e) {}
            }
            if (p && typeof p.setOption === 'function' && ev.data.languageCode) {
              try { p.setOption('captions', 'track', { languageCode: ev.data.languageCode }); } catch (e) {}
            }
            setTimeout(() => {
              const hasRenderedSegs = Boolean(document.querySelector('#movie_player .ytp-caption-segment'));
              if (!hasRenderedSegs && ccBtn && ccBtn.getAttribute('aria-pressed') !== 'true') {
                try { ccBtn.click(); } catch (e) {}
              }
            }, 260);
      } catch (e) {}
          return;
        }
        if (ev.data.action === 'restore-yt-captions') {
          try {
            const ccBtn = document.querySelector('.ytp-subtitles-button');
            const p = getYouTubePlayer();
            if (_bhCaptionWasOnBeforeTranslate === false) {
              if (ccBtn && ccBtn.getAttribute('aria-pressed') === 'true') {
                try { ccBtn.click(); } catch (e) {}
              }
              if (p && typeof p.setOption === 'function') {
                try { p.setOption('captions', 'track', {}); } catch (e) {}
              }
            }
            _bhCaptionWasOnBeforeTranslate = null;
      } catch (e) {}
          return;
        }
        const trBtn = document.getElementById('yt-floating-translate-button');
        updateTranslateBtnState(trBtn, ev.data.state, ev.data.label);
      });

      function showYouTubePipBtn(delay = 2000) {
        const player = getYouTubePlayer();
        const bar = document.getElementById('yt-floating-top-actions');
        const btn = document.getElementById('yt-floating-pip-button');
        if (!bar || !btn || !player) return;
        if (bar.parentElement !== player) {
          player.appendChild(bar);
        }

        const video = player.querySelector('video') || document.querySelector('video');
        const isPip = Boolean(document.pictureInPictureElement && (document.pictureInPictureElement === video || document.pictureInPictureElement.tagName === 'VIDEO'));
        const label = btn.querySelector('.yt-pip-label');
        if (label) label.textContent = isPip ? 'Вернуть видео' : 'Картинка в картинке';

        bar.classList.add('visible');

        if (pipHideTimer) clearTimeout(pipHideTimer);
        if (delay > 0) {
          pipHideTimer = setTimeout(() => {
            if (!bar.matches(':hover') && !bar.classList.contains('menu-open')) {
              bar.classList.remove('visible');
            }
          }, delay);
        }
      }

      function hideYouTubePipBtnNow() {
        const bar = document.getElementById('yt-floating-top-actions');
        if (bar && !bar.matches(':hover') && !bar.classList.contains('menu-open')) {
          if (pipHideTimer) clearTimeout(pipHideTimer);
          bar.classList.remove('visible');
        }
      }

      function getYouTubeCaptionTracks() {
        try {
          const p = getYouTubePlayer();
          if (p && typeof p.getPlayerResponse === 'function') {
            const pr = p.getPlayerResponse();
            const tracks = pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer && pr.captions.playerCaptionsTracklistRenderer.captionTracks;
            if (Array.isArray(tracks) && tracks.length > 0) return tracks;
          }
        } catch (e) {}
        try {
          const pr2 = window.ytInitialPlayerResponse;
          const tracks2 = pr2 && pr2.captions && pr2.captions.playerCaptionsTracklistRenderer && pr2.captions.playerCaptionsTracklistRenderer.captionTracks;
          if (Array.isArray(tracks2) && tracks2.length > 0) return tracks2;
        } catch (e) {}
        return [];
      }

      function setupYouTubeButton() {
        const isYT = (window.location.hostname || '').includes('youtube') || Boolean(document.getElementById('movie_player'));
        if (!isYT) return;

        const player = getYouTubePlayer();
        if (!player) return;

        const styleId = 'eclipse-yt-pip-main-styles';
        if (!document.getElementById(styleId)) {
          const st = document.createElement('style');
          st.id = styleId;
          st.textContent = [
            '#yt-floating-top-actions {',
            '  position: absolute !important;',
            '  top: 14px !important;',
            '  left: 50% !important;',
            '  transform: translateX(-50%) translateY(-6px) !important;',
            '  z-index: 2147483647 !important;',
            '  display: flex !important;',
            '  align-items: center !important;',
            '  gap: 8px !important;',
            '  opacity: 0 !important;',
            '  pointer-events: none !important;',
            '  transition: opacity 0.25s ease, transform 0.25s ease !important;',
            '}',
            '#yt-floating-top-actions.visible, #yt-floating-top-actions:hover, #yt-floating-top-actions.menu-open {',
            '  opacity: 1 !important;',
            '  pointer-events: auto !important;',
            '  transform: translateX(-50%) translateY(0) !important;',
            '}',
            '#yt-floating-pip-button, #yt-floating-translate-button {',
            '  display: inline-flex !important;',
            '  align-items: center !important;',
            '  gap: 8px !important;',
            '  padding: 7px 16px !important;',
            '  border-radius: 24px !important;',
            '  background: rgba(10, 10, 18, 0.94) !important;',
            '  backdrop-filter: blur(16px) !important;',
            '  -webkit-backdrop-filter: blur(16px) !important;',
            '  border: 1.5px solid var(--pip-neon-color, rgba(168, 85, 247, 0.85)) !important;',
            '  color: #ffffff !important;',
            '  font-family: -apple-system, BlinkMacSystemFont, "YouTube Sans", Roboto, sans-serif !important;',
            '  font-size: 13px !important;',
            '  font-weight: 600 !important;',
            '  letter-spacing: 0.2px !important;',
            '  white-space: nowrap !important;',
            '  cursor: pointer !important;',
            '  user-select: none !important;',
            '  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.85), 0 0 18px var(--pip-neon-glow, rgba(168, 85, 247, 0.5)) !important;',
            '  transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease !important;',
            '}',
            '#yt-floating-pip-button:hover, #yt-floating-translate-button:hover {',
            '  transform: scale(1.04) !important;',
            '  background: rgba(22, 22, 36, 0.98) !important;',
            '  border-color: var(--pip-neon-hover, #c084fc) !important;',
            '  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.95), 0 0 24px var(--pip-neon-glow-strong, rgba(168, 85, 247, 0.8)) !important;',
            '}',
            '#yt-floating-pip-button:active {',
            '  transform: scale(0.97) !important;',
            '}',
            '#yt-floating-translate-button {',
            '  height: 34px !important;',
            '  padding: 0 !important;',
            '  border-radius: 24px !important;',
            '  gap: 0 !important;',
            '  overflow: hidden !important;',
            '  flex-shrink: 0 !important;',
            '}',
            '.yt-vtr-main {',
            '  display: inline-flex !important;',
            '  align-items: center !important;',
            '  justify-content: center !important;',
            '  width: 34px !important;',
            '  height: 100% !important;',
            '  cursor: pointer !important;',
            '}',
            '.yt-vtr-main:hover {',
            '  background: rgba(168, 85, 247, 0.16) !important;',
            '}',
            '.yt-vtr-arrow {',
            '  display: inline-flex !important;',
            '  align-items: center !important;',
            '  justify-content: center !important;',
            '  width: 24px !important;',
            '  height: 100% !important;',
            '  border-left: 1px solid rgba(168, 85, 247, 0.35) !important;',
            '  cursor: pointer !important;',
            '  transition: background 0.14s ease !important;',
            '}',
            '.yt-vtr-arrow:hover {',
            '  background: rgba(168, 85, 247, 0.24) !important;',
            '}',
            '#yt-floating-translate-button.vtr-active {',
            '  border-color: #10b981 !important;',
            '  background: rgba(6, 78, 59, 0.92) !important;',
            '  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.85), 0 0 20px rgba(16, 185, 129, 0.55) !important;',
            '}',
            '#yt-floating-translate-button.vtr-active .yt-vtr-arrow {',
            '  border-left-color: rgba(16, 185, 129, 0.4) !important;',
            '}',
            '#yt-floating-translate-button.vtr-loading {',
            '  border-color: #06b6d4 !important;',
            '  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.85), 0 0 20px rgba(6, 182, 212, 0.55) !important;',
            '}',
            '#yt-floating-pip-button svg {',
            '  width: 16px !important;',
            '  height: 16px !important;',
            '  flex-shrink: 0 !important;',
            '  color: var(--pip-neon-hover, #c084fc) !important;',
            '}',
            '.yt-vtr-main svg {',
            '  width: 17px !important;',
            '  height: 17px !important;',
            '  flex-shrink: 0 !important;',
            '  color: var(--pip-neon-hover, #c084fc) !important;',
            '}',
            '.yt-vtr-arrow svg {',
            '  width: 12px !important;',
            '  height: 12px !important;',
            '  flex-shrink: 0 !important;',
            '  color: #e9d5ff !important;',
            '}',
            '#yt-floating-translate-button.vtr-loading .yt-vtr-main svg {',
            '  color: #22d3ee !important;',
            '}',
            '#yt-floating-translate-button.vtr-active .yt-vtr-main svg, #yt-floating-translate-button.vtr-active .yt-vtr-arrow svg {',
            '  color: #34d399 !important;',
            '}',
            '#yt-vtr-voice-popover {',
            '  position: absolute !important;',
            '  top: 42px !important;',
            '  right: 0 !important;',
            '  width: 224px !important;',
            '  background: rgba(11, 12, 20, 0.97) !important;',
            '  backdrop-filter: blur(16px) !important;',
            '  -webkit-backdrop-filter: blur(16px) !important;',
            '  border: 1px solid var(--pip-neon-color, rgba(168, 85, 247, 0.65)) !important;',
            '  border-radius: 12px !important;',
            '  padding: 8px !important;',
            '  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.92), 0 0 24px var(--pip-neon-glow, rgba(168, 85, 247, 0.3)) !important;',
            '  display: none !important;',
            '  z-index: 2147483647 !important;',
            '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;',
            '}',
            '#yt-vtr-voice-popover.open {',
            '  display: block !important;',
            '}',
            '.vtr-pop-title {',
            '  font-size: 12px !important;',
            '  font-weight: 600 !important;',
            '  color: #c4b5fd !important;',
            '  padding: 2px 8px 6px !important;',
            '}',
            '.vtr-pop-item {',
            '  display: flex !important;',
            '  align-items: center !important;',
            '  justify-content: space-between !important;',
            '  padding: 6px 8px !important;',
            '  border-radius: 8px !important;',
            '  font-size: 12px !important;',
            '  color: #e2e8f0 !important;',
            '  cursor: pointer !important;',
            '  transition: background 0.14s ease !important;',
            '}',
            '.vtr-pop-item:hover {',
            '  background: rgba(168, 85, 247, 0.18) !important;',
            '}',
            '.vtr-pop-item.selected {',
            '  background: rgba(168, 85, 247, 0.28) !important;',
            '  color: #ffffff !important;',
            '  font-weight: 600 !important;',
            '}',
            '.vtr-speed-row {',
            '  display: flex !important;',
            '  gap: 4px !important;',
            '  margin-top: 6px !important;',
            '  padding-top: 6px !important;',
            '  border-top: 1px solid rgba(255, 255, 255, 0.1) !important;',
            '}',
            '.vtr-speed-pill {',
            '  flex: 1 !important;',
            '  text-align: center !important;',
            '  padding: 4px 0 !important;',
            '  border-radius: 6px !important;',
            '  font-size: 11px !important;',
            '  color: #cbd5e1 !important;',
            '  background: rgba(255, 255, 255, 0.06) !important;',
            '  cursor: pointer !important;',
            '}',
            '.vtr-speed-pill:hover {',
            '  background: rgba(168, 85, 247, 0.24) !important;',
            '}',
            '.vtr-speed-pill.selected {',
            '  background: #9333ea !important;',
            '  color: #ffffff !important;',
            '  font-weight: 600 !important;',
            '}'
          ].join('\\n');
          (document.head || document.documentElement).appendChild(st);
        }

        let bar = document.getElementById('yt-floating-top-actions');
        if (!bar) {
          bar = document.createElement('div');
          bar.id = 'yt-floating-top-actions';

          const svgNS = 'http://www.w3.org/2000/svg';

          // 1. Left Button: Picture-in-Picture
          const btn = document.createElement('div');
          btn.id = 'yt-floating-pip-button';
          const svg = document.createElementNS(svgNS, 'svg');
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('width', '16');
          svg.setAttribute('height', '16');
          svg.setAttribute('fill', 'none');
          svg.setAttribute('stroke', 'currentColor');
          svg.setAttribute('stroke-width', '2');
          svg.setAttribute('stroke-linecap', 'round');
          svg.setAttribute('stroke-linejoin', 'round');
          const rect1 = document.createElementNS(svgNS, 'rect');
          rect1.setAttribute('x', '2'); rect1.setAttribute('y', '3');
          rect1.setAttribute('width', '20'); rect1.setAttribute('height', '14');
          rect1.setAttribute('rx', '2'); rect1.setAttribute('ry', '2');
          svg.appendChild(rect1);
          const rect2 = document.createElementNS(svgNS, 'rect');
          rect2.setAttribute('x', '11'); rect2.setAttribute('y', '9');
          rect2.setAttribute('width', '9'); rect2.setAttribute('height', '7');
          rect2.setAttribute('rx', '1'); rect2.setAttribute('ry', '1');
          rect2.setAttribute('fill', '#a855f7'); rect2.setAttribute('fill-opacity', '0.55');
          svg.appendChild(rect2);
          btn.appendChild(svg);
          const pipLabel = document.createElement('span');
          pipLabel.className = 'yt-pip-label';
          pipLabel.textContent = 'Картинка в картинке';
          btn.appendChild(pipLabel);

          btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            e.preventDefault();
            try {
              const p = getYouTubePlayer();
              const video = (p && p.querySelector('video')) || document.querySelector('video');
              if (video) await toggleCustomPip(video);
            } catch (err) {
              console.warn('[Eclipse] YouTube PiP click error:', err);
            }
          }, true);

          // 2. Right Button: Split Capsule Video Translator [文/A | chevron] + Quick Voice Menu
          const trBtn = document.createElement('div');
          trBtn.id = 'yt-floating-translate-button';
          trBtn.title = 'Перевести видео (озвучка)';
          trBtn.setAttribute('aria-label', 'Перевести видео (озвучка)');

          const trMain = document.createElement('div');
          trMain.className = 'yt-vtr-main';
          const trSvg = document.createElementNS(svgNS, 'svg');
          trSvg.setAttribute('viewBox', '0 0 24 24');
          trSvg.setAttribute('width', '17');
          trSvg.setAttribute('height', '17');
          trSvg.setAttribute('fill', 'none');
          trSvg.setAttribute('stroke', 'currentColor');
          trSvg.setAttribute('stroke-width', '2');
          trSvg.setAttribute('stroke-linecap', 'round');
          trSvg.setAttribute('stroke-linejoin', 'round');
          [
            'M5 8l6 6',
            'M4 14l6-6 2-3',
            'M2 5h12',
            'M7 2h1',
            'M22 22l-5-10-5 10',
            'M14 18h6'
          ].forEach((d) => {
            const pathEl = document.createElementNS(svgNS, 'path');
            pathEl.setAttribute('d', d);
            trSvg.appendChild(pathEl);
          });
          trMain.appendChild(trSvg);

          const trArrow = document.createElement('div');
          trArrow.className = 'yt-vtr-arrow';
          trArrow.title = 'Выбрать голос озвучки';
          const arrSvg = document.createElementNS(svgNS, 'svg');
          arrSvg.setAttribute('viewBox', '0 0 24 24');
          arrSvg.setAttribute('width', '12');
          arrSvg.setAttribute('height', '12');
          arrSvg.setAttribute('fill', 'none');
          arrSvg.setAttribute('stroke', 'currentColor');
          arrSvg.setAttribute('stroke-width', '2.5');
          arrSvg.setAttribute('stroke-linecap', 'round');
          arrSvg.setAttribute('stroke-linejoin', 'round');
          const arrPath = document.createElementNS(svgNS, 'path');
          arrPath.setAttribute('d', 'M6 9l6 6 6-6');
          arrSvg.appendChild(arrPath);
          trArrow.appendChild(arrSvg);

          trBtn.appendChild(trMain);
          trBtn.appendChild(trArrow);

          const voicePopover = document.createElement('div');
          voicePopover.id = 'yt-vtr-voice-popover';
          const popTitle = document.createElement('div');
          popTitle.className = 'vtr-pop-title';
          popTitle.textContent = 'Голос озвучки';
          voicePopover.appendChild(popTitle);

          const voiceOptions = [
            ['adaptive', 'Адаптивный (диалоги)'],
            ['male', 'Мужской (Pavel)'],
            ['female', 'Женский (Elena)'],
            ['female_system', 'Женский (Irina)']
          ];
          voiceOptions.forEach(([val, lbl]) => {
            const row = document.createElement('div');
            row.className = 'vtr-pop-item';
            row.setAttribute('data-vtr-voice', val);
            const nameSpan = document.createElement('span');
            nameSpan.textContent = lbl;
            const checkSpan = document.createElement('span');
            checkSpan.className = 'vtr-check';
            row.appendChild(nameSpan);
            row.appendChild(checkSpan);
            row.addEventListener('click', (e) => {
              e.stopPropagation();
              e.preventDefault();
              _bhVoiceProfile = val;
              _bhSyncVoicePopoverUI();
              window.postMessage({
                source: 'bh-yt-main',
                action: 'set-voice-settings',
                voiceProfile: _bhVoiceProfile,
                speedMode: _bhSpeedMode
              }, '*');
              voicePopover.classList.remove('open');
              bar.classList.remove('menu-open');
            }, true);
            voicePopover.appendChild(row);
          });

          const speedRow = document.createElement('div');
          speedRow.className = 'vtr-speed-row';
          [['fixed', '1.0x'], ['gentle', 'Плавный'], ['fast', 'Быстрый']].forEach(([val, lbl]) => {
            const pill = document.createElement('div');
            pill.className = 'vtr-speed-pill';
            pill.setAttribute('data-vtr-speed', val);
            pill.textContent = lbl;
            pill.addEventListener('click', (e) => {
              e.stopPropagation();
              e.preventDefault();
              _bhSpeedMode = val;
              _bhSyncVoicePopoverUI();
              window.postMessage({
                source: 'bh-yt-main',
                action: 'set-voice-settings',
                voiceProfile: _bhVoiceProfile,
                speedMode: _bhSpeedMode
              }, '*');
            }, true);
            speedRow.appendChild(pill);
          });
          voicePopover.appendChild(speedRow);

          trMain.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            voicePopover.classList.remove('open');
            bar.classList.remove('menu-open');
            const tracks = getYouTubeCaptionTracks();
            const cfgData = (window.ytcfg && window.ytcfg.data_) ? window.ytcfg.data_ : {};
            window.postMessage({
              source: 'bh-yt-main',
              action: 'toggle-video-translate',
              tracks: tracks,
              url: window.location.href,
              apiKey: cfgData.INNERTUBE_API_KEY || '',
              visitorData: cfgData.VISITOR_DATA || ''
            }, '*');
          }, true);

          trArrow.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            const willOpen = !voicePopover.classList.contains('open');
            voicePopover.classList.toggle('open', willOpen);
            bar.classList.toggle('menu-open', willOpen);
            if (willOpen) {
              _bhSyncVoicePopoverUI();
              if (pipHideTimer) clearTimeout(pipHideTimer);
            }
          }, true);

          document.addEventListener('click', (e) => {
            if (voicePopover.classList.contains('open') && !bar.contains(e.target)) {
              voicePopover.classList.remove('open');
              bar.classList.remove('menu-open');
            }
          });

          bar.appendChild(btn);
          bar.appendChild(trBtn);
          bar.appendChild(voicePopover);
          _bhSyncVoicePopoverUI();

          bar.addEventListener('mouseenter', () => {
            if (pipHideTimer) clearTimeout(pipHideTimer);
            bar.classList.add('visible');
          });
          bar.addEventListener('mouseleave', () => {
            if (pipHideTimer) clearTimeout(pipHideTimer);
            pipHideTimer = setTimeout(hideYouTubePipBtnNow, 2000);
          });
        }

        if (bar.parentElement !== player) {
          player.appendChild(bar);
        }

        const currentVideo = player.querySelector('video') || document.querySelector('video');
        if (currentVideo) {
          hookVideo(currentVideo);
          syncMediaSessionState();
        }
      }

      // Отслеживание мыши: показываем кнопки только при наведении на верхнюю зону плеера
      let lastMouseMoveTime = 0;
      window.addEventListener('mousemove', (e) => {
        const now = Date.now();
        if (now - lastMouseMoveTime < 35) return;
        lastMouseMoveTime = now;

        const player = getYouTubePlayer();
        if (!player || !player.isConnected) return;

        const rect = player.getBoundingClientRect();
        if (rect.width < 100 || rect.height < 60) return;

        const isInsidePlayer = (
          e.clientX >= rect.left && e.clientX <= rect.right &&
          e.clientY >= rect.top && e.clientY <= rect.bottom
        );
        if (!isInsidePlayer) {
          hideYouTubePipBtnNow();
          return;
        }

        // Верхняя часть видео: верхние 30% плеера (минимум 80px, максимум 180px)
        const topThreshold = Math.max(80, Math.min(rect.height * 0.30, 180));
        const isInTopArea = (e.clientY <= rect.top + topThreshold);

        if (isInTopArea) {
          showYouTubePipBtn(2000);
        } else {
          const bar = document.getElementById('yt-floating-top-actions');
          if (bar && bar.classList.contains('visible') && !bar.matches(':hover') && !pipHideTimer) {
            pipHideTimer = setTimeout(hideYouTubePipBtnNow, 600);
          }
        }
      }, { passive: true, capture: true });

      // 8. Alt+P hotkey within page & custom event listeners
      window.addEventListener('keydown', (e) => {
        if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'KeyP' || e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З')) {
          const activeTag = (document.activeElement && document.activeElement.tagName) || '';
          if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable)) {
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          const v = getActiveVideo();
          if (v) toggleCustomPip(v);
        }
      }, true);

      document.addEventListener('eclipse-toggle-pip-request', async () => {
        try {
          const v = getActiveVideo();
          if (v) await toggleCustomPip(v);
        } catch(e) {
          console.warn('[Eclipse] toggle-pip error:', e);
        }
      });
      window.addEventListener('eclipse-toggle-pip-request', async () => {
        try {
          const v = getActiveVideo();
          if (v) await toggleCustomPip(v);
        } catch(e) {
          console.warn('[Eclipse] toggle-pip error:', e);
        }
      });

      setupYouTubeButton();
      setInterval(() => {
        if (!document.hidden) setupYouTubeButton();
      }, 2500);
      window.addEventListener('yt-navigate-finish', () => {
        setupYouTubeButton();
        showYouTubePipBtn(2000);
      });
      window.addEventListener('yt-page-data-updated', () => {
        setupYouTubeButton();
      });
      window.addEventListener('DOMContentLoaded', setupYouTubeButton);
      let _pObsTimer = null;
      function startObserving() {
        const root = document.documentElement || document.body;
        if (root) {
          try {
            const pObs = new MutationObserver(() => {
              if (_pObsTimer) return;
              _pObsTimer = setTimeout(() => {
                _pObsTimer = null;
                setupYouTubeButton();
              }, 400);
            });
            pObs.observe(root, { childList: true, subtree: true });
      } catch (e) {}
        } else {
          document.addEventListener('DOMContentLoaded', startObserving, { once: true });
        }
      }
      startObserving();
    })();
  `;

  function injectMainWorldScript() {
    try {
      if (typeof webFrame.executeJavaScriptInIsolatedWorld === 'function') {
        webFrame.executeJavaScriptInIsolatedWorld(0, [{ code: mainWorldPipScript }]).catch(() => {});
      } else {
        webFrame.executeJavaScript(mainWorldPipScript).catch(() => {});
      }
    } catch (e) {}
  }

  injectMainWorldScript();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectMainWorldScript, { once: true });
  }

  // --- B. Isolated World Helpers (Universal fallback & IPC bridge) ---
  ipcRenderer.on('toggle-pip', () => {
    try {
      if (typeof webFrame.executeJavaScriptInIsolatedWorld === 'function') {
        webFrame.executeJavaScriptInIsolatedWorld(0, [{
          code: `
            (function() {
              if (typeof window.__eclipse_toggle_pip__ === 'function') {
                window.__eclipse_toggle_pip__();
              } else {
                const v = document.querySelector('video');
                if (v) {
                  if (document.pictureInPictureElement) {
                    document.exitPictureInPicture().catch(() => {});
                  } else {
                    v.requestPictureInPicture().catch(() => {});
                  }
                }
              }
            })();
          `
        }]).catch(() => {});
      }
      document.dispatchEvent(new CustomEvent('eclipse-toggle-pip-request'));
      window.dispatchEvent(new CustomEvent('eclipse-toggle-pip-request'));
    } catch (e) {}
  });

  // Auto-PiP on Tab Switch
  ipcRenderer.on('pip-auto-enter', () => {
    try {
      if (document.pictureInPictureElement) return;
      const videos = Array.from(document.querySelectorAll('video'));
      const activeVideo = videos.find(v => !v.paused && v.currentTime > 0 && !v.ended);
      if (activeVideo) {
        if (activeVideo.disablePictureInPicture) {
          activeVideo.disablePictureInPicture = false;
        }
        activeVideo._autoPipActive = true;
        activeVideo.requestPictureInPicture().catch(() => {
          activeVideo._autoPipActive = false;
        });
      }
    } catch (e) {}
  });

  ipcRenderer.on('pip-auto-exit', () => {
    try {
      if (document.pictureInPictureElement && document.pictureInPictureElement._autoPipActive) {
        document.pictureInPictureElement._autoPipActive = false;
        document.exitPictureInPicture().catch(() => {});
      }
    } catch (e) {}
  });

  // Universal PiP & Video Translate floating buttons for non-YouTube websites (Twitch, Rutube, VK Video, Kinopoisk, etc.)
  function injectPiPFloatingButton() {
    const isYT = (window.location.hostname || '').includes('youtube.com');
    if (isYT) return; // YouTube handled natively by dedicated YouTube PiP & Translate engine

    const styleId = 'eclipse-pip-floating-styles';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        .eclipse-top-actions {
          position: absolute;
          z-index: 2147483647;
          display: flex;
          align-items: center;
          gap: 8px;
          opacity: 0;
          pointer-events: none;
          transform: translateX(-50%) translateY(-6px);
          transition: opacity 0.25s ease, transform 0.25s ease;
          user-select: none;
        }
        .eclipse-top-actions.visible, .eclipse-top-actions:hover, .eclipse-top-actions.menu-open {
          opacity: 1 !important;
          pointer-events: auto !important;
          transform: translateX(-50%) translateY(0) !important;
        }
        .eclipse-pip-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 7px 16px;
          border-radius: 24px;
          background: rgba(10, 10, 18, 0.94);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1.5px solid var(--pip-neon-color, rgba(168, 85, 247, 0.85));
          color: #ffffff;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 13px;
          font-weight: 600;
          letter-spacing: 0.2px;
          white-space: nowrap;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.85), 0 0 18px var(--pip-neon-glow, rgba(168, 85, 247, 0.5));
          user-select: none;
        }
        .eclipse-pip-btn:hover {
          transform: scale(1.04) !important;
          background: rgba(22, 22, 36, 0.98) !important;
          border-color: var(--pip-neon-hover, #c084fc) !important;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.95), 0 0 24px var(--pip-neon-glow-strong, rgba(168, 85, 247, 0.8)) !important;
        }
        .eclipse-pip-btn:active {
          transform: scale(0.97) !important;
        }
        #eclipse-floating-translate-button {
          height: 34px;
          padding: 0;
          border-radius: 24px;
          gap: 0;
          overflow: hidden;
          flex-shrink: 0;
        }
        .eclipse-vtr-main {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 100%;
          cursor: pointer;
        }
        .eclipse-vtr-main:hover {
          background: rgba(168, 85, 247, 0.16);
        }
        .eclipse-vtr-arrow {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 24px;
          height: 100%;
          border-left: 1px solid rgba(168, 85, 247, 0.35);
          cursor: pointer;
          transition: background 0.14s ease;
        }
        .eclipse-vtr-arrow:hover {
          background: rgba(168, 85, 247, 0.24);
        }
        .eclipse-pip-btn.vtr-active {
          border-color: #10b981 !important;
          background: rgba(6, 78, 59, 0.92) !important;
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.85), 0 0 20px rgba(16, 185, 129, 0.55) !important;
        }
        .eclipse-pip-btn.vtr-active .eclipse-vtr-arrow {
          border-left-color: rgba(16, 185, 129, 0.4);
        }
        .eclipse-pip-btn.vtr-loading {
          border-color: #06b6d4 !important;
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.85), 0 0 20px rgba(6, 182, 212, 0.55) !important;
        }
        .eclipse-pip-btn svg {
          width: 16px;
          height: 16px;
          flex-shrink: 0;
          color: var(--pip-neon-hover, #c084fc);
        }
        #eclipse-floating-translate-button .eclipse-vtr-main svg {
          width: 17px;
          height: 17px;
        }
        #eclipse-floating-translate-button .eclipse-vtr-arrow svg {
          width: 12px;
          height: 12px;
          color: #e9d5ff;
        }
        .eclipse-pip-btn.vtr-loading .eclipse-vtr-main svg {
          color: #22d3ee;
        }
        .eclipse-pip-btn.vtr-active .eclipse-vtr-main svg,
        .eclipse-pip-btn.vtr-active .eclipse-vtr-arrow svg {
          color: #34d399;
        }
        #eclipse-vtr-voice-popover {
          position: absolute;
          top: 42px;
          right: 0;
          width: 224px;
          background: rgba(11, 12, 20, 0.97);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid var(--pip-neon-color, rgba(168, 85, 247, 0.65));
          border-radius: 12px;
          padding: 8px;
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.92), 0 0 24px var(--pip-neon-glow, rgba(168, 85, 247, 0.3));
          display: none;
          z-index: 2147483647;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        #eclipse-vtr-voice-popover.open {
          display: block;
        }
        .eclipse-vtr-pop-title {
          font-size: 12px;
          font-weight: 600;
          color: #c4b5fd;
          padding: 2px 8px 6px;
        }
        .eclipse-vtr-pop-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 8px;
          border-radius: 8px;
          font-size: 12px;
          color: #e2e8f0;
          cursor: pointer;
          transition: background 0.14s ease;
        }
        .eclipse-vtr-pop-item:hover {
          background: rgba(168, 85, 247, 0.18);
        }
        .eclipse-vtr-pop-item.selected {
          background: rgba(168, 85, 247, 0.28);
          color: #ffffff;
          font-weight: 600;
        }
        .eclipse-vtr-speed-row {
          display: flex;
          gap: 4px;
          margin-top: 6px;
          padding-top: 6px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }
        .eclipse-vtr-speed-pill {
          flex: 1;
          text-align: center;
          padding: 4px 0;
          border-radius: 6px;
          font-size: 11px;
          color: #cbd5e1;
          background: rgba(255, 255, 255, 0.06);
          cursor: pointer;
        }
        .eclipse-vtr-speed-pill:hover {
          background: rgba(168, 85, 247, 0.24);
        }
        .eclipse-vtr-speed-pill.selected {
          background: #9333ea;
          color: #ffffff;
          font-weight: 600;
        }
      `;
      (document.head || document.documentElement).appendChild(style);
    }

    let hideTimer = null;
    let currentHoveredVideo = null;

    function getOrCreateBar() {
      let bar = document.getElementById('eclipse-floating-top-actions');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'eclipse-floating-top-actions';
        bar.className = 'eclipse-top-actions';

        const svgNS2 = 'http://www.w3.org/2000/svg';

        // 1. Left Button: PiP
        const btn = document.createElement('div');
        btn.id = 'eclipse-floating-pip-button';
        btn.className = 'eclipse-pip-btn';
        const svg2 = document.createElementNS(svgNS2, 'svg');
        svg2.setAttribute('viewBox', '0 0 24 24');
        svg2.setAttribute('width', '16');
        svg2.setAttribute('height', '16');
        svg2.setAttribute('fill', 'none');
        svg2.setAttribute('stroke', 'currentColor');
        svg2.setAttribute('stroke-width', '2');
        svg2.setAttribute('stroke-linecap', 'round');
        svg2.setAttribute('stroke-linejoin', 'round');
        const r1 = document.createElementNS(svgNS2, 'rect');
        r1.setAttribute('x', '2'); r1.setAttribute('y', '3');
        r1.setAttribute('width', '20'); r1.setAttribute('height', '14');
        r1.setAttribute('rx', '2'); r1.setAttribute('ry', '2');
        svg2.appendChild(r1);
        const r2 = document.createElementNS(svgNS2, 'rect');
        r2.setAttribute('x', '11'); r2.setAttribute('y', '9');
        r2.setAttribute('width', '9'); r2.setAttribute('height', '7');
        r2.setAttribute('rx', '1'); r2.setAttribute('ry', '1');
        r2.setAttribute('fill', '#a855f7'); r2.setAttribute('fill-opacity', '0.55');
        svg2.appendChild(r2);
        btn.appendChild(svg2);
        const pipText = document.createElement('span');
        pipText.className = 'eclipse-pip-text';
        pipText.textContent = 'Картинка в картинке';
        btn.appendChild(pipText);

        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          e.preventDefault();
          const targetVideo = currentHoveredVideo || document.querySelector('video');
          if (targetVideo) {
            try {
              if (targetVideo.disablePictureInPicture) {
                targetVideo.disablePictureInPicture = false;
              }
              if (document.pictureInPictureElement === targetVideo || document.pictureInPictureElement) {
                await document.exitPictureInPicture();
              } else {
                await targetVideo.requestPictureInPicture();
              }
            } catch (err) {
              console.warn('[Eclipse] Universal PiP button click error:', err);
            }
          }
        });

        // 2. Right Button: Split Capsule Video Translation [文/A | chevron] + Quick Voice Menu
        let univVoice = 'adaptive';
        let univSpeed = 'fixed';
        const trBtn = document.createElement('div');
        trBtn.id = 'eclipse-floating-translate-button';
        trBtn.className = 'eclipse-pip-btn';
        trBtn.title = 'Перевести видео (озвучка)';
        trBtn.setAttribute('aria-label', 'Перевести видео (озвучка)');

        const trMain = document.createElement('div');
        trMain.className = 'eclipse-vtr-main';
        const trSvg = document.createElementNS(svgNS2, 'svg');
        trSvg.setAttribute('viewBox', '0 0 24 24');
        trSvg.setAttribute('width', '17');
        trSvg.setAttribute('height', '17');
        trSvg.setAttribute('fill', 'none');
        trSvg.setAttribute('stroke', 'currentColor');
        trSvg.setAttribute('stroke-width', '2');
        trSvg.setAttribute('stroke-linecap', 'round');
        trSvg.setAttribute('stroke-linejoin', 'round');
        ['M5 8l6 6', 'M4 14l6-6 2-3', 'M2 5h12', 'M7 2h1', 'M22 22l-5-10-5 10', 'M14 18h6'].forEach((d) => {
          const pathEl = document.createElementNS(svgNS2, 'path');
          pathEl.setAttribute('d', d);
          trSvg.appendChild(pathEl);
        });
        trMain.appendChild(trSvg);

        const trArrow = document.createElement('div');
        trArrow.className = 'eclipse-vtr-arrow';
        trArrow.title = 'Выбрать голос озвучки';
        const arrSvg2 = document.createElementNS(svgNS2, 'svg');
        arrSvg2.setAttribute('viewBox', '0 0 24 24');
        arrSvg2.setAttribute('width', '12');
        arrSvg2.setAttribute('height', '12');
        arrSvg2.setAttribute('fill', 'none');
        arrSvg2.setAttribute('stroke', 'currentColor');
        arrSvg2.setAttribute('stroke-width', '2.5');
        arrSvg2.setAttribute('stroke-linecap', 'round');
        arrSvg2.setAttribute('stroke-linejoin', 'round');
        const arrP2 = document.createElementNS(svgNS2, 'path');
        arrP2.setAttribute('d', 'M6 9l6 6 6-6');
        arrSvg2.appendChild(arrP2);
        trArrow.appendChild(arrSvg2);

        trBtn.appendChild(trMain);
        trBtn.appendChild(trArrow);

        const voicePopover = document.createElement('div');
        voicePopover.id = 'eclipse-vtr-voice-popover';
        const popTitle = document.createElement('div');
        popTitle.className = 'eclipse-vtr-pop-title';
        popTitle.textContent = 'Голос озвучки';
        voicePopover.appendChild(popTitle);

        const syncUnivPopover = () => {
          voicePopover.querySelectorAll('[data-vtr-voice]').forEach((row) => {
            const isSel = row.getAttribute('data-vtr-voice') === univVoice;
            row.classList.toggle('selected', isSel);
            const mark = row.querySelector('.vtr-check');
            if (mark) mark.textContent = isSel ? '\u2713' : '';
          });
          voicePopover.querySelectorAll('[data-vtr-speed]').forEach((sp) => {
            sp.classList.toggle('selected', sp.getAttribute('data-vtr-speed') === univSpeed);
          });
        };

        [
          ['adaptive', 'Адаптивный (диалоги)'],
          ['male', 'Мужской (Pavel)'],
          ['female', 'Женский (Elena)'],
          ['female_system', 'Женский (Irina)']
        ].forEach(([val, lbl]) => {
          const row = document.createElement('div');
          row.className = 'eclipse-vtr-pop-item';
          row.setAttribute('data-vtr-voice', val);
          const nameSpan = document.createElement('span');
          nameSpan.textContent = lbl;
          const checkSpan = document.createElement('span');
          checkSpan.className = 'vtr-check';
          row.appendChild(nameSpan);
          row.appendChild(checkSpan);
          row.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            univVoice = val;
            syncUnivPopover();
            document.dispatchEvent(new CustomEvent('bh-set-voice-settings', {
              detail: { voiceProfile: univVoice, speedMode: univSpeed }
            }));
            voicePopover.classList.remove('open');
            bar.classList.remove('menu-open');
          });
          voicePopover.appendChild(row);
        });

        const speedRow = document.createElement('div');
        speedRow.className = 'eclipse-vtr-speed-row';
        [['fixed', '1.0x'], ['gentle', 'Плавный'], ['fast', 'Быстрый']].forEach(([val, lbl]) => {
          const pill = document.createElement('div');
          pill.className = 'eclipse-vtr-speed-pill';
          pill.setAttribute('data-vtr-speed', val);
          pill.textContent = lbl;
          pill.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            univSpeed = val;
            syncUnivPopover();
            document.dispatchEvent(new CustomEvent('bh-set-voice-settings', {
              detail: { voiceProfile: univVoice, speedMode: univSpeed }
            }));
          });
          speedRow.appendChild(pill);
        });
        voicePopover.appendChild(speedRow);

        trMain.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();
          voicePopover.classList.remove('open');
          bar.classList.remove('menu-open');
          const targetVideo = currentHoveredVideo || document.querySelector('video');
          document.dispatchEvent(new CustomEvent('bh-universal-video-translate', {
            detail: { video: targetVideo }
          }));
        });

        trArrow.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();
          const willOpen = !voicePopover.classList.contains('open');
          voicePopover.classList.toggle('open', willOpen);
          bar.classList.toggle('menu-open', willOpen);
          if (willOpen) {
            syncUnivPopover();
            if (hideTimer) clearTimeout(hideTimer);
          }
        });

        document.addEventListener('click', (e) => {
          if (voicePopover.classList.contains('open') && !bar.contains(e.target)) {
            voicePopover.classList.remove('open');
            bar.classList.remove('menu-open');
          }
        });

        document.addEventListener('bh-sync-voice-settings', (ev) => {
          if (ev && ev.detail) {
            if (ev.detail.voiceProfile) univVoice = ev.detail.voiceProfile;
            if (ev.detail.speedMode) univSpeed = ev.detail.speedMode;
            syncUnivPopover();
          }
        });

        bar.appendChild(btn);
        bar.appendChild(trBtn);
        bar.appendChild(voicePopover);
        syncUnivPopover();
        document.body.appendChild(bar);

        bar.addEventListener('mouseenter', () => {
          if (hideTimer) clearTimeout(hideTimer);
          bar.classList.add('visible');
        });

        bar.addEventListener('mouseleave', () => {
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(() => {
            if (!bar.matches(':hover') && !bar.classList.contains('menu-open')) {
              bar.classList.remove('visible');
            }
          }, 2000);
        });
      }
      return bar;
    }

    function positionBtnForVideo(video, pRect) {
      if (!video) return;
      pRect = pRect || video.getBoundingClientRect();
      if (pRect.width < 140 || pRect.height < 80) return;

      const isFullscreen = Boolean(document.fullscreenElement);
      const container = document.fullscreenElement || document.body;
      const bar = getOrCreateBar();
      const btn = document.getElementById('eclipse-floating-pip-button');
      if (bar.parentElement !== container) {
        container.appendChild(bar);
      }

      currentHoveredVideo = video;

      const isPip = Boolean(document.pictureInPictureElement && (document.pictureInPictureElement === video || document.pictureInPictureElement.tagName === 'VIDEO'));
      const textEl = btn && btn.querySelector('.eclipse-pip-text');
      if (textEl) {
        textEl.textContent = isPip ? 'Вернуть видео' : 'Картинка в картинке';
      }

      if (isFullscreen) {
        bar.style.position = 'fixed';
        bar.style.top = '14px';
        bar.style.left = '50%';
        bar.style.transform = 'translateX(-50%)';
      } else {
        const top = Math.max(10, pRect.top + window.scrollY + 14);
        const centerX = pRect.left + window.scrollX + (pRect.width / 2);

        bar.style.position = 'absolute';
        bar.style.top = top + 'px';
        bar.style.left = centerX + 'px';
        bar.style.transform = 'translateX(-50%)';
      }

      bar.classList.add('visible');
    }

    // Отслеживание курсора: кнопки появляются только при наведении на верхнюю треть видео
    let lastUniversalMoveTime = 0;
    document.addEventListener('mousemove', (e) => {
      const now = Date.now();
      if (now - lastUniversalMoveTime < 35) return;
      lastUniversalMoveTime = now;

      const target = e.target;
      if (!target) return;

      const bar = document.getElementById('eclipse-floating-top-actions');
      if (bar && (bar === target || bar.contains(target))) {
        if (hideTimer) clearTimeout(hideTimer);
        bar.classList.add('visible');
        return;
      }

      // Специальные селекторы для популярных видеоплатформ: Twitch, VK Видео, Rutube, Кинопоиск, Дзен
      const video = target.tagName === 'VIDEO' ? target : (typeof target.closest === 'function' ? target.closest('video') : null);
      const playerContainer = typeof target.closest === 'function' ? target.closest(
        '.video-player__container, .video-player, [data-a-target="video-player"], ' +
        '.videoplayer, .videoplayer_media, .video_box, [id*="video_player"], ' +
        '[class*="playertv"], [class*="player-container"], .rutube-player, ' +
        '[class*="PlayerContainer"], [class*="stream-player"], [class*="kinopoisk-player"], ' +
        '[class*="zen-video"], .video-js, [data-player], .player-container, #player, .player'
      ) : null;
      const foundVideo = video || (playerContainer ? playerContainer.querySelector('video') : null);

      if (foundVideo) {
        const pRect = (playerContainer || foundVideo).getBoundingClientRect();
        if (pRect.width < 140 || pRect.height < 80) return;

        // Верхняя часть видео: верхние 32% плеера (минимум 70px, максимум 180px)
        const topThreshold = Math.max(70, Math.min(pRect.height * 0.32, 180));
        const isInTopArea = (e.clientY <= pRect.top + topThreshold);

        if (isInTopArea) {
          positionBtnForVideo(foundVideo, pRect);
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(() => {
            const b = document.getElementById('eclipse-floating-top-actions');
            if (b && !b.matches(':hover') && !b.classList.contains('menu-open')) {
              b.classList.remove('visible');
            }
          }, 2000);
        } else {
          if (bar && bar.classList.contains('visible') && !bar.matches(':hover') && !bar.classList.contains('menu-open') && !hideTimer) {
            hideTimer = setTimeout(() => {
              if (bar && !bar.matches(':hover') && !bar.classList.contains('menu-open')) {
                bar.classList.remove('visible');
              }
            }, 600);
          }
        }
      } else {
        if (bar && bar.classList.contains('visible') && !bar.matches(':hover') && !bar.classList.contains('menu-open')) {
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(() => {
            if (bar && !bar.matches(':hover') && !bar.classList.contains('menu-open')) {
              bar.classList.remove('visible');
            }
          }, 500);
        }
      }
    }, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectPiPFloatingButton);
  } else {
    injectPiPFloatingButton();
  }

  // --- C. Video Voiceover Translation Engine (YouTube Captions + HTML5 TextTracks + Audio-Ducked TTS) ---
  function initVideoTranslatorEngine() {
    let isActive = false;
    let targetLang = 'ru';
    let voiceProfile = 'adaptive';
    let speedMode = 'fixed';
    let activeVideo = null;
    let savedVolume = 1.0;
    let isDucked = false;
    let unduckTimer = null;
    let cues = [];
    let lastSpokenIdx = -1;
    let isSpeakingCue = false;
    let activePlayToken = 0;
    let speechBoundTimer = null;
    let syncInterval = null;
    let domCaptionObserver = null;
    let domCaptionDebounce = null;
    let lastDomCaptionText = '';
    let subOverlayEl = null;
    let toastEl = null;
    let audioCtx = null;
    let activeAudioEl = null;
    let activeAudioSource = null;
    let videoAnalyser = null;
    let videoAnalyserBuf = null;
    let videoMonitorStream = null;
    let videoMonitorCtx = null;
    let lastVideoSoundAt = 0;
    const ttsCache = new Map();
    const ttsInflight = new Map();
    const capturedTimedTextByVideo = new Map();
    const timedTextWaiters = new Map();

    function extractVideoIdFromUrl(u) {
      try {
        const parsed = new URL(u, window.location.href);
        return parsed.searchParams.get('v') || '';
      } catch (e) {
        const m = String(u || '').match(/[?&]v=([^&#]+)/);
        return m ? m[1] : '';
      }
    }

    function recordPreloadTimedText(entry) {
      if (!entry || !entry.body || !String(entry.body).trim()) return;
      const vid = entry.videoId || extractVideoIdFromUrl(window.location.href) || '__default__';
      const list = capturedTimedTextByVideo.get(vid) || [];
      const idx = list.findIndex((it) => it.lang === entry.lang && it.tlang === entry.tlang);
      if (idx >= 0) list[idx] = entry;
      else list.push(entry);
      capturedTimedTextByVideo.set(vid, list);
      const waiters = timedTextWaiters.get(vid);
      if (waiters && waiters.length > 0) {
        timedTextWaiters.delete(vid);
        waiters.forEach((resolve) => {
          try { resolve(list); } catch (e) {}
        });
      }
    }

    function waitForCapturedTimedText(videoId, timeoutMs = 2800) {
      const vid = videoId || extractVideoIdFromUrl(window.location.href) || '__default__';
      const existing = capturedTimedTextByVideo.get(vid);
      if (existing && existing.length > 0) {
        return Promise.resolve(existing);
      }
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          const list = timedTextWaiters.get(vid) || [];
          timedTextWaiters.set(vid, list.filter((fn) => fn !== done));
          resolve(capturedTimedTextByVideo.get(vid) || []);
        }, timeoutMs);
        const done = (entries) => {
          clearTimeout(timer);
          resolve(entries || []);
        };
        const list = timedTextWaiters.get(vid) || [];
        list.push(done);
        timedTextWaiters.set(vid, list);
      });
    }

    let origDuckRatio = 0.20;
    let translatedVolume = 1.0;
    let autoEnableTranslate = false;
    let showSubtitlesOverlay = true;
    let lastAutoTriedVideoId = null;

    function getTargetDuckedVolume(baseVol) {
      if (origDuckRatio <= 0) return 0;
      if (baseVol <= 0.05) return baseVol;
      return Math.max(0.02, Math.min(1, baseVol * origDuckRatio));
    }

    function applyTranslatorSettings(s) {
      if (!s) return;
      if (s.translateTargetLang) targetLang = s.translateTargetLang;
      if (s.videoTranslateOriginalVolume !== null && s.videoTranslateOriginalVolume !== undefined && s.videoTranslateOriginalVolume !== '' && Number.isFinite(Number(s.videoTranslateOriginalVolume))) {
        origDuckRatio = Math.max(0, Math.min(1, Number(s.videoTranslateOriginalVolume) / 100));
      }
      if (s.videoTranslateVolume !== null && s.videoTranslateVolume !== undefined && s.videoTranslateVolume !== '' && Number.isFinite(Number(s.videoTranslateVolume))) {
        translatedVolume = Math.max(0, Math.min(1, Number(s.videoTranslateVolume) / 100));
      }
      if (s.videoTranslateAutoEnable !== undefined) {
        autoEnableTranslate = Boolean(s.videoTranslateAutoEnable);
      }
      if (s.videoTranslateSubtitles !== undefined) {
        showSubtitlesOverlay = Boolean(s.videoTranslateSubtitles);
        if (!showSubtitlesOverlay && subOverlayEl) subOverlayEl.style.display = 'none';
      }
      if (isDucked && activeVideo) {
        activeVideo.volume = getTargetDuckedVolume(savedVolume);
      }
      const incomingVoice = s.videoTranslateVoice === 'male_baritone' ? 'male' : s.videoTranslateVoice;
      if (incomingVoice && incomingVoice !== voiceProfile) {
        voiceProfile = incomingVoice;
        ttsCache.clear();
        ttsInflight.clear();
      }
      if (s.videoTranslateSpeedMode) speedMode = s.videoTranslateSpeedMode;
      window.postMessage({
        source: 'bh-vtr-preload',
        action: 'sync-voice-settings',
        voiceProfile,
        speedMode
      }, '*');
      document.dispatchEvent(new CustomEvent('bh-sync-voice-settings', {
        detail: { voiceProfile, speedMode }
      }));
    }

    function applyVoiceSettingsFromPlayer(nextVoice, nextSpeed) {
      const normalizedVoice = nextVoice === 'male_baritone' ? 'male' : nextVoice;
      const voiceChanged = normalizedVoice && normalizedVoice !== voiceProfile;
      if (normalizedVoice) voiceProfile = normalizedVoice;
      if (nextSpeed) speedMode = nextSpeed;
      if (voiceChanged) {
        ttsCache.clear();
        ttsInflight.clear();
      }
      ipcRenderer.invoke('settings-update', {
        videoTranslateVoice: voiceProfile,
        videoTranslateSpeedMode: speedMode
      }).catch(() => {});
      if (isActive && voiceChanged) {
        activePlayToken++;
        stopCurrentSpeech(false);
        lastSpokenIdx = -1;
      }
    }

    ipcRenderer.invoke('settings-get').then((s) => {
      applyTranslatorSettings(s);
    }).catch(() => {});
    ipcRenderer.on('settings-changed', (_e, s) => {
      applyTranslatorSettings(s);
    });

    function notifyMainBtn(state, label) {
      window.postMessage({ source: 'bh-vtr-preload', state, label }, '*');
      const uBtn = document.getElementById('eclipse-floating-translate-button');
      if (uBtn) {
        uBtn.classList.toggle('vtr-active', state === 'active');
        uBtn.classList.toggle('vtr-loading', state === 'loading');
        const tip = label || (state === 'active' ? 'Остановить перевод видео' : (state === 'loading' ? 'Переводим...' : 'Перевести видео (озвучка)'));
        uBtn.title = tip;
        uBtn.setAttribute('aria-label', tip);
      }
    }

    function getPlayerBox(video) {
      return document.fullscreenElement ||
             document.getElementById('movie_player') ||
             document.querySelector('.html5-video-player') ||
             (video && video.parentElement) ||
             document.body;
    }

    function showVideoToast(msg) {
      try {
        if (toastEl) toastEl.remove();
        const box = getPlayerBox(activeVideo);
        const useAbs = Boolean(box && box !== document.body);
        toastEl = document.createElement('div');
        toastEl.id = 'bh-video-tr-toast';
        toastEl.style.cssText = [
          `position: ${useAbs ? 'absolute' : 'fixed'}`,
          'top: 58px',
          'left: 50%',
          'transform: translateX(-50%)',
          'max-width: calc(100% - 32px)',
          'white-space: nowrap',
          'overflow: hidden',
          'text-overflow: ellipsis',
          'z-index: 2147483647',
          'background: rgba(12, 13, 22, 0.95)',
          'border: 1px solid var(--pip-neon-color, #a855f7)',
          'color: #f8fafc',
          'padding: 8px 16px',
          'border-radius: 10px',
          'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          'font-size: 13px',
          'font-weight: 600',
          'box-shadow: 0 8px 24px rgba(0,0,0,0.8)',
          'pointer-events: none'
        ].join(';');
        toastEl.textContent = msg;
        (box || document.body).appendChild(toastEl);
        setTimeout(() => {
          if (toastEl) { toastEl.remove(); toastEl = null; }
        }, 3200);
      } catch (e) {}
    }

    function updateSubtitleOverlay(text, video) {
      if (!text || !showSubtitlesOverlay) {
        if (subOverlayEl) subOverlayEl.style.display = 'none';
        return;
      }
      const container = getPlayerBox(video);
      if (!subOverlayEl) {
        subOverlayEl = document.createElement('div');
        subOverlayEl.id = 'bh-video-sub-overlay';
        subOverlayEl.style.cssText = [
          'position: absolute',
          'bottom: 64px',
          'left: 50%',
          'transform: translateX(-50%)',
          'max-width: 82%',
          'padding: 6px 14px',
          'border-radius: 10px',
          'background: rgba(8, 10, 16, 0.84)',
          'border: 1px solid rgba(255, 255, 255, 0.14)',
          'color: #ffffff',
          'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          'font-size: 15px',
          'font-weight: 500',
          'line-height: 1.35',
          'text-align: center',
          'pointer-events: none',
          'z-index: 2147483640',
          'box-shadow: 0 4px 16px rgba(0, 0, 0, 0.65)'
        ].join(';');
      }
      if (subOverlayEl.parentElement !== container) {
        container.appendChild(subOverlayEl);
      }
      subOverlayEl.textContent = text;
      subOverlayEl.style.display = 'block';
    }

    function setDucking(duck, immediate = false) {
      if (!activeVideo) return;
      if (duck) {
        if (unduckTimer) {
          clearTimeout(unduckTimer);
          unduckTimer = null;
        }
        if (!isDucked) {
          savedVolume = activeVideo.volume;
          activeVideo.volume = getTargetDuckedVolume(savedVolume);
          isDucked = true;
        }
      } else if (isDucked) {
        const restore = () => {
          unduckTimer = null;
          if (!activeVideo || !isDucked) return;
          activeVideo.volume = Math.min(1, Math.max(0, savedVolume));
          isDucked = false;
        };
        if (immediate) {
          if (unduckTimer) { clearTimeout(unduckTimer); unduckTimer = null; }
          restore();
        } else if (!unduckTimer) {
          unduckTimer = setTimeout(restore, 350);
        }
      }
    }

    function stopCurrentSpeech(immediateUnduck = false) {
      if (speechBoundTimer) {
        clearInterval(speechBoundTimer);
        speechBoundTimer = null;
      }
      try {
        if (activeAudioEl) {
          activeAudioEl.onloadedmetadata = null;
          activeAudioEl.onended = null;
          activeAudioEl.onerror = null;
          activeAudioEl.pause();
          activeAudioEl.src = '';
          activeAudioEl = null;
        }
      } catch (e) {}
      try {
        if (activeAudioSource) {
          activeAudioSource.onended = null;
          activeAudioSource.stop();
          activeAudioSource.disconnect();
          activeAudioSource = null;
        }
      } catch (e) {}
      try {
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      } catch (e) {}
      isSpeakingCue = false;
      setDucking(false, immediateUnduck);
    }

    function detachVideoAudioMonitor() {
      try {
        if (videoMonitorStream) {
          videoMonitorStream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
          videoMonitorStream = null;
        }
      } catch (e) {}
      try {
        if (videoMonitorCtx && videoMonitorCtx.state !== 'closed') {
          videoMonitorCtx.close().catch(() => {});
        }
      } catch (e) {}
      videoMonitorCtx = null;
      videoAnalyser = null;
      videoAnalyserBuf = null;
      lastVideoSoundAt = 0;
    }

    function attachVideoAudioMonitor(video) {
      detachVideoAudioMonitor();
      if (!video) return;
      try {
        const capFn = video.captureStream || video.mozCaptureStream;
        if (typeof capFn !== 'function') return;
        const stream = capFn.call(video);
        if (!stream || !stream.getAudioTracks || stream.getAudioTracks().length === 0) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        videoMonitorStream = stream;
        videoMonitorCtx = ctx;
        videoAnalyser = analyser;
        videoAnalyserBuf = new Uint8Array(analyser.frequencyBinCount);
      } catch (e) {
        detachVideoAudioMonitor();
      }
    }

    function sampleVideoAudioRms() {
      if (!videoAnalyser || !videoAnalyserBuf) return 0;
      try {
        if (videoMonitorCtx && videoMonitorCtx.state === 'suspended') {
          videoMonitorCtx.resume().catch(() => {});
        }
        videoAnalyser.getByteTimeDomainData(videoAnalyserBuf);
        let sumSq = 0;
        for (let i = 0; i < videoAnalyserBuf.length; i++) {
          const norm = (videoAnalyserBuf[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / videoAnalyserBuf.length);
        if (rms > 0.008) lastVideoSoundAt = Date.now();
        return rms;
      } catch (e) {
        return 0;
      }
    }

    function isVideoAudioActive() {
      if (!videoAnalyser) return false;
      sampleVideoAudioRms();
      return (Date.now() - lastVideoSoundAt) < 650;
    }

    let boundVideoHandlers = null;

    function detachVideoListeners() {
      detachVideoAudioMonitor();
      if (boundVideoHandlers && boundVideoHandlers.video) {
        boundVideoHandlers.video.removeEventListener('pause', boundVideoHandlers.onPause);
        boundVideoHandlers.video.removeEventListener('seeked', boundVideoHandlers.onSeek);
        boundVideoHandlers.video.removeEventListener('ended', boundVideoHandlers.onEndedOrReset);
      }
      boundVideoHandlers = null;
    }

    function setNativeYtCaptionsHidden(hide) {
      try {
        const container = document.querySelector('.ytp-caption-window-container');
        if (container) {
          container.style.opacity = hide ? '0' : '';
          container.style.pointerEvents = hide ? 'none' : '';
        }
      } catch (e) {}
    }

    function stopVideoTranslation() {
      isActive = false;
      activePlayToken++;
      voiceCloneCaptureDoneFor = null;
      ipcRenderer.invoke('voice-clone-clear-reference').catch(() => {});
      stopLiveStt();
      detachVideoListeners();
      if (syncInterval) {
        clearInterval(syncInterval);
        syncInterval = null;
      }
      if (domCaptionObserver) {
        domCaptionObserver.disconnect();
        domCaptionObserver = null;
      }
      if (domCaptionDebounce) {
        clearTimeout(domCaptionDebounce);
        domCaptionDebounce = null;
      }
      lastDomCaptionText = '';
      setNativeYtCaptionsHidden(false);
      window.postMessage({ source: 'bh-vtr-preload', action: 'restore-yt-captions' }, '*');
      stopCurrentSpeech(true);
      if (subOverlayEl) {
        subOverlayEl.remove();
        subOverlayEl = null;
      }
      cues = [];
      lastSpokenIdx = -1;
      ttsCache.clear();
      ttsInflight.clear();
      notifyMainBtn('idle', 'Перевести видео (озвучка)');
    }

    function groupCaptionCues(rawCues) {
      const grouped = [];
      let cur = null;
      let speakerToggle = 0; // 0 => Female, 1 => Male for dialogue switches
      const speakerMarkerRe = /^(?:\s*(?:>>|—|-)\s+|\s*[А-ЯA-ZЁ][А-Яа-яA-Za-zЁё0-9 _-]{1,18}:\s+)/;

      for (const item of rawCues) {
        let txt = String(item.text || '').replace(/\s+/g, ' ').trim();
        if (!txt || /^\[.*\]$/.test(txt)) continue;

        const hasSpeakerTurn = speakerMarkerRe.test(txt);
        txt = txt.replace(/^(?:>>\s*)+/, '').trim();
        if (!txt) continue;

        if (hasSpeakerTurn && cur) {
          grouped.push(cur);
          speakerToggle = 1 - speakerToggle;
          cur = {
            startSec: item.startSec,
            endSec: item.endSec,
            text: txt,
            speakerGender: speakerToggle === 0 ? 'Female' : 'Male'
          };
          continue;
        }

        if (!cur) {
          cur = {
            startSec: item.startSec,
            endSec: item.endSec,
            text: txt,
            speakerGender: speakerToggle === 0 ? 'Female' : 'Male'
          };
          continue;
        }

        const gap = item.startSec - cur.endSec;
        const combinedLen = cur.text.length + 1 + txt.length;
        const duration = item.endSec - cur.startSec;
        const endsLongSentence = /[.!?…]$/.test(cur.text) && cur.text.length >= 95;

        if (!endsLongSentence && gap < 1.35 && combinedLen <= 210 && duration <= 10.5) {
          cur.text += ' ' + txt;
          cur.endSec = Math.max(cur.endSec, item.endSec);
        } else {
          grouped.push(cur);
          cur = {
            startSec: item.startSec,
            endSec: item.endSec,
            text: txt,
            speakerGender: speakerToggle === 0 ? 'Female' : 'Male'
          };
        }
      }
      if (cur) grouped.push(cur);
      for (let i = 0; i < grouped.length - 1; i++) {
        if (grouped[i].endSec > grouped[i + 1].startSec - 0.05) {
          grouped[i].endSec = Math.max(grouped[i].startSec + 0.3, grouped[i + 1].startSec - 0.05);
        }
      }
      return grouped;
    }

    async function fetchCaptionText(url) {
      try {
        const res = await fetch(url);
        if (res.ok) return await res.text();
      } catch (e) {}
      return await ipcRenderer.invoke('translate-fetch-timedtext', { url });
    }

    function decodeCaptionEntities(str) {
      return String(str || '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
        .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function parseVttTimestamp(ts) {
      const parts = String(ts || '').trim().split(':').map(Number);
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      return Number(ts) || 0;
    }

    function parseAnyCaptionPayload(rawText) {
      if (!rawText || typeof rawText !== 'string') return [];
      const trimmed = rawText.trim();
      if (!trimmed) return [];

      // 1. JSON3 format
      if (trimmed.startsWith('{')) {
        try {
          const data = JSON.parse(trimmed);
          const raw = [];
          const events = (data && Array.isArray(data.events)) ? data.events : [];
          for (const ev of events) {
            if (!ev || !Array.isArray(ev.segs) || typeof ev.tStartMs !== 'number') continue;
            const text = ev.segs.map((s) => s.utf8 || '').join('').replace(/\n/g, ' ').trim();
            if (!text) continue;
            const startSec = ev.tStartMs / 1000;
            const durSec = (ev.dDurationMs || 2500) / 1000;
            raw.push({ startSec, endSec: startSec + durSec, text });
          }
          return raw;
        } catch (e) {
          return [];
        }
      }

      // 2. YouTube XML srv3 (<p t="ms" d="ms">...</p>) & srv1 (<text start="sec" dur="sec">...</text>)
      if (trimmed.startsWith('<')) {
        const raw = [];
        const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
        let match;
        while ((match = pRegex.exec(trimmed)) !== null) {
          const attrs = match[1] || '';
          const tMatch = attrs.match(/\bt="(\d+(?:\.\d+)?)"/);
          if (!tMatch) continue;
          const dMatch = attrs.match(/\bd="(\d+(?:\.\d+)?)"/);
          const startSec = Number(tMatch[1]) / 1000;
          const durSec = dMatch ? (Number(dMatch[1]) / 1000) : 2.5;
          const text = decodeCaptionEntities(match[2]);
          if (text) raw.push({ startSec, endSec: startSec + Math.max(0.4, durSec), text });
        }
        if (raw.length > 0) return raw;

        const textRegex = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
        while ((match = textRegex.exec(trimmed)) !== null) {
          const attrs = match[1] || '';
          const sMatch = attrs.match(/\bstart="([^"]+)"/);
          if (!sMatch) continue;
          const dMatch = attrs.match(/\bdur="([^"]+)"/);
          const startSec = Number(sMatch[1]) || 0;
          const durSec = dMatch ? (Number(dMatch[1]) || 2.5) : 2.5;
          const text = decodeCaptionEntities(match[2]);
          if (text) raw.push({ startSec, endSec: startSec + Math.max(0.4, durSec), text });
        }
        return raw;
      }

      // 3. WebVTT / SRT format
      if (trimmed.startsWith('WEBVTT') || trimmed.includes('-->')) {
        const raw = [];
        const blocks = trimmed.replace(/\r/g, '').split('\n\n');
        for (const blk of blocks) {
          const lines = blk.split('\n').map((l) => l.trim()).filter(Boolean);
          const arrowIdx = lines.findIndex((l) => l.includes('-->'));
          if (arrowIdx === -1) continue;
          const times = lines[arrowIdx].split('-->');
          if (times.length < 2) continue;
          const startSec = parseVttTimestamp(times[0].replace(',', '.').split(' ')[0]);
          const endSec = parseVttTimestamp(times[1].trim().replace(',', '.').split(' ')[0]);
          const text = decodeCaptionEntities(lines.slice(arrowIdx + 1).join(' '));
          if (text && !isNaN(startSec)) {
            raw.push({ startSec, endSec: Math.max(startSec + 0.5, endSec || (startSec + 2.5)), text });
          }
        }
        return raw;
      }

      return [];
    }

    function getTtsCacheKey(text, speakerGender) {
      return `${voiceProfile}|${voiceProfile === 'adaptive' ? (speakerGender || 'Female') : voiceProfile}|${text}`;
    }

    function computeAdaptiveRate(speechDur, slotSec) {
      if (!speechDur || !isFinite(speechDur) || speedMode === 'fixed') return 1.0;
      const ratio = speechDur / Math.max(1.2, slotSec);
      if (ratio <= 1.08) return 1.0;
      const maxRate = speedMode === 'fast' ? 1.25 : 1.14;
      const damping = speedMode === 'fast' ? 0.65 : 0.45;
      return Math.min(maxRate, Math.max(1.0, 1.0 + (ratio - 1.0) * damping));
    }

    async function measureTtsSpeechBounds(entry) {
      if (!entry || !entry.dataUrl || entry.boundsChecked) return entry;
      entry.boundsChecked = true;
      try {
        const base64 = entry.dataUrl.split(',')[1];
        if (!base64) return entry;
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        if (!audioCtx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return entry;
          audioCtx = new AudioCtx();
        }
        const decoded = await Promise.race([
          audioCtx.decodeAudioData(bytes.buffer.slice(0)),
          new Promise((_, rej) => setTimeout(() => rej(new Error('decodeAudioData timeout')), 3000))
        ]);
        const ch = decoded.getChannelData(0);
        const sr = decoded.sampleRate || 24000;
        const step = Math.max(1, Math.floor(sr * 0.005)); // 5ms scan step
        let firstIdx = -1;
        let lastIdx = -1;
        for (let i = 0; i < ch.length; i += step) {
          if (Math.abs(ch[i]) > 0.015) {
            if (firstIdx === -1) firstIdx = i;
            lastIdx = i;
          }
        }
        if (firstIdx !== -1 && lastIdx > firstIdx) {
          entry.activeStartSec = Math.max(0, (firstIdx / sr) - 0.015);
          entry.activeEndSec = Math.min(decoded.duration, (lastIdx / sr) + 0.045);
          entry.duration = decoded.duration;
        }
      } catch (e) {}
      return entry;
    }

    function normalizeTtsEntry(res) {
      if (!res || !res.dataUrl) return null;
      return {
        dataUrl: res.dataUrl,
        engine: res.engine || 'google',
        pitchScale: Number(res.pitchScale) || 1.0,
        activeStartSec: 0,
        activeEndSec: 0,
        duration: 0,
        boundsChecked: false
      };
    }

    function prefetchTts(cueOrText) {
      const text = typeof cueOrText === 'string' ? cueOrText : (cueOrText && cueOrText.text);
      const speakerGender = typeof cueOrText === 'object' && cueOrText ? (cueOrText.speakerGender || 'Female') : 'Female';
      const key = getTtsCacheKey(text, speakerGender);
      if (!text || ttsCache.has(key) || ttsInflight.has(key)) return;
      const p = ipcRenderer.invoke('translate-tts', {
        text,
        lang: targetLang,
        voiceProfile,
        speakerGender,
        rate: 1.0
      })
        .then(async (res) => {
          const entry = normalizeTtsEntry(res);
          if (entry) {
            ttsCache.set(key, entry);
            await measureTtsSpeechBounds(entry);
          }
        })
        .catch(() => {})
        .finally(() => { ttsInflight.delete(key); });
      ttsInflight.set(key, p);
    }

    async function speakSingleCue(cue, nextCueStartSec, playToken) {
      if (!isActive || !cue || !cue.text || playToken !== activePlayToken) return;
      isSpeakingCue = true;
      setDucking(true);
      updateSubtitleOverlay(cue.text, activeVideo);

      const windowSec = Math.max(1.5, Math.min(11.0, (nextCueStartSec || (cue.endSec + 1.0)) - cue.startSec));
      const speakerGender = cue.speakerGender || 'Female';
      const cacheKey = getTtsCacheKey(cue.text, speakerGender);

      try {
        let entry = ttsCache.get(cacheKey);
        if (!entry && ttsInflight.has(cacheKey)) {
          await Promise.race([
            ttsInflight.get(cacheKey),
            new Promise(r => setTimeout(r, 4000))
          ]);
          entry = ttsCache.get(cacheKey);
        }
        if (!entry) {
          const res = await ipcRenderer.invoke('translate-tts', {
            text: cue.text,
            lang: targetLang,
            voiceProfile,
            speakerGender,
            rate: 1.0
          });
          entry = normalizeTtsEntry(res);
          if (entry) {
            ttsCache.set(cacheKey, entry);
            await measureTtsSpeechBounds(entry);
          }
        } else if (!entry.boundsChecked) {
          await measureTtsSpeechBounds(entry);
        }

        if (!isActive || playToken !== activePlayToken || (activeVideo && activeVideo.paused)) return;

        if (entry && entry.dataUrl) {
          let playedHtmlAudio = false;

          try {
            await new Promise((resolve, reject) => {
              const audio = new Audio(entry.dataUrl);
              audio.preservesPitch = true;
              audio.mozPreservesPitch = true;
              audio.webkitPreservesPitch = true;
              audio.volume = translatedVolume;
              activeAudioEl = audio;

              let started = false;
              let resolved = false;
              const cleanup = () => {
                if (speechBoundTimer) {
                  clearInterval(speechBoundTimer);
                  speechBoundTimer = null;
                }
                audio.onloadedmetadata = null;
                audio.onended = null;
                audio.onerror = null;
                if (activeAudioEl === audio) activeAudioEl = null;
              };
              const finishClean = () => {
                if (resolved) return;
                resolved = true;
                try { audio.pause(); } catch (e) {}
                cleanup();
                resolve();
              };

              const startPlay = () => {
                if (started) return;
                started = true;
                if (!isActive || playToken !== activePlayToken || activeAudioEl !== audio) {
                  return finishClean();
                }

                const rawDur = (entry.activeEndSec > entry.activeStartSec ? (entry.activeEndSec - entry.activeStartSec) : audio.duration) || 2.0;
                const finalRate = computeAdaptiveRate(rawDur, windowSec);

                audio.preservesPitch = true;
                audio.mozPreservesPitch = true;
                audio.webkitPreservesPitch = true;
                audio.playbackRate = finalRate;

                if (entry.activeStartSec > 0.025 && (!audio.duration || entry.activeStartSec < audio.duration - 0.15)) {
                  try { audio.currentTime = entry.activeStartSec; } catch (e) {}
                }

                if (entry.activeEndSec > entry.activeStartSec + 0.15) {
                  speechBoundTimer = setInterval(() => {
                    if (!isActive || playToken !== activePlayToken || activeAudioEl !== audio) {
                      return finishClean();
                    }
                    if (audio.currentTime >= entry.activeEndSec - 0.015) {
                      finishClean();
                    }
                  }, 25);
                }

                const playPromise = audio.play();
                if (playPromise && typeof playPromise.catch === 'function') {
                  playPromise.catch((err) => {
                    if (resolved) return;
                    resolved = true;
                    cleanup();
                    reject(err);
                  });
                }
              };

              audio.onloadedmetadata = startPlay;
              audio.onended = finishClean;
              audio.onerror = () => {
                if (resolved) return;
                resolved = true;
                cleanup();
                reject(new Error('HTMLAudio playback error'));
              };

              setTimeout(() => {
                if (!started && !resolved && activeAudioEl === audio) startPlay();
              }, 350);
            });
            playedHtmlAudio = true;
          } catch (htmlAudioErr) {
            playedHtmlAudio = false;
          }

          if (!playedHtmlAudio && isActive && playToken === activePlayToken) {
            const base64 = entry.dataUrl.split(',')[1];
            const binary = atob(base64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            if (!audioCtx) {
              const AudioCtx = window.AudioContext || window.webkitAudioContext;
              audioCtx = new AudioCtx();
            }
            if (audioCtx.state === 'suspended') {
              await Promise.race([
                audioCtx.resume(),
                new Promise((_, rej) => setTimeout(() => rej(new Error('audioCtx resume timeout')), 1500))
              ]);
            }
            const decoded = await Promise.race([
          audioCtx.decodeAudioData(bytes.buffer.slice(0)),
          new Promise((_, rej) => setTimeout(() => rej(new Error('decodeAudioData timeout')), 3000))
        ]);
            if (!isActive || playToken !== activePlayToken) return;

            const speechStart = entry.activeStartSec || 0;
            const speechEnd = (entry.activeEndSec > speechStart + 0.1) ? entry.activeEndSec : decoded.duration;
            const speechDur = speechEnd - speechStart;
            await new Promise((resolve) => {
              const src = audioCtx.createBufferSource();
              src.buffer = decoded;
              src.playbackRate.value = 1.0;
              const gainNode = audioCtx.createGain();
              gainNode.gain.value = translatedVolume;
              src.connect(gainNode);
              gainNode.connect(audioCtx.destination);
              activeAudioSource = src;
              src.onended = () => {
                if (activeAudioSource === src) activeAudioSource = null;
                resolve();
              };
              src.start(0, speechStart, speechDur);
            });
          }
        } else {
          throw new Error('No audio URL');
        }
      } catch (err) {
        if (!isActive || playToken !== activePlayToken) return;
        await new Promise((resolve) => {
          if (!window.speechSynthesis) return resolve();
          try {
            window.speechSynthesis.cancel();
            const utt = new SpeechSynthesisUtterance(cue.text);
            utt.lang = targetLang === 'ru' ? 'ru-RU' : targetLang;
            utt.rate = speedMode === 'fixed' ? 1.0 : 1.06;
            utt.pitch = 1.0;
            utt.onend = () => resolve();
            utt.onerror = () => resolve();
            window.speechSynthesis.speak(utt);
          } catch (e) {
            resolve();
          }
        });
      }
    }

    async function runCueChain(startIdx) {
      const myToken = ++activePlayToken;
      let idx = startIdx;
      try {
        while (isActive && myToken === activePlayToken && activeVideo && !activeVideo.paused && idx >= 0 && idx < cues.length) {
          lastSpokenIdx = idx;
          if (cues[idx + 1]) prefetchTts(cues[idx + 1]);
          if (cues[idx + 2]) prefetchTts(cues[idx + 2]);

          const nextStart = cues[idx + 1] ? cues[idx + 1].startSec : (cues[idx].endSec + 1.5);
          await speakSingleCue(cues[idx], nextStart, myToken);

          if (!isActive || myToken !== activePlayToken || !activeVideo || activeVideo.paused) break;

          const nextCue = cues[idx + 1];
          if (!nextCue) break;

          const curT = activeVideo.currentTime;
          const waitUntilNext = nextCue.startSec - curT;
          const subtitleGap = nextCue.startSec - cues[idx].endSec;

          // Seamless continuation across natural continuous speech without racing ahead of playback
          if (waitUntilNext <= 0.65 && subtitleGap <= 1.15) {
            idx++;
            continue;
          }
          break;
        }
      } finally {
        if (myToken === activePlayToken) {
          isSpeakingCue = false;
          if (!isActive || (activeVideo && activeVideo.paused)) {
            setDucking(false, true);
          } else {
            setDucking(false, false);
          }
        }
      }
    }

    function speakCue(cue, nextCueStartSec) {
      const token = ++activePlayToken;
      return speakSingleCue(cue, nextCueStartSec, token).finally(() => {
        if (token === activePlayToken) {
          isSpeakingCue = false;
          setDucking(false, false);
        }
      });
    }

    function startSyncLoop(video) {
      detachVideoListeners();
      activeVideo = video;
      savedVolume = video.volume;
      attachVideoAudioMonitor(video);

      const onPause = () => {
        activePlayToken++;
        stopCurrentSpeech(true);
        lastSpokenIdx = -1;
      };
      const onSeek = () => {
        activePlayToken++;
        stopCurrentSpeech(true);
        lastSpokenIdx = -1;
      };
      const onEndedOrReset = () => stopVideoTranslation();

      video.addEventListener('pause', onPause);
      video.addEventListener('seeked', onSeek);
      video.addEventListener('ended', onEndedOrReset);
      boundVideoHandlers = { video, onPause, onSeek, onEndedOrReset };

      if (syncInterval) clearInterval(syncInterval);
      syncInterval = setInterval(() => {
        if (!isActive || !activeVideo || !activeVideo.isConnected) {
          stopVideoTranslation();
          return;
        }
        if (activeVideo.paused) return;

        // Re-enforce ducking if YouTube's internal player resets volume during translation
        if (isDucked) {
          const targetVol = getTargetDuckedVolume(savedVolume);
          if (Math.abs(activeVideo.volume - targetVol) > 0.03) {
            activeVideo.volume = targetVol;
          }
        }

        sampleVideoAudioRms();
        const curT = activeVideo.currentTime;

        if (isSpeakingCue) {
          // Keep pre-fetching ahead of active chain
          if (lastSpokenIdx >= 0) {
            if (cues[lastSpokenIdx + 1]) prefetchTts(cues[lastSpokenIdx + 1]);
            if (cues[lastSpokenIdx + 2]) prefetchTts(cues[lastSpokenIdx + 2]);
          }
          return;
        }

        // Recover if video jumped/looped backwards without firing seeked
        if (lastSpokenIdx >= 0 && cues[lastSpokenIdx] && curT < cues[lastSpokenIdx].startSec - 1.5) {
          lastSpokenIdx = -1;
        }

        // Find next cue to play anchored to current playback time
        let idx = -1;
        const searchFrom = lastSpokenIdx >= 0 ? lastSpokenIdx + 1 : 0;
        for (let i = searchFrom; i < cues.length; i++) {
          if (curT >= cues[i].startSec - 0.25 && curT <= cues[i].endSec + 1.2) {
            idx = i;
            break;
          }
        }
        if (idx === -1 && searchFrom > 0) {
          for (let i = 0; i < searchFrom; i++) {
            if (curT >= cues[i].startSec - 0.25 && curT <= cues[i].endSec + 1.2) {
              idx = i;
              break;
            }
          }
        }

        if (idx === -1) {
          if (searchFrom < cues.length && cues[searchFrom]) {
            prefetchTts(cues[searchFrom]);
            if (cues[searchFrom + 1]) prefetchTts(cues[searchFrom + 1]);
          }
          updateSubtitleOverlay('', activeVideo);
          if (!isVideoAudioActive()) {
            setDucking(false, false);
          }
          return;
        }

        runCueChain(idx).catch((e) => {
          console.warn('[BH VideoTranslate] runCueChain error:', e);
          isSpeakingCue = false;
        });
      }, 80);
    }

    async function extractTracksFromWatchHtml(pageUrl) {
      const html = await fetch(pageUrl).then((r) => r.text());
      const marker = '"captionTracks":';
      const idx = html.indexOf(marker);
      if (idx === -1) return [];
      const startArr = html.indexOf('[', idx);
      if (startArr === -1) return [];
      let depth = 0;
      let endArr = -1;
      for (let i = startArr; i < html.length; i++) {
        if (html[i] === '[') depth++;
        else if (html[i] === ']') {
          depth--;
          if (depth === 0) { endArr = i + 1; break; }
        }
      }
      if (endArr === -1) return [];
      return JSON.parse(html.slice(startArr, endArr));
    }

    function pickActiveYouTubeVideo() {
      const candidates = Array.from(document.querySelectorAll('#movie_player video, video'));
      const playing = candidates.find(v => !v.paused && v.readyState >= 1 && v.isConnected);
      if (playing) return playing;
      const ready = candidates.find(v => v.readyState >= 1 && v.videoWidth > 0 && v.isConnected);
      if (ready) return ready;
      return document.querySelector('#movie_player video') || document.querySelector('video');
    }

    async function startYouTubeVideoTranslate(initialTracks, pageUrl, ytMeta = {}) {
      const video = pickActiveYouTubeVideo();
      if (!video) {
        showVideoToast('Видеоплеер не найден');
        notifyMainBtn('idle');
        return;
      }
      activeVideo = video;
      notifyMainBtn('loading', 'Получение субтитров...');

      try {
        let parsedCues = [];
        let alreadyTranslated = false;
        let sourceLang = 'auto';
        const videoId = extractVideoIdFromUrl(pageUrl || window.location.href);

        // Tier 1: Fetch non-PoT XML captions via Main Process InnerTube (ANDROID / MWEB)
        if (videoId) {
          try {
            const ytRes = await ipcRenderer.invoke('translate-yt-captions', {
              videoId,
              targetLang,
              apiKey: ytMeta.apiKey || '',
              visitorData: ytMeta.visitorData || ''
            });
            if (ytRes && ytRes.alreadyTargetLang) {
              showVideoToast('Видео уже на выбранном языке');
              notifyMainBtn('idle');
              return;
            }
            if (ytRes && ytRes.success && ytRes.payload) {
              parsedCues = groupCaptionCues(parseAnyCaptionPayload(ytRes.payload));
              if (ytRes.languageCode) sourceLang = ytRes.languageCode;
            }
      } catch (e) {}
        }

        // Fall back to player caption tracks when InnerTube didn't return cues
        let track = null;
        if (parsedCues.length === 0) {
          let tracks = Array.isArray(initialTracks) && initialTracks.length > 0 ? initialTracks : [];
          if (tracks.length === 0 && pageUrl) {
            tracks = await extractTracksFromWatchHtml(pageUrl);
          }
          if (!tracks || tracks.length === 0) {
            showVideoToast('У этого видео нет субтитров для перевода');
            notifyMainBtn('idle');
            return;
          }

          const nonTarget = tracks.filter((t) => !(t.languageCode || '').toLowerCase().startsWith(targetLang.toLowerCase()));
          if (nonTarget.length === 0) {
            showVideoToast('Видео уже на выбранном языке');
            notifyMainBtn('idle');
            return;
          }
          track = nonTarget.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
                  nonTarget.find((t) => t.kind !== 'asr') ||
                  nonTarget.find((t) => t.languageCode === 'en') ||
                  nonTarget[0];

          if (!track || !track.baseUrl) {
            showVideoToast('Не найдена дорожка субтитров');
            notifyMainBtn('idle');
            return;
          }
          sourceLang = track.languageCode || 'auto';

          // Tier 2a: Capture YouTube player's own signed /api/timedtext XHR/fetch
          try {
            window.postMessage({
              source: 'bh-vtr-preload',
              action: 'ensure-yt-captions',
              videoId,
              languageCode: track.languageCode,
              tlang: targetLang
            }, '*');
            const capturedList = await waitForCapturedTimedText(videoId, 2400);
            window.postMessage({ source: 'bh-vtr-preload', action: 'restore-yt-captions' }, '*');

            if (capturedList && capturedList.length > 0) {
              const tEntry = capturedList.find((e) => (e.tlang || '').toLowerCase() === targetLang.toLowerCase()) ||
                             capturedList.find((e) => (e.lang || '').toLowerCase().startsWith(targetLang.toLowerCase()));
              const origEntry = capturedList[capturedList.length - 1];
              if (tEntry) {
                parsedCues = groupCaptionCues(parseAnyCaptionPayload(tEntry.body));
                if (parsedCues.length > 0) alreadyTranslated = true;
              }
              if (parsedCues.length === 0 && origEntry) {
                parsedCues = groupCaptionCues(parseAnyCaptionPayload(origEntry.body));
              }
            }
      } catch (e) {}

          // Tier 2b: Direct track.baseUrl fetch fallback (works when pot= is not enforced)
          if (parsedCues.length === 0) {
            for (const candidateUrl of [`${track.baseUrl}&fmt=json3`, track.baseUrl]) {
              try {
                const oRaw = await fetchCaptionText(candidateUrl);
                parsedCues = groupCaptionCues(parseAnyCaptionPayload(oRaw));
                if (parsedCues.length > 0) break;
          } catch (e) {}
            }
          }
        }

        if (parsedCues.length > 0 && !alreadyTranslated) {
          notifyMainBtn('loading', 'Перевод дорожки...');
          const texts = parsedCues.map((c) => c.text);
          const resp = await ipcRenderer.invoke('translate-batch', {
            texts,
            targetLang,
            sourceLang
          });
          const trs = (resp && resp.translations) || texts;
          parsedCues = parsedCues.map((c, i) => ({ ...c, text: trs[i] || c.text }));
        }

        // Tier 3: Live STT audio capture fallback (Groq Whisper / local whisper.cpp)
        if (parsedCues.length === 0) {
          const startedStt = await startLiveSttTranslate(video);
          if (startedStt) return;
          const startedLive = startYouTubeLiveDomTranslate(video, sourceLang);
          if (startedLive) return;
          showVideoToast('Не удалось получить субтитры — настройте Whisper или Groq API в настройках');
          notifyMainBtn('idle');
          return;
        }

        cues = parsedCues;
        isActive = true;
        lastSpokenIdx = -1;
        notifyMainBtn('active', 'Остановить перевод видео');
        showVideoToast(`Перевод видео запущен (${cues.length} фраз)`);
        if (videoId) captureSpeakerReferenceSample(video, videoId);
        if (cues[0]) prefetchTts(cues[0]);
        if (cues[1]) prefetchTts(cues[1]);
        startSyncLoop(video);
      } catch (err) {
        showVideoToast('Ошибка перевода видео: ' + err.message);
        notifyMainBtn('idle');
      }
    }

    let sttChunkTimer = null;
    let sttRecorder = null;
    let sttStream = null;
    let voiceCloneCaptureDoneFor = null;

    function captureSpeakerReferenceSample(video, videoId) {
      if (!video || !videoId || voiceCloneCaptureDoneFor === videoId) return;
      if (typeof MediaRecorder === 'undefined') return;
      const capFn = video.captureStream || video.mozCaptureStream;
      if (typeof capFn !== 'function') return;

      ipcRenderer.invoke('settings-get').then((s) => {
        const eng = s && s.videoTranslateEngine;
        if (eng !== 'xtts' && eng !== 'fish_speech') return;
        if (!isActive || voiceCloneCaptureDoneFor === videoId) return;
        voiceCloneCaptureDoneFor = videoId;

        let stream = null;
        try { stream = capFn.call(video); } catch (e) { return; }
        const audioTracks = stream ? stream.getAudioTracks() : [];
        if (!audioTracks || audioTracks.length === 0) return;

        const audioOnlyStream = new MediaStream(audioTracks);
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
        let rec;
        try {
          rec = mimeType ? new MediaRecorder(audioOnlyStream, { mimeType }) : new MediaRecorder(audioOnlyStream);
        } catch (e) {
          audioOnlyStream.getTracks().forEach(t => t.stop());
          return;
        }
        const chunks = [];
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        rec.onstop = async () => {
          audioOnlyStream.getTracks().forEach(t => t.stop());
          if (!isActive || chunks.length === 0) return;
          try {
            const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
            const arrBuf = await blob.arrayBuffer();
            const res = await ipcRenderer.invoke('voice-clone-set-reference', {
              videoId,
              audioBytes: new Uint8Array(arrBuf),
              mimeType: blob.type || 'audio/webm'
            });
            if (res && res.success) {
              ttsCache.clear();
              showVideoToast('Образец голоса захвачен для клонирования');
            }
          } catch (e) {}
        };
        try { rec.start(); } catch (e) {
          audioOnlyStream.getTracks().forEach(t => t.stop());
          return;
        }
        setTimeout(() => {
          try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {}
        }, 5500);
      }).catch(() => {});
    }

    function stopLiveStt() {
      if (sttChunkTimer) { clearInterval(sttChunkTimer); sttChunkTimer = null; }
      if (sttRecorder && sttRecorder.state !== 'inactive') {
        try { sttRecorder.stop(); } catch (e) {}
      }
      sttRecorder = null;
      if (sttStream) {
        try { sttStream.getTracks().forEach(t => t.stop()); } catch (e) {}
        sttStream = null;
      }
    }

    async function startLiveSttTranslate(video) {
      stopLiveStt();
      let status = null;
      try { status = await ipcRenderer.invoke('stt-get-status'); } catch (e) {}
      if (!status || !status.ready) return false;

      const capFn = video.captureStream || video.mozCaptureStream;
      if (typeof capFn !== 'function' || typeof MediaRecorder === 'undefined') return false;

      let stream;
      try {
        stream = capFn.call(video);
      } catch (e) {
        return false;
      }
      const audioTracks = stream ? stream.getAudioTracks() : [];
      if (!audioTracks || audioTracks.length === 0) return false;

      const audioOnlyStream = new MediaStream(audioTracks);
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');

      sttStream = audioOnlyStream;
      isActive = true;
      activeVideo = video;
      notifyMainBtn('active', 'Остановить генерацию субтитров (STT)');
      showVideoToast(`Генерация субтитров: ${status.hasGroqKey && status.engine !== 'whisper_local' ? 'Groq Whisper' : 'whisper.cpp'}`);

      const captureAndTranscribe = () => {
        if (!isActive || !activeVideo || activeVideo.paused || !sttStream) return;
        let rec;
        try {
          rec = mimeType ? new MediaRecorder(sttStream, { mimeType }) : new MediaRecorder(sttStream);
        } catch (e) {
          return;
        }
        sttRecorder = rec;
        const chunks = [];
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        rec.onstop = async () => {
          if (!isActive || chunks.length === 0) return;
          try {
            const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
            const arrBuf = await blob.arrayBuffer();
            const res = await ipcRenderer.invoke('stt-transcribe-chunk', {
              audioBytes: new Uint8Array(arrBuf),
              mimeType: blob.type || 'audio/webm',
              language: 'auto'
            });
            if (!isActive || !res || !res.success || !res.text) return;
            const trResp = await ipcRenderer.invoke('translate-text', {
              text: res.text,
              targetLang,
              sourceLang: res.language || 'auto'
            });
            const trText = (trResp && trResp.translatedText) || res.text;
            if (!isActive) return;
            await speakCue({ text: trText, startSec: video.currentTime, endSec: video.currentTime + 8 }, video.currentTime + 9);
      } catch (e) {}
        };
        try { rec.start(); } catch (e) { return; }
        setTimeout(() => {
          try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {}
        }, 7000);
      };

      captureAndTranscribe();
      sttChunkTimer = setInterval(captureAndTranscribe, 8000);
      return true;
    }

    function startYouTubeLiveDomTranslate(video, sourceLang) {
      const player = document.getElementById('movie_player');
      if (!player) return false;
      window.postMessage({
        source: 'bh-vtr-preload',
        action: 'ensure-yt-captions',
        videoId: extractVideoIdFromUrl(window.location.href),
        languageCode: sourceLang === 'auto' ? '' : sourceLang
      }, '*');
      setNativeYtCaptionsHidden(true);
      isActive = true;
      activeVideo = video;
      notifyMainBtn('active', 'Потоковый перевод (ожидание субтитров...)');
      showVideoToast('Включён потоковый перевод субтитров');

      const handleLiveSegmentText = () => {
        if (!isActive) return;
        const segs = Array.from(player.querySelectorAll('.ytp-caption-segment'));
        const rawText = segs.map((s) => (s.textContent || '').trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        if (!rawText || rawText === lastDomCaptionText) return;
        lastDomCaptionText = rawText;
        if (domCaptionDebounce) clearTimeout(domCaptionDebounce);
        domCaptionDebounce = setTimeout(async () => {
          if (!isActive || lastDomCaptionText !== rawText) return;
          try {
            const resp = await ipcRenderer.invoke('translate-text', {
              text: rawText,
              targetLang,
              sourceLang: sourceLang || 'auto'
            });
            const trText = (resp && resp.translatedText) || rawText;
            if (!isActive) return;
            await speakCue({ text: trText, startSec: video.currentTime, endSec: video.currentTime + 3 }, video.currentTime + 3.5);
      } catch (e) {}
        }, 320);
      };

      domCaptionObserver = new MutationObserver(handleLiveSegmentText);
      domCaptionObserver.observe(player, { childList: true, subtree: true, characterData: true });
      handleLiveSegmentText();
      return true;
    }

    async function startUniversalVideoTranslate(video) {
      const v = video || document.querySelector('video');
      if (!v) return;
      activeVideo = v;
      notifyMainBtn('loading', 'Загрузка субтитров...');
      try {
        const textTracks = Array.from(v.textTracks || []);
        let usableTrack = textTracks.find((t) => (t.kind === 'subtitles' || t.kind === 'captions'));
        if (!usableTrack) {
          const startedStt = await startLiveSttTranslate(v);
          if (startedStt) return;
          showVideoToast('У этого видео нет субтитров — настройте Whisper или Groq API в настройках');
          notifyMainBtn('idle');
          return;
        }
        if (usableTrack.mode === 'disabled') usableTrack.mode = 'hidden';
        await new Promise((r) => setTimeout(r, 250));
        const rawCues = Array.from(usableTrack.cues || []).map((c) => ({
          startSec: c.startTime,
          endSec: c.endTime,
          text: String(c.text || '').replace(/<[^>]+>/g, ' ')
        }));
        const grouped = groupCaptionCues(rawCues);
        if (grouped.length === 0) {
          showVideoToast('Дорожка субтитров пуста');
          notifyMainBtn('idle');
          return;
        }
        notifyMainBtn('loading', 'Перевод субтитров...');
        const resp = await ipcRenderer.invoke('translate-batch', {
          texts: grouped.map((g) => g.text),
          targetLang,
          sourceLang: 'auto'
        });
        const trs = (resp && resp.translations) || grouped.map((g) => g.text);
        cues = grouped.map((g, i) => ({ ...g, text: trs[i] || g.text }));
        isActive = true;
        lastSpokenIdx = -1;
        notifyMainBtn('active', 'Остановить перевод');
        showVideoToast(`Перевод видео запущен (${cues.length} фраз)`);
        startSyncLoop(v);
      } catch (err) {
        showVideoToast('Ошибка перевода: ' + err.message);
        notifyMainBtn('idle');
      }
    }

    window.addEventListener('message', (ev) => {
      if (!ev || !ev.data || ev.data.source !== 'bh-yt-main') return;
      if (ev.data.action === 'timedtext-captured' && ev.data.entry) {
        recordPreloadTimedText(ev.data.entry);
        return;
      }
      if (ev.data.action === 'set-voice-settings') {
        applyVoiceSettingsFromPlayer(ev.data.voiceProfile, ev.data.speedMode);
        return;
      }
      if (ev.data.action === 'toggle-video-translate') {
        if (isActive) {
          stopVideoTranslation();
        } else {
          startYouTubeVideoTranslate(ev.data.tracks, ev.data.url, {
            apiKey: ev.data.apiKey,
            visitorData: ev.data.visitorData
          });
        }
      }
    });

    document.addEventListener('bh-set-voice-settings', (ev) => {
      if (ev && ev.detail) {
        applyVoiceSettingsFromPlayer(ev.detail.voiceProfile, ev.detail.speedMode);
      }
    });

    document.addEventListener('bh-universal-video-translate', (ev) => {
      if (isActive) {
        stopVideoTranslation();
      } else {
        startUniversalVideoTranslate(ev.detail && ev.detail.video);
      }
    });

    function maybeAutoStartYouTubeTranslate() {
      if (!autoEnableTranslate || isActive) return;
      if (!/youtube\.com\/watch/i.test(window.location.href)) return;
      const vid = extractVideoIdFromUrl(window.location.href);
      if (!vid || vid === lastAutoTriedVideoId) return;
      const v = document.querySelector('#movie_player video') || document.querySelector('video');
      if (!v || v.readyState < 1) return;
      lastAutoTriedVideoId = vid;
      startYouTubeVideoTranslate([], window.location.href, {});
    }

    setTimeout(maybeAutoStartYouTubeTranslate, 2800);
    window.addEventListener('yt-navigate-finish', () => {
      if (isActive) stopVideoTranslation();
      lastAutoTriedVideoId = null;
      setTimeout(maybeAutoStartYouTubeTranslate, 2200);
    });
  }

  initVideoTranslatorEngine();
}

if (!isGoogleAuthHost && !isAntiBotOrChallengeHost) {
  try { initYouTubeTheaterMode(); } catch(e) { console.warn(e); }
  try { initYouTubeCommentFixEngine(); } catch(e) { console.warn(e); }
  try { initPictureInPictureEngine(); } catch(e) { console.warn(e); }
}

// 7. Universal Context Menu Media Sniffer & Image/Video Processing Engine
function initContextMenuMediaSniffer() {
  function getBestImageSrc(imgEl) {
    if (!imgEl) return null;
    
    // 1. Check data attributes for high-res / original versions
    const highResAttrs = [
      'data-original', 'data-src', 'data-zoom-image', 'data-large-image',
      'data-highres', 'data-full-image', 'data-original-src', 'data-full-url',
      'data-hi-res', 'data-url', 'data-lazy-src'
    ];
    for (const attr of highResAttrs) {
      const val = imgEl.getAttribute(attr);
      if (val && (val.startsWith('http') || val.startsWith('//') || val.startsWith('data:image'))) {
        return val.startsWith('//') ? window.location.protocol + val : val;
      }
    }

    // 2. Parse srcset attribute to find the largest resolution image
    const srcset = imgEl.getAttribute('srcset') || imgEl.srcset;
    if (srcset && typeof srcset === 'string') {
      try {
        const candidates = srcset.split(',').map(s => {
          const parts = s.trim().split(/\s+/);
          const url = parts[0];
          let width = 0;
          if (parts[1]) {
            if (parts[1].endsWith('w')) width = parseInt(parts[1], 10) || 0;
            else if (parts[1].endsWith('x')) width = (parseFloat(parts[1]) || 1) * 1000;
          }
          return { url, width };
        }).filter(c => c.url);
        if (candidates.length > 0) {
          candidates.sort((a, b) => b.width - a.width);
          if (candidates[0].url) {
            let res = candidates[0].url;
            if (res.startsWith('//')) res = window.location.protocol + res;
            return res;
          }
        }
      } catch (e) {}
    }

    // 3. Fallback to currentSrc or src
    return imgEl.currentSrc || imgEl.src || null;
  }

  function detectMediaAt(target, x, y) {
    if (!target) return null;

    // Check if right-clicked on an Image
    const img = target.tagName === 'IMG' ? target : (typeof target.closest === 'function' ? target.closest('img') : null);
    const picture = target.tagName === 'PICTURE' ? target : (typeof target.closest === 'function' ? target.closest('picture') : null);
    const svgImage = target.tagName === 'image' ? target : null;

    // Check if background image
    let bgUrl = null;
    try {
      let cur = target;
      for (let i = 0; i < 3 && cur && cur !== document.body; i++) {
        const bg = window.getComputedStyle(cur).backgroundImage;
        if (bg && bg !== 'none' && bg.includes('url(')) {
          const match = bg.match(/url\(['"]?(.*?)['"]?\)/);
          if (match && match[1] && !match[1].startsWith('data:image/svg')) {
            bgUrl = match[1];
            break;
          }
        }
        cur = cur.parentElement;
      }
    } catch (e) {}

    if (img || picture || svgImage || bgUrl) {
      const bestImg = img || (picture ? picture.querySelector('img') : null);
      const url = bestImg ? getBestImageSrc(bestImg) : (svgImage ? svgImage.getAttribute('href') : bgUrl);
      const naturalWidth = (bestImg && (bestImg.naturalWidth || bestImg.width)) || 0;
      const naturalHeight = (bestImg && (bestImg.naturalHeight || bestImg.height)) || 0;
      const alt = (bestImg && (bestImg.alt || bestImg.title)) || document.title || 'image';

      return {
        type: 'image',
        url: url,
        naturalWidth,
        naturalHeight,
        alt: alt.replace(/[\\/:*?"<>|]/g, '_').trim()
      };
    }

    // Check if right-clicked on a Video or Video Player
    const video = target.tagName === 'VIDEO' ? target : (typeof target.closest === 'function' ? target.closest('video') : null);
    const playerContainer = typeof target.closest === 'function' ? target.closest('#movie_player, .html5-video-player, .video-js, [data-player], .player-container, ytd-watch-flexy') : null;
    const foundVideo = video || (playerContainer ? playerContainer.querySelector('video') : null);

    const isYouTube = window.location.hostname.includes('youtube.com') || window.location.hostname.includes('youtu.be');

    if (foundVideo || (isYouTube && window.location.pathname.includes('/watch'))) {
      let videoSrc = foundVideo ? (foundVideo.currentSrc || foundVideo.src) : null;
      let duration = foundVideo ? (foundVideo.duration || 0) : 0;
      let videoWidth = foundVideo ? (foundVideo.videoWidth || 0) : 0;
      let videoHeight = foundVideo ? (foundVideo.videoHeight || 0) : 0;
      let title = document.title || 'video';

      // Clean YouTube title
      if (isYouTube) {
        title = title.replace(/\s*-\s*YouTube$/i, '').trim();
      }

      return {
        type: 'video',
        url: videoSrc,
        pageUrl: window.location.href,
        title: title.replace(/[\\/:*?"<>|]/g, '_').trim(),
        duration,
        videoWidth,
        videoHeight,
        isYouTube
      };
    }

    // Check if page contains video or images
    const hasAnyVideo = Boolean(document.querySelector('video'));
    const allImgs = Array.from(document.querySelectorAll('img')).filter(i => (i.naturalWidth > 100 || i.width > 100));

    return {
      type: 'page',
      pageUrl: window.location.href,
      title: (document.title || 'webpage').replace(/[\\/:*?"<>|]/g, '_').trim(),
      hasVideo: hasAnyVideo || isYouTube,
      imageCount: allImgs.length
    };
  }

  // Intercept contextmenu on capture phase so main process has media metadata ready
  document.addEventListener('contextmenu', (e) => {
    try {
      const mediaInfo = detectMediaAt(e.target, e.clientX, e.clientY);
      if (mediaInfo) {
        ipcRenderer.send('context-media-detected', mediaInfo);
      }
    } catch (err) {
      console.warn('[Eclipse] Media detect contextmenu error:', err);
    }
  }, true);

  // Handle image conversion and upscaling request from main process
  ipcRenderer.on('render-and-convert-image', async (event, { url, format, scale, filename }) => {
    try {
      if (!url) return;

      let img = new Image();
      img.crossOrigin = 'anonymous';

      const loadPromise = new Promise((resolve, reject) => {
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Failed to load image for conversion'));
      });

      try {
        if (url.startsWith('data:')) {
          img.src = url;
        } else {
          const resp = await fetch(url, { mode: 'cors' });
          const blob = await resp.blob();
          img.src = URL.createObjectURL(blob);
        }
      } catch (e) {
        img.src = url;
      }

      await loadPromise;

      const scaleFactor = Number(scale) || 1;
      const targetWidth = Math.round((img.naturalWidth || img.width || 800) * scaleFactor);
      const targetHeight = Math.round((img.naturalHeight || img.height || 600) * scaleFactor);

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');

      // High-quality bicubic smoothing
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // White background for JPEG if transparency present
      if (format === 'jpeg' || format === 'jpg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      }

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      let mimeType = 'image/png';
      let quality = 1.0;
      if (format === 'jpeg' || format === 'jpg') {
        mimeType = 'image/jpeg';
        quality = 0.98;
      } else if (format === 'webp') {
        mimeType = 'image/webp';
        quality = 0.95;
      }

      const dataUrl = canvas.toDataURL(mimeType, quality);

      ipcRenderer.send('save-converted-image-buffer', {
        dataUrl,
        filename,
        format,
        width: targetWidth,
        height: targetHeight
      });
    } catch (err) {
      console.error('[Eclipse] Image conversion failed:', err);
      // Fallback: download direct URL
      ipcRenderer.send('download-direct-url', { url, filename });
    }
  });

  // Handle request to collect all page images
  ipcRenderer.on('collect-page-images-request', (event) => {
    try {
      const urls = new Set();
      const images = [];

      // 1. All img elements
      document.querySelectorAll('img').forEach(img => {
        const src = getBestImageSrc(img);
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        if (src && (src.startsWith('http') || src.startsWith('//') || src.startsWith('data:image')) && (w >= 100 || h >= 100 || !w) && !urls.has(src)) {
          let cleanSrc = src.startsWith('//') ? window.location.protocol + src : src;
          urls.add(cleanSrc);
          images.push({ src: cleanSrc, width: w, height: h, alt: img.alt || '' });
        }
      });

      // 2. Background images
      document.querySelectorAll('*').forEach(el => {
        try {
          const bg = window.getComputedStyle(el).backgroundImage;
          if (bg && bg !== 'none' && bg.includes('url(')) {
            const m = bg.match(/url\(['"]?(.*?)['"]?\)/);
            if (m && m[1] && (m[1].startsWith('http') || m[1].startsWith('//')) && !urls.has(m[1])) {
              let cleanSrc = m[1].startsWith('//') ? window.location.protocol + m[1] : m[1];
              urls.add(cleanSrc);
              images.push({ src: cleanSrc, width: el.clientWidth, height: el.clientHeight, alt: 'bg' });
            }
          }
        } catch (e) {}
      });

      ipcRenderer.send('collect-page-images-response', {
        pageTitle: (document.title || 'images').replace(/[\\/:*?"<>|]/g, '_').trim(),
        images: images.slice(0, 120) // top 120 images
      });
    } catch (err) {
      console.error('[Eclipse] Collect images error:', err);
    }
  });
}

initContextMenuMediaSniffer();

// 8. Built-in Universal AdBlock Engine (Cosmetic Filtering + Video Ad Auto-Skipper & Anti-Adblock Defeater)
function initAdBlockerEngine() {
  if (isGoogleAuthHost || isAntiBotOrChallengeHost) return;
  let pageCosmeticCss = '';
  try {
    const hostname = window.location ? window.location.hostname : '';
    const pageConfig = ipcRenderer.sendSync('get-adblock-page-config-sync', hostname);
    if (pageConfig && pageConfig.enabled === false) return;
    if (pageConfig && pageConfig.cosmeticCss) {
      pageCosmeticCss = pageConfig.cosmeticCss;
    }
  } catch (e) {}

  // 8.1. Cosmetic Ad-Hiding Styles
  const cosmeticAdStyles = `
    /* Google Ads & DoubleClick */
    .adsbygoogle, [id^="google_ads_"], [id*="google_ads_iframe"], [name^="google_ads_iframe"],
    iframe[src*="doubleclick.net"], iframe[src*="googlesyndication.com"],
    
    /* Yandex Translate & Yandex Portal Direct Banners */
    .sidebar-banner, .sidebar__banner, .translate-sidebar, .translate-sidebar__banner,
    .translator-banner, .translate-banner, .translate-page__banner,
    .b-direct, .b-direct__item, .b-direct_type_vertical, .b-direct__menu,
    .b-spec-adv, .b-banner, [data-bem*="sidebar-banner"], [data-bem*="b-direct"],
    [data-bem*="direct"], [class*="translate-sidebar"], [class*="sidebar-banner"],
    [class*="sidebar__banner"], [class*="translator__banner"],
    .yandex-adaptive-banner, .ya-partner, .ya-unit, [class*="ya-unit"],
    [id^="yandex_rtb_"], [id*="yandex_rtb"], [id^="ya_direct_"],
    [class*="ya-direct"], [class*="direct-item"], [class*="direct_item"],
    [class*="ya-partner"], div[data-bem*="direct"], div[data-bem*="yandex"],
    .direct_banner, .direct-banner, .ads-block, .banner-place,
    [class*="direct-ads"], [class*="yandex-ad"], .direct-widget,
    [data-ad-client], [data-ad-slot], [data-ya-widget], [data-ya-slot],
    [id^="adfox_"], [class*="adfox_"], [class*="rsya"], [id*="rsya"],
    .ad-banner-box, .ad-wrapper-block,
    [id*="adriver"], [class*="adriver"], [id*="mailru_ad"], [class*="mailru_ad"],
    
    /* Native & Widget Teasers */
    .taboola-container, #taboola-below-article-thumbnails,
    .outbrain-container, .ob-widget, .ob-smartfeed-wrapper,
    [id*="marketgid"], [id*="mgid"], .mgbox, .criteo-ad,
    .teads-inread, [class*="popunder"], [class*="ad-banner"],
    [class*="banner-ads"], [class*="advertisement"], [data-ad-slot], [data-ad-unit],
    
    /* VK Video Ad Elements, Banners, Timers & Overlays */
    .videoplayer_ad, .videoplayer__ad, [class*="videoplayer_ad"], [class*="videoplayer__ad"],
    [id*="videoplayer_ad"], [id*="videoplayer__ad"],
    .videoplayer_ad_banner, .videoplayer_ad_overlay, .videoplayer_ad_timer,
    .videoplayer_ad_link, .videoplayer_ad_title, .videoplayer_ad_progress,
    .videoplayer_ad_header, .videoplayer_ad_action, .videoplayer_ad_box,
    .videoplayer_ad_content, .videoplayer_ad_creative, .videoplayer_ad_info,
    .videoplayer_ad_label, .videoplayer_ad_mark, .videoplayer_ad_wrap,
    .b-direct_banner, .b-direct-item, .ya-direct-item,
    [data-erid], [class*="erid_"], [class*="erid-"],
    
    /* Anime / Streaming Player Ads (Kodik, Alloha, VideoCDN, Sibnet, Voidboost, Collaps, Ashdi, Lumex, HDRezka) */
    .kodik-ad, .alloha-ad, .vast-ad, .vpaid-ad, .video-ad-overlay,
    .preroll-container, .preroll-ad, .player-ad-overlay, .video-ad-container,
    .vast-block, .vpaid-block, .ad-interstitial, .vjs-ad-playing,
    div[class*="clickunder"], div[id*="clickunder"], div[class*="popunder"],
    .kodik-overlay, .alloha-click-overlay,
    
    /* YouTube Ad Slots & Overlays — feed/page ad slots only (NOT player internals!) */
    ytd-ad-slot-renderer, ytd-banner-promo-renderer, ytd-statement-banner-renderer,
    ytd-in-feed-ad-layout-renderer, ytd-promoted-sparkles-web-renderer,
    ytd-promoted-video-renderer, ytd-display-ad-renderer,
    #masthead-ad, #player-ads, #top-banner-ad,
    .ytp-ad-overlay-container, .ytp-ad-message-container,
    .ytp-ad-image-overlay, .ytp-ad-text-overlay, .ytp-ad-survey,
    ytd-rich-item-renderer:has(ytd-ad-slot-renderer),
    ytd-rich-section-renderer:has(ytd-statement-banner-renderer),
    
    /* Anti-Adblock Annoyances */
    .adblock-modal, .adblock-overlay, #adblock-message, .adblock-notice,
    [class*="adblock-banner"], [id*="adblock"],

    /* Myinstants & Web Ad Banners, Sidebars & Placeholders */
    #top-ad, #bottom-ad, #left-ad, #right-ad,
    .responsive-banner, .responsive-large-banner, .responsive-skyscraper,
    .large-rectangle-ad-mobile-only, [data-fuse],
    div[id="top-ad"], div[id="bottom-ad"], div[id="left-ad"], div[id="right-ad"],
    div[class*="responsive-banner"], div[class*="responsive-skyscraper"] {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
      height: 0 !important;
      min-height: 0 !important;
      max-height: 0 !important;
      width: 0 !important;
      min-width: 0 !important;
      max-width: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      background: none !important;
      pointer-events: none !important;
    }

    /* Outstream Video Ads, Sticky Corner Ads & WordPress Advanced Ads */
    #movie_video,
    .wotpa-parallax-container,
    [class*="outstream-ad"],
    [class*="sticky-ad"],
    [id*="sticky_ad"],
    [id*="sticky-ad"],
    [class*="advads-"],
    [id^="advads-"],
    div:has(> ins.adsbygoogle:only-child),
    div:has(> [id^="yandex_rtb_"]:only-child),
    div:has(> [id^="adfox_"]:only-child) {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
      height: 0 !important;
      min-height: 0 !important;
      max-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      pointer-events: none !important;
    }

    /* CRITICAL: YouTube & Video Player Captions & Subtitles MUST ALWAYS remain visible */
    #ytp-caption-window-container,
    .ytp-caption-window-container,
    .caption-window,
    .ytp-caption-window-bottom,
    .ytp-caption-window-rollup,
    .captions-text,
    .caption-visual-line {
      display: block !important;
      visibility: visible !important;
      opacity: 1 !important;
      pointer-events: auto !important;
    }
    .ytp-caption-segment {
      display: inline !important;
      visibility: visible !important;
      opacity: 1 !important;
      pointer-events: auto !important;
    }
  `;

  if (pageCosmeticCss) {
    try {
      webFrame.insertCSS(pageCosmeticCss, { cssOrigin: 'user' });
    } catch (e) {}
  }

  try {
    webFrame.insertCSS(cosmeticAdStyles, { cssOrigin: 'user' });
  } catch (e) {}

  // 8.2. Universal Video Player Ad Auto-Skipper & Anti-Adblock Defeater Script
  const universalAdBlockScript = `
    (function() {
      if (window.__eclipse_adblock_engine_injected__) return;
      window.__eclipse_adblock_engine_injected__ = true;


      // 2. Anti-Adblock Defeater, Scriptlets & Russian/Global Ad-Tech Stubs
      try {
        window.canRunAds = true;
        window.isAdBlockActive = false;
        window.adblock = false;
        window.adblocker = false;
        window.hasAdblock = false;
        window.abDetected = false;
        window.adBlockDetected = false;
        window.adblockDetected = false;
        window.adsBlocked = false;
        window.google_ad_client = true;

        // WordPress Advanced Ads / Outstream Video Defusers
        window.advadsCfpQueue = window.advadsCfpQueue || { push: function() {} };
        window.advadsProCfp = function() {};
        window.advadsCfpAd = function() {};
        window.advads_has_ads = false;

        // Suppress tracking beacons (uBO sendBeacon scriptlet)
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && !navigator.__bh_beacon_patched__) {
          const origSendBeacon = navigator.sendBeacon.bind(navigator);
          const beaconBlockRe = /(?:mc\\.yandex\\.|top-fwz1\\.mail\\.ru|google-analytics\\.com|googletagmanager\\.com|doubleclick\\.net|googlesyndication\\.com|an\\.yandex\\.|yabs\\.yandex\\.|adfox\\.|scorecardresearch\\.com|quantserve\\.com|criteo\\.|taboola\\.|outbrain\\.|mgid\\.|hotjar\\.com|clarity\\.ms|mixpanel\\.com|amplitude\\.com|sentry\\.io|vak345\\.com)/i;
          try {
            Object.defineProperty(navigator, 'sendBeacon', {
              configurable: true,
              writable: true,
              value: function(url, data) {
                try {
                  if (typeof url === 'string' && beaconBlockRe.test(url)) {
                    return true;
                  }
            } catch (e) {}
                return origSendBeacon(url, data);
              }
            });
            navigator.__bh_beacon_patched__ = true;
      } catch (e) {}
        }

        const hideAdElement = (id) => {
          if (!id) return;
          try {
            const el = (typeof id === 'string') ? document.getElementById(id) : id;
            if (el) {
              el.innerHTML = '';
              el.style.setProperty('display', 'none', 'important');
              el.style.setProperty('height', '0px', 'important');
              el.style.setProperty('min-height', '0px', 'important');
            }
          } catch(e) {}
        };

        // Google Publisher Tag (GPT) & Prebid / Native Ad Network Safe Stubs
        if (!window.googletag || !window.googletag.apiReady) {
          const emptySlot = {
            addService: function() { return emptySlot; },
            setTargeting: function() { return emptySlot; },
            setCollapseEmptyDiv: function() { return emptySlot; },
            defineSizeMapping: function() { return emptySlot; },
            clearTargeting: function() { return emptySlot; }
          };
          const emptyPubads = {
            enableSingleRequest: function() {},
            collapseEmptyDivs: function() {},
            setTargeting: function() { return emptyPubads; },
            addEventListener: function() { return emptyPubads; },
            refresh: function() {},
            clear: function() {},
            getSlots: function() { return []; }
          };
          const existingCmd = (window.googletag && Array.isArray(window.googletag.cmd)) ? window.googletag.cmd : [];
          window.googletag = {
            apiReady: true,
            cmd: {
              push: function(fn) {
                if (typeof fn === 'function') { try { fn(); } catch(e) {} }
                return 1;
              }
            },
            pubads: function() { return emptyPubads; },
            defineSlot: function() { return emptySlot; },
            defineOutOfPageSlot: function() { return emptySlot; },
            sizeMapping: function() { return { addSize: function() { return this; }, build: function() { return []; } }; },
            enableServices: function() {},
            display: function(id) { hideAdElement(id); },
            destroySlots: function() {}
          };
          existingCmd.forEach(fn => { if (typeof fn === 'function') { try { fn(); } catch(e) {} } });
        }

        window.pbjs = window.pbjs || {
          que: { push: function(fn) { if (typeof fn === 'function') { try { fn(); } catch(e) {} } } },
          requestBids: function() {},
          setConfig: function() {},
          addAdUnits: function() {},
          getBidResponses: function() { return {}; }
        };
        window._taboola = window._taboola || { push: function() {} };
        window.OBR = window.OBR || { extern: { researchWidget: function() {}, reloadWidget: function() {} } };
        window.Criteo = window.Criteo || { DisplayAcceptableAdIfAdblocked: function() {}, RenderAd: function() {}, SetLineItemRanges: function() {} };

        const yandexStubAdv = {
          render: function(cfg) { if (cfg && cfg.renderTo) hideAdElement(cfg.renderTo); },
          renderWidget: function(cfg) { if (cfg && cfg.renderTo) hideAdElement(cfg.renderTo); },
          destroy: function() {},
          getStat: function() { return {}; },
          sendStat: function() {}
        };

        const yandexStubAdfox = {
          create: function(cfg) { if (cfg && cfg.containerId) hideAdElement(cfg.containerId); },
          createAdaptive: function(cfg) { if (cfg && cfg.containerId) hideAdElement(cfg.containerId); },
          createScroll: function(cfg) { if (cfg && cfg.containerId) hideAdElement(cfg.containerId); },
          createCustom: function() {},
          destroy: function() {},
          clearSession: function() {},
          setParams: function() {},
          reload: function() {}
        };

        window.Ya = window.Ya || {};
        window.Ya.Context = window.Ya.Context || {};
        window.Ya.Context.AdvManager = yandexStubAdv;
        window.Ya.adfoxCode = yandexStubAdfox;
        window.Ya.Direct = { insertInto: function() {}, load: function() {} };
        window.ya = window.Ya;

        const cbQueue = window.yaContextCb || [];
        window.yaContextCb = {
          push: function(...args) {
            for (const fn of args) {
              if (typeof fn === 'function') {
                try { fn(); } catch(e) {}
              }
            }
            return args.length;
          }
        };
        if (Array.isArray(cbQueue)) {
          cbQueue.forEach(fn => { if (typeof fn === 'function') { try { fn(); } catch(e) {} } });
        }

        window.fuckAdBlock = { check: () => false, on: () => {}, onDetected: () => {}, onNotDetected: (cb) => cb && cb() };
        window.BlockAdBlock = window.fuckAdBlock;
        window.Sniffer = { isAdBlock: () => false };
      } catch (e) {}

      // 3. VK Video Ad Defusers & Global Neutralizers
      try {
        window.vk = window.vk || {};
        window.vk.videoAds = null;
        window.vk.preroll = null;
        window.vk.adman = null;
        window.VideoAds = function() {
          return {
            init: function() {},
            destroy: function() {},
            skip: function() {},
            start: function() {},
            pause: function() {},
            resume: function() {},
            hasAds: function() { return false; },
            isPlaying: function() { return false; }
          };
        };
      } catch (e) {}



      // 7. Clickunder / Shady Popunder Guard
      const originalWindowOpen = window.open;
      const customWindowOpen = function open(url, target, features) {
        if (url && typeof url === 'string') {
          const lower = url.toLowerCase();
          const shadyList = ['1xbet', '1x-bet', 'vulkan', 'pin-up', 'vavada', 'joycasino', 'refpa', 'ref-pa', 'popads', 'adsterra', 'clickadu', 'propeller', 'onclick', 'traffim', 'up-x', 'catcasino', 'spinbetter', '1win', 'betwinner', 'melbet', 'mostbet'];
          for (const s of shadyList) {
            if (lower.includes(s)) {
              console.log('[Black hole Shield] Blocked popunder redirect to:', url);
              return { closed: false, focus: () => {}, blur: () => {}, close: () => {} };
            }
          }
        }
        return originalWindowOpen.apply(this, arguments);
      };
      window.open = (window.__eclipse_make_native__ || ((fn) => fn))(customWindowOpen, 'open');

      // 8. Click-Trap Interceptor (Neutralize invisible overlays covering play buttons)
      document.addEventListener('click', (e) => {
        const target = e.target;
        if (!target) return;
        const link = target.closest('a');
        if (link && link.href) {
          const href = link.href.toLowerCase();
          const shadyList = ['1xbet', '1x-bet', 'vulkan', 'pin-up', 'vavada', 'joycasino', 'refpa', 'ref-pa', 'popads', 'adsterra', 'clickadu', 'propeller', 'onclick', 'traffim', 'up-x', 'catcasino', 'spinbetter', '1win', 'betwinner', 'melbet', 'mostbet'];
          if (shadyList.some(s => href.includes(s))) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (link.parentNode) link.parentNode.removeChild(link);
            return;
          }
        }
      }, true);

      // 9. Ultra-Low-Overhead Video Player Ad Skipper & Defuser
      // Only executes work when an actual <video> element exists! Pure audio sites (e.g. VK Music) consume 0.00% CPU!
      // Explicit ad skip selectors only (generic skip buttons like Rutube "Пропустить заставку" are strictly excluded!)
      const targetedSkipSelectors = [
        '.ytp-ad-skip-button', '.ytp-ad-skip-button-modern', '.ytp-skip-ad-button',
        '.ytp-ad-skip-button-container button', '.ytp-ad-skip-button-slot button',
        '.ytp-ad-overlay-close-button', '.ytp-ad-overlay-close-container button',
        '.videoplayer_ad_skip', '.videoplayer__ad_skip', '[class*="videoplayer_ad_skip"]',
        '.vast-skip-button', '.vjs-skip-ad-button',
        '.video-ad-skip', '.preroll-skip', '.kodik-ad-skip', '.alloha-skip-ad'
      ].join(', ');

      const targetedOverlaySelectors = [
        '.ytp-ad-overlay-container', '.ytp-ad-message-container',
        '.vast-ad', '.vpaid-ad', '.kodik-ad', '.alloha-ad', '.player-ad-overlay',
        '.videoplayer_ad', '.videoplayer__ad', '.videoplayer_ad_banner', '.videoplayer_ad_overlay'
      ].join(', ');

      function isAdSkipButton(btn) {
        if (!btn || btn.__blackhole_ad_clicked__) return false;

        // CRITICAL PROTECTION: Never click "Пропустить заставку", "Skip Intro", "Recap" (Rutube, Kinopoisk, etc.)
        const txt = (btn.textContent || '').toLowerCase();
        if (txt.includes('заставк') || txt.includes('intro') || txt.includes('recap') || txt.includes('титры') || txt.includes('сери')) {
          return false;
        }

        const cls = typeof btn.className === 'string' ? btn.className.toLowerCase() : '';
        if (cls.includes('intro') || cls.includes('recap') || cls.includes('title')) {
          return false;
        }

        if (typeof btn.closest === 'function' && btn.closest('ytd-comments, #comments, #masthead, [class*="intro"], [class*="recap"], [id*="intro"]')) {
          return false;
        }

        return true;
      }

      function isVideoAdActive(vid) {
        if (!vid) return false;
        const host = (window.location.hostname || '').toLowerCase();
        const isYT = host.includes('youtube.com') || host.includes('youtu.be');

        const ytPlayer = document.getElementById('movie_player') || (typeof vid.closest === 'function' ? vid.closest('.html5-video-player') : null);
        if (ytPlayer && (ytPlayer.classList.contains('ad-showing') || ytPlayer.classList.contains('ad-interrupting'))) {
          return true;
        }

        // On YouTube, ONLY trust the 'ad-showing' / 'ad-interrupting' class on movie_player.
        // All other heuristics (src checks, container checks) cause false positives on YouTube and crash MSE.
        if (isYT) {
          return false;
        }

        if (typeof vid.closest === 'function') {
          const adContainer = vid.closest('.videoplayer_ad, .vast-ad, .vpaid-ad, .preroll-ad, [class*="videoplayer_ad"]');
          if (adContainer) return true;
        }
        if (vid.classList.contains('ad-video') || (vid.dataset && (vid.dataset.ad === 'true' || vid.dataset.isAd === 'true'))) {
          return true;
        }
        const src = (vid.currentSrc || vid.src || '').toLowerCase();
        // Specific unambiguous ad domains and paths only (never generic '/ad/' which breaks Rutube and CDN content hashes)
        if (src && (
          src.includes('/video_adv/') ||
          src.includes('/adv/preroll') ||
          src.includes('an.yandex.ru') ||
          src.includes('target.my.com') ||
          src.includes('ad.mail.ru') ||
          src.includes('imasdk.googleapis.com') ||
          src.includes('refpa') ||
          src.includes('1xbet')
        )) {
          return true;
        }
        return false;
      }

      function checkAndFastForwardVideoAd(vid) {
        try {
          if (!vid || vid.paused) return;
          if (isVideoAdActive(vid)) {
            const host = (window.location.hostname || '').toLowerCase();
            const isYT = host.includes('youtube.com') || host.includes('youtu.be');

            // CRITICAL: On YouTube, NEVER manipulate currentTime or playbackRate — it crashes YouTube's MSE media pipeline!
            // Only use safe native skip methods and UI button clicks.
            if (isYT) {
              const ytPlayer = document.getElementById('movie_player');
              if (ytPlayer && typeof ytPlayer.skipAd === 'function') {
                try { ytPlayer.skipAd(); } catch(e){}
              }
              const skipBtn = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-skip-button-container button, .ytp-ad-skip-button-slot button, .ytp-ad-overlay-close-button');
              if (skipBtn && typeof skipBtn.click === 'function') {
                skipBtn.click();
              }
              // Mute the ad video but do NOT change playbackRate — YouTube MSE doesn't support rates > 2x
              if (!vid.__wasAdMuted) {
                vid.__wasAdMuted = true;
                vid.__originalMuted = vid.muted;
              }
              vid.muted = true;
              return;
            }

            // For other streaming players: mute ad and invoke player skip methods
            if (!vid.__wasAdMuted) {
              vid.__wasAdMuted = true;
              vid.__originalMuted = vid.muted;
            }
            vid.muted = true;
            try {
              if (window.cur && window.cur.videoPlayer && typeof window.cur.videoPlayer.skipAd === 'function') {
                window.cur.videoPlayer.skipAd();
              }
              if (window.mvcur && window.mvcur.player && typeof window.mvcur.player.skipAd === 'function') {
                window.mvcur.player.skipAd();
              }
              if (window.videoplayer && typeof window.videoplayer.skipAd === 'function') {
                window.videoplayer.skipAd();
              }
            } catch(e) {}
          } else if (vid.__wasAdMuted) {
            vid.__wasAdMuted = false;
            vid.muted = vid.__originalMuted !== undefined ? vid.__originalMuted : false;
          }
        } catch(e) {}
      }

      function processAdElements() {
        try {
          // Zero-overhead guard: if no video elements exist on page (e.g. VK Music, Spotify, standard pages), EXIT IMMEDIATELY!
          const firstVideo = document.querySelector('video');
          if (!firstVideo) return;

          const allVideos = document.querySelectorAll('video');
          for (const vid of allVideos) {
            checkAndFastForwardVideoAd(vid);
          }

          // Call native player skip methods if exposed
          try {
            if (window.cur && window.cur.videoPlayer) {
              if (typeof window.cur.videoPlayer.skipAd === 'function') window.cur.videoPlayer.skipAd();
              if (typeof window.cur.videoPlayer.onAdEnd === 'function') window.cur.videoPlayer.onAdEnd();
            }
            if (window.mvcur && window.mvcur.player) {
              if (typeof window.mvcur.player.skipAd === 'function') window.mvcur.player.skipAd();
              if (typeof window.mvcur.player.onAdEnd === 'function') window.mvcur.player.onAdEnd();
            }
            if (window.videoplayer) {
              if (typeof window.videoplayer.skipAd === 'function') window.videoplayer.skipAd();
              if (typeof window.videoplayer.onAdEnd === 'function') window.videoplayer.onAdEnd();
            }
          } catch(e) {}

          // Click explicit ad skip buttons (with debounce and skip-intro exclusion protection!)
          const btns = document.querySelectorAll(targetedSkipSelectors);
          for (const btn of btns) {
            if (isAdSkipButton(btn) && typeof btn.click === 'function') {
              btn.__blackhole_ad_clicked__ = true;
              btn.click();
            }
          }

          // Hide overlays if present, but NEVER hide anything containing or inside subtitle containers!
          const overlays = document.querySelectorAll(targetedOverlaySelectors);
          for (const ov of overlays) {
            if (ov && ov.style.display !== 'none') {
              if (typeof ov.closest === 'function' && ov.closest('#ytp-caption-window-container, .ytp-caption-window-container, .caption-window, .captions-text')) {
                continue;
              }
              if (typeof ov.querySelector === 'function' && ov.querySelector('#ytp-caption-window-container, .ytp-caption-window-container, .caption-window, .captions-text')) {
                continue;
              }
              ov.style.setProperty('display', 'none', 'important');
              ov.style.setProperty('visibility', 'hidden', 'important');
            }
          }
        } catch (err) {}
      }

      // Hook video events directly on video elements for instant, 0-polling ad skip
      function attachVideoListeners() {
        const videos = document.querySelectorAll('video');
        for (const vid of videos) {
          if (!vid.__eclipse_hooked__) {
            vid.__eclipse_hooked__ = true;
            vid.addEventListener('timeupdate', () => checkAndFastForwardVideoAd(vid), { passive: true });
            vid.addEventListener('play', () => checkAndFastForwardVideoAd(vid), { passive: true });
          }
        }
      }

      // Check on a relaxed, CPU-friendly 1500ms timer (paused automatically when tab is hidden)
      setInterval(() => {
        if (document.hidden) return;
        attachVideoListeners();
        processAdElements();
      }, 1500);

      // Light MutationObserver only observing player containers when present
      const ytPlayer = document.getElementById('movie_player') || document.querySelector('.html5-video-player');
      if (ytPlayer) {
        const playerObserver = new MutationObserver(() => {
          processAdElements();
        });
        playerObserver.observe(ytPlayer, { attributes: true, attributeFilter: ['class'] });
      }
    })();
  `;

  try {
    webFrame.executeJavaScript(universalAdBlockScript);
  } catch (e) {}
}

initAdBlockerEngine();

// 9. VK Audio & Background Multimedia Performance Optimizer
function initBackgroundAudioOptimizer() {
  try {
    const host = (window.location.hostname || '').toLowerCase();
    const isVk = host.includes('vk.com');
    if (!isVk) return;

    let vkStyle = null;
    const applyVkPerformanceMode = () => {
      try {
        if (document.hidden) {
          if (!vkStyle) {
            vkStyle = document.createElement('style');
            vkStyle.id = '__blackhole_vk_perf_fix__';
            vkStyle.textContent = `
              [class*="audio_page_player__visualizer"],
              [class*="AudioVisualizer"],
              .audio_row__cover_back,
              .audio_page_player__waveform,
              canvas {
                animation-play-state: paused !important;
              }
            `;
            (document.head || document.documentElement).appendChild(vkStyle);
          }
        } else {
          if (vkStyle && vkStyle.parentNode) {
            vkStyle.parentNode.removeChild(vkStyle);
            vkStyle = null;
          }
        }
      } catch (e) {}
    };

    document.addEventListener('visibilitychange', applyVkPerformanceMode);
    applyVkPerformanceMode();
  } catch (e) {}
}

initBackgroundAudioOptimizer();

// 10. Myinstants Layout & Clean View Optimizer
function initMyinstantsOptimizer() {
  try {
    const host = (window.location.hostname || '').toLowerCase();
    if (!host.includes('myinstants.com')) return;

    const myinstantsStyle = `
      /* Completely eliminate all ad boxes and placeholders */
      #top-ad, #bottom-ad, #left-ad, #right-ad,
      .responsive-banner, .responsive-large-banner, .responsive-skyscraper,
      .large-rectangle-ad-mobile-only, [data-fuse] {
        display: none !important;
        visibility: hidden !important;
        opacity: 0 !important;
        width: 0 !important;
        height: 0 !important;
        min-width: 0 !important;
        min-height: 0 !important;
        max-width: 0 !important;
        max-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        background: none !important;
        pointer-events: none !important;
      }

      /* Expand content container across full screen width */
      #content {
        max-width: 95vw !important;
        width: 95% !important;
        margin: 20px auto 100px !important;
      }

      /* Distribute sound buttons evenly across the page */
      #instants_container {
        max-width: 100% !important;
        width: 100% !important;
        margin: 20px auto !important;
      }

      .instants {
        max-width: 100% !important;
        width: 100% !important;
        display: flex !important;
        flex-wrap: wrap !important;
        justify-content: center !important;
        gap: 28px 18px !important;
      }
    `;

    try {
      webFrame.insertCSS(myinstantsStyle, { cssOrigin: 'user' });
    } catch (e) {}

    const applyLayoutFix = () => {
      try {
        const adSelectors = ['#top-ad', '#bottom-ad', '#left-ad', '#right-ad', '.responsive-banner', '.responsive-skyscraper', '[data-fuse]'];
        adSelectors.forEach(sel => {
          document.querySelectorAll(sel).forEach(el => {
            el.style.setProperty('display', 'none', 'important');
            el.style.setProperty('width', '0px', 'important');
            el.style.setProperty('height', '0px', 'important');
            el.style.setProperty('background', 'none', 'important');
          });
        });

        const content = document.getElementById('content');
        if (content) {
          content.style.setProperty('max-width', '95vw', 'important');
          content.style.setProperty('width', '95%', 'important');
        }

        const instantsContainer = document.getElementById('instants_container');
        if (instantsContainer) {
          instantsContainer.style.setProperty('max-width', '100%', 'important');
          instantsContainer.style.setProperty('width', '100%', 'important');
        }

        const instants = document.querySelector('.instants');
        if (instants) {
          instants.style.setProperty('max-width', '100%', 'important');
          instants.style.setProperty('width', '100%', 'important');
          instants.style.setProperty('justify-content', 'center', 'important');
        }
      } catch (e) {}
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', applyLayoutFix);
    } else {
      applyLayoutFix();
    }

    const obs = new MutationObserver(() => {
      applyLayoutFix();
    });
    obs.observe(document.documentElement || document.body, { childList: true, subtree: true });
  } catch (e) {}
}

initMyinstantsOptimizer();

// 11. Built-in Translator (Selection Popup + Full-Page Translation, Trusted-Types Safe)
function initBuiltInTranslator() {
  if (window.__bh_translator_init__) return;
  window.__bh_translator_init__ = true;

  const isInternal = window.location.protocol === 'eclipse:' || window.location.protocol === 'blackhole:' || window.location.protocol === 'file:';
  if (isInternal) return;

  const LANGS = [
    { code: 'ru', label: 'Русский' },
    { code: 'en', label: 'English' },
    { code: 'uk', label: 'Українська' },
    { code: 'de', label: 'Deutsch' },
    { code: 'fr', label: 'Français' },
    { code: 'es', label: 'Español' },
    { code: 'it', label: 'Italiano' },
    { code: 'zh-CN', label: '中文' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'tr', label: 'Türkçe' }
  ];

  let preferredTargetLang = 'ru';
  let lastPointerPos = { x: Math.round(window.innerWidth / 2), y: 120 };

  ipcRenderer.invoke('settings-get').then((s) => {
    if (s && s.translateTargetLang) preferredTargetLang = s.translateTargetLang;
  }).catch(() => {});

  ipcRenderer.on('settings-changed', (_e, s) => {
    if (s && s.translateTargetLang) preferredTargetLang = s.translateTargetLang;
  });

  document.addEventListener('contextmenu', (e) => {
    lastPointerPos = { x: e.clientX, y: e.clientY };
  }, true);

  let translatorCssInserted = false;

  function ensureTranslatorStyles() {
    if (translatorCssInserted) return;
    translatorCssInserted = true;
    const cssText = `
      #bh-selection-translate-popup {
        position: fixed;
        z-index: 2147483647;
        width: 340px;
        max-width: calc(100vw - 24px);
        background: rgba(12, 13, 22, 0.96);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1.5px solid var(--pip-neon-color, #a855f7);
        border-radius: 14px;
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.85), 0 0 22px var(--pip-neon-glow, rgba(168, 85, 247, 0.35));
        color: #f8fafc;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13px;
        line-height: 1.45;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-sizing: border-box;
      }
      #bh-selection-translate-popup * { box-sizing: border-box; font-family: inherit; }
      .bh-tr-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        padding-bottom: 8px;
      }
      .bh-tr-title-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
        font-size: 12.5px;
        color: #e2e8f0;
      }
      .bh-tr-lang-badge {
        background: rgba(255, 255, 255, 0.08);
        border-radius: 5px;
        padding: 1px 6px;
        font-size: 11px;
        text-transform: uppercase;
        color: #cbd5e1;
      }
      .bh-tr-select {
        background: #171928;
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 6px;
        padding: 3px 6px;
        font-size: 12px;
        outline: none;
        cursor: pointer;
      }
      .bh-tr-icon-btn {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: #cbd5e1;
        border-radius: 7px;
        height: 26px;
        min-width: 26px;
        padding: 0 7px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        cursor: pointer;
        font-size: 12px;
        transition: all 0.15s ease;
      }
      .bh-tr-icon-btn:hover {
        background: rgba(255, 255, 255, 0.14);
        border-color: var(--pip-neon-color, #a855f7);
        color: #ffffff;
      }
      .bh-tr-source {
        font-size: 11.5px;
        color: #94a3b8;
        max-height: 52px;
        overflow-y: auto;
        border-left: 2px solid rgba(255, 255, 255, 0.16);
        padding-left: 8px;
      }
      .bh-tr-result {
        font-size: 13.5px;
        color: #ffffff;
        max-height: 190px;
        overflow-y: auto;
        user-select: text;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .bh-tr-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        padding-top: 4px;
      }
      #bh-page-translate-bar {
        position: fixed;
        top: 12px;
        right: 16px;
        z-index: 2147483647;
        background: rgba(12, 13, 22, 0.96);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1.5px solid var(--pip-neon-color, #a855f7);
        border-radius: 12px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.8), 0 0 18px var(--pip-neon-glow, rgba(168, 85, 247, 0.35));
        color: #f8fafc;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12.5px;
        padding: 8px 12px;
        display: flex;
        align-items: center;
        gap: 10px;
      }
    `;
    try {
      if (webFrame && typeof webFrame.insertCSS === 'function') {
        webFrame.insertCSS(cssText, { cssOrigin: 'user' });
        return;
      }
    } catch (e) {}
    try {
      const id = 'bh-translator-styles';
      if (document.getElementById(id)) return;
      const st = document.createElement('style');
      st.id = id;
      st.textContent = cssText;
      (document.head || document.documentElement).appendChild(st);
    } catch (e) {}
  }

  // Shared Web Audio API TTS player (bypasses page media-src CSP) with SpeechSynthesis fallback
  let _bhAudioCtx = null;
  let _bhActiveSource = null;

  async function stopSharedTts() {
    try {
      if (_bhActiveSource) {
        _bhActiveSource.stop();
        _bhActiveSource.disconnect();
        _bhActiveSource = null;
      }
    } catch (e) {}
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) {}
  }

  async function playTtsViaWebAudio(dataUrl, playbackRate = 1.0) {
    const base64 = dataUrl.split(',')[1];
    if (!base64) throw new Error('No audio payload');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (!_bhAudioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      _bhAudioCtx = new AudioCtx();
    }
    if (_bhAudioCtx.state === 'suspended') {
      await _bhAudioCtx.resume();
    }
    const decoded = await _bhAudioCtx.decodeAudioData(bytes.buffer.slice(0));
    return new Promise((resolve) => {
      const src = _bhAudioCtx.createBufferSource();
      src.buffer = decoded;
      src.playbackRate.value = playbackRate;
      src.connect(_bhAudioCtx.destination);
      _bhActiveSource = src;
      src.onended = () => {
        if (_bhActiveSource === src) _bhActiveSource = null;
        resolve();
      };
      src.start(0);
    });
  }

  function playTtsFallbackSpeech(text, lang, rate = 1.05) {
    return new Promise((resolve) => {
      if (!window.speechSynthesis) return resolve();
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = lang === 'ru' ? 'ru-RU' : lang;
        utt.rate = rate;
        utt.onend = () => resolve();
        utt.onerror = () => resolve();
        window.speechSynthesis.speak(utt);
      } catch (e) {
        resolve();
      }
    });
  }

  // --- Selection Translation Popup ---
  let activePopup = null;

  function closeSelectionPopup() {
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
    stopSharedTts();
  }

  document.addEventListener('mousedown', (e) => {
    if (activePopup && !activePopup.contains(e.target)) {
      closeSelectionPopup();
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activePopup) {
      closeSelectionPopup();
    }
  }, true);

  async function showSelectionTranslatePopup(rawText, initialTargetLang) {
    const cleanText = String(rawText || '').trim();
    if (!cleanText) return;
    ensureTranslatorStyles();
    closeSelectionPopup();

    let rect = null;
    try {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        if (r && (r.width > 0 || r.height > 0)) rect = r;
      }
    } catch (e) {}

    const popup = document.createElement('div');
    popup.id = 'bh-selection-translate-popup';

    const head = document.createElement('div');
    head.className = 'bh-tr-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'bh-tr-title-wrap';
    const globeSpan = document.createElement('span');
    globeSpan.textContent = '🌐';
    const srcBadge = document.createElement('span');
    srcBadge.className = 'bh-tr-lang-badge';
    srcBadge.textContent = 'auto';
    const arrowSpan = document.createElement('span');
    arrowSpan.textContent = '→';
    const langSelect = document.createElement('select');
    langSelect.className = 'bh-tr-select';
    LANGS.forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l.code;
      opt.textContent = l.label;
      langSelect.appendChild(opt);
    });
    let currentTarget = initialTargetLang || preferredTargetLang || 'ru';
    langSelect.value = currentTarget;

    titleWrap.appendChild(globeSpan);
    titleWrap.appendChild(srcBadge);
    titleWrap.appendChild(arrowSpan);
    titleWrap.appendChild(langSelect);

    const headBtns = document.createElement('div');
    headBtns.style.display = 'flex';
    headBtns.style.gap = '6px';

    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'bh-tr-icon-btn';
    speakBtn.title = 'Озвучить перевод';
    speakBtn.textContent = '🔊';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'bh-tr-icon-btn';
    closeBtn.title = 'Закрыть';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeSelectionPopup);

    headBtns.appendChild(speakBtn);
    headBtns.appendChild(closeBtn);
    head.appendChild(titleWrap);
    head.appendChild(headBtns);

    const srcBox = document.createElement('div');
    srcBox.className = 'bh-tr-source';
    srcBox.textContent = cleanText.length > 260 ? cleanText.slice(0, 260) + '...' : cleanText;

    const resBox = document.createElement('div');
    resBox.className = 'bh-tr-result';
    resBox.textContent = 'Перевод...';

    const actionsRow = document.createElement('div');
    actionsRow.className = 'bh-tr-actions';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'bh-tr-icon-btn';
    copyBtn.textContent = '📋 Копировать';
    actionsRow.appendChild(copyBtn);

    popup.appendChild(head);
    popup.appendChild(srcBox);
    popup.appendChild(resBox);
    popup.appendChild(actionsRow);

    (document.body || document.documentElement).appendChild(popup);
    activePopup = popup;

    // Clamp position inside viewport near selection or pointer
    const anchorX = rect ? rect.left : lastPointerPos.x;
    const anchorY = rect ? rect.bottom + 8 : lastPointerPos.y + 10;
    const pRect = popup.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - pRect.width - 12, anchorX));
    let top = anchorY;
    if (top + pRect.height > window.innerHeight - 12) {
      top = Math.max(12, (rect ? rect.top - pRect.height - 8 : window.innerHeight - pRect.height - 16));
    }
    popup.style.left = `${Math.round(left)}px`;
    popup.style.top = `${Math.round(top)}px`;

    let latestTranslated = '';
    async function runTranslate(lang, allowAutoSwap) {
      resBox.textContent = 'Перевод...';
      try {
        const resp = await ipcRenderer.invoke('translate-text', {
          text: cleanText,
          targetLang: lang,
          sourceLang: 'auto',
          autoSwap: allowAutoSwap
        });
        if (!activePopup) return;
        latestTranslated = (resp && resp.translatedText) || '';
        resBox.textContent = latestTranslated || 'Не удалось перевести';
        if (resp && resp.detectedLang) srcBadge.textContent = resp.detectedLang;
        if (resp && resp.targetLang) {
          currentTarget = resp.targetLang;
          langSelect.value = currentTarget;
        }
      } catch (err) {
        resBox.textContent = 'Ошибка перевода: ' + err.message;
      }
    }

    langSelect.addEventListener('change', () => {
      currentTarget = langSelect.value;
      preferredTargetLang = currentTarget;
      ipcRenderer.invoke('settings-update', { translateTargetLang: currentTarget }).catch(() => {});
      runTranslate(currentTarget, false);
    });

    copyBtn.addEventListener('click', async () => {
      if (!latestTranslated) return;
      try {
        await navigator.clipboard.writeText(latestTranslated);
        copyBtn.textContent = '✓ Скопировано';
        setTimeout(() => { copyBtn.textContent = '📋 Копировать'; }, 1500);
      } catch (e) {}
    });

    speakBtn.addEventListener('click', async () => {
      if (!latestTranslated) return;
      await stopSharedTts();
      speakBtn.textContent = '⏳';
      try {
        const tts = await ipcRenderer.invoke('translate-tts', { text: latestTranslated.slice(0, 360), lang: currentTarget });
        speakBtn.textContent = '🔊';
        if (tts && tts.dataUrl) {
          await playTtsViaWebAudio(tts.dataUrl, 1.0);
        } else {
          await playTtsFallbackSpeech(latestTranslated, currentTarget, 1.0);
        }
      } catch (e) {
        speakBtn.textContent = '🔊';
        await playTtsFallbackSpeech(latestTranslated, currentTarget, 1.0);
      }
    });

    runTranslate(currentTarget, true);
  }

  ipcRenderer.on('translate-selection-request', (_e, payload = {}) => {
    if (typeof payload.x === 'number' && typeof payload.y === 'number') {
      lastPointerPos = { x: payload.x, y: payload.y };
    }
    const fallbackSel = window.getSelection ? String(window.getSelection()).trim() : '';
    showSelectionTranslatePopup(payload.text || fallbackSel, payload.targetLang);
  });

  // --- Full-Page DOM Translator ---
  const originalTextMap = new Map();
  let isPageTranslated = false;
  let isPageTranslating = false;
  let pageBarEl = null;

  function restorePageTranslation() {
    for (const [node, orig] of originalTextMap.entries()) {
      try {
        if (node && node.parentNode) {
          node.nodeValue = orig;
        }
      } catch (e) {}
    }
    originalTextMap.clear();
    isPageTranslated = false;
    if (pageBarEl) {
      pageBarEl.remove();
      pageBarEl = null;
    }
  }

  function showOrUpdatePageBar(statusStr, targetLang) {
    ensureTranslatorStyles();
    if (!pageBarEl) {
      pageBarEl = document.createElement('div');
      pageBarEl.id = 'bh-page-translate-bar';

      const statusSpan = document.createElement('span');
      statusSpan.className = 'bh-pg-status';
      statusSpan.style.fontWeight = '600';

      const sel = document.createElement('select');
      sel.className = 'bh-tr-select';
      LANGS.forEach((l) => {
        const opt = document.createElement('option');
        opt.value = l.code;
        opt.textContent = l.label;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => {
        preferredTargetLang = sel.value;
        ipcRenderer.invoke('settings-update', { translateTargetLang: sel.value }).catch(() => {});
        translateWholePage(sel.value);
      });

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'bh-tr-icon-btn';
      restoreBtn.textContent = '↩ Оригинал';
      restoreBtn.addEventListener('click', restorePageTranslation);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'bh-tr-icon-btn';
      closeBtn.textContent = '✕';
      closeBtn.title = 'Скрыть панель';
      closeBtn.addEventListener('click', () => {
        if (pageBarEl) {
          pageBarEl.remove();
          pageBarEl = null;
        }
      });

      pageBarEl.appendChild(statusSpan);
      pageBarEl.appendChild(sel);
      pageBarEl.appendChild(restoreBtn);
      pageBarEl.appendChild(closeBtn);
      (document.body || document.documentElement).appendChild(pageBarEl);
    }

    const stEl = pageBarEl.querySelector('.bh-pg-status');
    const selEl = pageBarEl.querySelector('.bh-tr-select');
    if (stEl) stEl.textContent = statusStr;
    if (selEl && targetLang) selEl.value = targetLang;
  }

  function collectTranslatableNodes() {
    const root = document.body;
    if (!root) return [];
    const skipTags = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'CODE', 'PRE', 'SVG', 'TEXTAREA', 'INPUT', 'SELECT', 'CANVAS', 'VIDEO', 'AUDIO']);
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const val = node.nodeValue;
        if (!val || !val.trim() || !/[a-zA-Zа-яА-ЯёЁ\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(val)) {
          return NodeFilter.FILTER_REJECT;
        }
        let parent = node.parentElement;
        while (parent) {
          if (skipTags.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
          if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;
          if (parent.id && (parent.id.startsWith('bh-') || parent.id.startsWith('eclipse-') || parent.id.startsWith('yt-floating'))) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.classList && parent.classList.contains('notranslate')) return NodeFilter.FILTER_REJECT;
          if (parent.getAttribute && parent.getAttribute('translate') === 'no') return NodeFilter.FILTER_REJECT;
          parent = parent.parentElement;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let cur;
    while ((cur = walker.nextNode())) {
      nodes.push(cur);
    }
    return nodes;
  }

  async function translateWholePage(targetLang) {
    if (isPageTranslating) return;
    isPageTranslating = true;
    const tl = targetLang || preferredTargetLang || 'ru';

    try {
      const nodes = collectTranslatableNodes();
      if (nodes.length === 0) {
        showOrUpdatePageBar('🌐 Нет текста для перевода', tl);
        return;
      }

      const sources = nodes.map((n) => {
        if (!originalTextMap.has(n)) {
          originalTextMap.set(n, n.nodeValue);
        }
        return originalTextMap.get(n);
      });

      const chunkSize = 40;
      const total = sources.length;
      let doneCount = 0;
      let anyBatchSucceeded = false;
      let lastBatchError = '';
      showOrUpdatePageBar('🌐 Перевод страницы: 0%', tl);

      for (let i = 0; i < total; i += chunkSize) {
        const sliceNodes = nodes.slice(i, i + chunkSize);
        const sliceTexts = sources.slice(i, i + chunkSize);
        const coreTexts = sliceTexts.map((t) => t.trim());
        const resp = await ipcRenderer.invoke('translate-batch', {
          texts: coreTexts,
          targetLang: tl,
          sourceLang: 'auto'
        });
        if (resp && resp.error) {
          lastBatchError = resp.error;
        } else {
          anyBatchSucceeded = true;
        }
        const translated = (resp && resp.translations) || coreTexts;
        for (let k = 0; k < sliceNodes.length; k++) {
          const orig = sliceTexts[k];
          const tr = translated[k];
          if (typeof tr === 'string' && tr.trim()) {
            const lead = (orig.match(/^\s*/) || [''])[0];
            const trail = (orig.match(/\s*$/) || [''])[0];
            sliceNodes[k].nodeValue = `${lead}${tr.trim()}${trail}`;
          }
        }
        doneCount += sliceNodes.length;
        const pct = Math.min(100, Math.round((doneCount / total) * 100));
        if (pct < 100) {
          showOrUpdatePageBar(`🌐 Перевод страницы: ${pct}%`, tl);
        } else if (!anyBatchSucceeded) {
          showOrUpdatePageBar(`🌐 Ошибка перевода: ${lastBatchError || 'Сервис недоступен'}`, tl);
        } else {
          showOrUpdatePageBar(`🌐 Переведено → ${tl.toUpperCase()}`, tl);
        }
      }

      isPageTranslated = anyBatchSucceeded;
    } catch (err) {
      showOrUpdatePageBar('🌐 Ошибка перевода: ' + err.message, tl);
    } finally {
      isPageTranslating = false;
    }
  }

  ipcRenderer.on('trigger-page-translate', (_e, opts = {}) => {
    if (opts.toggle && isPageTranslated) {
      restorePageTranslation();
    } else {
      translateWholePage(opts.targetLang || preferredTargetLang);
    }
  });
}

try { initBuiltInTranslator(); } catch (e) { console.warn(e); }


