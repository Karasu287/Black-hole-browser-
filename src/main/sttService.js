const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { spawn } = require('child_process');
const { app } = require('electron');

class SttService {
  constructor() {
    this._ffmpegAvailable = null;
  }

  _getUserWhisperDir() {
    const userData = (app && typeof app.getPath === 'function')
      ? app.getPath('userData')
      : path.join(process.env.APPDATA || process.env.HOME || '.', 'Black hole Browser');
    return path.join(userData, 'whisper');
  }

  _findFirstExisting(candidates) {
    for (const p of candidates) {
      if (p && typeof p === 'string') {
        try {
          if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
        } catch (_) {}
      }
    }
    return '';
  }

  _resolveWhisperBinary(settings = {}) {
    const dir = this._getUserWhisperDir();
    const binDir = path.join(__dirname, 'bin', 'whisper');
    return this._findFirstExisting([
      settings.whisperBinaryPath,
      path.join(dir, 'whisper-cli.exe'),
      path.join(dir, 'main.exe'),
      path.join(binDir, 'whisper-cli.exe'),
      path.join(binDir, 'main.exe')
    ]);
  }

  _resolveWhisperModel(settings = {}) {
    const dir = this._getUserWhisperDir();
    const binDir = path.join(__dirname, 'bin', 'whisper');
    const names = ['ggml-small.bin', 'ggml-base.bin', 'ggml-tiny.bin', 'ggml-medium.bin'];
    const candidates = [settings.whisperModelPath];
    for (const d of [dir, binDir]) {
      for (const n of names) candidates.push(path.join(d, n));
    }
    return this._findFirstExisting(candidates);
  }

  async checkFfmpeg() {
    if (this._ffmpegAvailable !== null) return this._ffmpegAvailable;
    return new Promise((resolve) => {
      try {
        const proc = spawn('ffmpeg', ['-version'], { stdio: 'ignore', windowsHide: true });
        proc.on('error', () => { this._ffmpegAvailable = false; resolve(false); });
        proc.on('close', (code) => { this._ffmpegAvailable = (code === 0); resolve(this._ffmpegAvailable); });
      } catch (_) {
        this._ffmpegAvailable = false;
        resolve(false);
      }
    });
  }

  async getStatus(settings = {}) {
    const whisperBin = this._resolveWhisperBinary(settings);
    const whisperModel = this._resolveWhisperModel(settings);
    const hasFfmpeg = await this.checkFfmpeg();
    const localReady = Boolean(whisperBin && whisperModel && hasFfmpeg);
    const engine = settings.sttEngine === 'off' ? 'off' : 'whisper_local';
    return {
      engine,
      hasFfmpeg,
      whisperBin,
      whisperModel,
      localReady,
      ready: engine !== 'off' && localReady
    };
  }

  _convertToWav16k(inputPath, outputPath) {
    return new Promise((resolve, reject) => {
      const args = ['-y', '-i', inputPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', outputPath];
      const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      let errText = '';
      proc.stderr.on('data', (d) => { errText += d.toString('utf8').slice(-400); });
      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code === 0 && fs.existsSync(outputPath)) return resolve(outputPath);
        reject(new Error(`ffmpeg exited with ${code}: ${errText}`));
      });
    });
  }

  async _transcribeGroq(audioBuf, filename, mimeType, apiKey, language = '') {
    return new Promise((resolve, reject) => {
      const boundary = `----BHWhisper${Date.now().toString(16)}`;
      const parts = [];
      const addField = (name, value) => {
        parts.push(Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
          'utf8'
        ));
      };
      addField('model', 'whisper-large-v3-turbo');
      addField('response_format', 'verbose_json');
      if (language && language !== 'auto') addField('language', String(language).split('-')[0].toLowerCase());

      parts.push(Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mimeType || 'audio/webm'}\r\n\r\n`,
        'utf8'
      ));
      parts.push(audioBuf);
      parts.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));
      const body = Buffer.concat(parts);

      const req = https.request({
        protocol: 'https:',
        hostname: 'api.groq.com',
        port: 443,
        path: '/openai/v1/audio/transcriptions',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${String(apiKey).trim()}`,
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': body.length
        },
        timeout: 20000
      }, (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { raw += c; });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return reject(new Error(`Groq HTTP ${res.statusCode}: ${raw.slice(0, 200)}`));
          }
          try {
            const json = JSON.parse(raw);
            const segs = Array.isArray(json.segments) && json.segments.length > 0
              ? json.segments.map(s => ({
                  startSec: Number(s.start) || 0,
                  endSec: Number(s.end) || (Number(s.start) || 0) + 2,
                  text: String(s.text || '').trim()
                })).filter(s => s.text)
              : (json.text ? [{ startSec: 0, endSec: 5, text: String(json.text).trim() }] : []);
            resolve({
              success: true,
              engine: 'groq',
              language: json.language || language || 'auto',
              text: String(json.text || '').trim(),
              segments: segs
            });
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on('timeout', () => { req.destroy(new Error('Groq STT timeout')); });
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  async _transcribeLocalWhisper(audioBuf, ext, whisperBin, whisperModel, language = '') {
    const tmpBase = path.join(os.tmpdir(), `bh_stt_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`);
    const inputPath = `${tmpBase}.${ext || 'webm'}`;
    const wavPath = `${tmpBase}.wav`;
    const outPrefix = `${tmpBase}_out`;
    const jsonPath = `${outPrefix}.json`;

    try {
      fs.writeFileSync(inputPath, audioBuf);
      await this._convertToWav16k(inputPath, wavPath);

      const threads = Math.max(2, Math.min(8, Math.floor((os.cpus() || []).length / 2) || 4));
      const langArg = (language && language !== 'auto') ? String(language).split('-')[0].toLowerCase() : 'auto';
      const args = ['-m', whisperModel, '-f', wavPath, '-oj', '-of', outPrefix, '-l', langArg, '-t', String(threads), '-np'];

      await new Promise((resolve, reject) => {
        const proc = spawn(whisperBin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
        let stderr = '';
        const timer = setTimeout(() => {
          try { proc.kill(); } catch (_) {}
          reject(new Error('whisper.cpp timeout'));
        }, 45000);
        proc.stderr.on('data', (d) => { stderr += d.toString('utf8').slice(-400); });
        proc.on('error', (err) => { clearTimeout(timer); reject(err); });
        proc.on('close', (code) => {
          clearTimeout(timer);
          if (code === 0) return resolve();
          reject(new Error(`whisper.cpp exited ${code}: ${stderr}`));
        });
      });

      if (!fs.existsSync(jsonPath)) {
        return { success: false, engine: 'whisper_local', error: 'whisper.cpp JSON output missing' };
      }
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      const rawSegs = Array.isArray(parsed.transcription) ? parsed.transcription : [];
      const segments = rawSegs.map((s) => ({
        startSec: (Number(s.offsets && s.offsets.from) || 0) / 1000,
        endSec: (Number(s.offsets && s.offsets.to) || 0) / 1000,
        text: String(s.text || '').trim()
      })).filter(s => s.text && !/^\[.*\]$/.test(s.text));

      return {
        success: true,
        engine: 'whisper_local',
        language: (parsed.result && parsed.result.language) || language || 'auto',
        text: segments.map(s => s.text).join(' ').trim(),
        segments
      };
    } finally {
      for (const f of [inputPath, wavPath, jsonPath]) {
        try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {}
      }
    }
  }

  async transcribeChunk(audioBytes, options = {}, settings = {}) {
    const buf = Buffer.isBuffer(audioBytes) ? audioBytes : Buffer.from(audioBytes || []);
    if (!buf || buf.length < 256) {
      return { success: false, error: 'Empty audio chunk' };
    }

    const mimeType = options.mimeType || 'audio/webm';
    const ext = mimeType.includes('mp4') ? 'mp4' : (mimeType.includes('ogg') ? 'ogg' : 'webm');
    const engine = settings.sttEngine || 'auto';
    if (engine === 'off') {
      return { success: false, disabled: true, error: 'STT отключён в настройках' };
    }

    const status = await this.getStatus(settings);
    if (status.localReady) {
      try {
        return await this._transcribeLocalWhisper(buf, ext, status.whisperBin, status.whisperModel, options.language);
      } catch (err) {
        return { success: false, status, error: err && err.message ? err.message : String(err) };
      }
    }

    return {
      success: false,
      needsSetup: true,
      status,
      error: 'Локальный whisper.cpp не найден (укажите пути к whisper-cli.exe и ggml-*.bin)'
    };
  }
}

module.exports = new SttService();
