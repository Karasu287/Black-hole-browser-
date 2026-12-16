const fs = require('fs');
const path = require('path');
const { session, BrowserWindow, Menu, MenuItem } = require('electron');
const AdmZip = require('adm-zip');
const storage = require('./storage');

const EXTENSION_COMPATIBILITY_POLYFILL = `// Eclipse Extension Compatibility Polyfill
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

    // 7. Prevent developer mode error on userScripts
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
    const manifestPath = path.join(dirPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) return;
    const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(manifestRaw);

    const patchFile = (filePath) => {
      if (!fs.existsSync(filePath)) return;
      let content = fs.readFileSync(filePath, 'utf8');
      if (content.includes('// Eclipse Extension Compatibility Polyfill')) return;
      content = content.replace(/\/\/ Eclipse Extension [^\n]+\n[\s\S]*?\n\(\)\);\n?/g, '');
      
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

    // 2. Patch content scripts
    if (Array.isArray(manifest.content_scripts)) {
      for (const cs of manifest.content_scripts) {
        if (Array.isArray(cs.js)) {
          for (const jsFile of cs.js) {
            patchFile(path.join(dirPath, jsFile));
          }
        }
      }
    }

    // 3. Patch scripts in common folders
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
  } catch (err) {
    console.warn('Failed to apply compatibility polyfill to extension at', dirPath, err.message);
  }
}

class ExtensionManager {
  constructor() {
    this.loadedExtensions = new Map(); // id -> Extension Object
    this.popupWindow = null;
    this.mainWindow = null;
  }

  setMainWindow(window) {
    this.mainWindow = window;
  }

  async init() {
    const saved = storage.getExtensions();
    const loadedPaths = new Set();

    // 1. Load saved enabled extensions
    for (const ext of saved) {
      if (ext.enabled && fs.existsSync(ext.path)) {
        try {
          await this.loadExtensionFromPath(ext.path, false);
          loadedPaths.add(path.normalize(ext.path));
        } catch (e) {
          console.warn(`Could not load extension at ${ext.path}:`, e.message);
        }
      }
    }

    // 2. Auto-discover any extension folders in installed_extensions
    if (fs.existsSync(storage.extensionsDir)) {
      try {
        const extFolders = fs.readdirSync(storage.extensionsDir);
        for (const f of extFolders) {
          const folderPath = path.join(storage.extensionsDir, f);
          const manifestPath = path.join(folderPath, 'manifest.json');
          if (fs.existsSync(manifestPath) && !loadedPaths.has(path.normalize(folderPath))) {
            try {
              await this.loadExtensionFromPath(folderPath, true);
              loadedPaths.add(path.normalize(folderPath));
            } catch (err) {
              console.warn('Could not auto-load extension folder:', f, err.message);
            }
          }
        }
      } catch (err) {
        console.warn('Failed scanning extensions directory:', err);
      }
    }

    // 3. If first run and no extensions exist, load default dark enhancer
    if (this.loadedExtensions.size === 0 && saved.length === 0) {
      const defaultExtPath = path.join(__dirname, '../../default-extensions/dark-enhancer');
      if (fs.existsSync(defaultExtPath)) {
        try {
          await this.loadExtensionFromPath(defaultExtPath, true);
        } catch (e) {
          console.warn('Could not load default extension:', e.message);
        }
      }
    }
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

  async loadExtensionFromPath(dirPath, saveToStorage = true) {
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

    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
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

  openExtensionPopup(extensionId, anchorBounds) {
    const ext = this.loadedExtensions.get(extensionId);
    if (!ext || !ext.info.hasPopup) return;

    if (this.popupWindow && !this.popupWindow.isDestroyed()) {
      this.popupWindow.close();
      this.popupWindow = null;
    }

    const relPath = path.relative(ext.info.path, ext.info.popupPath).replace(/\\/g, '/');
    const popupUrl = `chrome-extension://${extensionId}/${relPath}`;
    const mainBounds = this.mainWindow.getBounds();

    const popupWidth = 380;
    const popupHeight = 480;
    const popupX = Math.max(0, Math.round(mainBounds.x + (anchorBounds.x || 300) - popupWidth + (anchorBounds.width || 30)));
    const popupY = Math.round(mainBounds.y + (anchorBounds.y || 70) + (anchorBounds.height || 30) + 4);

    this.popupWindow = new BrowserWindow({
      width: popupWidth,
      height: popupHeight,
      x: popupX,
      y: popupY,
      frame: false,
      resizable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      parent: this.mainWindow,
      backgroundColor: '#12141a',
      webPreferences: {
        session: session.defaultSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false
      }
    });

    this.popupWindow.loadURL(popupUrl).catch(e => {
      console.warn('Failed to load extension popup URL:', e.message);
    });

    this.popupWindow.on('blur', () => {
      if (this.popupWindow && !this.popupWindow.isDestroyed()) {
        this.popupWindow.close();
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
