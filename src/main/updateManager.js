const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
const { URL } = require('url');
const { spawn } = require('child_process');
const AdmZip = require('adm-zip');
const storage = require('./storage');
const dpiBypass = require('./dpiBypass');

class UpdateManager {
  constructor() {
    this.mainWindow = null;
    this.checkTimer = null;
    this.initialCheckTimer = null;
    this.zapretCheckTimer = null;
    this.zapretInitialTimer = null;
    this.isChecking = false;
    this.isDownloading = false;
    this.isCheckingZapret = false;
    this.isUpdatingZapret = false;
    this.latestUpdateInfo = null;
    this.latestZapretInfo = null;
    this.downloadedInstallerPath = null;
    
    // Default fallback feed URL (points to official GitHub repository)
    this.defaultFeedUrl = 'https://raw.githubusercontent.com/Karasu287/Black-hole-browser-/main/version.json';
    // Official Flowseal Zapret repository endpoints
    this.zapretApiUrl = 'https://api.github.com/repos/Flowseal/zapret-discord-youtube/releases/latest';
    this.zapretRawVersionUrl = 'https://raw.githubusercontent.com/Flowseal/zapret-discord-youtube/main/.service/version.txt';
    this.zapretRepoUrl = 'https://github.com/Flowseal/zapret-discord-youtube/releases';
  }

  init(mainWindow) {
    this.mainWindow = mainWindow;
    this.scheduleChecks();
  }

  setMainWindow(win) {
    this.mainWindow = win;
  }

  getCurrentVersion() {
    let raw = '';
    try {
      if (app && typeof app.getVersion === 'function') {
        const v = app.getVersion();
        if (v) raw = String(v);
      }
    } catch (e) {}

    if (!raw || !/^\d+\.\d+/.test(raw.trim())) {
      try {
        const pkgPath = path.join(__dirname, '../../package.json');
        if (fs.existsSync(pkgPath)) {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
          if (pkg.version) raw = String(pkg.version);
        }
      } catch (e) {}
    }

    const sanitized = String(raw || '1.15.1').replace(/[^0-9a-zA-Z._-]/g, '');
    return sanitized || '1.15.1';
  }

  getFeedUrl() {
    const settings = storage.getSettings();
    return (settings && settings.updateFeedUrl && settings.updateFeedUrl.trim()) 
      ? settings.updateFeedUrl.trim() 
      : this.defaultFeedUrl;
  }

  scheduleChecks() {
    if (this.initialCheckTimer) clearTimeout(this.initialCheckTimer);
    if (this.checkTimer) clearInterval(this.checkTimer);
    if (this.zapretInitialTimer) clearTimeout(this.zapretInitialTimer);
    if (this.zapretCheckTimer) clearInterval(this.zapretCheckTimer);

    // Initial background check 12 seconds after launch (non-blocking cold start)
    this.initialCheckTimer = setTimeout(() => {
      const settings = storage.getSettings();
      if (settings.autoCheckUpdates !== false) {
        this.checkForUpdates({ manual: false }).catch(err => {
          console.warn('[UpdateManager] Background check warning:', err.message);
        });
      }
    }, 12000);

    // Initial Flowseal Zapret GitHub check 18 seconds after launch
    this.zapretInitialTimer = setTimeout(() => {
      const settings = storage.getSettings();
      if (settings.autoUpdateZapret !== false) {
        this.checkZapretUpdates({ manual: false, autoInstall: true }).catch(err => {
          console.warn('[UpdateManager] Zapret background check warning:', err.message);
        });
      }
    }, 18000);

    // Periodic check every 4 hours
    this.checkTimer = setInterval(() => {
      const settings = storage.getSettings();
      if (settings.autoCheckUpdates !== false) {
        this.checkForUpdates({ manual: false }).catch(err => {
          console.warn('[UpdateManager] Periodic check warning:', err.message);
        });
      }
    }, 4 * 60 * 60 * 1000);

    // Periodic Zapret check every 6 hours
    this.zapretCheckTimer = setInterval(() => {
      const settings = storage.getSettings();
      if (settings.autoUpdateZapret !== false) {
        this.checkZapretUpdates({ manual: false, autoInstall: true }).catch(err => {
          console.warn('[UpdateManager] Zapret periodic check warning:', err.message);
        });
      }
    }, 6 * 60 * 60 * 1000);
  }

  // Robust Semver comparison: returns 1 if v1 > v2, -1 if v1 < v2, 0 if equal
  compareVersions(v1, v2) {
    if (!v1 && !v2) return 0;
    if (!v1) return -1;
    if (!v2) return 1;

    const clean = v => v.toString().trim().replace(/^[vV]/, '');
    const p1 = clean(v1).split('.').map(n => parseInt(n, 10) || 0);
    const p2 = clean(v2).split('.').map(n => parseInt(n, 10) || 0);
    const len = Math.max(p1.length, p2.length);

    for (let i = 0; i < len; i++) {
      const a = p1[i] || 0;
      const b = p2[i] || 0;
      if (a > b) return 1;
      if (a < b) return -1;
    }
    return 0;
  }

  // Network fetch with automatic redirect handling (up to 5 levels)
  fetchUrl(targetUrl, options = {}, redirectCount = 0) {
    return new Promise((resolve, reject) => {
      if (redirectCount > 5) {
        return reject(new Error('Слишком много перенаправлений (redirect loop)'));
      }

      let parsed;
      try {
        parsed = new URL(targetUrl);
      } catch (err) {
        return reject(new Error(`Некорректный URL: ${targetUrl}`));
      }

      const client = parsed.protocol === 'http:' ? http : https;
      const safeAgentVer = String(this.getCurrentVersion() || '1.15.1').replace(/[^\x21-\x7E]/g, '') || '1.15.1';
      const req = client.get(targetUrl, {
        headers: {
          'User-Agent': `BlackHoleBrowser/${safeAgentVer} (Windows NT 10.0; Win64; x64)`,
          'Accept': 'application/json, text/plain, */*',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache',
          ...(options.headers || {})
        },
        timeout: options.timeout || 12000
      }, (res) => {
        // Handle 3xx redirects
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const nextUrl = new URL(res.headers.location, targetUrl).toString();
          res.resume();
          return resolve(this.fetchUrl(nextUrl, options, redirectCount + 1));
        }

        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          if (res.statusCode === 404) {
            return reject(new Error('HTTP 404: Файл version.json не найден по указанному URL (манифест ещё не опубликован)'));
          }
          return reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage || 'Ошибка запроса'}`));
        }

        resolve(res);
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Время ожидания ответа сервера истекло (таймаут)'));
      });

      req.on('error', reject);
    });
  }

  async fetchJson(targetUrl) {
    const urlWithParam = targetUrl.includes('?') 
      ? `${targetUrl}&_t=${Date.now()}` 
      : `${targetUrl}?_t=${Date.now()}`;

    const res = await this.fetchUrl(urlWithParam);
    return new Promise((resolve, reject) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json);
        } catch (err) {
          reject(new Error('Некорректный формат ответа (ожидался JSON)'));
        }
      });
      res.on('error', reject);
    });
  }

  broadcast(channel, data) {
    const windows = BrowserWindow.getAllWindows();
    for (const win of windows) {
      if (!win.isDestroyed() && win.webContents) {
        win.webContents.send(channel, data);
      }
    }

    try {
      const popupManager = require('./popupManager');
      const ver = this.latestUpdateInfo?.newVersion || '';
      if (channel === 'update-download-progress' && data) {
        popupManager.updateMiniPanelState({
          version: ver,
          percent: data.percent || 0,
          mode: 'downloading',
          statusText: ver ? `Обновление v${ver}...` : 'Загрузка обновления...'
        });
      } else if (channel === 'update-download-complete') {
        popupManager.updateMiniPanelState({
          version: ver,
          percent: 100,
          mode: 'ready',
          statusText: 'Готово к установке'
        });
      } else if (channel === 'update-error') {
        popupManager.updateMiniPanelState({
          version: ver,
          percent: 0,
          mode: 'error',
          statusText: 'Ошибка загрузки'
        });
      }
    } catch (e) {}
  }

  async checkForUpdates(options = {}) {
    const { manual = false } = options;
    if (this.isChecking) {
      return { isChecking: true };
    }

    this.isChecking = true;
    const currentVersion = this.getCurrentVersion();
    const feedUrl = this.getFeedUrl();

    try {
      console.log(`[UpdateManager] Checking for updates at: ${feedUrl} (manual: ${manual})`);
      const manifest = await this.fetchJson(feedUrl);

      if (!manifest || !manifest.version) {
        throw new Error('Манифест обновлений не содержит поля "version"');
      }

      const isNewer = this.compareVersions(manifest.version, currentVersion) > 0;
      const settings = storage.getSettings();
      const isDismissed = settings.dismissedUpdateVersion === manifest.version;

      storage.updateSettings({ lastUpdateCheckTime: Date.now() });

      if (isNewer) {
        const updateInfo = {
          currentVersion,
          newVersion: manifest.version,
          releaseDate: manifest.releaseDate || '',
          title: manifest.title || `Black Hole Browser v${manifest.version}`,
          changelog: Array.isArray(manifest.changelog) 
            ? manifest.changelog 
            : (manifest.changelog ? [manifest.changelog] : []),
          downloadUrl: manifest.downloadUrl || '',
          pageUrl: manifest.pageUrl || manifest.releaseUrl || '',
          mandatory: Boolean(manifest.mandatory)
        };

        this.latestUpdateInfo = updateInfo;

        // If background auto-check and user previously dismissed this exact version, don't nag
        if (!manual && isDismissed && !manifest.mandatory) {
          console.log(`[UpdateManager] Version ${manifest.version} was previously dismissed by user.`);
          return { updateAvailable: false, dismissed: true, version: manifest.version };
        }

        // Notify UI in all windows
        this.broadcast('update-available', updateInfo);
        return { updateAvailable: true, ...updateInfo };
      } else {
        this.latestUpdateInfo = null;
        if (manual) {
          this.broadcast('update-not-available', { currentVersion });
        }
        return { updateAvailable: false, currentVersion };
      }
    } catch (err) {
      console.warn('[UpdateManager] Check failed:', err.message);
      if (manual) {
        this.broadcast('update-error', { error: err.message, currentVersion });
      }
      return { updateAvailable: false, error: err.message, currentVersion };
    } finally {
      this.isChecking = false;
    }
  }

  async downloadUpdate(targetDownloadUrl) {
    if (this.isDownloading) {
      return { isDownloading: true };
    }

    const url = targetDownloadUrl || (this.latestUpdateInfo && this.latestUpdateInfo.downloadUrl);
    if (!url) {
      throw new Error('Ссылка на загрузку обновления не указана');
    }

    this.isDownloading = true;

    try {
      const tempDir = app.getPath('temp');
      const ver = (this.latestUpdateInfo && this.latestUpdateInfo.newVersion) || 'latest';
      const fileName = `Black_Hole_Browser_Setup_v${ver}.exe`;
      const destPath = path.join(tempDir, fileName);

      console.log(`[UpdateManager] Starting download from ${url} to ${destPath}`);

      const res = await this.fetchUrl(url, { timeout: 120000 });
      const totalBytes = parseInt(res.headers['content-length'] || '0', 10);
      let transferredBytes = 0;
      let lastTime = Date.now();
      let lastTransferred = 0;
      let speed = 0;

      const fileStream = fs.createWriteStream(destPath);

      await new Promise((resolve, reject) => {
        res.on('data', (chunk) => {
          transferredBytes += chunk.length;
          const now = Date.now();
          if (now - lastTime >= 250) {
            const timeDiffSec = Math.max(0.01, (now - lastTime) / 1000);
            speed = Math.round((transferredBytes - lastTransferred) / timeDiffSec);
            lastTime = now;
            lastTransferred = transferredBytes;

            const percent = totalBytes > 0 
              ? Math.min(100, Math.round((transferredBytes / totalBytes) * 100)) 
              : 0;

            this.broadcast('update-download-progress', {
              percent,
              transferredBytes,
              totalBytes,
              speed
            });
          }
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close(() => {
            this.broadcast('update-download-progress', {
              percent: 100,
              transferredBytes,
              totalBytes: transferredBytes,
              speed: 0
            });
            resolve();
          });
        });

        res.on('error', (err) => {
          try { fileStream.close(); fs.unlinkSync(destPath); } catch (e) {}
          reject(err);
        });

        fileStream.on('error', (err) => {
          try { fileStream.close(); fs.unlinkSync(destPath); } catch (e) {}
          reject(err);
        });
      });

      this.downloadedInstallerPath = destPath;
      this.broadcast('update-download-complete', { installerPath: destPath });
      return { success: true, installerPath: destPath };
    } catch (err) {
      console.error('[UpdateManager] Download failed:', err);
      this.broadcast('update-error', { error: `Ошибка при загрузке: ${err.message}` });
      throw err;
    } finally {
      this.isDownloading = false;
    }
  }

  installUpdate(installerPath) {
    const targetPath = installerPath || this.downloadedInstallerPath;
    if (!targetPath || !fs.existsSync(targetPath)) {
      throw new Error('Файл установщика не найден на диске');
    }

    const args = ['--auto-update'];
    if (app.isPackaged) {
      const installDir = path.dirname(process.execPath);
      if (installDir && fs.existsSync(path.join(installDir, 'Black hole Browser.exe'))) {
        args.push(`--target-dir=${installDir}`);
      }
    }

    console.log(`[UpdateManager] Launching installer: ${targetPath}`, args);

    // Launch installer detached from browser with auto-update flag
    const child = spawn(targetPath, args, {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();

    // Close browser cleanly so files can be updated
    setTimeout(() => {
      app.quit();
    }, 400);

    return { success: true };
  }

  dismissUpdate(version) {
    if (version) {
      storage.updateSettings({ dismissedUpdateVersion: version });
    }
    return { success: true };
  }

  getVersionInfo() {
    const settings = storage.getSettings();
    return {
      currentVersion: this.getCurrentVersion(),
      autoCheckUpdates: settings.autoCheckUpdates !== false,
      updateFeedUrl: this.getFeedUrl(),
      defaultFeedUrl: this.defaultFeedUrl,
      lastUpdateCheckTime: settings.lastUpdateCheckTime || null,
      latestUpdateInfo: this.latestUpdateInfo,
      downloadedInstallerPath: this.downloadedInstallerPath
    };
  }

  saveUpdateSettings(newSettings = {}) {
    const updates = {};
    if (newSettings.autoCheckUpdates !== undefined) {
      updates.autoCheckUpdates = Boolean(newSettings.autoCheckUpdates);
    }
    if (newSettings.autoUpdateZapret !== undefined) {
      updates.autoUpdateZapret = Boolean(newSettings.autoUpdateZapret);
    }
    if (newSettings.updateFeedUrl !== undefined) {
      updates.updateFeedUrl = (newSettings.updateFeedUrl || '').trim();
    }
    const updated = storage.updateSettings(updates);
    return {
      autoCheckUpdates: updated.autoCheckUpdates !== false,
      autoUpdateZapret: updated.autoUpdateZapret !== false,
      updateFeedUrl: this.getFeedUrl()
    };
  }

  async fetchText(targetUrl) {
    const urlWithParam = targetUrl.includes('?')
      ? `${targetUrl}&_t=${Date.now()}`
      : `${targetUrl}?_t=${Date.now()}`;
    const res = await this.fetchUrl(urlWithParam);
    return new Promise((resolve, reject) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve(data));
      res.on('error', reject);
    });
  }

  async checkZapretUpdates(options = {}) {
    const { manual = false, autoInstall = false } = options;
    if (this.isCheckingZapret) {
      return { isChecking: true };
    }

    this.isCheckingZapret = true;
    const dirInfo = dpiBypass.getZapretDirInfo();
    const currentVersion = dirInfo.version || '0.0.0';

    try {
      let latestVersion = '';
      let downloadUrl = '';
      let pageUrl = this.zapretRepoUrl;
      let releaseDate = '';

      try {
        const release = await this.fetchJson(this.zapretApiUrl);
        if (release && release.tag_name) {
          latestVersion = String(release.tag_name).trim().replace(/^[vV]/, '');
          pageUrl = release.html_url || this.zapretRepoUrl;
          releaseDate = release.published_at || '';
          const assets = Array.isArray(release.assets) ? release.assets : [];
          const zipAsset = assets.find(a => a && /\.zip$/i.test(a.name || ''));
          if (zipAsset && zipAsset.browser_download_url) {
            downloadUrl = zipAsset.browser_download_url;
          }
        }
      } catch (apiErr) {
        console.warn('[UpdateManager] GitHub Releases API fallback to version.txt:', apiErr.message);
      }

      // Fallback to Flowseal raw .service/version.txt if API was rate-limited
      if (!latestVersion) {
        const rawVer = await this.fetchText(this.zapretRawVersionUrl);
        latestVersion = String(rawVer || '').trim().replace(/^[vV]/, '');
      }

      if (!latestVersion) {
        throw new Error('Не удалось определить версию Flowseal Zapret с GitHub');
      }

      if (!downloadUrl) {
        downloadUrl = `https://github.com/Flowseal/zapret-discord-youtube/releases/download/${latestVersion}/zapret-discord-youtube-${latestVersion}.zip`;
      }

      const updateAvailable = this.compareVersions(latestVersion, currentVersion) > 0;
      storage.updateSettings({ lastZapretUpdateCheckTime: Date.now() });

      const info = {
        currentVersion,
        latestVersion,
        updateAvailable,
        source: dirInfo.source,
        releaseDate,
        downloadUrl,
        pageUrl,
        lastCheckTime: Date.now()
      };

      this.latestZapretInfo = info;
      this.broadcast('zapret-update-status', info);

      if (updateAvailable && autoInstall && !this.isUpdatingZapret) {
        console.log(`[UpdateManager] Auto-updating Flowseal Zapret v${currentVersion} -> v${latestVersion}...`);
        await this.downloadAndInstallZapret(downloadUrl, latestVersion);
      }

      return this.latestZapretInfo;
    } catch (err) {
      console.warn('[UpdateManager] Zapret check failed:', err.message);
      const errResult = {
        currentVersion,
        source: dirInfo.source,
        error: err.message
      };
      if (manual) {
        this.broadcast('zapret-update-error', errResult);
      }
      return errResult;
    } finally {
      this.isCheckingZapret = false;
    }
  }

  copyDirectoryPreserveUserLists(srcDir, destDir, rootPrefix = '') {
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    const entries = fs.readdirSync(srcDir, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(srcDir, entry.name);
      const destPath = path.join(destDir, entry.name);
      const rel = rootPrefix ? `${rootPrefix}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        this.copyDirectoryPreserveUserLists(srcPath, destPath, rel);
      } else {
        // Preserve custom user domain/ip exclude/general files if user edited them
        if (/^lists\/.*-user\.txt$/i.test(rel) && fs.existsSync(destPath)) {
          try {
            const existing = fs.readFileSync(destPath, 'utf8').trim();
            if (existing.length > 0) continue;
          } catch (e) {}
        }
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }

  async downloadAndInstallZapret(targetUrl, targetVersion) {
    if (this.isUpdatingZapret) {
      return { isUpdating: true };
    }

    const url = targetUrl || (this.latestZapretInfo && this.latestZapretInfo.downloadUrl);
    const version = (targetVersion || (this.latestZapretInfo && this.latestZapretInfo.latestVersion) || '').replace(/^[vV]/, '');
    if (!url || !version) {
      throw new Error('Нет данных о релизе Flowseal Zapret для загрузки');
    }

    this.isUpdatingZapret = true;
    const tempDir = app.getPath('temp');
    const zipPath = path.join(tempDir, `flowseal_zapret_${version}.zip`);
    const extractDir = path.join(tempDir, `flowseal_zapret_extract_${Date.now()}`);

    try {
      this.broadcast('zapret-update-progress', { percent: 5, status: `Скачивание Flowseal Zapret v${version}...` });
      const res = await this.fetchUrl(url, { timeout: 60000 });
      const totalBytes = parseInt(res.headers['content-length'] || '0', 10);
      let transferredBytes = 0;

      const fileStream = fs.createWriteStream(zipPath);
      await new Promise((resolve, reject) => {
        res.on('data', (chunk) => {
          transferredBytes += chunk.length;
          const pct = totalBytes > 0 ? Math.min(75, Math.round((transferredBytes / totalBytes) * 75)) : 40;
          this.broadcast('zapret-update-progress', {
            percent: pct,
            status: `Скачивание Flowseal Zapret v${version}...`
          });
        });
        res.pipe(fileStream);
        fileStream.on('finish', () => fileStream.close(resolve));
        res.on('error', reject);
        fileStream.on('error', reject);
      });

      this.broadcast('zapret-update-progress', { percent: 82, status: 'Распаковка компонентов Zapret...' });
      const zip = new AdmZip(zipPath);
      zip.extractAllTo(extractDir, true);

      // Locate root inside extracted archive (either top-level or single nested subfolder)
      let zapretRoot = extractDir;
      const hasBinAtRoot = fs.existsSync(path.join(extractDir, 'bin', 'winws2.exe')) || fs.existsSync(path.join(extractDir, 'bin', 'winws.exe'));
      if (!hasBinAtRoot) {
        const subDirs = fs.readdirSync(extractDir, { withFileTypes: true }).filter(d => d.isDirectory());
        for (const sub of subDirs) {
          const candidate = path.join(extractDir, sub.name);
          if (fs.existsSync(path.join(candidate, 'bin', 'winws2.exe')) || fs.existsSync(path.join(candidate, 'bin', 'winws.exe'))) {
            zapretRoot = candidate;
            break;
          }
        }
      }

      if (!fs.existsSync(path.join(zapretRoot, 'bin', 'winws2.exe')) && !fs.existsSync(path.join(zapretRoot, 'bin', 'winws.exe'))) {
        throw new Error('В архиве не найдены файлы winws2.exe / winws.exe');
      }

      this.broadcast('zapret-update-progress', { percent: 90, status: 'Установка новой версии...' });
      dpiBypass.prepareForUpdate();

      const userZapretDir = dpiBypass.getUserZapretDir();
      this.copyDirectoryPreserveUserLists(zapretRoot, userZapretDir);
      fs.writeFileSync(path.join(userZapretDir, 'version.txt'), version, 'utf8');

      this.broadcast('zapret-update-progress', { percent: 96, status: 'Перезапуск встроенного обхода...' });
      const dpiStatus = await dpiBypass.reloadAfterUpdate();

      this.latestZapretInfo = {
        currentVersion: version,
        latestVersion: version,
        updateAvailable: false,
        source: 'github-update',
        pageUrl: (this.latestZapretInfo && this.latestZapretInfo.pageUrl) || this.zapretRepoUrl,
        lastCheckTime: Date.now()
      };

      this.broadcast('zapret-update-complete', {
        version,
        dpiStatus,
        info: this.latestZapretInfo
      });
      this.broadcast('zapret-update-status', this.latestZapretInfo);

      return { success: true, version, info: this.latestZapretInfo };
    } catch (err) {
      console.error('[UpdateManager] Zapret update failed:', err);
      this.broadcast('zapret-update-error', { error: err.message });
      throw err;
    } finally {
      this.isUpdatingZapret = false;
      try { if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath); } catch (e) {}
      try { if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true }); } catch (e) {}
    }
  }

  getZapretInfo() {
    const settings = storage.getSettings();
    const dirInfo = dpiBypass.getZapretDirInfo();
    return {
      currentVersion: dirInfo.version,
      source: dirInfo.source,
      autoUpdateZapret: settings.autoUpdateZapret !== false,
      lastCheckTime: settings.lastZapretUpdateCheckTime || null,
      latestInfo: this.latestZapretInfo,
      dpiStatus: dpiBypass.getStatus(),
      repoUrl: this.zapretRepoUrl
    };
  }
}

module.exports = new UpdateManager();
