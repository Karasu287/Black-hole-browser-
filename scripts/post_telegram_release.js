const fs = require('fs');
const path = require('path');

const REPO = process.env.GITHUB_REPOSITORY || 'Karasu287/Black-hole-browser-';
const GH_TOKEN = process.env.GITHUB_TOKEN || '';
const TG_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const TG_CHAT_ID = (process.env.TELEGRAM_CHAT_ID || '').trim();
const INPUT_TAG = (process.env.RELEASE_TAG || '').trim();
const CUSTOM_MESSAGE = (process.env.CUSTOM_MESSAGE || '').trim();
const DRY_RUN = String(process.env.DRY_RUN || 'false').toLowerCase() === 'true';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function markdownToTelegramHtml(mdText) {
  const lines = String(mdText || '').split(/\r?\n/);
  const out = [];

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line || line === '---') continue;
    if (/^###\s*/.test(line)) continue;

    // Normalize list markers cleanly
    line = line.replace(/^[-*]\s+/, '• ');

    // Preserve inline code & bold safely via placeholders before HTML escaping
    const tokens = [];
    line = line.replace(/`([^`]+)`/g, (_, code) => {
      const idx = tokens.length;
      tokens.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000T${idx}\u0000`;
    });
    line = line.replace(/\*\*([^*]+)\*\*/g, (_, bold) => {
      const idx = tokens.length;
      tokens.push(`<b>${escapeHtml(bold)}</b>`);
      return `\u0000T${idx}\u0000`;
    });
    line = line.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_, label, url) => {
      const idx = tokens.length;
      tokens.push(`<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`);
      return `\u0000T${idx}\u0000`;
    });

    line = escapeHtml(line);
    while (/\u0000T\d+\u0000/.test(line)) {
      line = line.replace(/\u0000T(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] || '');
    }
    out.push(line);
  }

  return out.join('\n');
}

function extractRussianSectionFromChangelog(tagName) {
  try {
    const changelogPath = path.resolve(__dirname, '..', 'CHANGELOG.md');
    if (!fs.existsSync(changelogPath)) return '';
    const content = fs.readFileSync(changelogPath, 'utf8');
    const cleanVer = String(tagName || '').replace(/^v/i, '');
    if (!cleanVer) return '';

    const escapedVer = cleanVer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sectionRe = new RegExp(`^##\\s*\\[v?${escapedVer}\\][^\\n]*\\n([\\s\\S]*?)(?=^##\\s*\\[|\\Z)`, 'm');
    const match = content.match(sectionRe);
    if (!match) return '';

    const block = match[1];
    const ruMatch = block.match(/###\s*🇷🇺[^\n]*\n([\s\S]*?)(?=\n---|\n##\s*\[|$)/);
    if (ruMatch && ruMatch[1].trim()) {
      return ruMatch[1].trim();
    }
    const enMatch = block.match(/###\s*🇬🇧[^\n]*\n([\s\S]*?)(?=\n---|\n###\s*🇷🇺|\n##\s*\[|$)/);
    return enMatch ? enMatch[1].trim() : block.trim();
  } catch (e) {
    return '';
  }
}

function extractRussianFromReleaseBody(body) {
  const raw = String(body || '').trim();
  if (!raw) return '';
  const ruMatch = raw.match(/###\s*(?:🇷🇺|Что нового|Изменения)[^\n]*\n([\s\S]*?)(?=\n---|\n###\s*🇬🇧|$)/i);
  if (ruMatch && ruMatch[1].trim()) return ruMatch[1].trim();
  return raw;
}

async function ghGet(apiPath) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Black-hole-Telegram-Publisher',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (GH_TOKEN) headers.Authorization = `Bearer ${GH_TOKEN}`;

  const res = await fetch(`https://api.github.com${apiPath}`, { headers });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GitHub API ${apiPath} -> HTTP ${res.status}: ${text}`);
  }
  return JSON.parse(text);
}

async function getTargetRelease() {
  if (INPUT_TAG) {
    const normalizedTag = INPUT_TAG.startsWith('v') ? INPUT_TAG : `v${INPUT_TAG}`;
    return await ghGet(`/repos/${REPO}/releases/tags/${encodeURIComponent(normalizedTag)}`);
  }

  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (eventPath && fs.existsSync(eventPath)) {
    try {
      const payload = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
      if (payload && payload.release && payload.release.tag_name) {
        return payload.release;
      }
    } catch (e) {}
  }

  return await ghGet(`/repos/${REPO}/releases/latest`);
}

async function tgCall(method, payload = null) {
  const url = `https://api.telegram.org/bot${TG_TOKEN}/${method}`;
  const res = await fetch(url, {
    method: payload ? 'POST' : 'GET',
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(`Telegram ${method} failed: ${JSON.stringify(data)}`);
  }
  return data.result;
}

async function main() {
  if (!TG_TOKEN) throw new Error('TELEGRAM_BOT_TOKEN is not set');
  if (!TG_CHAT_ID) throw new Error('TELEGRAM_CHAT_ID is not set');

  const me = await tgCall('getMe');
  console.log(`Bot verified: @${me.username} (id=${me.id})`);

  const chat = await tgCall('getChat', { chat_id: TG_CHAT_ID });
  console.log(`Channel verified: ${chat.title || chat.username} (id=${chat.id}, type=${chat.type})`);

  const member = await tgCall('getChatMember', { chat_id: chat.id, user_id: me.id });
  console.log(`Bot status in channel: ${member.status}, can_post_messages=${member.can_post_messages}`);

  let messageText = '';
  let buttons = [];

  if (CUSTOM_MESSAGE) {
    messageText = CUSTOM_MESSAGE.slice(0, 4096);
    buttons = [{ text: '🌐 GitHub проекта', url: `https://github.com/${REPO}` }];
  } else {
    const release = await getTargetRelease();
    const tag = release.tag_name || 'unknown';
    const releaseUrl = release.html_url || `https://github.com/${REPO}/releases/tag/${tag}`;
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const exeAsset = assets.find((a) => /\.exe$/i.test(a.name || '')) || null;
    const exeUrl = exeAsset ? exeAsset.browser_download_url : '';
    const exeSizeMb = exeAsset && exeAsset.size ? (exeAsset.size / (1024 * 1024)).toFixed(1) : '';

    const rawChanges = extractRussianSectionFromChangelog(tag) || extractRussianFromReleaseBody(release.body);
    let formattedChanges = markdownToTelegramHtml(rawChanges);
    if (formattedChanges.length > 2800) {
      formattedChanges = `${formattedChanges.slice(0, 2790)}\n...`;
    }

    const lines = [
      `🌌 <b>Black hole Browser ${escapeHtml(tag)}</b>`,
      ''
    ];

    if (formattedChanges) {
      lines.push('<b>Что нового:</b>');
      lines.push(formattedChanges);
      lines.push('');
    }

    lines.push(`🔗 <b>Релиз на GitHub:</b> <a href="${escapeHtml(releaseUrl)}">${escapeHtml(tag)}</a>`);
    if (exeUrl) {
      const sizeNote = exeSizeMb ? ` (${exeSizeMb} МБ)` : '';
      lines.push(`📥 <b>Установщик (.exe):</b> <a href="${escapeHtml(exeUrl)}">${escapeHtml(exeAsset.name)}</a>${escapeHtml(sizeNote)}`);
    }

    messageText = lines.join('\n').slice(0, 4096);
    if (exeUrl) buttons.push({ text: '📥 Скачать .exe установщик', url: exeUrl });
    buttons.push({ text: '🌐 GitHub Релиз', url: releaseUrl });
  }

  if (DRY_RUN) {
    console.log('DRY_RUN=true -> skipping sendMessage. Preview:');
    console.log(messageText);
    return;
  }

  const sent = await tgCall('sendMessage', {
    chat_id: TG_CHAT_ID,
    text: messageText,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: buttons.length ? { inline_keyboard: [buttons] } : undefined
  });
  console.log(`SENT_MESSAGE_ID: ${sent.message_id} in ${TG_CHAT_ID}`);
}

main().catch((err) => {
  console.error('TELEGRAM_PUBLISH_ERROR:', err && err.message ? err.message : err);
  process.exit(1);
});
