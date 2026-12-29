const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

class VoiceCloneReference {
  constructor() {
    this.current = null; // { videoId, wavPath, base64, mimeType: 'audio/wav', ts }
    this._busy = false;
  }

  getReference(videoId = null) {
    if (!this.current) return null;
    if (videoId && this.current.videoId && this.current.videoId !== videoId) {
      return null;
    }
    try {
      if (this.current.wavPath && fs.existsSync(this.current.wavPath)) {
        return this.current;
      }
    } catch (_) {}
    return null;
  }

  clearReference() {
    if (this.current && this.current.wavPath) {
      try { if (fs.existsSync(this.current.wavPath)) fs.unlinkSync(this.current.wavPath); } catch (_) {}
    }
    this.current = null;
  }

  _convertToRefWav(inputPath, outputPath) {
    return new Promise((resolve, reject) => {
      // 22050 Hz mono PCM WAV (best standard reference format for XTTS v2 & Fish Speech)
      // Also trim silence slightly and normalize loudness for cleaner voice cloning
      const args = [
        '-y',
        '-i', inputPath,
        '-t', '8',
        '-ar', '22050',
        '-ac', '1',
        '-af', 'loudnorm=I=-18:TP=-2:LRA=11',
        '-c:a', 'pcm_s16le',
        outputPath
      ];
      const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      let errBuf = '';
      proc.stderr.on('data', (d) => { errBuf += d.toString('utf8').slice(-300); });
      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code === 0 && fs.existsSync(outputPath)) return resolve(outputPath);
        reject(new Error(`ffmpeg ref convert failed (${code}): ${errBuf}`));
      });
    });
  }

  async setReferenceFromChunk(audioBytes, { videoId = 'default', mimeType = 'audio/webm' } = {}) {
    if (this._busy) return { success: false, busy: true };
    const buf = Buffer.isBuffer(audioBytes) ? audioBytes : Buffer.from(audioBytes || []);
    if (!buf || buf.length < 1024) {
      return { success: false, error: 'Слишком короткий фрагмент звука' };
    }

    this._busy = true;
    const ext = mimeType.includes('mp4') ? 'mp4' : (mimeType.includes('ogg') ? 'ogg' : 'webm');
    const safeId = String(videoId || 'default').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'default';
    const inputPath = path.join(os.tmpdir(), `bh_vcref_in_${safeId}_${Date.now()}.${ext}`);
    const wavPath = path.join(os.tmpdir(), `bh_vcref_${safeId}_${Date.now()}.wav`);

    try {
      fs.writeFileSync(inputPath, buf);
      await this._convertToRefWav(inputPath, wavPath);
      const wavBuf = fs.readFileSync(wavPath);
      if (!wavBuf || wavBuf.length < 4096) {
        try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch (_) {}
        return { success: false, error: 'Пустой референс-файл' };
      }

      this.clearReference();
      this.current = {
        videoId: safeId,
        wavPath,
        base64: wavBuf.toString('base64'),
        bytes: wavBuf.length,
        mimeType: 'audio/wav',
        ts: Date.now()
      };
      return { success: true, videoId: safeId, wavPath, bytes: wavBuf.length };
    } catch (err) {
      try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch (_) {}
      return { success: false, error: err && err.message ? err.message : String(err) };
    } finally {
      try { if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath); } catch (_) {}
      this._busy = false;
    }
  }
}

module.exports = new VoiceCloneReference();
