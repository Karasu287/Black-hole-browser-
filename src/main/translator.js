const http = require('http');
const https = require('https');
const { URL } = require('url');
const { spawn } = require('child_process');

const WINRT_TTS_PS_SCRIPT = `
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line -or $line -eq 'EXIT') { break }
  try {
    $job = $line | ConvertFrom-Json
    $lang = [string]$job.lang
    $gender = [string]$job.gender
    $rate = [double]$job.rate
    if ($rate -lt 0.75) { $rate = 0.75 }
    if ($rate -gt 1.45) { $rate = 1.45 }
    $voices = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
    $v = $voices | Where-Object { $_.Language.StartsWith($lang, [StringComparison]::OrdinalIgnoreCase) -and $_.Gender.ToString() -eq $gender } | Select-Object -First 1
    if (-not $v) {
      [Console]::WriteLine('{"error":"no_voice"}')
      continue
    }
    $s.Voice = $v
    $s.Options.SpeakingRate = $rate
    $op = $s.SynthesizeTextToStreamAsync([string]$job.text)
    $st = $asTask.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null, @($op)).GetAwaiter().GetResult()
    $len = [int]$st.Size
    $dr = New-Object Windows.Storage.Streams.DataReader($st.GetInputStreamAt(0))
    $lOp = $dr.LoadAsync($len)
    $null = $asTask.MakeGenericMethod([uint32]).Invoke($null, @($lOp)).GetAwaiter().GetResult()
    $bytes = New-Object byte[] $len
    $dr.ReadBytes($bytes)
    $dr.Dispose()
    $st.Dispose()
    $b64 = [Convert]::ToBase64String($bytes)
    [Console]::WriteLine(('{"voice":"' + $v.DisplayName + '","gender":"' + $v.Gender.ToString() + '","b64":"' + $b64 + '"}'))
  } catch {
    [Console]::WriteLine('{"error":"synth_failed"}')
  }
}
`;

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

function postJsonForAudio(targetUrl, payload, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (e) {
      return reject(new Error('Invalid URL'));
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return reject(new Error('Unsupported protocol'));
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const req = client.request({
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: `${parsed.pathname}${parsed.search}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': body.length,
        'Accept': 'audio/wav, audio/mpeg, application/octet-stream, */*'
      },
      timeout: timeoutMs
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (res.statusCode !== 200 || buf.length === 0) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        resolve({ buffer: buf, contentType: String(res.headers['content-type'] || '').toLowerCase() });
      });
      res.on('error', reject);
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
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

async function fetchBufferWithFallback(targetUrl, timeoutMs = 12000) {
  try {
    return await httpsGetBuffer(targetUrl, timeoutMs);
  } catch (httpErr) {
    // Do not retry 4xx/5xx via net.fetch unless it was a transport/TLS/DNS failure
    if (httpErr && /^HTTP\s+\d+/.test(httpErr.message || '')) {
      throw httpErr;
    }
    const runtimeFetch = getRuntimeFetch();
    if (typeof runtimeFetch !== 'function') {
      throw httpErr;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await runtimeFetch(targetUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          'Accept': '*/*'
        },
        signal: controller.signal
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const arrBuf = await resp.arrayBuffer();
      return {
        buffer: Buffer.from(arrBuf),
        contentType: resp.headers.get('content-type') || ''
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

function parseSingleApiResponse(rawText, sourceLang = 'auto') {
  const parsed = JSON.parse(rawText);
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

function parseClients5Response(rawText, sourceLang = 'auto') {
  const parsed = JSON.parse(rawText);
  if (Array.isArray(parsed)) {
    // Expected shapes: [["перевод", "en"]] or ["перевод"]
    const first = parsed[0];
    if (Array.isArray(first) && typeof first[0] === 'string') {
      return {
        translatedText: first[0],
        detectedLang: (typeof first[1] === 'string' && first[1]) ? first[1] : sourceLang
      };
    }
    if (typeof first === 'string') {
      return { translatedText: parsed.join('\n'), detectedLang: sourceLang };
    }
  } else if (parsed && Array.isArray(parsed.sentences)) {
    const translatedText = parsed.sentences.map(s => (s && s.trans) || '').join('');
    const detectedLang = parsed.src || sourceLang;
    return { translatedText, detectedLang };
  }
  throw new Error('Unexpected clients5 response');
}

async function callGtxTranslate(text, targetLang = 'ru', sourceLang = 'auto') {
  const sl = sourceLang || 'auto';
  const tl = targetLang || 'ru';
  const q = encodeURIComponent(text);

  const candidates = [
    {
      name: 'googleapis-dict-chrome-ex',
      url: `https://translate.googleapis.com/translate_a/single?client=dict-chrome-ex&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${q}`,
      parse: (raw) => parseSingleApiResponse(raw, sl)
    },
    {
      name: 'clients5-dict-chrome-ex',
      url: `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&q=${q}`,
      parse: (raw) => parseClients5Response(raw, sl)
    },
    {
      name: 'googleapis-gtx',
      url: `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${q}`,
      parse: (raw) => parseSingleApiResponse(raw, sl)
    }
  ];

  // Fallback to MyMemory for concise single-text snippets when Google endpoints fail
  if (String(text || '').length <= 480) {
    const guessedSrc = sl !== 'auto'
      ? sl
      : (/[а-яА-ЯёЁ]/.test(text) ? 'ru' : (tl === 'en' ? 'ru' : 'en'));
    if (guessedSrc && guessedSrc.toLowerCase() !== tl.toLowerCase()) {
      candidates.push({
        name: 'mymemory',
        url: `https://api.mymemory.translated.net/get?q=${q}&langpair=${encodeURIComponent(`${guessedSrc}|${tl}`)}`,
        parse: (raw) => {
          const data = JSON.parse(raw);
          const translated = data && data.responseData && data.responseData.translatedText;
          if (!translated || Number(data.responseStatus) >= 400) {
            throw new Error(`MyMemory ${data && data.responseStatus ? data.responseStatus : 'error'}`);
          }
          return { translatedText: String(translated), detectedLang: guessedSrc };
        }
      });
    }
  }

  let lastErr = null;
  for (const endpoint of candidates) {
    try {
      const { buffer } = await fetchBufferWithFallback(endpoint.url, 12000);
      const result = endpoint.parse(buffer.toString('utf8'));
      if (result && typeof result.translatedText === 'string' && result.translatedText.trim().length > 0) {
        return result;
      }
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error('All translation endpoints failed');
}

class TranslatorService {
  constructor() {
    this._winRtProc = null;
    this._winRtBuf = '';
    this._winRtQueue = [];
  }

  _ensureWinRtWorker() {
    if (process.platform !== 'win32') return null;
    if (this._winRtProc && !this._winRtProc.killed && this._winRtProc.exitCode === null) {
      return this._winRtProc;
    }
    const ps = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', WINRT_TTS_PS_SCRIPT], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });
    this._winRtBuf = '';
    ps.stdout.on('data', (chunk) => {
      this._winRtBuf += chunk.toString('utf8');
      let nl;
      while ((nl = this._winRtBuf.indexOf('\n')) !== -1) {
        const line = this._winRtBuf.slice(0, nl).trim();
        this._winRtBuf = this._winRtBuf.slice(nl + 1);
        if (!line) continue;
        const job = this._winRtQueue.shift();
        if (job) {
          clearTimeout(job.timer);
          try {
            job.resolve(JSON.parse(line));
          } catch (e) {
            job.resolve({ error: 'parse_error' });
          }
        }
      }
    });
    ps.on('exit', () => {
      while (this._winRtQueue.length > 0) {
        const job = this._winRtQueue.shift();
        clearTimeout(job.timer);
        job.resolve({ error: 'worker_exited' });
      }
      if (this._winRtProc === ps) this._winRtProc = null;
    });
    ps.on('error', () => {});
    this._winRtProc = ps;
    return ps;
  }

  synthesizeWinRtTts(text, lang = 'ru', gender = 'Male', rate = 1.0) {
    return new Promise((resolve) => {
      const ps = this._ensureWinRtWorker();
      if (!ps) return resolve({ error: 'unsupported' });

      const cleanLang = String(lang || 'ru').split('-')[0].toLowerCase();
      const job = {
        resolve,
        timer: setTimeout(() => {
          const idx = this._winRtQueue.indexOf(job);
          if (idx >= 0) this._winRtQueue.splice(idx, 1);
          resolve({ error: 'timeout' });
        }, 8000)
      };
      this._winRtQueue.push(job);
      try {
        ps.stdin.write(JSON.stringify({ text: String(text || ''), lang: cleanLang, gender, rate: Number(rate) || 1.0 }) + '\n');
      } catch (e) {
        clearTimeout(job.timer);
        const idx = this._winRtQueue.indexOf(job);
        if (idx >= 0) this._winRtQueue.splice(idx, 1);
        resolve({ error: 'write_failed' });
      }
    });
  }

  dispose() {
    try {
      if (this._winRtProc && !this._winRtProc.killed) {
        this._winRtProc.stdin.write('EXIT\n');
        this._winRtProc.kill();
      }
    } catch (e) {}
    this._winRtProc = null;
  }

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
    let failedBatches = 0;
    let lastError = '';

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
          failedBatches++;
          lastError = (err && err.message) || 'Translation failed';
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

    const allFailed = batches.length > 0 && failedBatches >= batches.length;
    return {
      translations,
      detectedLang,
      targetLang,
      failedBatches,
      error: allFailed ? (lastError || 'Translation request failed') : undefined
    };
  }

  trimWavSilence(wavBuf) {
  try {
    if (!Buffer.isBuffer(wavBuf) || wavBuf.length < 44) return wavBuf;
    if (wavBuf.subarray(0, 4).toString('ascii') !== 'RIFF' || wavBuf.subarray(8, 12).toString('ascii') !== 'WAVE') {
      return wavBuf;
    }

    let pos = 12;
    let sampleRate = 16000;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataOff = -1;
    let dataLen = 0;

    while (pos + 8 <= wavBuf.length) {
      const id = wavBuf.subarray(pos, pos + 4).toString('ascii');
      const sz = wavBuf.readUInt32LE(pos + 4);
      if (id === 'fmt ' && pos + 24 <= wavBuf.length) {
        const audioFormat = wavBuf.readUInt16LE(pos + 8);
        if (audioFormat !== 1) return wavBuf;
        numChannels = wavBuf.readUInt16LE(pos + 10) || 1;
        sampleRate = wavBuf.readUInt32LE(pos + 12) || 16000;
        bitsPerSample = wavBuf.readUInt16LE(pos + 22) || 16;
      } else if (id === 'data') {
        dataOff = pos + 8;
        dataLen = Math.min(sz, wavBuf.length - dataOff);
        break;
      }
      pos += 8 + sz + (sz % 2);
    }

    if (dataOff < 0 || bitsPerSample !== 16) return wavBuf;
    const blockAlign = numChannels * 2;
    const totalFrames = Math.floor(dataLen / blockAlign);
    if (totalFrames <= 0) return wavBuf;

    let firstLoud = -1;
    let lastLoud = -1;
    const thresh = Math.round(32768 * 0.012);
    for (let f = 0; f < totalFrames; f++) {
      let peak = 0;
      const frameByte = dataOff + f * blockAlign;
      for (let ch = 0; ch < numChannels; ch++) {
        const v = Math.abs(wavBuf.readInt16LE(frameByte + ch * 2));
        if (v > peak) peak = v;
      }
      if (peak > thresh) {
        if (firstLoud === -1) firstLoud = f;
        lastLoud = f;
      }
    }

    if (firstLoud === -1 || lastLoud <= firstLoud) return wavBuf;
    const leadFrames = Math.round(sampleRate * 0.015);
    const trailFrames = Math.round(sampleRate * 0.045);
    const startFrame = Math.max(0, firstLoud - leadFrames);
    const endFrame = Math.min(totalFrames, lastLoud + trailFrames);

    const headerBuf = Buffer.from(wavBuf.subarray(0, dataOff));
    const pcmSlice = Buffer.from(wavBuf.subarray(dataOff + startFrame * blockAlign, dataOff + endFrame * blockAlign));

    // Soft 10ms fade-in/out to prevent clicks at boundaries
    const fadeFrames = Math.min(Math.round(sampleRate * 0.010), Math.floor((endFrame - startFrame) / 4));
    const outFrames = endFrame - startFrame;
    for (let f = 0; f < fadeFrames; f++) {
      const gainIn = f / fadeFrames;
      const gainOut = f / fadeFrames;
      for (let ch = 0; ch < numChannels; ch++) {
        const offIn = f * blockAlign + ch * 2;
        pcmSlice.writeInt16LE(Math.round(pcmSlice.readInt16LE(offIn) * gainIn), offIn);
        const offOut = (outFrames - 1 - f) * blockAlign + ch * 2;
        pcmSlice.writeInt16LE(Math.round(pcmSlice.readInt16LE(offOut) * gainOut), offOut);
      }
    }

    headerBuf.writeUInt32LE(headerBuf.length + pcmSlice.length - 8, 4);
    headerBuf.writeUInt32LE(pcmSlice.length, dataOff - 4);
    return Buffer.concat([headerBuf, pcmSlice]);
  } catch (e) {
    return wavBuf;
  }
}

  async fetchTtsAudio(text, lang = 'ru', options = {}) {
    const clean = String(text || '').trim();
    if (!clean) {
      throw new Error('Empty text for TTS');
    }

    const rawProfile = (options && options.voiceProfile) || 'adaptive';
    const voiceProfile = rawProfile === 'male_baritone' ? 'male' : rawProfile;
    const speakerGender = (options && options.speakerGender) || null;
    const desiredRate = Math.min(1.25, Math.max(0.95, Number(options && options.rate) || 1.0));

    let settings = null;
    try {
      const storage = require('./storage');
      if (storage && typeof storage.getSettings === 'function') {
        settings = storage.getSettings();
      }
    } catch (e) {}

    const engine = settings && settings.videoTranslateEngine;
    const rawEndpoint = settings && typeof settings.localTtsEndpoint === 'string' ? settings.localTtsEndpoint.trim() : '';
    const nowMs = Date.now();
    const downKey = `${engine}|${rawEndpoint}`;
    if (
      (engine === 'xtts' || engine === 'fish_speech') &&
      /^https?:\/\//i.test(rawEndpoint) &&
      (!this._localTtsDown || this._localTtsDown.key !== downKey || nowMs > this._localTtsDown.until)
    ) {
      try {
        const endpoint = rawEndpoint.replace(/\/+$/, '');
        const xttsLang = String(lang || 'ru').toLowerCase().startsWith('zh')
          ? 'zh-cn'
          : String(lang || 'ru').split('-')[0].toLowerCase();
        const targetUrl = engine === 'xtts' ? `${endpoint}/tts_to_audio/` : `${endpoint}/v1/tts`;
        let cloneRef = null;
        try {
          cloneRef = require('./voiceCloneRef').getReference();
        } catch (_) {}
        const devicePref = (settings && settings.videoTranslateDevice) || 'auto';
        const payload = engine === 'xtts'
          ? {
              text: clean,
              language: xttsLang,
              speaker_wav: (cloneRef && cloneRef.wavPath) ? cloneRef.wavPath : 'default',
              ...(devicePref !== 'auto' ? { device: devicePref } : {})
            }
          : {
              text: clean,
              format: 'wav',
              ...(devicePref !== 'auto' ? { device: devicePref } : {}),
              ...(cloneRef && cloneRef.base64 ? { references: [{ audio: cloneRef.base64, text: '' }] } : {})
            };

        const { buffer, contentType } = await postJsonForAudio(targetUrl, payload, 1500);
        const isTextError = contentType.includes('application/json') || contentType.includes('text/html');
        if (buffer && buffer.length > 0 && !isTextError) {
          this._localTtsDown = null;
          const mime = contentType.includes('mpeg') ? 'audio/mpeg' : 'audio/wav';
          return {
            success: true,
            dataUrl: `data:${mime};base64,${buffer.toString('base64')}`,
            engine,
            voice: engine,
            gender: speakerGender || 'Neutral',
            pitchScale: 1.0
          };
        }
        this._localTtsDown = { key: downKey, until: nowMs + 30000 };
      } catch (e) {
        // Local neural TTS server unavailable — trip 30s circuit breaker so fallback to WinRT/Google is instant
        this._localTtsDown = { key: downKey, until: nowMs + 30000 };
      }
    }

    let preferWinRtGender = null;
    if (voiceProfile === 'male') {
      preferWinRtGender = 'Male';
    } else if (voiceProfile === 'female_system') {
      preferWinRtGender = 'Female';
    } else if (voiceProfile === 'adaptive' && speakerGender === 'Male') {
      preferWinRtGender = 'Male';
    }

    if (preferWinRtGender) {
      try {
        const winRes = await this.synthesizeWinRtTts(clean, lang, preferWinRtGender, desiredRate);
        if (winRes && winRes.b64) {
          const trimmedWav = this.trimWavSilence(Buffer.from(winRes.b64, 'base64'));
          return {
            success: true,
            dataUrl: `data:audio/wav;base64,${trimmedWav.toString('base64')}`,
            engine: 'winrt',
            voice: winRes.voice || preferWinRtGender,
            gender: winRes.gender || preferWinRtGender,
            pitchScale: 1.0
          };
        }
      } catch (e) {}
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
      dataUrl: `data:audio/mpeg;base64,${merged.toString('base64')}`,
      engine: 'google',
      voice: 'Женский (Elena)',
      gender: 'Female',
      pitchScale: 1.0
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

    const fetchCandidates = [];
    if (typeof global.fetch === 'function') fetchCandidates.push(global.fetch.bind(global));
    const runtimeFetch = getRuntimeFetch();
    if (runtimeFetch && runtimeFetch !== global.fetch) fetchCandidates.push(runtimeFetch);
    const doFetch = async (url, opts) => {
      let lastErr = null;
      for (const fn of fetchCandidates) {
        try {
          const r = await fn(url, opts);
          if (r && r.ok) return r;
          lastErr = new Error(`HTTP ${r ? r.status : 0}`);
        } catch (e) {
          lastErr = e;
        }
      }
      throw lastErr || new Error('All fetch candidates failed');
    };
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
      },
      {
        clientId: '5',
        clientName: 'IOS',
        clientVersion: '20.10.4',
        ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
        extraClient: { deviceModel: 'iPhone16,2', osName: 'iOS', osVersion: '18.3.2' }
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
