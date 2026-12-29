const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { app, nativeImage } = require('electron');

const MAX_CACHE_ENTRIES = 400;
const MAX_DOWNLOAD_BYTES = 256 * 1024;
const FETCH_TIMEOUT_MS = 6000;
const FAILED_RETRY_MS = 10 * 60 * 1000;

class FaviconCache {
  constructor() {
    const userData = (app && typeof app.getPath === 'function')
      ? app.getPath('userData')
      : path.join(process.env.APPDATA || process.env.HOME || '.', 'Black hole Browser');
    this.cacheDir = path.join(userData, 'favicon_cache');
    this.memCache = new Map(); // host -> dataUrl
    this.inFlight = new Map(); // host -> Promise<string|null>
    this.failedAt = new Map(); // host -> timestamp
    this._ensureDir();
  }

  _ensureDir() {
    try {
      if (!fs.existsSync(this.cacheDir)) {
        fs.mkdirSync(this.cacheDir, { recursive: true });
      }
    } catch (_) {}
  }

  getHost(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return null;
    if (!/^https?:\/\//i.test(urlStr)) return null;
    try {
      return new URL(urlStr).hostname.toLowerCase();
    } catch (_) {
      return null;
    }
  }

  _filePathForHost(host) {
    const hash = crypto.createHash('sha1').update(host).digest('hex');
    return path.join(this.cacheDir, `${hash}.png`);
  }

  // Instant sync lookup: memory -> disk
  getCachedSync(urlStr) {
    const host = this.getHost(urlStr);
    if (!host) return null;
    if (this.memCache.has(host)) return this.memCache.get(host);

    const fp = this._filePathForHost(host);
    try {
      if (fs.existsSync(fp)) {
        const buf = fs.readFileSync(fp);
        if (buf && buf.length > 32) {
          const dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
          this._setMem(host, dataUrl);
          return dataUrl;
        }
      }
    } catch (_) {}
    return null;
  }

  _setMem(host, dataUrl) {
    if (this.memCache.size >= MAX_CACHE_ENTRIES && !this.memCache.has(host)) {
      const oldestKey = this.memCache.keys().next().value;
      if (oldestKey) this.memCache.delete(oldestKey);
    }
    this.memCache.set(host, dataUrl);
  }

  _savePngBuffer(host, rawBuf) {
    if (!rawBuf || rawBuf.length < 16) return null;
    let pngBuf = null;
    try {
      const img = nativeImage.createFromBuffer(rawBuf);
      if (!img || img.isEmpty()) return null;
      const size = img.getSize();
      const target = (size.width > 32 || size.height > 32)
        ? img.resize({ width: 32, height: 32, quality: 'good' })
        : img;
      pngBuf = target.toPNG();
    } catch (_) {
      return null;
    }
    if (!pngBuf || pngBuf.length < 32) return null;

    try {
      this._ensureDir();
      fs.writeFileSync(this._filePathForHost(host), pngBuf);
    } catch (_) {}

    const dataUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;
    this._setMem(host, dataUrl);
    this.failedAt.delete(host);
    return dataUrl;
  }

  _downloadBuffer(targetUrl, redirects = 0) {
    return new Promise((resolve) => {
      if (!targetUrl || !/^https?:\/\//i.test(targetUrl) || redirects > 3) {
        return resolve(null);
      }
      let u;
      try { u = new URL(targetUrl); } catch (_) { return resolve(null); }
      const lib = u.protocol === 'http:' ? http : https;
      const req = lib.request({
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || (u.protocol === 'http:' ? 80 : 443),
        path: u.pathname + u.search,
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*,*/*;q=0.8'
        },
        timeout: FETCH_TIMEOUT_MS
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, targetUrl).toString();
          return this._downloadBuffer(nextUrl, redirects + 1).then(resolve);
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return resolve(null);
        }
        const ct = String(res.headers['content-type'] || '').toLowerCase();
        if (ct.includes('text/html') || ct.includes('application/json')) {
          res.resume();
          return resolve(null);
        }
        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > MAX_DOWNLOAD_BYTES) {
            req.destroy();
            return resolve(null);
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks)));
      });
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
      req.end();
    });
  }

  async resolveAndCache(pageUrl, candidateUrls = []) {
    const host = this.getHost(pageUrl);
    if (!host) return null;

    // 1. Check data: URL directly from Chromium event
    const list = Array.isArray(candidateUrls) ? candidateUrls.filter(Boolean) : [];
    for (const c of list) {
      if (typeof c === 'string' && c.startsWith('data:image/')) {
        try {
          const b64 = c.split(',')[1];
          if (b64) {
            const saved = this._savePngBuffer(host, Buffer.from(b64, 'base64'));
            if (saved) return saved;
          }
        } catch (_) {}
      }
    }

    // 2. Check existing cache
    const existing = this.getCachedSync(pageUrl);
    if (existing && list.length === 0) return existing;

    if (this.inFlight.has(host)) return this.inFlight.get(host);

    const failTs = this.failedAt.get(host);
    if (failTs && list.length === 0 && (Date.now() - failTs) < FAILED_RETRY_MS) {
      return null;
    }

    const urlsToTry = [...new Set([
      ...list.filter(u => typeof u === 'string' && /^https?:\/\//i.test(u)),
      `https://${host}/favicon.ico`
    ])];

    const promise = (async () => {
      for (const u of urlsToTry) {
        const buf = await this._downloadBuffer(u);
        if (buf) {
          const saved = this._savePngBuffer(host, buf);
          if (saved) return saved;
        }
      }
      this.failedAt.set(host, Date.now());
      return existing || null;
    })().finally(() => {
      this.inFlight.delete(host);
    });

    this.inFlight.set(host, promise);
    return promise;
  }
}

module.exports = new FaviconCache();
