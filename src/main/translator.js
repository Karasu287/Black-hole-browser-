const https = require('https');
const { URL } = require('url');

function getRuntimeFetch() {
  try {
    const electron = require('electron');
    if (electron && electron.net && typeof electron.net.fetch === 'function') {
      return electron.net.fetch.bind(electron.net);
    }
  } catch (e) {}
  return global.fetch.bind(global);
}

const SUPPORTED_LANGUAGES = [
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

function httpsGetBuffer(targetUrl, timeoutMs = 12000, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 4) {
      return reject(new Error('Too many redirects'));
    }
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (e) {
      return reject(new Error('Invalid URL'));
    }

    const req = https.get(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        'Accept': '*/*'
      },
      timeout: timeoutMs
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const nextUrl = new URL(res.headers.location, targetUrl).toString();
        res.resume();
        return resolve(httpsGetBuffer(nextUrl, timeoutMs, redirectCount + 1));
      }

      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        resolve({ buffer: buf, contentType: res.headers['content-type'] || '' });
      });
      res.on('error', reject);
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    req.on('error', reject);
  });
}

function splitTextForQuery(text, maxLen = 1800) {
  const clean = String(text || '');
  if (clean.length <= maxLen) return [clean];
  const parts = [];
  let cursor = 0;
  while (cursor < clean.length) {
    if (cursor + maxLen >= clean.length) {
      parts.push(clean.slice(cursor));
      break;
    }
    let splitIdx = clean.lastIndexOf('\n', cursor + maxLen);
    if (splitIdx <= cursor + Math.floor(maxLen * 0.4)) {
      splitIdx = clean.lastIndexOf('. ', cursor + maxLen);
      if (splitIdx > cursor) splitIdx += 1;
    }
    if (splitIdx <= cursor + Math.floor(maxLen * 0.4)) {
      splitIdx = clean.lastIndexOf(' ', cursor + maxLen);
    }
    if (splitIdx <= cursor) {
      splitIdx = cursor + maxLen;
    }
    parts.push(clean.slice(cursor, splitIdx).trim());
    cursor = splitIdx;
  }
  return parts.filter(Boolean);
}

async function callGtxTranslate(text, targetLang = 'ru', sourceLang = 'auto') {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
  const { buffer } = await httpsGetBuffer(url, 12000);
  const parsed = JSON.parse(buffer.toString('utf8'));
  let translatedText = '';
  if (Array.isArray(parsed) && Array.isArray(parsed[0])) {
    for (const seg of parsed[0]) {
      if (Array.isArray(seg) && typeof seg[0] === 'string') {
        translatedText += seg[0];
      }
    }
  }
  const detectedLang = (Array.isArray(parsed) && typeof parsed[2] === 'string') ? parsed[2] : sourceLang;
  return { translatedText, detectedLang };
}

class TranslatorService {
  getSupportedLanguages() {
    return SUPPORTED_LANGUAGES;
  }

  async translateSingle(text, targetLang = 'ru', sourceLang = 'auto', autoSwap = false) {
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      return { translatedText: '', detectedLang: sourceLang, targetLang };
    }

    let effTarget = (targetLang || 'ru').trim();
    const chunks = splitTextForQuery(cleanText, 1800);
    let results = [];
    let detectedLang = sourceLang || 'auto';

    for (const chunk of chunks) {
      const res = await callGtxTranslate(chunk, effTarget, sourceLang || 'auto');
      results.push(res.translatedText);
      if (res.detectedLang && res.detectedLang !== 'auto') {
        detectedLang = res.detectedLang;
      }
    }

    // If user translated Russian text with default 'ru' target via context menu, auto-swap to English
    if (autoSwap && detectedLang && effTarget.toLowerCase().startsWith(detectedLang.toLowerCase())) {
      effTarget = detectedLang.toLowerCase().startsWith('ru') ? 'en' : 'ru';
      results = [];
      for (const chunk of chunks) {
        const res = await callGtxTranslate(chunk, effTarget, detectedLang);
        results.push(res.translatedText);
      }
    }

    return {
      translatedText: results.join(' ').trim(),
      detectedLang,
      targetLang: effTarget
    };
  }

  async translateBatch(texts, targetLang = 'ru', sourceLang = 'auto') {
    if (!Array.isArray(texts) || texts.length === 0) {
      return { translations: [], detectedLang: sourceLang };
    }

    const SEP = '\n⟦9182⟧\n';
    const batches = [];
    let curTexts = [];
    let curLen = 0;

    for (let i = 0; i < texts.length; i++) {
      const item = String(texts[i] || '').replace(/⟦9182⟧/g, '');
      const itemLen = item.length + SEP.length;
      if (curTexts.length > 0 && (curLen + itemLen > 1600 || curTexts.length >= 25)) {
        batches.push(curTexts);
        curTexts = [];
        curLen = 0;
      }
      curTexts.push(item);
      curLen += itemLen;
    }
    if (curTexts.length > 0) batches.push(curTexts);

    const batchResults = new Array(batches.length);
    let detectedLang = sourceLang || 'auto';

    // Run up to 3 batches concurrently
    let nextIdx = 0;
    const worker = async () => {
      while (nextIdx < batches.length) {
        const idx = nextIdx++;
        const group = batches[idx];
        const joined = group.join(SEP);
        try {
          const res = await callGtxTranslate(joined, targetLang, sourceLang);
          if (res.detectedLang && res.detectedLang !== 'auto') {
            detectedLang = res.detectedLang;
          }
          const split = res.translatedText.split(/\s*⟦\s*9182\s*⟧\s*/);
          if (split.length === group.length) {
            batchResults[idx] = split.map(s => s.trim());
          } else {
            // Fallback: translate items individually if delimiter count drifted
            const fallbackArr = [];
            for (const item of group) {
              if (!item.trim()) {
                fallbackArr.push(item);
              } else {
                const single = await callGtxTranslate(item, targetLang, sourceLang);
                fallbackArr.push(single.translatedText);
              }
            }
            batchResults[idx] = fallbackArr;
          }
        } catch (err) {
          batchResults[idx] = group;
        }
      }
    };

    const workers = [];
    const concurrency = Math.min(3, batches.length);
    for (let w = 0; w < concurrency; w++) {
      workers.push(worker());
    }
    await Promise.all(workers);

    const translations = [];
    for (const part of batchResults) {
      if (Array.isArray(part)) {
        translations.push(...part);
      }
    }

    return { translations, detectedLang, targetLang };
  }

  async fetchTtsAudio(text, lang = 'ru') {
    const clean = String(text || '').trim();
    if (!clean) {
      throw new Error('Empty text for TTS');
    }

    // Split text into <=180 char chunks for Google TTS endpoint limit
    const chunks = splitTextForQuery(clean, 180);
    const mp3Buffers = [];

    for (const chunk of chunks) {
      const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(chunk)}`;
      const { buffer } = await httpsGetBuffer(ttsUrl, 10000);
      if (buffer && buffer.length > 0) {
        mp3Buffers.push(buffer);
      }
    }

    if (mp3Buffers.length === 0) {
      throw new Error('TTS returned empty audio');
    }

    const merged = Buffer.concat(mp3Buffers);
    return {
      success: true,
      dataUrl: `data:audio/mpeg;base64,${merged.toString('base64')}`
    };
  }

  async fetchTimedText(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (e) {
      throw new Error('Invalid timedtext URL');
    }
    const allowedHosts = ['www.youtube.com', 'youtube.com', 'video.google.com'];
    if (!allowedHosts.includes(parsed.hostname.toLowerCase())) {
      throw new Error('Untrusted timedtext host');
    }
    const { buffer } = await httpsGetBuffer(url, 12000);
    return buffer.toString('utf8');
  }

  async fetchYouTubeCaptions(options = {}) {
    const { videoId, targetLang = 'ru', apiKey: initialKey, visitorData: initialVisitor } = options;
    const cleanId = String(videoId || '').trim();
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(cleanId)) {
      throw new Error('Invalid YouTube videoId');
    }

    const doFetch = getRuntimeFetch();
    let apiKey = initialKey || '';
    let visitorData = initialVisitor || '';

    if (!apiKey || !visitorData) {
      const watchResp = await doFetch(`https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      });
      if (watchResp.ok) {
        const html = await watchResp.text();
        if (!apiKey) apiKey = (html.match(/"INNERTUBE_API_KEY":"([^"]+)"/) || [])[1] || '';
        if (!visitorData) visitorData = (html.match(/"VISITOR_DATA":"([^"]+)"/) || [])[1] || '';
      }
    }

    const clients = [
      {
        clientId: '3',
        clientName: 'ANDROID',
        clientVersion: '20.10.38',
        ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
        extraClient: { osName: 'Android', osVersion: '14' }
      },
      {
        clientId: '2',
        clientName: 'MWEB',
        clientVersion: '2.20250312.04.00',
        ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36',
        extraClient: {}
      }
    ];

    const tl = String(targetLang || 'ru').toLowerCase();
    for (const c of clients) {
      try {
        const playerUrl = `https://www.youtube.com/youtubei/v1/player${apiKey ? `?key=${encodeURIComponent(apiKey)}&prettyPrint=false` : '?prettyPrint=false'}`;
        const pResp = await doFetch(playerUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': c.ua,
            'X-Youtube-Client-Name': c.clientId,
            'X-Youtube-Client-Version': c.clientVersion,
            ...(visitorData ? { 'X-Goog-Visitor-Id': visitorData } : {})
          },
          body: JSON.stringify({
            videoId: cleanId,
            context: {
              client: {
                clientName: c.clientName,
                clientVersion: c.clientVersion,
                hl: 'en',
                gl: 'US',
                ...(visitorData ? { visitorData } : {}),
                ...c.extraClient
              }
            }
          })
        });
        if (!pResp.ok) continue;
        const data = await pResp.json();
        const tracks = (data && data.captions && data.captions.playerCaptionsTracklistRenderer && data.captions.playerCaptionsTracklistRenderer.captionTracks) || [];
        if (!Array.isArray(tracks) || tracks.length === 0) continue;

        const nonTarget = tracks.filter((t) => !(t.languageCode || '').toLowerCase().startsWith(tl));
        if (nonTarget.length === 0) {
          return { success: false, alreadyTargetLang: true, tracksCount: tracks.length };
        }
        const track = nonTarget.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
                      nonTarget.find((t) => t.kind !== 'asr') ||
                      nonTarget.find((t) => t.languageCode === 'en') ||
                      nonTarget[0];
        if (!track || !track.baseUrl) continue;

        const ttUrl = track.baseUrl.startsWith('/') ? `https://www.youtube.com${track.baseUrl}` : track.baseUrl;
        const ttResp = await doFetch(ttUrl, { headers: { 'User-Agent': c.ua } });
        if (!ttResp.ok) continue;
        const payload = await ttResp.text();
        const trimmed = String(payload || '').trim();
        if (!trimmed || trimmed.startsWith('<html') || trimmed.includes('<title>Sorry')) continue;

        return {
          success: true,
          payload,
          languageCode: track.languageCode || 'auto',
          tracksCount: tracks.length,
          client: c.clientName
        };
      } catch (e) {}
    }

    return { success: false, tracksCount: 0 };
  }
}

module.exports = new TranslatorService();
