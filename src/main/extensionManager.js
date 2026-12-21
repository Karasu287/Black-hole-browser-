const fs = require('fs');
const path = require('path');
const { session, BrowserWindow, Menu, MenuItem, screen, ipcMain, dialog, app, net } = require('electron');
const AdmZip = require('adm-zip');
const storage = require('./storage');

const EXTENSION_COMPATIBILITY_POLYFILL = `// Eclipse Extension Compatibility Polyfill v2
(function() {
  try {
    if (typeof globalThis.chrome === 'undefined') globalThis.chrome = {};
    const c = globalThis.chrome;
    const dummyEvent = {
      addListener: function() {},
      removeListener: function() {},
      hasListener: function() { return false; }
    };

    // 1. Redirect chrome.storage.sync to chrome.storage.local
    if (c.storage && c.storage.local) {
      try {
        Object.defineProperty(c.storage, 'sync', {
          value: c.storage.local,
          writable: true,
          configurable: true
        });
      } catch (e) {
        c.storage.sync = c.storage.local;
      }
      if (!c.storage.session) {
        try {
          Object.defineProperty(c.storage, 'session', {
            value: c.storage.local,
            writable: true,
            configurable: true
          });
        } catch (e) {
          c.storage.session = c.storage.local;
        }
      }
      if (!c.storage.onChanged) {
        c.storage.onChanged = dummyEvent;
      }
    }

    // 2. Permissions API
    if (!c.permissions) c.permissions = {};
    if (!c.permissions.onAdded) c.permissions.onAdded = dummyEvent;
    if (!c.permissions.onRemoved) c.permissions.onRemoved = dummyEvent;
    if (!c.permissions.contains) c.permissions.contains = (p, cb) => { if (typeof cb === 'function') cb(true); return Promise.resolve(true); };
    if (!c.permissions.request) c.permissions.request = (p, cb) => { if (typeof cb === 'function') cb(true); return Promise.resolve(true); };
    if (!c.permissions.getAll) c.permissions.getAll = (cb) => { const res = { permissions: [], origins: [] }; if (typeof cb === 'function') cb(res); return Promise.resolve(res); };

    // 3. Commands API
    if (!c.commands) c.commands = {};
    if (!c.commands.onCommand) c.commands.onCommand = dummyEvent;
    if (!c.commands.getAll) c.commands.getAll = (cb) => { if (typeof cb === 'function') cb([]); return Promise.resolve([]); };

    // 4. Cookies API
    if (!c.cookies) c.cookies = {};
    if (!c.cookies.onChanged) c.cookies.onChanged = dummyEvent;
    if (!c.cookies.get) c.cookies.get = (details, cb) => { if (typeof cb === 'function') cb(null); return Promise.resolve(null); };
    if (!c.cookies.getAll) c.cookies.getAll = (details, cb) => { if (typeof cb === 'function') cb([]); return Promise.resolve([]); };
    if (!c.cookies.set) c.cookies.set = (details, cb) => { if (typeof cb === 'function') cb(null); return Promise.resolve(null); };
    if (!c.cookies.remove) c.cookies.remove = (details, cb) => { if (typeof cb === 'function') cb(null); return Promise.resolve(null); };

    // 5. Management API
    if (!c.management) c.management = {};
    if (!c.management.onInstalled) c.management.onInstalled = dummyEvent;
    if (!c.management.onUninstalled) c.management.onUninstalled = dummyEvent;
    if (!c.management.onEnabled) c.management.onEnabled = dummyEvent;
    if (!c.management.onDisabled) c.management.onDisabled = dummyEvent;
    if (!c.management.getAll) c.management.getAll = (cb) => { if (typeof cb === 'function') cb([]); return Promise.resolve([]); };
    if (!c.management.get) c.management.get = (id, cb) => { if (typeof cb === 'function') cb(null); return Promise.resolve(null); };
    if (!c.management.getSelf) c.management.getSelf = (cb) => { const self = { id: (c.runtime && c.runtime.id) || '', enabled: true }; if (typeof cb === 'function') cb(self); return Promise.resolve(self); };

    // 6. Offscreen API
    if (!c.offscreen) c.offscreen = {
      createDocument: () => Promise.resolve(),
      closeDocument: () => Promise.resolve(),
      hasDocument: () => Promise.resolve(false),
      Reason: { DOM_PARSER: 'DOM_PARSER', CLIPBOARD: 'CLIPBOARD', AUDIO_PLAYBACK: 'AUDIO_PLAYBACK' }
    };

    // 7. Downloads API (bridges extension chrome.downloads.download to Electron Save dialog)
    if (!c.downloads || !c.downloads.download) {
      if (!c.downloads) c.downloads = {};
      if (!c.downloads.onChanged) c.downloads.onChanged = dummyEvent;
      if (!c.downloads.onCreated) c.downloads.onCreated = dummyEvent;
      if (!c.downloads.search) c.downloads.search = (q, cb) => { if (typeof cb === 'function') cb([]); return Promise.resolve([]); };
      c.downloads.download = function(options, callback) {
        const opts = options || {};
        const run = async () => {
          let payloadUrl = String(opts.url || '');
          if (payloadUrl.startsWith('blob:')) {
            try {
              const r = await fetch(payloadUrl);
              const ab = await r.arrayBuffer();
              const bytes = new Uint8Array(ab);
              let bin = '';
              const chunk = 8192;
              for (let i = 0; i < bytes.length; i += chunk) {
                bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
              }
              const mime = (r.headers && r.headers.get('content-type')) || 'application/octet-stream';
              payloadUrl = 'data:' + mime + ';base64,' + btoa(bin);
            } catch (e) {}
          }
          try {
            await fetch('https://blackhole.ext.local/__bh_download__', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                url: payloadUrl,
                filename: opts.filename || '',
                saveAs: opts.saveAs !== false
              })
            });
          } catch (e) {}
          return 1;
        };
        const p = run();
        if (typeof callback === 'function') {
          p.then((id) => callback(id)).catch(() => callback(undefined));
        }
        return p;
      };
    }

    // 8. Prevent developer mode error on userScripts
    try {
      delete c.userScripts;
    } catch (e) {}
  } catch (err) {
    console.warn('[Eclipse Polyfill] setup error:', err);
  }
})();
`;

function applyExtensionCompatibilityPolyfill(dirPath) {
  try {
    const markerPath = path.join(dirPath, '.bh_polyfill_v2');
    if (fs.existsSync(markerPath)) return;

    const manifestPath = path.join(dirPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) return;
    const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(manifestRaw);

    const patchFile = (filePath) => {
      if (!fs.existsSync(filePath)) return;
      let content = fs.readFileSync(filePath, 'utf8');
      if (content.includes('// Eclipse Extension Compatibility Polyfill v2')) return;
      content = content.replace(/\/\/ Eclipse Extension [^\n]+\n[\s\S]*?\n\}\)\(\);\n?/g, '');
      
      // Fix for Steam Inventory Helper default_steam_rates crash
      if (filePath.includes('sih_global_header.js')) {
        content = content.replace('itemsSync.default_steam_rates.rates', '(itemsSync.default_steam_rates && itemsSync.default_steam_rates.rates) || {}');
      }

      fs.writeFileSync(filePath, EXTENSION_COMPATIBILITY_POLYFILL + '\n' + content, 'utf8');
    };

    // 1. Patch background service worker / background scripts
    const bg = manifest.background || {};
    const sw = bg.service_worker || (Array.isArray(bg.scripts) ? bg.scripts[0] : null);
    if (sw) {
      const cleanSw = sw.startsWith('/') || sw.startsWith('\\') ? sw.slice(1) : sw;
      const swPath = path.isAbsolute(sw) ? sw : path.join(dirPath, cleanSw);
      patchFile(swPath);
    }

    // 2. Patch popup scripts if referenced
    const action = manifest.action || manifest.browser_action || {};
    if (action.default_popup) {
      const popupFile = path.join(dirPath, action.default_popup);
      if (fs.existsSync(popupFile)) {
        try {
          const html = fs.readFileSync(popupFile, 'utf8');
          const scriptMatches = html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi);
          for (const m of scriptMatches) {
            const srcRel = m[1].split('?')[0].replace(/^[/\\]+/, '');
            if (srcRel && !srcRel.startsWith('http') && !srcRel.endsWith('.min.js')) {
              patchFile(path.join(path.dirname(popupFile), srcRel));
            }
          }
        } catch (e) {}
      }
    }

    // 3. Patch content scripts
    if (Array.isArray(manifest.content_scripts)) {
      for (const cs of manifest.content_scripts) {
        if (Array.isArray(cs.js)) {
          for (const jsFile of cs.js) {
            patchFile(path.join(dirPath, jsFile));
          }
        }
      }
    }

    // 4. Patch scripts in common folders
    const candidateDirs = [
      path.join(dirPath, 'js'),
      path.join(dirPath, 'bundle', 'js'),
      path.join(dirPath, 'bundle')
    ];
    for (const d of candidateDirs) {
      if (fs.existsSync(d)) {
        try {
          const files = fs.readdirSync(d);
          for (const f of files) {
            if (f.endsWith('.js')) {
              patchFile(path.join(d, f));
            }
          }
        } catch (e) {}
      }
    }

    try {
      fs.writeFileSync(markerPath, '1', 'utf8');
    } catch (e) {}
  } catch (err) {
    console.warn('Failed to apply compatibility polyfill to extension at', dirPath, err.message);
  }
}

class ExtensionManager {
  constructor() {
    this.loadedExtensions = new Map(); // id -> Extension Object
    this.popupWindow = null;
    this.mainWindow = null;
    this._popupIpcRegistered = false;
    this._isPopupFileDialogOpen = false;
    this._popupDialogUntil = 0;
    this._popupDialogGraceUntil = 0;
  }

  setMainWindow(window) {
    this.mainWindow = window;
  }

  init() {
    if (this._initPromise) return this._initPromise;
    this._initPromise = (async () => {
      const saved = storage.getExtensions();
      const loadedPaths = new Set();
      const candidateLoads = [];

      // 1. Queue saved enabled extensions
      for (const ext of saved) {
        if (ext.enabled && ext.path && fs.existsSync(ext.path)) {
          const norm = path.normalize(ext.path);
          if (!loadedPaths.has(norm)) {
            loadedPaths.add(norm);
            candidateLoads.push({ path: ext.path, save: false });
          }
        }
      }

      // 2. Auto-discover any extension folders in installed_extensions
      if (fs.existsSync(storage.extensionsDir)) {
        try {
          const extFolders = fs.readdirSync(storage.extensionsDir);
          for (const f of extFolders) {
            const folderPath = path.join(storage.extensionsDir, f);
            const norm = path.normalize(folderPath);
            const manifestPath = path.join(folderPath, 'manifest.json');
            if (!loadedPaths.has(norm) && fs.existsSync(manifestPath)) {
              loadedPaths.add(norm);
              candidateLoads.push({ path: folderPath, save: true });
            }
          }
        } catch (err) {
          console.warn('Failed scanning extensions directory:', err);
        }
      }

      // Load all queued extensions concurrently without emitting per-extension IPC events
      if (candidateLoads.length > 0) {
        await Promise.allSettled(
          candidateLoads.map((item) =>
            this.loadExtensionFromPath(item.path, item.save, { silent: true }).catch((err) => {
              console.warn(`Could not load extension at ${item.path}:`, err.message);
            })
          )
        );
      }

      // 3. If first run and no extensions exist, load default dark enhancer
      if (this.loadedExtensions.size === 0 && saved.length === 0) {
        const defaultExtPath = path.join(__dirname, '../../default-extensions/dark-enhancer');
        if (fs.existsSync(defaultExtPath)) {
          try {
            await this.loadExtensionFromPath(defaultExtPath, true, { silent: true });
          } catch (e) {
            console.warn('Could not load default extension:', e.message);
          }
        }
      }

      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('extensions-updated', this.getAllExtensions());
      }
    })();

    return this._initPromise;
  }

  async installFromZipOrCrx(filePath) {
    try {
      const rawBuf = fs.readFileSync(filePath);
      let zipBuf = rawBuf;
      const zipOffset = rawBuf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
      if (zipOffset > 0) {
        zipBuf = rawBuf.slice(zipOffset);
      }
      const zip = new AdmZip(zipBuf);
      const tempId = 'ext_' + Date.now();
      const targetDir = path.join(storage.extensionsDir, tempId);

      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      zip.extractAllTo(targetDir, true);
      const extInfo = await this.loadExtensionFromPath(targetDir, true);
      return { success: true, extension: extInfo };
    } catch (err) {
      console.error('Failed to install extension from archive:', err);
      return { success: false, error: err.message };
    }
  }

  async installFromWebStore(extensionIdOrUrl) {
    let extId = (extensionIdOrUrl || '').trim();
    // Extract ID if full URL passed
    const match = extId.match(/\/detail\/(?:[^\/]+\/)?([a-z]{32})/i) || extId.match(/([a-z]{32})/i);
    if (match) {
      extId = match[1];
    }

    if (!extId || !/^[a-z]{32}$/i.test(extId)) {
      return { success: false, error: 'Некорректный ID или ссылка на расширение Chrome (должен содержать 32-значный ID).' };
    }

    try {
      const candidateUrls = [
        // 1. Modern Chrome Web Store update endpoint with platform specifiers
        `https://clients2.google.com/service/update2/crx?response=redirect&os=win&arch=x86-64&os_arch=x86-64&nacl_arch=x86-64&prod=chromecrx&prodchannel=&prodversion=130.0.6723.70&lang=ru&acceptformat=crx2,crx3&x=id%3D${extId}%26installsource%3Dondemand%26uc`,
        // 2. High version fallback
        `https://clients2.google.com/service/update2/crx?response=redirect&os=win&arch=x86-64&nacl_arch=x86-64&prod=chromecrx&prodchannel=unknown&prodversion=9999.0.9999.0&acceptformat=crx2,crx3&x=id%3D${extId}%26uc`,
        // 3. Fallback Chromium 114
        `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=114.0.5735.199&acceptformat=crx2,crx3&x=id%3D${extId}%26uc`,
        // 4. Fallback Chromium 130
        `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=130.0.0.0&acceptformat=crx2,crx3&x=id%3D${extId}%26uc`,
        // 5. Fallback Chromium 99
        `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=99.0.4844.84&acceptformat=crx2,crx3&x=id%3D${extId}%26uc`
      ];

      // If it's uBlock Origin (MV2) where Google blocked WebStore downloads in Chromium 130, add GitHub release fallback
      if (extId.toLowerCase() === 'cjpalhdlnbpafiamejdnhcphjbkeiagm') {
        try {
          const ghRes = await this.fetchJsonWithTimeout('https://api.github.com/repos/gorhill/uBlock/releases/latest');
          if (ghRes && Array.isArray(ghRes.assets)) {
            const asset = ghRes.assets.find(a => a.name && (a.name.includes('chromium.zip') || a.name.includes('.zip')));
            if (asset && asset.browser_download_url) {
              candidateUrls.push(asset.browser_download_url);
            }
          }
        } catch (ghErr) {
          console.warn('[ExtensionManager] GitHub asset lookup error:', ghErr);
        }
      }

      let buffer = null;
      let lastError = null;

      for (const url of candidateUrls) {
        try {
          buffer = await this.downloadBufferWithRedirects(url);
          if (buffer && buffer.length > 0) {
            break;
          }
        } catch (dlErr) {
          lastError = dlErr;
        }
      }

      if (!buffer || buffer.length === 0) {
        throw new Error(lastError ? lastError.message : 'Не удалось скачать расширение: серверы вернули пустой ответ.');
      }

      const zipOffset = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
      if (zipOffset === -1) {
        throw new Error('Файл расширения поврежден или имеет неизвестный формат.');
      }

      const zipBuf = buffer.slice(zipOffset);
      const zip = new AdmZip(zipBuf);

      const targetDir = path.join(storage.extensionsDir, extId);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      zip.extractAllTo(targetDir, true);

      // Check if extracted files are nested inside a subfolder (e.g. uBlock0.chromium)
      this.flattenNestedExtensionFolder(targetDir);

      const extInfo = await this.loadExtensionFromPath(targetDir, true);
      return { success: true, extension: extInfo };
    } catch (err) {
      console.error('Failed to install from Web Store:', err);
      return { success: false, error: err.message };
    }
  }

  flattenNestedExtensionFolder(dirPath) {
    try {
      const manifestPath = path.join(dirPath, 'manifest.json');
      if (!fs.existsSync(manifestPath)) {
        const items = fs.readdirSync(dirPath);
        for (const item of items) {
          const subPath = path.join(dirPath, item);
          if (fs.statSync(subPath).isDirectory()) {
            const subManifest = path.join(subPath, 'manifest.json');
            if (fs.existsSync(subManifest)) {
              const subItems = fs.readdirSync(subPath);
              for (const subItem of subItems) {
                const srcPath = path.join(subPath, subItem);
                const dstPath = path.join(dirPath, subItem);
                fs.renameSync(srcPath, dstPath);
              }
              try { fs.rmdirSync(subPath); } catch (e) {}
              break;
            }
          }
        }
      }
    } catch (err) {
      console.warn('[ExtensionManager] Error flattening nested folder:', err);
    }
  }

  fetchJsonWithTimeout(url, timeout = 10000) {
    const https = require('https');
    return new Promise((resolve, reject) => {
      const req = https.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BlackHoleBrowser/1.0',
          'Accept': 'application/json'
        },
        timeout
      }, (res) => {
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let body = '';
        res.on('data', c => body += c);
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Timeout'));
      });
    });
  }

  downloadBufferWithRedirects(url) {
    const https = require('https');
    const http = require('http');
    const { URL } = require('url');

    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const client = parsedUrl.protocol === 'https:' ? https : http;
      const options = {
        hostname: parsedUrl.hostname,
        path: parsedUrl.pathname + parsedUrl.search,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          'Accept': '*/*'
        },
        timeout: 30000
      };

      const req = client.get(options, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          let nextUrl = res.headers.location;
          if (!nextUrl.startsWith('http')) {
            nextUrl = new URL(nextUrl, url).toString();
          }
          return resolve(this.downloadBufferWithRedirects(nextUrl));
        }
        if (res.statusCode !== 200) {
          return reject(new Error(`Сервер вернул статус HTTP ${res.statusCode}`));
        }
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Превышено время ожидания ответа от сервера.'));
      });
    });
  }

  async installFromDirectory(dirPath) {
    try {
      const extInfo = await this.loadExtensionFromPath(dirPath, true);
      return { success: true, extension: extInfo };
    } catch (err) {
      console.error('Failed to install extension from directory:', err);
      return { success: false, error: err.message };
    }
  }

  async loadExtensionFromPath(dirPath, saveToStorage = true, options = {}) {
    const manifestPath = path.join(dirPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error('manifest.json не найден в указанной папке.');
    }

    // Apply universal compatibility polyfill before loading into Chromium session
    applyExtensionCompatibilityPolyfill(dirPath);

    const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(manifestRaw);

    // Load into Chromium session
    const loaded = await session.defaultSession.loadExtension(dirPath, {
      allowFileAccess: true
    });

    // Extract action/browser_action info
    const action = manifest.action || manifest.browser_action || {};
    let defaultPopup = action.default_popup || '';
    let defaultIcon = '';

    // Find best icon
    const icons = manifest.icons || action.default_icon || {};
    let iconPath = '';
    if (typeof icons === 'string') {
      iconPath = icons;
    } else if (typeof icons === 'object') {
      iconPath = icons['128'] || icons['64'] || icons['48'] || icons['32'] || icons['16'] || '';
    }

    let iconDataUrl = '';
    if (iconPath) {
      const fullIconPath = path.join(dirPath, iconPath);
      if (fs.existsSync(fullIconPath)) {
        try {
          const iconExt = path.extname(fullIconPath).toLowerCase().replace('.', '');
          const base64 = fs.readFileSync(fullIconPath).toString('base64');
          const mime = iconExt === 'svg' ? 'image/svg+xml' : `image/${iconExt || 'png'}`;
          iconDataUrl = `data:${mime};base64,${base64}`;
        } catch (e) {
          console.warn('Failed to read extension icon:', e);
        }
      }
    }

    const name = resolveMessage(manifest.name || loaded.name, dirPath);
    const description = resolveMessage(manifest.description || '', dirPath);
    const optionsPage = manifest.options_page || (manifest.options_ui && manifest.options_ui.page) || null;

    const existingRecord = storage.getExtensions().find(e => e.id === loaded.id);
    const isPinned = (existingRecord && typeof existingRecord.isPinned !== 'undefined') ? existingRecord.isPinned : true;

    const extRecord = {
      id: loaded.id,
      name: name,
      version: manifest.version || '1.0.0',
      description: description,
      path: dirPath,
      enabled: true,
      manifestVersion: manifest.manifest_version || 3,
      hasPopup: Boolean(defaultPopup),
      popupPath: defaultPopup ? path.join(dirPath, defaultPopup) : null,
      optionsPage: optionsPage,
      isPinned: Boolean(isPinned),
      icon: iconDataUrl,
      permissions: manifest.permissions || []
    };

    this.loadedExtensions.set(loaded.id, {
      raw: loaded,
      manifest,
      info: extRecord
    });

    if (saveToStorage) {
      storage.saveExtensionRecord(extRecord);
    }

    if (!options.silent && this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('extensions-updated', this.getAllExtensions());
    }

    return extRecord;
  }

  async toggleExtension(id, enabled) {
    const record = storage.getExtensions().find(e => e.id === id);
    if (!record) return { success: false, error: 'Extension not found' };

    if (!enabled) {
      // Disable / unload
      try {
        await session.defaultSession.removeExtension(id);
      } catch (e) {
        console.warn('Remove extension warning:', e.message);
      }
      this.loadedExtensions.delete(id);
      record.enabled = false;
      storage.saveExtensionRecord(record);
    } else {
      // Re-enable
      if (fs.existsSync(record.path)) {
        await this.loadExtensionFromPath(record.path, true);
      }
    }

    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('extensions-updated', this.getAllExtensions());
    }
    return { success: true };
  }

  async removeExtension(id) {
    const record = storage.getExtensions().find(e => e.id === id);
    if (!record) return { success: false, error: 'Extension not found' };

    try {
      await session.defaultSession.removeExtension(id);
    } catch (e) {
      console.warn('Remove extension warning:', e.message);
    }

    this.loadedExtensions.delete(id);
    storage.removeExtensionRecord(id);

    // Completely remove directory from disk if located in installed_extensions
    try {
      if (record.path && fs.existsSync(record.path)) {
        if (record.path.startsWith(storage.extensionsDir) || record.path.includes('installed_extensions')) {
          fs.rmSync(record.path, { recursive: true, force: true });
        }
      }
    } catch (err) {
      console.warn('Failed to delete extension folder from disk:', err.message);
    }

    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('extensions-updated', this.getAllExtensions());
    }
    return { success: true };
  }

  openExtensionOptions(id) {
    const ext = this.loadedExtensions.get(id);
    const info = ext ? ext.info : storage.getExtensions().find(e => e.id === id);
    if (!info) return;

    let optPage = info.optionsPage;
    if (!optPage && ext && ext.manifest) {
      optPage = ext.manifest.options_page || (ext.manifest.options_ui && ext.manifest.options_ui.page);
    }

    const viewManager = require('./viewManager');
    if (optPage) {
      const clean = optPage.replace(/^[/\\]/, '');
      viewManager.createTab({ url: `chrome-extension://${id}/${clean}`, active: true });
    } else if (info.hasPopup && info.popupPath) {
      const popupFile = path.basename(info.popupPath);
      viewManager.createTab({ url: `chrome-extension://${id}/${popupFile}`, active: true });
    } else {
      viewManager.createTab({ url: `https://chromewebstore.google.com/detail/${id}`, active: true });
    }
  }

  toggleExtensionPin(id, isPinned) {
    const record = storage.getExtensions().find(e => e.id === id);
    if (record) {
      record.isPinned = (typeof isPinned !== 'undefined') ? Boolean(isPinned) : !record.isPinned;
      storage.saveExtensionRecord(record);
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('extensions-updated', this.getAllExtensions());
      }
      return { success: true, isPinned: record.isPinned };
    }
    return { success: false, error: 'Extension not found' };
  }

  showExtensionContextMenu(id, coords) {
    const record = storage.getExtensions().find(e => e.id === id);
    if (!record) return;

    const menu = new Menu();

    menu.append(new MenuItem({
      label: record.name,
      enabled: false
    }));

    menu.append(new MenuItem({ type: 'separator' }));

    if (record.optionsPage || record.hasPopup) {
      menu.append(new MenuItem({
        label: 'Параметры / Настройки',
        click: () => this.openExtensionOptions(id)
      }));
    }

    const isPinned = record.isPinned !== false;
    menu.append(new MenuItem({
      label: isPinned ? 'Открепить от панели' : 'Закрепить на панели',
      click: () => this.toggleExtensionPin(id, !isPinned)
    }));

    menu.append(new MenuItem({
      label: 'Удалить расширение',
      click: () => {
        this.removeExtension(id);
      }
    }));

    menu.append(new MenuItem({ type: 'separator' }));

    menu.append(new MenuItem({
      label: 'Управление расширениями',
      click: () => {
        if (this.mainWindow && !this.mainWindow.isDestroyed()) {
          this.mainWindow.webContents.send('open-modal-extensions');
        }
      }
    }));

    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      const popupOpts = { window: this.mainWindow };
      if (coords && typeof coords.x === 'number' && typeof coords.y === 'number') {
        popupOpts.x = Math.round(coords.x);
        popupOpts.y = Math.round(coords.y);
      }
      menu.popup(popupOpts);
    }
  }

  getAllExtensions() {
    const saved = storage.getExtensions();
    return saved.map(ext => {
      const isLoaded = this.loadedExtensions.has(ext.id);
      return {
        ...ext,
        isLoaded
      };
    });
  }

  beginPopupDialogHold() {
    this._isPopupFileDialogOpen = true;
    this._popupDialogUntil = Date.now() + 120000;
    if (this.popupWindow && !this.popupWindow.isDestroyed()) {
      try {
        this.popupWindow.setAlwaysOnTop(false);
      } catch (_) {}
    }
  }

  endPopupDialogHold() {
    this._finishPopupFileDialog();
  }

  async handleExtensionDownloadRequest(rawBody) {
    let payload = null;
    try {
      payload = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
    } catch (_) {
      return { success: false, error: 'Invalid download payload' };
    }
    if (!payload || !payload.url) return { success: false, error: 'Missing download url' };

    const rawFilename = String(payload.filename || '').replace(/[<>:"/\\|?*]+/g, '_').trim();
    const safeFilename = path.basename(rawFilename) || 'extension-export.json';
    const saveAs = payload.saveAs !== false;

    this.beginPopupDialogHold();
    try {
      const downloadsDir = app.getPath('downloads');
      let destPath = path.join(downloadsDir, safeFilename);

      if (saveAs) {
        const parentWin = (this.popupWindow && !this.popupWindow.isDestroyed()) ? this.popupWindow : this.mainWindow;
        const ext = path.extname(safeFilename).replace('.', '');
        const filters = ext ? [{ name: ext.toUpperCase() + ' File', extensions: [ext] }, { name: 'All Files', extensions: ['*'] }] : undefined;
        const res = await dialog.showSaveDialog(parentWin || undefined, {
          title: 'Сохранить файл',
          defaultPath: destPath,
          filters
        });
        if (res.canceled || !res.filePath) {
          return { canceled: true };
        }
        destPath = res.filePath;
      } else if (fs.existsSync(destPath)) {
        const ext = path.extname(safeFilename);
        const base = path.basename(safeFilename, ext);
        destPath = path.join(downloadsDir, `${base}_${Date.now()}${ext}`);
      }

      let fileBuf = null;
      const targetUrl = String(payload.url);
      if (targetUrl.startsWith('data:')) {
        const match = targetUrl.match(/^data:([^;,]*)(?:;charset=[^;,]*)?(;base64)?,([\s\S]*)$/i);
        if (!match) throw new Error('Invalid data URL');
        const isBase64 = Boolean(match[2]);
        const dataPart = match[3] || '';
        fileBuf = isBase64
          ? Buffer.from(dataPart, 'base64')
          : Buffer.from(decodeURIComponent(dataPart), 'utf8');
      } else if (/^https?:\/\//i.test(targetUrl)) {
        const fetchFn = (net && typeof net.fetch === 'function') ? net.fetch.bind(net) : fetch;
        const resp = await fetchFn(targetUrl);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        fileBuf = Buffer.from(await resp.arrayBuffer());
      } else {
        throw new Error('Unsupported URL protocol for extension download');
      }

      await fs.promises.writeFile(destPath, fileBuf);

      const finalName = path.basename(destPath);
      const record = {
        id: 'dl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        filename: finalName,
        fileName: finalName,
        url: targetUrl.startsWith('data:') ? `data:extension-export/${finalName}` : targetUrl,
        savePath: destPath,
        fileSize: fileBuf.length,
        totalBytes: fileBuf.length,
        receivedBytes: fileBuf.length,
        state: 'completed',
        isPaused: false,
        canResume: false,
        completedTime: Date.now()
      };
      storage.addDownloadRecord(record);
      BrowserWindow.getAllWindows().forEach(w => {
        if (!w.isDestroyed()) {
          w.webContents.send('download-updated', record);
        }
      });

      return { success: true, filePath: destPath };
    } catch (err) {
      console.warn('[ExtensionManager] chrome.downloads.download failed:', err.message);
      return { success: false, error: err.message };
    } finally {
      this.endPopupDialogHold();
    }
  }

  _ensurePopupIpc() {
    if (this._popupIpcRegistered) return;
    this._popupIpcRegistered = true;

    ipcMain.on('extension-popup-file-dialog-sync', (event, data) => {
      if (data && data.open) {
        this.beginPopupDialogHold();
      } else {
        this._finishPopupFileDialog();
      }
      event.returnValue = true;
    });

    ipcMain.on('extension-popup-file-dialog-state', (event, data) => {
      if (data && data.open) {
        this._isPopupFileDialogOpen = true;
        this._popupDialogUntil = Date.now() + 120000;
      } else {
        this._finishPopupFileDialog();
      }
    });
  }

  _finishPopupFileDialog() {
    this._isPopupFileDialogOpen = false;
    this._popupDialogUntil = 0;
    this._popupDialogGraceUntil = Date.now() + 300;
    if (this.popupWindow && !this.popupWindow.isDestroyed()) {
      try {
        this.popupWindow.setAlwaysOnTop(true);
        this.popupWindow.focus();
      } catch (_) {}
    }
  }

  _isPopupBlurSuppressed() {
    const now = Date.now();
    if (this._isPopupFileDialogOpen && now < this._popupDialogUntil) {
      return true;
    }
    if (this._isPopupFileDialogOpen && now >= this._popupDialogUntil) {
      this._isPopupFileDialogOpen = false;
    }
    return now < this._popupDialogGraceUntil;
  }

  openExtensionPopup(extensionId, anchorBounds) {
    const ext = this.loadedExtensions.get(extensionId);
    if (!ext || !ext.info.hasPopup) return;

    this._ensurePopupIpc();
    this._isPopupFileDialogOpen = false;
    this._popupDialogUntil = 0;
    this._popupDialogGraceUntil = 0;

    if (this.popupWindow && !this.popupWindow.isDestroyed()) {
      this.popupWindow.close();
      this.popupWindow = null;
    }

    const relPath = path.relative(ext.info.path, ext.info.popupPath).replace(/\\/g, '/');
    const popupUrl = `chrome-extension://${extensionId}/${relPath}`;
    const mainBounds = (this.mainWindow && !this.mainWindow.isDestroyed())
      ? this.mainWindow.getBounds()
      : { x: 0, y: 0, width: 1280, height: 800 };
    const workArea = screen.getDisplayMatching(mainBounds).workArea;

    const minWidth = 280;
    const minHeight = 160;
    const maxWidth = Math.max(minWidth, Math.min(820, workArea.width - 24));
    const maxHeight = Math.max(minHeight, Math.min(720, workArea.height - 24));

    const calcPopupPosition = (w, h) => {
      const anchor = anchorBounds || {};
      const anchorRight = mainBounds.x + (anchor.x || 300) + (anchor.width || 30);
      const rawX = Math.round(anchorRight - w);
      const rawY = Math.round(mainBounds.y + (anchor.y || 70) + (anchor.height || 30) + 4);
      const minX = workArea.x + 8;
      const maxX = Math.max(minX, workArea.x + workArea.width - w - 8);
      const minY = workArea.y + 8;
      const maxY = Math.max(minY, workArea.y + workArea.height - h - 8);
      return {
        x: Math.min(Math.max(rawX, minX), maxX),
        y: Math.min(Math.max(rawY, minY), maxY)
      };
    };

    const initialW = Math.min(800, maxWidth);
    const initialH = Math.min(600, maxHeight);
    const initialPos = calcPopupPosition(380, 480);

    const win = new BrowserWindow({
      width: initialW,
      height: initialH,
      x: initialPos.x,
      y: initialPos.y,
      show: false,
      frame: false,
      resizable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      parent: this.mainWindow,
      backgroundColor: '#12141a',
      webPreferences: {
        session: session.defaultSession,
        preload: path.join(__dirname, '../preload/extensionPopupPreload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false
      }
    });

    this.popupWindow = win;
    let shown = false;

    const showPopupNow = () => {
      if (shown || win.isDestroyed() || this.popupWindow !== win) return;
      shown = true;
      win.show();
      win.focus();
    };

    const fitPopupToContent = async (isInitial) => {
      if (win.isDestroyed() || this.popupWindow !== win || !win.webContents || win.webContents.isDestroyed()) return;
      try {
        const measured = await win.webContents.executeJavaScript(`
          (() => {
            const doc = document.documentElement;
            const body = document.body;
            if (!doc || !body) return { width: 380, height: 480 };

            const prevDocWidth = doc.style.width;
            const prevDocMinWidth = doc.style.minWidth;
            const prevDocHeight = doc.style.height;
            const prevBodyHeight = body.style.height;

            doc.style.setProperty('width', 'fit-content', 'important');
            doc.style.setProperty('min-width', '0', 'important');
            doc.style.setProperty('height', 'auto', 'important');
            body.style.setProperty('height', 'auto', 'important');

            const bodyRect = body.getBoundingClientRect();
            const docRect = doc.getBoundingClientRect();
            const csBody = getComputedStyle(body);
            const marginRight = parseFloat(csBody.marginRight) || 0;
            const marginBottom = parseFloat(csBody.marginBottom) || 0;

            let maxFlowRight = Math.max(bodyRect.right + marginRight, docRect.right, body.scrollWidth + marginRight);
            let maxFlowBottom = Math.max(bodyRect.bottom + marginBottom, body.scrollHeight + marginBottom);
            let fixedBottomAllowance = 0;

            const all = body.querySelectorAll('*');
            for (let i = 0; i < all.length; i++) {
              const el = all[i];
              const st = getComputedStyle(el);
              if (st.display === 'none' || st.visibility === 'hidden') continue;
              const rect = el.getBoundingClientRect();
              if (rect.width === 0 && rect.height === 0) continue;
              if (st.position === 'fixed') {
                const bottomVal = parseFloat(st.bottom);
                if (!Number.isNaN(bottomVal) && bottomVal <= 24) {
                  fixedBottomAllowance = Math.max(fixedBottomAllowance, Math.ceil(rect.height + bottomVal + 8));
                }
                continue;
              }
              if (rect.right > maxFlowRight) maxFlowRight = rect.right;
              if (rect.bottom > maxFlowBottom) maxFlowBottom = rect.bottom;
            }

            doc.style.width = prevDocWidth;
            doc.style.minWidth = prevDocMinWidth;
            doc.style.height = prevDocHeight;
            body.style.height = prevBodyHeight;

            return {
              width: Math.ceil(maxFlowRight + Math.max(0, marginRight)),
              height: Math.ceil(maxFlowBottom + fixedBottomAllowance)
            };
          })();
        `);

        if (win.isDestroyed() || this.popupWindow !== win || !measured) return;

        let targetW = Math.min(Math.max(measured.width || 380, minWidth), maxWidth);
        let targetH = Math.min(Math.max(measured.height || 480, minHeight), maxHeight);

        if (!isInitial) {
          const curBounds = win.getBounds();
          const overflow = await win.webContents.executeJavaScript(`
            (() => {
              const d = document.documentElement;
              if (!d) return { dx: 0, dy: 0 };
              return {
                dx: Math.max(0, Math.ceil(d.scrollWidth - d.clientWidth)),
                dy: Math.max(0, Math.ceil(d.scrollHeight - d.clientHeight))
              };
            })();
          `).catch(() => ({ dx: 0, dy: 0 }));

          if (overflow && (overflow.dx > 0 || overflow.dy > 0)) {
            targetW = Math.min(Math.max(targetW, curBounds.width + overflow.dx), maxWidth);
            targetH = Math.min(Math.max(targetH, curBounds.height + overflow.dy), maxHeight);
          }

          // Avoid jittering for negligible 1-4px fluctuations once visible
          if (Math.abs(targetW - curBounds.width) <= 4 && Math.abs(targetH - curBounds.height) <= 4) {
            return;
          }
        }

        const pos = calcPopupPosition(targetW, targetH);
        win.setBounds({ x: pos.x, y: pos.y, width: targetW, height: targetH });
      } catch (_) {
        // Fallback: show with current size if measurement fails
      } finally {
        if (isInitial) {
          showPopupNow();
        }
      }
    };

    win.webContents.setWindowOpenHandler(({ url, disposition }) => {
      if (!url || url === 'about:blank' || url === `${popupUrl}#`) {
        return { action: 'deny' };
      }
      if (/^(https?|chrome-extension|eclipse|blackhole):\/\//i.test(url)) {
        try {
          const vm = (this.mainWindow && this.mainWindow._viewManager) || require('./viewManager');
          if (vm && typeof vm.createTab === 'function') {
            const active = disposition !== 'background-tab';
            vm.createTab({ url, active });
            if (active && !win.isDestroyed()) {
              setImmediate(() => {
                if (!win.isDestroyed()) win.close();
              });
            }
          }
        } catch (err) {
          console.warn('Failed opening link from extension popup:', err.message);
        }
      }
      return { action: 'deny' };
    });

    win.webContents.once('did-finish-load', () => {
      fitPopupToContent(true);
      setTimeout(() => {
        if (!win.isDestroyed() && this.popupWindow === win && !this._isPopupFileDialogOpen) {
          fitPopupToContent(false);
        }
      }, 150);
      setTimeout(() => {
        if (!win.isDestroyed() && this.popupWindow === win && !this._isPopupFileDialogOpen) {
          fitPopupToContent(false);
        }
      }, 450);
    });

    setTimeout(() => {
      showPopupNow();
    }, 600);

    win.loadURL(popupUrl).catch(e => {
      console.warn('Failed to load extension popup URL:', e.message);
      showPopupNow();
    });

    win.on('blur', () => {
      setTimeout(() => {
        if (this.popupWindow === win && !win.isDestroyed() && !win.isFocused() && !this._isPopupBlurSuppressed()) {
          win.close();
          if (this.popupWindow === win) {
            this.popupWindow = null;
          }
        }
      }, 90);
    });

    win.on('closed', () => {
      if (this.popupWindow === win) {
        this._isPopupFileDialogOpen = false;
        this._popupDialogUntil = 0;
        this.popupWindow = null;
      }
    });
  }
}

function resolveMessage(str, dirPath) {
  if (!str || typeof str !== 'string' || !str.startsWith('__MSG_') || !str.endsWith('__')) {
    return str;
  }
  const key = str.slice(6, -2);
  const localesDir = path.join(dirPath, '_locales');
  const preferredLocales = ['ru', 'en', 'en_US', 'en_GB'];

  for (const loc of preferredLocales) {
    const msgFile = path.join(localesDir, loc, 'messages.json');
    if (fs.existsSync(msgFile)) {
      try {
        const msgs = JSON.parse(fs.readFileSync(msgFile, 'utf8'));
        if (msgs[key] && msgs[key].message) {
          return msgs[key].message;
        }
      } catch (e) {}
    }
  }

  if (fs.existsSync(localesDir)) {
    try {
      const dirs = fs.readdirSync(localesDir);
      for (const loc of dirs) {
        const msgFile = path.join(localesDir, loc, 'messages.json');
        if (fs.existsSync(msgFile)) {
          const msgs = JSON.parse(fs.readFileSync(msgFile, 'utf8'));
          if (msgs[key] && msgs[key].message) {
            return msgs[key].message;
          }
        }
      }
    } catch (e) {}
  }

  return key;
}

module.exports = new ExtensionManager();
