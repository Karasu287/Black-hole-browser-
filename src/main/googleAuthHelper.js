const DEFAULT_CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const GOOGLE_AUTH_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.107 Mobile Safari/537.36';
// Plain comma-separated list for Electron session.setUserAgent() (it auto-generates q-values!)
const DEFAULT_ACCEPT_LANGUAGES = 'ru-RU,ru,en-US,en';
const DEFAULT_ACCEPT_LANGUAGE_HEADER = 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7';

function getUrlHost(rawUrl) {
  try {
    return rawUrl ? new URL(rawUrl).hostname.toLowerCase() : '';
  } catch (e) {
    return '';
  }
}

function isGoogleAuthHost(host) {
  if (!host) return false;
  const h = host.toLowerCase();
  return (
    h === 'accounts.google.com' ||
    h.endsWith('.accounts.google.com') ||
    /^accounts\.google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(h) ||
    h === 'accounts.youtube.com' ||
    h === 'consent.youtube.com' ||
    h === 'consent.google.com' ||
    /^consent\.google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(h) ||
    h === 'myaccount.google.com' ||
    h === 'oauth2.googleapis.com'
  );
}

function isGoogleAuthUrl(rawUrl) {
  try {
    if (!rawUrl || !rawUrl.startsWith('http')) return false;
    const parsed = new URL(rawUrl);
    const h = parsed.hostname.toLowerCase();
    if (isGoogleAuthHost(h)) return true;

    if (/^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(h)) {
      const p = parsed.pathname.toLowerCase();
      if (p.startsWith('/accounts/') || p.startsWith('/o/oauth2/') || p.startsWith('/signin/')) {
        return true;
      }
    }
    return false;
  } catch (e) {
    return false;
  }
}

function isAntiBotOrChallengeHost(host) {
  if (!host) return false;
  const h = host.toLowerCase();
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
}

function isOAuthOrAuthPopupUrl(rawUrl) {
  try {
    if (!rawUrl || !rawUrl.startsWith('http')) return false;
    if (isGoogleAuthUrl(rawUrl)) return true;

    const parsed = new URL(rawUrl);
    const h = parsed.hostname.toLowerCase();
    const p = parsed.pathname.toLowerCase();

    if (
      h === 'id.twitch.tv' ||
      h === 'passport.twitch.tv' ||
      h === 'noredirect.twitch.tv' ||
      (h.endsWith('.twitch.tv') && (p.includes('/login') || p.includes('/passport') || p.includes('/auth/'))) ||
      h === 'appleid.apple.com' ||
      h === 'login.live.com' ||
      h === 'login.microsoftonline.com' ||
      h === 'oauth.vk.com' ||
      h === 'id.vk.com' ||
      h === 'oauth.yandex.ru' ||
      h === 'passport.yandex.ru' ||
      (h === 'steamcommunity.com' && (p.startsWith('/openid') || p.startsWith('/oauth'))) ||
      (h === 'discord.com' && p.includes('/oauth2')) ||
      (h === 'github.com' && p.includes('/login/oauth')) ||
      (h.endsWith('.amazon.com') && p.includes('/ap/signin'))
    ) {
      return true;
    }

    if (/\/(?:oauth2?|authorize|openid|signin|sso)\b/i.test(p)) {
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

module.exports = {
  DEFAULT_CHROME_UA,
  GOOGLE_AUTH_UA,
  DEFAULT_ACCEPT_LANGUAGES,
  DEFAULT_ACCEPT_LANGUAGE_HEADER,
  getUrlHost,
  isGoogleAuthHost,
  isGoogleAuthUrl,
  isAntiBotOrChallengeHost,
  isOAuthOrAuthPopupUrl
};
