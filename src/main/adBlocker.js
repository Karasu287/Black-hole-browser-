const { session, ipcMain, app, net } = require('electron');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const storage = require('./storage');
const { FILTER_SOURCES, httpsGetText, compileFilterLists } = require('./adblockParser');

const FILTER_UPDATE_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

class AdBlocker {
  constructor() {
    this.mainWindow = null;
    this.enabled = true;
    this.tabStats = new Map(); // tabWebContentsId -> count
    this.tabUrlMap = new Map(); // tabWebContentsId -> url
    this.totalBlocked = 0;
    this.steamUseAkamaiMirror = false;
    this._steamProbePromise = null;
    this._lastSteamProbeAt = 0;
    
    // Exact domains to block (fast Set lookup)
    this.blockedDomains = new Set([
      // Google Ads & DoubleClick
      'doubleclick.net', 'googleads.g.doubleclick.net', 'pagead2.googlesyndication.com',
      'adservice.google.com', 'googletagservices.com', 'googlesyndication.com',
      'www.googletagservices.com', 'partner.googleadservices.com', 'tpc.googlesyndication.com',
      'pagead2.googleadservices.com', 'admob.com', 'google-analytics.com', 'www.google-analytics.com',
      'analytics.google.com', 'stats.g.doubleclick.net', 'cm.g.doubleclick.net',

      // Yandex Direct, Metrika, AdFox, RSYA
      'an.yandex.ru', 'mc.yandex.ru', 'direct.yandex.ru', 'awaps.yandex.net', 'awaps.yandex.ru',
      'yabs.yandex.ru', 'adfox.ru', 'ads.adfox.ru', 'ext.adfox.ru', 'matchid.adfox.yandex.ru',
      'bs.yandex.ru', 'banners.adfox.ru', 'dsp.yandex.ru', 'clck.yandex.ru', 'fennec.yandex.ru',
      'yandexadexchange.net', 'adstat.yandex.ru', 'adfox.yandex.ru', 'ads.yandex.ru',
      'an.yandex.kz', 'an.yandex.by', 'an.yandex.uz', 'an.yandex.md', 'an.yandex.tj', 'an.yandex.az',
      'yabs.yandex.kz', 'yabs.yandex.by', 'yabs.yandex.uz',
      'direct.yandex.kz', 'direct.yandex.by',
      'mc.webvisor.com', 'mc.webvisor.org', 'mc.yandex.md', 'mc.yandex.by', 'mc.yandex.kz', 'mc.yandex.uz', 'mc.yandex.az',

      // Mail.ru / VK Ads
      'target.my.com', 'top-fwz1.mail.ru', 'ad.mail.ru', 'rs.mail.ru', 'video-ad.mail.ru',
      'mradx.net', 'ad.adriver.ru', 'adriver.ru', 'content.adriver.ru', 'ssp.adriver.ru', 'vk-portal.net',
      'adman.pro', 'adman.ru', 'mediax.ru', 'rbth.com', 'begun.ru',

      // Global Ad Networks & Exchangers
      'fuseplatform.net', 'cdn.fuseplatform.net', 'publift.com',
      'criteo.com', 'static.criteo.net', 'bidder.criteo.com',
      'taboola.com', 'cdn.taboola.com', 'trc.taboola.com',
      'outbrain.com', 'widgets.outbrain.com', 'log.outbrain.com',
      'popads.net', 'serve.popads.net',
      'adsterra.com', 'propellerads.com', 'propellerpush.com',
      'mgid.com', 'servserv.mgid.com', 'jsc.mgid.com',
      'exoclick.com', 'syndication.exoclick.com', 'ads.exoclick.com',
      'trafficjunky.com', 'trafficjunky.net', 'ads.trafficjunky.net',
      'clickadu.com', 'clickadu.net', 'adkeeper.co.uk', 'marketgid.com', 'recreativ.ru',
      'medianet.com', 'contextweb.com', 'adnxs.com', 'ib.adnxs.com',
      'rubiconproject.com', 'fastlane.rubiconproject.com',
      'pubmatic.com', 'ads.pubmatic.com', 'openx.net', 'us-u.openx.net',
      'casalemedia.com', 'adform.net', 'track.adform.net',
      'adroll.com', 'd.adroll.com', 'bidswitch.net', 'x.bidswitch.net',
      'zergnet.com', 'smartadserver.com', 'diff.smartadserver.com',
      'exponential.com', 'undertone.com', 'teads.tv', 'a.teads.tv',
      'adcolony.com', 'inmobi.com', 'applovin.com', 'vungle.com',
      'ironsrc.com', 'chartboost.com', 'fyber.com', 'unityads.unity3d.com',

      // Video Ad Networks & Streaming Player Ad Servers (VK Video, Kodik, Alloha, VideoCDN, Sibnet, Anime streaming)
      'videonow.ru', 'viqeo.tv', 'buzzoola.com', 'moevideo.biz', 'moevideo.net', 'moevideo.club',
      'adtarget.me', 'digitaltarget.ru', 'admixer.net', 'videoroll.net', 'advmaker.net', 'advmaker.ru',
      'adspect.io', 'clickcash.ru', 'traffim.com', 'dt00.net', 'dt01.net', 'dt02.net', 'dt03.net', 'dt04.net', 'dt05.net',
      'aniview.com', 'aniview.tv', 'hyperad.ru', 'luxup.ru', 'betweenx.com', 'rtb.hybrid.ai', 'adman.pro', 'adrun.ru',
      'bidvol.com', 'rtb.adx1.com', 'adkernel.com', 'videoseed.ru', 'advideo.ru', 'vrtcal.com',
      'spotxchange.com', 'spotx.tv', 'springserve.com', 'tremorhub.com', 'synacor.com',
      'smartyads.com', 'selectmedia.asia', 'seedr.com', 'rutarget.ru', 'relap.io',
      'onclickalgo.com', 'onclickprediction.com', 'onclickperformance.com', 'onclicksuper.com',
      'onclkds.com', 'medialand.ru', 'native.ad', 'adngin.com', 'adcombo.com',
      'allohaplayer.com', 'streamguard.cc', 'streamguard.to', 'delivembed.cc', 'voidboost.net',
      'vidverto.io', 'targetvideo.com', 'vidsy.tv', 'cdn-ad.net', 'adhigh.net', 'adspyglass.com',
      'adtraf.com', 'clickaine.com', 'popcash.net', 'adzerk.net', 'showheroes.com',
      'trvdp.com', 'streamrail.com', 'streamrail.net', 'playwire.com', 'intergi.com', 'gorillanation.com',
      'evolvemediallc.com', 'underdogmedia.com', 'adblade.com', 'yieldmo.com', 'gumgum.com',
      'sharethrough.com', 'sonobi.com', 'sovrn.com', 'lijit.com', 'tribalfusion.com', '33across.com',
      'districtm.io', 'districtm.ca', 'primis.tech', 'unruly.co', 'innovid.com', 'flashtalking.com',
      'ssp.adriver.ru', 'adstat.top', 'adtrue.com', 'trafficstars.com', 'hilltopads.net',
      'clickb2b.com', 'octoclick.com', 'monetag.com', 'galaksion.com', 'da-ads.com', 'admobisec.com',
      'traffmag.com', 'adlook.me', 'vmg.host', 'biddingx.com', 'adlookr.com', 'alfasense.com',
      'buzzclick.ru', 'advertur.ru', 'kadam.net', 'kadam.ru', 'medianation.ru', 'rtbhouse.com',
      'adlooxtracking.com', 'doubleverify.com', 'iasds01.com', 'integralads.com',
      'moatads.com', 'moat.com', 'adsafeprotected.com', 'connatix.com', 'minute.ly',
      'brid.tv', 'playstream.media', 'instreamatic.com', 'anyclip.com', 'imasdk.googleapis.com',

      // Gambling, 1xBet, Casino & Shady Redirects
      '1xbet.com', '1x-bet.com', '1xstavka.ru', 'vavada.com', 'catcasino.com', 'up-x.com', 'upx.city',
      'refpa.top', 'refpa1.top', 'refpa2.top', 'refpa3.top', 'ref-pa.top', 'refbanner.com',
      'vulkan.bet', 'vulkan-casino.com', 'joycasino.com', 'pin-up.casino', 'pin-up.bet',
      'mostbet.com', 'melbet.com', 'azino777.com', 'spinbetter.com', '1win.pro', '1win.com', '1-win.com',
      'bitmedia.io', 'a-ads.com', 'coinad.com', 'coinzilla.com',
      'adshares.net', 'richpush.co', 'evadav.com', 'rollerads.com',

      // Trackers, Telemetry & Session Recorders
      'hotjar.com', 'static.hotjar.com', 'script.hotjar.com',
      'clarity.ms', 'www.clarity.ms', 'c.clarity.ms',
      'segment.io', 'api.segment.io', 'cdn.segment.com',
      'mixpanel.com', 'api.mixpanel.com',
      'scorecardresearch.com', 'sb.scorecardresearch.com',
      'quantserve.com', 'edge.quantserve.com',
      'gemius.pl', 'gstat.gemius.pl',
      'tns-counter.ru', 'counter.yadro.ru', 'top100.rambler.ru', 'top100-images.rambler.ru'
    ]);

    // Fast sub-string / regex pattern rules (Safe & targeted)
    this.blockedPatterns = [
      /\/pagead\//i,
      /\/adsbygoogle/i,
      /\/adservice\./i,
      /\/googletagservices\./i,
      /\/gpt\/pubads/i,
      /\/yabs\//i,
      /\/yabs\.yandex\./i,
      /\/an\.yandex\./i,
      /\/direct\.yandex\./i,
      /\/yandexadexchange\./i,
      /\/awaps\.yandex\./i,
      /\/adfox\./i,
      /\/adfox\.ru\//i,
      /\/banners\.adfox\./i,
      /\/ads\.adfox\./i,
      /\/dsp\.yandex\./i,
      /\/bs\.yandex\./i,
      /\/context\.js(\?|$)/i,
      /\/system\/context\.js/i,
      /\/context_static\//i,
      /\/yandex\.ru\/ads\//i,
      /\/yandex\.ru\/clck\//i,
      /\/yandex\.ru\/showad/i,
      /\/yandex_rtb_/i,
      /\/ya-direct/i,
      /\/direct-item/i,
      /\/ad\.adriver\.ru/i,
      /\/ssp\.adriver\.ru/i,
      /\/begun\.ru/i,
      /\/mc\.yandex\.ru\/metrika\//i,
      
      // VK Video Ads & Endpoints
      /\/al_video\.php\?.*act=(get_video_ads|video_ads|get_ad_info)/i,
      /\/act=get_video_ads/i,
      /\/act=get_ad_info/i,
      /\/act=video_ads/i,
      /\/al_ads\.php/i,
      /\/ads_rotator\.php/i,
      /\/adman_/i,

      // VAST / VPAID / Streaming Video Ads (Targeted word-bounded patterns)
      /(?:^|\/)(?:vast|vpaid|preroll|midroll|postroll)(?:[\/?._]|$)/i,
      /\/kodikcdn\.com\/adv\//i,
      /\/allohacdn\.com\/ad\//i,
      /\/ima3.*\.js/i,
      /\/imasdk/i,
      /\/prebid.*\.js/i,
      /\/wp-content\/plugins\/advanced-ads\/admin\/assets\/js\/advertisement\.js/i,
      /\/yandex_rtb/i,
      /\/adfox\.js/i,
      /\/moevideo/i,
      /\/viqeo/i,
      /\/videonow/i,
      /\/buzzoola/i
    ];

    this._patternGateRegex = /ad|yabs|yandex|context|clck|direct|begun|metrika|vast|vpaid|roll|ima|prebid|advanced-ads|moevideo|viqeo|videonow|buzzoola/i;
    this._baseBlockedDomains = new Set(this.blockedDomains);
    this._hostBlockCache = new Map();
    this._tpHostBlockCache = new Map();
    this._allowHostCache = new Map();
    this.thirdPartyBlockedDomains = new Set();
    this.allowDomains = new Set();
    this.globalCosmeticCss = '';
    this.domainCosmeticMap = new Map();
    this._domainCosmeticCache = new Map();
    this._filtersUpdatedAt = 0;
    this._isUpdatingFilters = false;
  }

  init(mainWindow) {
    this.mainWindow = mainWindow;
    const settings = storage.getSettings();
    this.enabled = settings.adBlockerEnabled !== false;
    this.totalBlocked = storage.getAdBlockStats()?.totalBlocked || 0;

    this.loadCompiledFilters();
    this.registerWebRequestFilter();
    this.probeSteamCdn().catch(() => {});
    this.scheduleFilterAutoUpdate();
  }

  async probeSteamCdn(force = false) {
    const now = Date.now();
    if (this._steamProbePromise) return this._steamProbePromise;
    if (!force && this._lastSteamProbeAt && now - this._lastSteamProbeAt < 60000) {
      return this.steamUseAkamaiMirror;
    }

    this._lastSteamProbeAt = now;
    const fetchUrl = (targetUrl, timeoutMs) => {
      const fn = (net && typeof net.fetch === 'function') ? net.fetch.bind(net) : fetch;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      return fn(targetUrl, { method: 'GET', signal: ctrl.signal })
        .then((res) => {
          clearTimeout(timer);
          return Boolean(res && res.ok);
        })
        .catch(() => {
          clearTimeout(timer);
          return false;
        });
    };

    this._steamProbePromise = (async () => {
      try {
        const fastlyUrl = 'https://community.fastly.steamstatic.com/public/shared/javascript/login.js?v=zs0orvgIkDAM&l=russian&_cdn=fastly';
        const akamaiUrl = 'https://community.akamai.steamstatic.com/public/shared/javascript/login.js?v=zs0orvgIkDAM&l=russian&_cdn=akamai';
        const [fastlyOk, akamaiOk] = await Promise.all([
          fetchUrl(fastlyUrl, 2200),
          fetchUrl(akamaiUrl, 4500)
        ]);
        if (!fastlyOk && akamaiOk) {
          this.steamUseAkamaiMirror = true;
          console.log('[Black hole Shield] Steam Fastly CDN stalled/blocked — switched to official Akamai mirror');
        } else if (fastlyOk) {
          this.steamUseAkamaiMirror = false;
        }
      } catch (e) {} finally {
        this._steamProbePromise = null;
      }
      return this.steamUseAkamaiMirror;
    })();

    return this._steamProbePromise;
  }

  getSteamMirrorRedirect(url) {
    if (!this.steamUseAkamaiMirror || !url) return null;
    try {
      const parsed = new URL(url);
      if (/\.(fastly|cloudflare)\.steamstatic\.com$/i.test(parsed.hostname)) {
        // Keep Vite/SSR ES modules on their original origin so relative import('./chunk')
        // never creates a second React/Context module instance across fastly vs akamai URLs.
        if (
          /\/public\/(?:shared\/)?javascript\/applications\//i.test(parsed.pathname) ||
          /\/steamcommunity\/public\/ssr\/.*\.m?js$/i.test(parsed.pathname)
        ) {
          return null;
        }
        parsed.hostname = parsed.hostname.replace(/\.(fastly|cloudflare)\.steamstatic\.com$/i, '.akamai.steamstatic.com');
        return parsed.toString();
      }
    } catch (e) {}
    return null;
  }

  registerWebRequestFilter() {
    this.attachSessionFilter(session.defaultSession);
    try {
      this.attachSessionFilter(session.fromPartition('incognito'));
    } catch (e) {}
  }

  attachSessionFilter(ses) {
    if (!ses || !ses.webRequest) return;
    const steamSlowTimers = new Map();

    ses.webRequest.onBeforeRequest((details, callback) => {
      try {
        const url = details.url || '';
        const wcId = details.webContentsId;
        const resourceType = details.resourceType || '';

        // Bridge extension service-worker chrome.downloads.download calls safely to main process
        if (url.startsWith('https://blackhole.ext.local/__bh_download__')) {
          let bodyText = '';
          try {
            if (details.uploadData && details.uploadData.length > 0) {
              bodyText = details.uploadData.map(part => part.bytes ? part.bytes.toString('utf8') : '').join('');
            }
          } catch (e) {}
          if (bodyText) {
            setImmediate(() => {
              try {
                const extensionManager = require('./extensionManager');
                extensionManager.handleExtensionDownloadRequest(bodyText);
              } catch (e) {}
            });
          }
          return callback({ cancel: true });
        }

        // Never block internal browser protocols or high-frequency video stream chunks
        if (
          url.startsWith('eclipse://') ||
          url.startsWith('blackhole://') ||
          url.startsWith('chrome://') ||
          url.startsWith('devtools://') ||
          url.startsWith('file://') ||
          url.includes('.googlevideo.com/videoplayback')
        ) {
          return callback({ cancel: false });
        }

        // Steam CDN mirror failover (Fastly/Cloudflare -> Akamai) even if AdBlocker is toggled off
        const mirrorUrl = this.getSteamMirrorRedirect(url);
        if (mirrorUrl) {
          return callback({ redirectURL: mirrorUrl });
        }

        if (/^https:\/\/[a-z0-9-]+\.(fastly|cloudflare)\.steamstatic\.com\//i.test(url)) {
          const t = setTimeout(() => {
            steamSlowTimers.delete(details.id);
            this.probeSteamCdn(true).catch(() => {});
          }, 3000);
          steamSlowTimers.set(details.id, t);
        }

        if (!this.enabled) {
          return callback({ cancel: false });
        }

        // Check if current tab domain is whitelisted & capture initiator hostname for $third-party rules
        let domain = '';
        const initiator = details.initiator || details.referrer || '';
        if (initiator) {
          try {
            domain = new URL(initiator).hostname.toLowerCase();
          } catch (e) {}
        }
        const whitelist = storage.getAdBlockWhitelist ? storage.getAdBlockWhitelist() : [];
        if (domain && whitelist && whitelist.length > 0 && storage.isDomainWhitelisted(domain)) {
          return callback({ cancel: false });
        }

        // Check URL against Ad Block database
        if (this.shouldBlockUrl(url, resourceType, domain)) {
          this.recordBlock(wcId, url, domain);
          // Cleanly cancel the request with ERR_BLOCKED_BY_CLIENT.
          // Never redirect cross-origin subresources or media to data: URIs,
          // which violates CORS and crashes Chromium NetworkService.
          return callback({ cancel: true });
        }

        return callback({ cancel: false });
      } catch (err) {
        return callback({ cancel: false });
      }
    });

    const clearSlowTimer = (id) => {
      const t = steamSlowTimers.get(id);
      if (t) {
        clearTimeout(t);
        steamSlowTimers.delete(id);
      }
    };

    ses.webRequest.onCompleted((details) => {
      clearSlowTimer(details.id);
    });

    ses.webRequest.onErrorOccurred((details) => {
      clearSlowTimer(details.id);
      const url = details.url || '';
      const err = details.error || '';
      if (
        /^https:\/\/[a-z0-9-]+\.(fastly|cloudflare)\.steamstatic\.com\//i.test(url) &&
        err !== 'net::ERR_ABORTED' &&
        err !== 'net::ERR_CACHE_MISS'
      ) {
        this.probeSteamCdn(true).catch(() => {});
      }
    });

    ses.webRequest.onHeadersReceived((details, callback) => {
      try {
        const url = details.url || '';
        const responseHeaders = details.responseHeaders;
        if (responseHeaders && /steampowered\.com|steamcommunity\.com/i.test(url)) {
          for (const key of Object.keys(responseHeaders)) {
            if (key.toLowerCase() === 'content-security-policy' && Array.isArray(responseHeaders[key])) {
              responseHeaders[key] = responseHeaders[key].map((val) =>
                String(val).replace(/(https?:\/\/)?([a-z0-9-]+)\.(?:fastly|cloudflare)\.steamstatic\.com([^\s;]*)/gi, (full, proto, sub, rest) => {
                  const p = proto || '';
                  return `${full} ${p}${sub}.akamai.steamstatic.com${rest || ''}`;
                })
              );
            }
          }
          return callback({ responseHeaders });
        }
      } catch (e) {}
      return callback({});
    });
  }

  getBundledFilterPath() {
    return path.join(__dirname, 'data', 'adblock_filters.json.gz');
  }

  getFilterCachePath() {
    try {
      return path.join(app.getPath('userData'), 'adblock_filters_cache.json.gz');
    } catch (e) {
      return '';
    }
  }

  readGzipJson(filePath) {
    try {
      if (!filePath || !fs.existsSync(filePath)) return null;
      const gz = fs.readFileSync(filePath);
      const raw = zlib.gunzipSync(gz).toString('utf8');
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  loadCompiledFilters() {
    const bundled = this.readGzipJson(this.getBundledFilterPath());
    const cached = this.readGzipJson(this.getFilterCachePath());

    let selected = bundled;
    if (cached && (!bundled || (cached.updatedAt || 0) >= (bundled.updatedAt || 0))) {
      selected = cached;
    }

    if (selected) {
      this.applyCompiledFilters(selected);
    }
  }

  applyCompiledFilters(data) {
    if (!data || typeof data !== 'object') return;

    const mergedDomains = new Set(this._baseBlockedDomains);
    if (Array.isArray(data.domains)) {
      for (const d of data.domains) {
        if (d) mergedDomains.add(d);
      }
    }
    this.blockedDomains = mergedDomains;
    this.thirdPartyBlockedDomains = new Set(Array.isArray(data.thirdPartyDomains) ? data.thirdPartyDomains : []);
    this.allowDomains = new Set(Array.isArray(data.allowDomains) ? data.allowDomains : []);

    this._hostBlockCache.clear();
    this._tpHostBlockCache.clear();
    this._allowHostCache.clear();
    this._domainCosmeticCache.clear();

    if (Array.isArray(data.globalCosmetic) && data.globalCosmetic.length > 0) {
      this.globalCosmeticCss = data.globalCosmetic
        .map(sel => `${sel} { display: none !important; visibility: hidden !important; }`)
        .join('\n');
    } else {
      this.globalCosmeticCss = '';
    }

    this.domainCosmeticMap = new Map();
    if (data.domainCosmetic && typeof data.domainCosmetic === 'object') {
      for (const [dom, list] of Object.entries(data.domainCosmetic)) {
        if (Array.isArray(list) && list.length > 0) {
          this.domainCosmeticMap.set(dom, list);
        }
      }
    }

    this._filtersUpdatedAt = data.updatedAt || 0;
  }

  scheduleFilterAutoUpdate() {
    const initialTimer = setTimeout(() => {
      this.updateFilterLists(false).catch(() => {});
    }, 30000);
    if (initialTimer.unref) initialTimer.unref();
  }

  async updateFilterLists(force = false) {
    if (this._isUpdatingFilters) return { updated: false, reason: 'in_progress' };
    if (!force && this._filtersUpdatedAt && (Date.now() - this._filtersUpdatedAt) < FILTER_UPDATE_INTERVAL_MS) {
      return { updated: false, reason: 'fresh' };
    }

    this._isUpdatingFilters = true;
    try {
      const payloads = [];
      for (const src of FILTER_SOURCES) {
        try {
          const text = await httpsGetText(src.url, 15000);
          payloads.push({ name: src.name, text });
        } catch (err) {
          console.warn(`[AdBlocker] Filter fetch failed (${src.name}):`, err.message);
        }
      }

      if (payloads.length === 0) {
        return { updated: false, reason: 'fetch_failed' };
      }

      const compiled = compileFilterLists(payloads);
      if (!compiled || !Array.isArray(compiled.domains) || compiled.domains.length < 1000) {
        return { updated: false, reason: 'empty_compile' };
      }

      const cachePath = this.getFilterCachePath();
      if (cachePath) {
        fs.mkdirSync(path.dirname(cachePath), { recursive: true });
        fs.writeFileSync(cachePath, zlib.gzipSync(Buffer.from(JSON.stringify(compiled))));
      }
      this.applyCompiledFilters(compiled);
      return {
        updated: true,
        domains: compiled.domains.length,
        thirdPartyDomains: compiled.thirdPartyDomains.length
      };
    } catch (e) {
      console.warn('[AdBlocker] Filter auto-update error:', e.message);
      return { updated: false, reason: 'error' };
    } finally {
      this._isUpdatingFilters = false;
    }
  }

  _isHostInSet(hostname, domainSet, cache) {
    if (!hostname || !domainSet || domainSet.size === 0) return false;
    const cached = cache.get(hostname);
    if (cached !== undefined) return cached;

    let matched = domainSet.has(hostname);
    if (!matched) {
      let dotIdx = hostname.indexOf('.');
      while (dotIdx !== -1) {
        const suffix = hostname.slice(dotIdx + 1);
        if (domainSet.has(suffix)) {
          matched = true;
          break;
        }
        dotIdx = hostname.indexOf('.', dotIdx + 1);
      }
    }

    if (cache.size > 1024) {
      cache.clear();
    }
    cache.set(hostname, matched);
    return matched;
  }

  isHostnameBlocked(hostname) {
    return this._isHostInSet(hostname, this.blockedDomains, this._hostBlockCache);
  }

  isThirdPartyHostnameBlocked(hostname) {
    return this._isHostInSet(hostname, this.thirdPartyBlockedDomains, this._tpHostBlockCache);
  }

  isAllowlistedHost(hostname) {
    return this._isHostInSet(hostname, this.allowDomains, this._allowHostCache);
  }

  getRootDomain(hostname) {
    if (!hostname) return '';
    const parts = hostname.split('.');
    if (parts.length <= 2) return hostname;
    const sld = parts[parts.length - 2];
    const tld = parts[parts.length - 1];
    if (tld.length === 2 && /^(?:co|com|net|org|edu|gov|ac)$/.test(sld) && parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return parts.slice(-2).join('.');
  }

  isThirdPartyRequest(targetHostname, initiatorHostname) {
    if (!targetHostname || !initiatorHostname) return false;
    if (targetHostname === initiatorHostname) return false;
    return this.getRootDomain(targetHostname) !== this.getRootDomain(initiatorHostname);
  }

  getPageCosmeticConfig(hostname) {
    if (!this.enabled) {
      return { enabled: false, cosmeticCss: '' };
    }
    const cleanHost = (hostname || '').trim().toLowerCase().replace(/:\d+$/, '');
    if (cleanHost && storage.isDomainWhitelisted && storage.isDomainWhitelisted(cleanHost)) {
      return { enabled: false, cosmeticCss: '' };
    }
    if (!cleanHost) {
      return { enabled: true, cosmeticCss: this.globalCosmeticCss || '' };
    }

    const cached = this._domainCosmeticCache.get(cleanHost);
    if (cached !== undefined) {
      return { enabled: true, cosmeticCss: cached };
    }

    const matchedSelectors = [];
    const seen = new Set();
    let cur = cleanHost;
    while (cur) {
      const list = this.domainCosmeticMap.get(cur);
      if (list && list.length > 0) {
        for (const sel of list) {
          if (cleanHost.includes('youtube.com') && /caption|subtitle|timedtext/i.test(sel)) {
            continue;
          }
          if (!seen.has(sel)) {
            seen.add(sel);
            matchedSelectors.push(sel);
          }
        }
      }
      const dot = cur.indexOf('.');
      if (dot === -1) break;
      cur = cur.slice(dot + 1);
    }

    let css = this.globalCosmeticCss || '';
    if (matchedSelectors.length > 0) {
      const domainCss = matchedSelectors
        .map(sel => `${sel} { display: none !important; visibility: hidden !important; }`)
        .join('\n');
      css = css ? `${css}\n${domainCss}` : domainCss;
    }

    if (this._domainCosmeticCache.size > 512) {
      this._domainCosmeticCache.clear();
    }
    this._domainCosmeticCache.set(cleanHost, css);
    return { enabled: true, cosmeticCss: css };
  }

  shouldBlockUrl(url, resourceType = '', initiatorHostname = '') {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();
      const pathname = urlObj.pathname.toLowerCase();

      // 0. High-priority whitelist for subtitles, captions, and transcripts (YouTube & media players)
      if (pathname.includes('/timedtext') || pathname.includes('/transcript') || url.includes('timedtext') || pathname.endsWith('.vtt') || pathname.endsWith('.srt')) {
        return false;
      }

      // 1. Whitelist all official first-party Google, YouTube, and GStatic services
      if (hostname.endsWith('.google.com') || hostname === 'google.com' ||
          hostname.endsWith('.youtube.com') || hostname === 'youtube.com' ||
          hostname.endsWith('.youtu.be') || hostname === 'youtu.be' ||
          hostname.endsWith('.googlevideo.com') || hostname === 'googlevideo.com' ||
          hostname.endsWith('.googleusercontent.com') || hostname === 'googleusercontent.com' ||
          hostname.endsWith('.googleapis.com') || hostname === 'googleapis.com' ||
          hostname.endsWith('.gstatic.com') || hostname === 'gstatic.com' ||
          hostname.endsWith('.ggpht.com') || hostname === 'ggpht.com' ||
          hostname.endsWith('.ytimg.com') || hostname === 'ytimg.com' ||
          hostname.endsWith('.youtube-nocookie.com') || hostname === 'youtube-nocookie.com' ||
          hostname.endsWith('.google.ru') || hostname === 'google.ru' ||
          hostname.endsWith('.1e100.net') || hostname.endsWith('.gvt1.com')) {
        // Block only explicit third-party ad delivery endpoints on Google/YouTube domains
        if (hostname === 'googleads.g.doubleclick.net' || hostname === 'pagead2.googlesyndication.com' || hostname === 'pagead2.googleadservices.com' || hostname === 'adservice.google.com') {
          return true;
        }
        return false;
      }

      // 2. Whitelist Yandex translation, OCR, dictionaries, and core services
      if (hostname.includes('translate.yandex.') || hostname.includes('ocr.yandex.') ||
          hostname.includes('translate-photo.yandex.') || hostname === 'yandex.net' ||
          hostname.endsWith('.yandex.net') || hostname === 'yastatic.net' ||
          hostname.endsWith('.yastatic.net')) {
        // Only block explicit Yandex Ad endpoints
        if (hostname.includes('an.yandex.') || hostname.includes('yabs.yandex.') ||
            hostname.includes('adfox.') || hostname.includes('awaps.yandex.') ||
            hostname.includes('direct.yandex.') || pathname.includes('/context.js') ||
            pathname.includes('/direct/')) {
          return true;
        }
        return false;
      }

      // 3. Whitelist security challenges, OAuth/Auth services, Steam, Anti-bot, Captchas & Anime sites & Gamma AI
      if (hostname === 'steamcommunity.com' || hostname.endsWith('.steamcommunity.com') ||
          hostname === 'steampowered.com' || hostname.endsWith('.steampowered.com') ||
          hostname === 'steamstatic.com' || hostname.endsWith('.steamstatic.com') ||
          hostname === 'steamusercontent.com' || hostname.endsWith('.steamusercontent.com') ||
          hostname === 'id.twitch.tv' || hostname === 'passport.twitch.tv' ||
          hostname === 'noredirect.twitch.tv' || hostname === 'gql.twitch.tv' ||
          hostname === 'k.twitchcdn.net' || hostname === 'static.twitchcdn.net' ||
          hostname === 'assets.twitch.tv' || /^accounts\.google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(hostname) ||
          hostname.includes('gamma.app') || hostname.includes('clerk.com') || hostname.includes('clerk.gamma.app') ||
          hostname.includes('riotgames.com') || hostname.includes('riotcdn.net') || hostname.includes('leagueoflegends.com') ||
          hostname.includes('arkoselabs.com') || hostname.includes('datadome.co') ||
          hostname.includes('ggsel.net') || hostname.includes('ggsel.com') ||
          hostname.includes('yummyanime.tv') || hostname.includes('yummyani.me') ||
          hostname.includes('shikimori.one') || hostname.includes('shikimori.me') ||
          hostname.includes('animego.org') || hostname.includes('animego.me') ||
          hostname.includes('vchecks.me') || hostname.includes('qrator.') || hostname.includes('smartcaptcha.') ||
          hostname.includes('servicepipe.') || hostname.includes('challenges.cloudflare.com') ||
          hostname.includes('hcaptcha.com') || hostname.includes('recaptcha.net') ||
          hostname.includes('fp.hybrid.ai') || hostname.includes('dss.hybrid.ai')) {
        return false;
      }

      // 3b. Honor filter list @@||domain^ exception rules
      if (this.isAllowlistedHost(hostname)) {
        return false;
      }

      const isThirdParty = resourceType !== 'mainFrame' && this.isThirdPartyRequest(hostname, initiatorHostname);
      const isDomainBlocked = this.isHostnameBlocked(hostname) || (isThirdParty && this.isThirdPartyHostnameBlocked(hostname));

      // 4. Critical safety guard for media streaming (video/audio chunks)
      // If resource is media (e.g. video segments, audio), NEVER block it unless the host itself is explicitly an ad network
      if (resourceType === 'media') {
        return isDomainBlocked;
      }

      // 5. Protect legitimate image and poster resources from over-zealous path blocking
      const isImageResource = pathname.endsWith('.jpg') || pathname.endsWith('.jpeg') ||
                              pathname.endsWith('.png') || pathname.endsWith('.webp') ||
                              pathname.endsWith('.avif') || pathname.endsWith('.gif') ||
                              pathname.endsWith('.svg') || pathname.endsWith('.ico');
      if (isImageResource) {
        return isDomainBlocked;
      }

      // 6 & 7. Direct + Suffix + Third-party domain check via O(labels) Set lookup + cache
      if (isDomainBlocked) {
        return true;
      }

      // 8. Never block main frame navigation via pattern rules
      if (resourceType === 'mainFrame') {
        return false;
      }

      // 9. Pattern / Path check with fast substring gate
      if (this._patternGateRegex.test(url)) {
        for (const pattern of this.blockedPatterns) {
          if (pattern.test(url)) {
            return true;
          }
        }
      }
    } catch (e) {}

    return false;
  }

  recordBlock(wcId, url, domain) {
    this.totalBlocked++;
    storage.incrementAdBlockStats(1);

    if (wcId) {
      const cur = this.tabStats.get(wcId) || 0;
      this.tabStats.set(wcId, cur + 1);
      this.notifyTabStatsThrottled(wcId);
    }
  }

  notifyTabStatsThrottled(wcId) {
    if (!wcId) return;
    this._notifyTimeouts = this._notifyTimeouts || new Map();
    if (this._notifyTimeouts.has(wcId)) return;

    const timeout = setTimeout(() => {
      if (this._notifyTimeouts) this._notifyTimeouts.delete(wcId);
      const count = this.tabStats.get(wcId) || 0;
      this.notifyTabStats(wcId, count);
    }, 250);

    this._notifyTimeouts.set(wcId, timeout);
  }

  notifyTabStats(wcId, count) {
    const { BrowserWindow } = require('electron');
    const windows = BrowserWindow.getAllWindows();
    windows.forEach(win => {
      if (!win.isDestroyed()) {
        win.webContents.send('adblock-tab-stats-updated', {
          webContentsId: wcId,
          count: count || 0,
          totalBlocked: this.totalBlocked
        });
      }
    });
  }

  getTabBlockedCount(wcId) {
    return this.tabStats.get(wcId) || 0;
  }

  resetTabStats(wcId) {
    if (wcId) {
      this.tabStats.set(wcId, 0);
      this.notifyTabStats(wcId, 0);
    }
  }

  toggle(enable) {
    this.enabled = typeof enable === 'boolean' ? enable : !this.enabled;
    storage.updateSettings({ adBlockerEnabled: this.enabled });
    const { BrowserWindow } = require('electron');
    const windows = BrowserWindow.getAllWindows();
    windows.forEach(win => {
      if (!win.isDestroyed()) {
        win.webContents.send('adblock-state-changed', {
          enabled: this.enabled,
          totalBlocked: this.totalBlocked
        });
      }
    });
    return this.enabled;
  }

  toggleWhitelist(domain) {
    const isWhitelisted = storage.toggleAdBlockWhitelist(domain);
    return isWhitelisted;
  }

  getStatusForDomain(domain, wcId) {
    const cleanDomain = (domain || '').replace(/^https?:\/\//, '').split('/')[0].toLowerCase();
    const isWhitelisted = storage.isDomainWhitelisted(cleanDomain);
    const tabBlocked = wcId ? (this.tabStats.get(wcId) || 0) : 0;

    return {
      enabled: this.enabled,
      isWhitelisted,
      domain: cleanDomain,
      tabBlocked,
      totalBlocked: this.totalBlocked
    };
  }
}

module.exports = new AdBlocker();
