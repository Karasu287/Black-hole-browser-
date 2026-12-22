const https = require('https');

const FILTER_SOURCES = [
  { name: 'adguard_ru', url: 'https://filters.adtidy.org/extension/chromium/filters/1_optimized.txt' },
  { name: 'adguard_base', url: 'https://filters.adtidy.org/extension/chromium/filters/2_optimized.txt' },
  { name: 'adguard_tracking', url: 'https://filters.adtidy.org/extension/chromium/filters/4_optimized.txt' },
  { name: 'peter_lowe', url: 'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=hosts&showintro=0&mimetype=plaintext' }
];

// Never allow any filter list to block essential root domains for auth, video, social, or dev platforms
const PROTECTED_ROOT_DOMAINS = new Set([
  'google.com', 'google.ru', 'youtube.com', 'youtu.be', 'googlevideo.com',
  'ytimg.com', 'ggpht.com', 'googleapis.com', 'gstatic.com', 'googleusercontent.com',
  'yandex.ru', 'yandex.net', 'yastatic.net', 'vk.com', 'twitch.tv', 'mail.ru',
  'ok.ru', 'discord.com', 'github.com', 'steamcommunity.com', 'steampowered.com',
  'steamstatic.com', 'steamusercontent.com', 'cloudflare.com', 'telegram.org', 't.me',
  'wikipedia.org', 'reddit.com', 'recaptcha.net', 'hcaptcha.com'
]);

const SAFE_GLOBAL_AD_TOKEN = /(?:ad|adv|banner|teaser|tizer|rtb|direct|popup|popunder|clickunder|rsya|adfox|erid|reklam|partner|sponsor|promo|mgid|criteo|taboola|outbrain)/i;

function httpsGetText(targetUrl, timeoutMs = 15000, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 4) return reject(new Error('Too many redirects'));
    https.get(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36' },
      timeout: timeoutMs
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const nextUrl = new URL(res.headers.location, targetUrl).toString();
        res.resume();
        return resolve(httpsGetText(nextUrl, timeoutMs, redirectCount + 1));
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} for ${targetUrl}`));
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      res.on('error', reject);
    }).on('timeout', function () {
      this.destroy();
      reject(new Error(`Timeout fetching ${targetUrl}`));
    }).on('error', reject);
  });
}

function isSafeCosmeticSelector(sel, domain = '') {
  if (!sel || sel.length < 3 || sel.length > 160) return false;
  if (
    sel.includes(':contains(') ||
    sel.includes(':has-text(') ||
    sel.includes(':-abp-') ||
    sel.includes(':xpath(') ||
    sel.includes(':matches-css(') ||
    sel.includes(':upward(') ||
    sel.includes(':nth-ancestor(') ||
    sel.includes('{') ||
    sel.includes('}')
  ) {
    return false;
  }
  const low = sel.toLowerCase();
  if (domain.includes('youtube.com') && (low.includes('caption') || low.includes('subtitle'))) {
    return false;
  }
  if (/^(?:html|body|head|main|article|section|header|footer|nav|aside|div|span|p|a|img|video|audio|iframe|\*)$/i.test(sel.trim())) {
    return false;
  }
  return true;
}

function compileFilterLists(sourcePayloads) {
  const domains = new Set();
  const thirdPartyDomains = new Set();
  const allowDomains = new Set();
  const globalCosmetic = new Set();
  const domainCosmeticMap = new Map();

  for (const { name, text } of sourcePayloads) {
    if (!text || typeof text !== 'string') continue;
    const lines = text.split(/\r?\n/);

    for (let line of lines) {
      line = line.trim();
      if (!line || line.startsWith('!') || line.startsWith('[')) continue;

      if (name === 'peter_lowe') {
        const m = line.match(/^(?:127\.0\.0\.1|0\.0\.0\.0)\s+([a-z0-9.-]+)$/i);
        if (m && m[1] !== 'localhost') {
          const dom = m[1].toLowerCase();
          if (!PROTECTED_ROOT_DOMAINS.has(dom)) domains.add(dom);
        }
        continue;
      }

      // Allow rules: @@||domain.com^
      if (line.startsWith('@@||')) {
        const m = line.match(/^@@\|\|([a-z0-9.-]+)\^(?:\$(.*))?$/i);
        if (m && !m[2]) {
          allowDomains.add(m[1].toLowerCase());
        }
        continue;
      }

      // Pure domain network rules: ||domain.com^ or ||domain.com^$third-party
      if (line.startsWith('||') && !line.includes('*') && !line.includes('/')) {
        const m = line.match(/^\|\|([a-z0-9.-]+)\^(?:\$(.*))?$/i);
        if (m) {
          const dom = m[1].toLowerCase();
          if (PROTECTED_ROOT_DOMAINS.has(dom)) continue;
          const opts = (m[2] || '').toLowerCase();
          if (!opts) {
            domains.add(dom);
          } else {
            const optList = opts.split(',');
            const hasComplexMod = optList.some(o =>
              o.startsWith('domain=') || o.startsWith('~') || o.includes('important') ||
              o.includes('redirect') || o.includes('replace') || o.includes('csp') ||
              o.includes('removeparam') || o.includes('badfilter')
            );
            if (!hasComplexMod && optList.includes('third-party')) {
              thirdPartyDomains.add(dom);
            } else if (!hasComplexMod && optList.every(o => ['all', 'popup', 'script', 'subdocument', 'xmlhttprequest', 'image', 'ping'].includes(o))) {
              domains.add(dom);
            }
          }
        }
        continue;
      }

      // Cosmetic hiding rules (##selector or domain##selector)
      if (line.includes('##') && !line.includes('#@#') && !line.includes('#?#') && !line.includes('#$#') && !line.includes('#%#')) {
        const idx = line.indexOf('##');
        const domPart = line.slice(0, idx).trim();
        const sel = line.slice(idx + 2).trim();

        if (!domPart) {
          if (name === 'adguard_ru' && isSafeCosmeticSelector(sel) && SAFE_GLOBAL_AD_TOKEN.test(sel)) {
            globalCosmetic.add(sel);
          }
        } else if (!domPart.includes('~') && !domPart.includes('*')) {
          for (const rawDom of domPart.split(',')) {
            const cleanDom = rawDom.trim().toLowerCase();
            if (!cleanDom || cleanDom.includes('/')) continue;
            if (!isSafeCosmeticSelector(sel, cleanDom)) continue;
            if (!domainCosmeticMap.has(cleanDom)) {
              domainCosmeticMap.set(cleanDom, new Set());
            }
            domainCosmeticMap.get(cleanDom).add(sel);
          }
        }
      }
    }
  }

  for (const a of allowDomains) {
    domains.delete(a);
    thirdPartyDomains.delete(a);
  }
  for (const p of PROTECTED_ROOT_DOMAINS) {
    domains.delete(p);
    thirdPartyDomains.delete(p);
  }
  for (const d of domains) {
    thirdPartyDomains.delete(d);
  }

  const domainCosmetic = {};
  for (const [k, setVal] of domainCosmeticMap.entries()) {
    domainCosmetic[k] = Array.from(setVal);
  }

  return {
    version: 1,
    updatedAt: Date.now(),
    domains: Array.from(domains),
    thirdPartyDomains: Array.from(thirdPartyDomains),
    allowDomains: Array.from(allowDomains),
    globalCosmetic: Array.from(globalCosmetic),
    domainCosmetic
  };
}

module.exports = {
  FILTER_SOURCES,
  PROTECTED_ROOT_DOMAINS,
  httpsGetText,
  compileFilterLists
};
