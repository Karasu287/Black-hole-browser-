const { app, BrowserWindow, session, protocol, globalShortcut, nativeTheme, nativeImage, webContents } = require('electron');
const fs = require('fs');
const path = require('path');
const viewManager = require('./viewManager');
const extensionManager = require('./extensionManager');
const popupManager = require('./popupManager');
const adBlocker = require('./adBlocker');
const updateManager = require('./updateManager');
const dpiBypass = require('./dpiBypass');
const dnsManager = require('./dnsManager');
const storage = require('./storage');
const downloadManager = require('./downloadManager');
const defaultBrowser = require('./defaultBrowser');
const { setupIpcHandlers } = require('./ipcHandlers');
const {
  DEFAULT_CHROME_UA,
  GOOGLE_AUTH_UA,
  DEFAULT_ACCEPT_LANGUAGES,
  DEFAULT_ACCEPT_LANGUAGE_HEADER,
  getUrlHost,
  isGoogleAuthHost,
  isGoogleAuthUrl
} = require('./googleAuthHelper');

// Set Application Name & User Model ID for Windows Taskbar pinning & grouping
app.name = 'Black hole Browser';
app.setAppUserModelId('com.blackhole.browser');

// Configure System Theme and Chromium prefers-color-scheme
function applyThemeSource(theme) {
  const currentTheme = theme || storage.getTheme() || 'dark';
  const isWebsiteDark = storage.getWebsiteDarkTheme();

  if (currentTheme === 'light') {
    nativeTheme.themeSource = 'light';
  } else if (currentTheme === 'system') {
    nativeTheme.themeSource = 'system';
  } else {
    nativeTheme.themeSource = 'dark';
  }

  // Update YouTube preferences and cookies dynamically
  try {
    const theaterEnabled = storage.getYoutubeTheaterMode();
    const isThemeDark = (currentTheme === 'dark' || currentTheme === 'dark-oled' || (currentTheme === 'system' && nativeTheme.shouldUseDarkColors));
    const effectiveWebDark = isWebsiteDark && isThemeDark;
    const f6Flag = effectiveWebDark ? '400' : '0';
    const prefValue = theaterEnabled ? `f6=${f6Flag}&wide=1` : `f6=${f6Flag}&wide=0`;

    if (app.isReady() && session.defaultSession && session.defaultSession.cookies) {
      session.defaultSession.cookies.set({
        url: 'https://www.youtube.com',
        name: 'PREF',
        value: prefValue,
        domain: '.youtube.com',
        path: '/',
        expirationDate: Math.floor(Date.now() / 1000) + 315360000
      }).catch(() => {});

      session.defaultSession.cookies.set({
        url: 'https://www.youtube.com',
        name: 'theme',
        value: effectiveWebDark ? '2' : '1',
        domain: '.youtube.com',
        path: '/',
        expirationDate: Math.floor(Date.now() / 1000) + 315360000
      }).catch(() => {});
    }
  } catch (e) {}
}

global.applyThemeSource = applyThemeSource;
applyThemeSource();

nativeTheme.on('updated', () => {
  const currentTheme = storage.getTheme();
  if (currentTheme === 'system') {
    applyThemeSource('system');
    BrowserWindow.getAllWindows().forEach(win => {
      if (!win.isDestroyed()) {
        win.webContents.send('theme-changed', {
          theme: 'system',
          shouldUseDarkColors: nativeTheme.shouldUseDarkColors
        });
        if (win._viewManager && typeof win._viewManager.updateTheme === 'function') {
          win._viewManager.updateTheme('system');
        }
      }
    });
    if (viewManager && typeof viewManager.updateTheme === 'function') {
      viewManager.updateTheme('system');
    }
  }
});

// --- Global Crash & Process Resilience Handlers with File Logging ---
const logDir = path.join(app.getPath('userData'), 'logs');
try { if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true }); } catch (e) {}
const crashLogPath = path.join(logDir, 'browser_crash.log');

function logCrash(category, message, details = null) {
  try {
    const timestamp = new Date().toISOString();
    const entry = `[${timestamp}] [${category}] ${message}${details ? '\n' + (typeof details === 'object' ? JSON.stringify(details, null, 2) : details) : ''}\n\n`;
    fs.appendFileSync(crashLogPath, entry, 'utf8');
  } catch (e) {}
}

process.on('uncaughtException', (err) => {
  console.error('[Black hole Browser] Uncaught Exception:', err);
  logCrash('UNCAUGHT_EXCEPTION', err && err.stack ? err.stack : String(err));
});

process.on('unhandledRejection', (reason) => {
  console.warn('[Black hole Browser] Unhandled Rejection:', reason);
  logCrash('UNHANDLED_REJECTION', reason && reason.stack ? reason.stack : String(reason));
});

app.on('child-process-gone', (event, details) => {
  console.warn('[Black hole Browser] Child process exited:', details);
  if (details && details.reason !== 'clean-exit') {
    logCrash('CHILD_PROCESS_GONE', `Type: ${details.type}, Reason: ${details.reason}, ExitCode: ${details.exitCode}`, details);
  }
});

app.on('render-process-gone', (event, webContents, details) => {
  console.warn('[Black hole Browser] Render process exited:', details);
  if (details && details.reason !== 'clean-exit') {
    logCrash('RENDER_PROCESS_GONE', `Reason: ${details.reason}, ExitCode: ${details.exitCode}`, details);
  }
  // Auto-recover main browser shell if its UI renderer died
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents === webContents) {
    logCrash('MAIN_WINDOW_RECOVERY', 'Main UI renderer died, auto-reloading UI window');
    try { mainWindow.reload(); } catch (e) {}
  }
});

if (typeof app.on === 'function') {
  app.on('gpu-process-crashed', (event, killed) => {
    console.warn('[Black hole Browser] GPU process crashed, killed:', killed);
    logCrash('GPU_PROCESS_CRASHED', `killed: ${killed}`);
  });
}

// --- Remote debugging (dev) ---
if (process.argv.includes('--enable-cdp')) {
  app.commandLine.appendSwitch('remote-debugging-port', '9222');
}

// --- Performance & Chromium Optimization Switches ---
const initialBootSettings = storage.getSettings();
if (initialBootSettings && initialBootSettings.hardwareAcceleration === false) {
  app.disableHardwareAcceleration();
} else {
  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('enable-accelerated-video-decode');
  app.commandLine.appendSwitch('enable-accelerated-2d-canvas');
}
app.commandLine.appendSwitch('enable-features', 'OverlayScrollbar,ParallelDownloading,BackForwardCache');
// CRITICAL: Disable QUIC (HTTP/3 UDP) and Post-Quantum Kyber (ML-KEM) key exchange.
// In Russia, TSPU heavily throttles UDP port 443 on GoogleVideo IPs, and oversized Kyber ClientHello (3.5KB)
// breaks TLS desynchronization and gets blocked by TSPU. Disabling forces clean standard TLS 1.3 over TCP.
app.commandLine.appendSwitch('disable-quic');
app.commandLine.appendSwitch('disable-features', 'MediaRouter,DialMediaRouteProvider,PostQuantumKyber,PostQuantumKeyAgreement,X25519Kyber768,X25519Kyber768Draft00,FedCm');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');
// Chromium native background timer throttling is preserved: drastically cuts CPU/RAM when Alt-Tabbed
app.commandLine.appendSwitch('enable-background-thread-pool');
app.commandLine.appendSwitch('allow-insecure-localhost', 'true');
app.commandLine.appendSwitch('js-flags', '--expose-gc');

// Intelligent Per-Tab Process Priority & Gaming CPU Scheduler
const os = require('os');

function applyProcessPriority(isForeground) {
  try {
    const settings = storage.getSettings();
    if (settings && settings.gameOptimizationEnabled === false) return;
    if (process.platform !== 'win32') return;

    // CRITICAL: NEVER deprioritize process.pid (Main process) or GPU/Audio/Utility child processes!
    // Lowering the Main process or GPU process to BELOW_NORMAL causes the GPU watchdog to time out
    // and causes IPC heartbeat starvation.
    // Instead, keep active/audible tab renderers at PRIORITY_NORMAL so video/audio never stutters,
    // while lowering idle/non-audible tab renderers to PRIORITY_BELOW_NORMAL during Alt-Tab/gaming.
    if (typeof app.getAppMetrics === 'function') {
      const protectedTabPids = new Set();
      const windows = BrowserWindow.getAllWindows();
      for (const win of windows) {
        if (!win.isDestroyed() && win._viewManager && win._viewManager.tabs) {
          const activeId = win._viewManager.activeTabId;
          for (const [tabId, tab] of win._viewManager.tabs.entries()) {
            if (tab.view && tab.view.webContents && !tab.view.webContents.isDestroyed()) {
              const wc = tab.view.webContents;
              const isAudible = (typeof wc.isCurrentlyAudible === 'function' && wc.isCurrentlyAudible()) || Boolean(tab.isPlayingAudio);
              const isForegroundActiveTab = isForeground && (tabId === activeId);
              if (isAudible || isForegroundActiveTab) {
                try {
                  const osPid = typeof wc.getOSProcessId === 'function' ? wc.getOSProcessId() : 0;
                  if (osPid) protectedTabPids.add(osPid);
                } catch (_) {}
              }
            }
          }
        }
      }

      const metrics = app.getAppMetrics();
      for (const m of metrics) {
        // ONLY adjust Renderer/Tab processes, NEVER Main, GPU, Audio, or Utility!
        if (m && m.pid && m.pid !== process.pid && (m.type === 'Renderer' || m.type === 'Tab')) {
          const targetPriority = protectedTabPids.has(m.pid)
            ? os.constants.priority.PRIORITY_NORMAL
            : (isForeground ? os.constants.priority.PRIORITY_NORMAL : os.constants.priority.PRIORITY_BELOW_NORMAL);
          try {
            os.setPriority(m.pid, targetPriority);
          } catch (e) {}
        }
      }
    }
  } catch (e) {}
}

global.applyProcessPriority = applyProcessPriority;

let mainWindow = null;
let isAppFirstLaunch = true;
let cachedAppIcon = null;

function getAppIcon() {
  if (!cachedAppIcon) {
    cachedAppIcon = nativeImage.createFromPath(path.join(__dirname, '../../icon.png'));
  }
  return cachedAppIcon;
}

async function createWindow(options = {}) {
  const isIncognito = Boolean(options.isIncognito);
  const initialUrl = options.initialUrl;
  const initialTitle = options.initialTitle;
  const isSecondary = Boolean(options.isSecondaryWindow || initialUrl || !isAppFirstLaunch);
  const isFirstLaunch = isAppFirstLaunch && !isIncognito;
  isAppFirstLaunch = false;

  const appIcon = getAppIcon();

  const windowOptions = {
    width: options.width || 1280,
    height: options.height || 800,
    minWidth: 800,
    minHeight: 600,
    frame: false, // Custom sleek dark frameless titlebar
    backgroundColor: '#000000',
    icon: appIcon,
    show: false, // Show when ready to prevent white flash
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false, // needed for preload IPC communication with secure contextBridge
      additionalArguments: isIncognito ? ['--is-incognito=true'] : []
    }
  };

  if (options.x !== undefined && options.y !== undefined) {
    windowOptions.x = Math.max(0, Math.round(options.x));
    windowOptions.y = Math.max(0, Math.round(options.y));
  }

  const win = new BrowserWindow(windowOptions);

  win._isIncognito = isIncognito;

  // Create dedicated ViewManager for this window
  const vm = new viewManager.ViewManager(win, { isIncognito });
  win._viewManager = vm;

  let shouldStartDpiImmediately = false;

  if (!mainWindow && !isIncognito) {
    mainWindow = win;
    viewManager.setMainWindow(mainWindow);
    extensionManager.setMainWindow(mainWindow);
    popupManager.setMainWindow(mainWindow);
    adBlocker.init(mainWindow);
    updateManager.init(mainWindow);
  }

  // Create initial startup tab(s) immediately so WebContentsView loads in parallel with index.html
  if (isIncognito) {
    vm.createTab({
      url: initialUrl || 'eclipse://incognito',
      title: initialTitle || '',
      active: true
    });
  } else if (isSecondary || initialUrl) {
    if (initialUrl && /^https?:\/\//i.test(initialUrl)) {
      shouldStartDpiImmediately = true;
    }
    vm.createTab({
      url: initialUrl || 'eclipse://newtab',
      title: initialTitle || '',
      active: true
    });
  } else {
    const settings = storage.getSettings();
    const savedTabs = storage.getLastOpenTabs();
    const savedGroups = storage.getTabGroups();

    if (savedGroups && Array.isArray(savedGroups)) {
      for (const g of savedGroups) {
        vm.tabGroups.set(g.id, g);
      }
    }

    const launchUrl = initialUrl || defaultBrowser.getUrlFromArgs(process.argv);

    if (launchUrl) {
      shouldStartDpiImmediately = /^https?:\/\//i.test(launchUrl);
      vm.createTab({
        url: launchUrl,
        active: true
      });

      if (settings.restoreSessionOnStartup && savedTabs && savedTabs.length > 0) {
        for (const t of savedTabs) {
          vm.createTab({
            url: t.url,
            title: t.title,
            favicon: t.favicon,
            isPinned: t.isPinned,
            groupId: t.groupId,
            active: false,
            isSleeping: true
          });
        }
      }
    } else if (settings.restoreSessionOnStartup && savedTabs && savedTabs.length > 0) {
      const isNewTabUrl = (url) => {
        if (!url) return true;
        const u = url.toLowerCase();
        return u.startsWith('eclipse://newtab') ||
               u.startsWith('blackhole://newtab') ||
               u === 'about:blank' ||
               u.endsWith('newtab.html');
      };

      const openNewTab = settings.openNewTabOnStartup !== false;
      let targetActiveIndex = -1;

      if (openNewTab) {
        for (let i = savedTabs.length - 1; i >= 0; i--) {
          if (isNewTabUrl(savedTabs[i].url)) {
            targetActiveIndex = i;
            break;
          }
        }
      }

      if (openNewTab && targetActiveIndex !== -1) {
        for (let i = 0; i < savedTabs.length; i++) {
          const t = savedTabs[i];
          const isActive = (i === targetActiveIndex);
          vm.createTab({
            url: t.url,
            title: t.title,
            favicon: t.favicon,
            isPinned: t.isPinned,
            groupId: t.groupId,
            active: isActive,
            isSleeping: !isActive
          });
        }
      } else if (openNewTab && targetActiveIndex === -1) {
        for (const t of savedTabs) {
          vm.createTab({
            url: t.url,
            title: t.title,
            favicon: t.favicon,
            isPinned: t.isPinned,
            groupId: t.groupId,
            active: false,
            isSleeping: true
          });
        }
        vm.createTab({
          url: 'eclipse://newtab',
          active: true,
          isSleeping: false
        });
      } else {
        let isFirst = true;
        for (const t of savedTabs) {
          if (isFirst && t.url && /^https?:\/\//i.test(t.url)) {
            shouldStartDpiImmediately = true;
          }
          vm.createTab({
            url: t.url,
            title: t.title,
            favicon: t.favicon,
            isPinned: t.isPinned,
            groupId: t.groupId,
            active: isFirst,
            isSleeping: !isFirst
          });
          isFirst = false;
        }
      }
    } else {
      vm.createTab({
        url: 'eclipse://newtab',
        active: true
      });
    }
  }

  if (isFirstLaunch && shouldStartDpiImmediately) {
    dpiBypass.init().catch(() => {});
  }

  win.once('ready-to-show', () => {
    win.show();

    if (vm && typeof vm.scheduleSpareNewTabWarmup === 'function') {
      vm.scheduleSpareNewTabWarmup(450);
    }

    if (!isIncognito) {
      // Load extensions and background services asynchronously without blocking initial paint
      extensionManager.init().catch((err) => {
        console.warn('ExtensionManager background init error:', err && err.message);
      });
      if (isFirstLaunch && !shouldStartDpiImmediately) {
        setTimeout(() => {
          dpiBypass.init().catch(() => {});
        }, 200);
      }
    }
  });

  // Load the top browser UI shell
  await win.loadFile(path.join(__dirname, '../renderer/index.html'));

  win.on('blur', () => {
    setTimeout(() => {
      const anyFocused = BrowserWindow.getAllWindows().some(w => !w.isDestroyed() && w.isFocused());
      if (!anyFocused) {
        applyProcessPriority(false);
        BrowserWindow.getAllWindows().forEach(w => {
          if (!w.isDestroyed()) {
            try { w.webContents.send('window-focus-changed', false); } catch (_) {}
            if (w._viewManager && typeof w._viewManager.onWindowBackgroundState === 'function') {
              w._viewManager.onWindowBackgroundState(true);
            }
          }
        });
      }
    }, 350);
  });

  win.on('focus', () => {
    applyProcessPriority(true);
    try { win.webContents.send('window-focus-changed', true); } catch (_) {}
    if (win._viewManager && typeof win._viewManager.onWindowBackgroundState === 'function') {
      win._viewManager.onWindowBackgroundState(false);
    }
  });

  win.on('minimize', () => {
    applyProcessPriority(false);
    try { win.webContents.send('window-focus-changed', false); } catch (_) {}
    if (win._viewManager && typeof win._viewManager.setAllViewsMinimized === 'function') {
      win._viewManager.setAllViewsMinimized(true);
    }
    if (win._viewManager && typeof win._viewManager.onWindowBackgroundState === 'function') {
      win._viewManager.onWindowBackgroundState(true);
    }
  });

  win.on('restore', () => {
    applyProcessPriority(true);
    try { win.webContents.send('window-focus-changed', true); } catch (_) {}
    if (win._viewManager && typeof win._viewManager.setAllViewsMinimized === 'function') {
      win._viewManager.setAllViewsMinimized(false);
    }
    if (win._viewManager && typeof win._viewManager.onWindowBackgroundState === 'function') {
      win._viewManager.onWindowBackgroundState(false);
    }
  });

  win.on('close', () => {
    logCrash('WINDOW_CLOSE', `BrowserWindow ${win.id} close event fired`);
  });

  win.on('closed', () => {
    vm.cleanUp();
    if (win === mainWindow) {
      const remainingWindows = BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && w !== win && !w._isIncognito);
      mainWindow = remainingWindows[0] || null;
      if (mainWindow) {
        viewManager.setMainWindow(mainWindow);
        extensionManager.setMainWindow(mainWindow);
      }
    }
  });

  return win;
}

function createIncognitoWindow(initialUrl) {
  return createWindow({ isIncognito: true, initialUrl, isSecondaryWindow: true });
}

global.createBrowserWindow = createWindow;
global.createIncognitoWindow = createIncognitoWindow;

// Ensure single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine) => {
    const wins = BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && !w._isIncognito);
    const targetWin = mainWindow || wins[0];
    if (targetWin) {
      if (targetWin.isMinimized()) targetWin.restore();
      targetWin.focus();

      const externalUrl = defaultBrowser.getUrlFromArgs(commandLine);
      if (externalUrl) {
        const vm = targetWin._viewManager || viewManager;
        vm.createTab({
          url: externalUrl,
          active: true
        });
      }
    } else {
      const externalUrl = defaultBrowser.getUrlFromArgs(commandLine);
      createWindow({ initialUrl: externalUrl });
    }
  });

  app.whenReady().then(async () => {
    // Register Windows browser capabilities lazily in background after startup (never block cold start)
    setTimeout(() => {
      try {
        Promise.resolve(defaultBrowser.registerWindowsCapabilities()).catch(() => {});
      } catch (e) {}
    }, 3000);

    // Register custom protocol for internal browser pages (eclipse:// and blackhole://)
    const handleInternalProtocol = (request, callback) => {
      const url = request.url.replace(/^(?:eclipse|blackhole):\/\//i, '');
      const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase();
      if (cleanUrl === 'newtab' || cleanUrl === 'newtab.html') {
        return callback({ path: path.join(__dirname, '../renderer/newtab.html') });
      }
      if (cleanUrl === 'incognito' || cleanUrl === 'incognito.html') {
        return callback({ path: path.join(__dirname, '../renderer/incognito.html') });
      }
      if (cleanUrl === 'history' || cleanUrl === 'history.html') {
        return callback({ path: path.join(__dirname, '../renderer/history.html') });
      }
      if (cleanUrl === 'downloads' || cleanUrl === 'downloads.html') {
        return callback({ path: path.join(__dirname, '../renderer/downloads.html') });
      }
      if (cleanUrl === 'settings' || cleanUrl === 'settings.html') {
        return callback({ path: path.join(__dirname, '../renderer/settings.html') });
      }
      return callback({ error: -6 }); // net::ERR_FILE_NOT_FOUND
    };

    protocol.registerFileProtocol('eclipse', handleInternalProtocol);
    protocol.registerFileProtocol('blackhole', handleInternalProtocol);

    const shouldUseGoogleAuthUA = (details) => {
      if (isGoogleAuthUrl(details.url)) return true;

      const targetHost = getUrlHost(details.url);
      if (
        targetHost === 'mail.google.com' ||
        targetHost === 'www.youtube.com' ||
        targetHost === 'chromewebstore.google.com'
      ) {
        return false;
      }

      if (details.resourceType === 'mainFrame') {
        return false;
      }

      let activeTabIsGoogleAuth = false;
      if (typeof details.webContentsId === 'number' && details.webContentsId > 0) {
        try {
          const wc = webContents.fromId(details.webContentsId);
          if (wc && !wc.isDestroyed()) {
            activeTabIsGoogleAuth = isGoogleAuthUrl(wc.getURL());
          }
        } catch (e) {}
      }

      const initiatorUrl = details.initiator || details.referrer || '';
      const initiatorHost = getUrlHost(initiatorUrl);
      if (isGoogleAuthHost(initiatorHost) || isGoogleAuthUrl(initiatorUrl) || activeTabIsGoogleAuth) {
        if (
          targetHost === 'google.com' || targetHost.endsWith('.google.com') ||
          /^google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(targetHost) ||
          /\.google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(targetHost) ||
          targetHost === 'gstatic.com' || targetHost.endsWith('.gstatic.com') ||
          targetHost === 'googleusercontent.com' || targetHost.endsWith('.googleusercontent.com') ||
          targetHost === 'googleapis.com' || targetHost.endsWith('.googleapis.com') ||
          targetHost === 'withgoogle.com' || targetHost.endsWith('.withgoogle.com') ||
          targetHost === 'recaptcha.net' || targetHost.endsWith('.recaptcha.net') ||
          targetHost === 'ggpht.com' || targetHost.endsWith('.ggpht.com') ||
          targetHost === 'accounts.youtube.com'
        ) {
          return true;
        }
      }
      return false;
    };

    app.userAgentFallback = DEFAULT_CHROME_UA;
    session.defaultSession.setUserAgent(DEFAULT_CHROME_UA, DEFAULT_ACCEPT_LANGUAGES);

    const setupSessionHeaders = (targetSession) => {
      if (!targetSession || !targetSession.webRequest) return;
      targetSession.webRequest.onBeforeSendHeaders((details, callback) => {
        const requestHeaders = details.requestHeaders || {};

        if (shouldUseGoogleAuthUA(details)) {
          // Google Sign-In rejects desktop Chrome/Firefox Electron binaries with rrk=46 ("browser may not be secure");
          // Android Chrome mobile UA without desktop sec-ch-ua Client Hints passes BotGuard cleanly.
          requestHeaders['User-Agent'] = GOOGLE_AUTH_UA;
          for (const key of Object.keys(requestHeaders)) {
            if (key.toLowerCase().startsWith('sec-ch-ua')) {
              delete requestHeaders[key];
            }
          }
        } else {
          // Leave genuine Chromium 130 User-Agent and Client Hints untouched so HTTP headers match JS navigator.userAgentData.
          // Only fill defaults if missing.
          if (!requestHeaders['User-Agent']) {
            requestHeaders['User-Agent'] = DEFAULT_CHROME_UA;
          }
        }

        // 3. Ensure Accept-Language header is present with valid RFC q-values
        if (!requestHeaders['Accept-Language']) {
          requestHeaders['Accept-Language'] = DEFAULT_ACCEPT_LANGUAGE_HEADER;
        }

        callback({ requestHeaders });
      });

      targetSession.setPermissionRequestHandler((webContents, permission, callback) => {
        const allowed = [
          'media',
          'geolocation',
          'notifications',
          'midi',
          'clipboard-read',
          'clipboard-sanitized-write',
          'fullscreen',
          'pointerLock',
          'mediaKeySystem',
          'display-capture'
        ];
        callback(allowed.includes(permission));
      });

      targetSession.setPermissionCheckHandler(() => true);
    };

    // Configure both default session and incognito in-memory session
    setupSessionHeaders(session.defaultSession);
    const incognitoSession = session.fromPartition('incognito');
    incognitoSession.setUserAgent(DEFAULT_CHROME_UA, DEFAULT_ACCEPT_LANGUAGES);
    setupSessionHeaders(incognitoSession);

    // Apply theme settings and configure YouTube cookies
    applyThemeSource();

    // Universal Download Manager & CRX Auto-installer
    downloadManager.setupSessionDownloads(session.defaultSession);
    try {
      downloadManager.setupSessionDownloads(session.fromPartition('incognito'));
    } catch (e) {}

    // Apply Secure DNS (DNS-over-HTTPS) settings
    global.applyDnsSettings = () => dnsManager.applyDnsSettings(storage.getSettings());
    global.applyDnsSettings();

    // Handle certificate errors gracefully
    app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
      event.preventDefault();
      callback(true);
    });

    // Initialize global IPC handlers
    setupIpcHandlers(null);

    await createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
