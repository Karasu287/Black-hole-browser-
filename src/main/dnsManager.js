const { app } = require('electron');

const DNS_PRESETS = {
  auto: [
    'https://dns.google/dns-query',
    'https://cloudflare-dns.com/dns-query'
  ],
  google: ['https://dns.google/dns-query'],
  cloudflare: ['https://cloudflare-dns.com/dns-query'],
  quad9: ['https://dns.quad9.net/dns-query'],
  adguard: ['https://dns.adguard-dns.com/dns-query']
};

const KNOWN_IP_TO_DOH = {
  '1.1.1.1': 'https://cloudflare-dns.com/dns-query',
  '1.0.0.1': 'https://cloudflare-dns.com/dns-query',
  '1.1.1.2': 'https://security.cloudflare-dns.com/dns-query',
  '1.0.0.2': 'https://security.cloudflare-dns.com/dns-query',
  '1.1.1.3': 'https://family.cloudflare-dns.com/dns-query',
  '1.0.0.3': 'https://family.cloudflare-dns.com/dns-query',
  '8.8.8.8': 'https://dns.google/dns-query',
  '8.8.4.4': 'https://dns.google/dns-query',
  '9.9.9.9': 'https://dns.quad9.net/dns-query',
  '149.112.112.112': 'https://dns.quad9.net/dns-query',
  '94.140.14.14': 'https://dns.adguard-dns.com/dns-query',
  '94.140.15.15': 'https://dns.adguard-dns.com/dns-query',
  '208.67.222.222': 'https://doh.opendns.com/dns-query',
  '208.67.220.220': 'https://doh.opendns.com/dns-query'
};

/**
 * Parses user-supplied DNS entries (DoH https:// URLs, known DNS IPs, or DoH hostnames)
 * into RFC 8484 templates accepted by Electron's configureHostResolver.
 */
function parseCustomDnsServers(rawInput) {
  const raw = String(rawInput || '');
  const tokens = raw
    .split(/[\r\n,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const servers = [];
  const mappedIps = [];
  const invalidEntries = [];

  for (const token of tokens) {
    if (KNOWN_IP_TO_DOH[token]) {
      const dohUrl = KNOWN_IP_TO_DOH[token];
      if (!servers.includes(dohUrl)) servers.push(dohUrl);
      mappedIps.push({ ip: token, dohUrl });
      continue;
    }

    // Bare IPv4 address without a known public DoH mapping
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(token)) {
      invalidEntries.push(token);
      continue;
    }

    let candidate = token;
    if (!/^https?:\/\//i.test(candidate)) {
      if (candidate.includes('.') && !candidate.includes(' ')) {
        candidate = candidate.includes('/') ? `https://${candidate}` : `https://${candidate}/dns-query`;
      } else {
        invalidEntries.push(token);
        continue;
      }
    }

    try {
      // Strip RFC 8484 URI template suffix during URL validation
      const templateBase = candidate.replace(/\{\?dns\}$/i, '');
      const parsed = new URL(templateBase);
      if (parsed.protocol !== 'https:') {
        invalidEntries.push(token);
        continue;
      }
      if (!servers.includes(candidate)) {
        servers.push(candidate);
      }
    } catch (e) {
      invalidEntries.push(token);
    }
  }

  return { servers, mappedIps, invalidEntries };
}

function resolveDnsConfig(settings = {}) {
  const mode = String(settings.dnsMode || 'auto').toLowerCase();
  const strict = Boolean(settings.dnsStrictMode);

  if (mode === 'off') {
    return {
      mode: 'off',
      secureDnsMode: 'off',
      enableBuiltInResolver: false,
      secureDnsServers: [],
      mappedIps: [],
      invalidEntries: []
    };
  }

  if (mode === 'custom') {
    const parsed = parseCustomDnsServers(settings.customDnsServers || '');
    if (parsed.servers.length === 0) {
      return {
        mode: 'custom',
        secureDnsMode: 'off',
        enableBuiltInResolver: false,
        secureDnsServers: [],
        mappedIps: parsed.mappedIps,
        invalidEntries: parsed.invalidEntries,
        emptyCustom: true
      };
    }
    return {
      mode: 'custom',
      secureDnsMode: strict ? 'secure' : 'automatic',
      enableBuiltInResolver: true,
      secureDnsServers: parsed.servers,
      mappedIps: parsed.mappedIps,
      invalidEntries: parsed.invalidEntries
    };
  }

  const presetServers = DNS_PRESETS[mode] || DNS_PRESETS.auto;
  return {
    mode: DNS_PRESETS[mode] ? mode : 'auto',
    secureDnsMode: strict ? 'secure' : 'automatic',
    enableBuiltInResolver: true,
    secureDnsServers: [...presetServers],
    mappedIps: [],
    invalidEntries: []
  };
}

function applyDnsSettings(settings = {}) {
  const config = resolveDnsConfig(settings);
  try {
    if (app && typeof app.isReady === 'function' && app.isReady() && typeof app.configureHostResolver === 'function') {
      if (config.secureDnsMode === 'off') {
        app.configureHostResolver({
          enableBuiltInResolver: false,
          secureDnsMode: 'off'
        });
      } else {
        app.configureHostResolver({
          enableBuiltInResolver: true,
          secureDnsMode: config.secureDnsMode,
          secureDnsServers: config.secureDnsServers
        });
      }
    }
  } catch (err) {
    console.warn('[Black hole DNS] Failed to configure host resolver:', err);
  }
  return config;
}

module.exports = {
  DNS_PRESETS,
  KNOWN_IP_TO_DOH,
  parseCustomDnsServers,
  resolveDnsConfig,
  applyDnsSettings
};
