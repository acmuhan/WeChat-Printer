import { DurableObject } from 'cloudflare:workers';
import printerText from '../printable-text.js';
import printerResponse from '../print-response.js';
import printerAccountType from '../account-type.js';
import imageProxy from '../image-proxy.js';
import telegramLayout from '../telegram-layout.js';
import {
  clearSessionCookie,
  readCookie,
  sessionCookie,
  sessionSecret,
  signSession,
  timingSafeEqual,
  verifySession,
  SESSION_TTL_MS,
} from './auth.mjs';
import {
  MERGE_WINDOW_MS,
  photoTaskNodes,
  reserveUserTask,
  textTaskNodes,
} from './batch.mjs';
import { bytesToBase64 } from './bytes.mjs';
import {
  clientIp,
  loginAllowed,
  recordLoginFailure,
} from './login-limit.mjs';

const printableText = printerText.printableText;
const printApiResult = printerResponse.printApiResult;
const { hasAccountType, normalizeAccountType } = printerAccountType;
const STATE_KEY = 'listener';
const MAX_LOGS = 200;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const TARGET_HOST = 'https://payapp.wechatpay.cn';

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

function text(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers } });
}

function loginPage(message = '', status = message ? 401 : 200) {
  const error = message ? `<p class="error">${message}</p>` : '';
  return new Response(`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>小票机</title>
  <style>
    :root { color-scheme: light dark; font-family: "Noto Sans SC", "PingFang SC", sans-serif; --bg: #f7f8fb; --card: #ffffff; --text: #1f2937; --muted: #6b7280; --border: #e5e7eb; --primary: #2563eb; }
    body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: var(--bg); color: var(--text); }
    form { width: min(420px, calc(100% - 32px)); padding: 28px; border: 1px solid var(--border); border-radius: 16px; background: var(--card); box-shadow: 0 12px 32px rgb(15 23 42 / 0.08); }
    h1 { margin: 0 0 8px; font-size: 24px; letter-spacing: -0.02em; }
    p { color: var(--muted); line-height: 1.5; }
    label { display: grid; gap: 8px; font-weight: 600; font-size: 14px; }
    input, button { min-height: 40px; border-radius: 8px; font: inherit; }
    input { padding: 8px 12px; border: 1px solid var(--border); background: var(--card); color: var(--text); }
    button { margin-top: 16px; width: 100%; border: 0; background: var(--primary); color: white; font-weight: 600; }
    .error { color: #dc2626; }
    @media (prefers-color-scheme: dark) {
      :root { --bg: #111827; --card: #1f2937; --text: #f9fafb; --muted: #9ca3af; --border: #374151; --primary: #60a5fa; }
      button { color: #111827; }
    }
  </style>
</head>
<body>
  <form method="post" action="/api/login">
    <h1>小票机</h1>
    <p>输入访问密码</p>
    ${error}
    <label>密码<input name="password" type="password" autocomplete="current-password" required /></label>
    <button type="submit">进入</button>
  </form>
</body>
</html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function missingPasswordPage() {
  return new Response('SITE_PASSWORD is not configured. Set the Worker secret before using the hosted site.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function isAuthenticated(request, env) {
  try {
    const secret = await sessionSecret(env);
    if (!secret) return false;
    return verifySession(secret, readCookie(request));
  } catch {
    return false;
  }
}

function sanitizePrintPayload(bodyText) {
  try {
    const payload = JSON.parse(bodyText);
    const root = payload?.ad_content?.user_define_template?.root;
    if (!Array.isArray(root)) return bodyText;
    root.forEach((node) => {
      node?.text?.column?.forEach((column) => {
        if (typeof column?.value === 'string') column.value = printableText(column.value);
      });
      node?.content?.lines?.linelist?.forEach((line) => {
        if (Array.isArray(line?.column)) line.column = line.column.map((value) => typeof value === 'string' ? printableText(value) : value);
      });
      if (node?.icon?.type === 1 && typeof node.icon.value === 'string') node.icon.value = printableText(node.icon.value);
    });
    return JSON.stringify(payload);
  } catch {
    return bodyText;
  }
}

async function readPrintResponse(response) {
  const bodyText = await response.text();
  return { bodyText, result: printApiResult(response.status, bodyText), contentType: response.headers.get('content-type') || 'application/json; charset=utf-8' };
}

async function proxyPrint(request, url) {
  const sid = url.searchParams.get('sid');
  if (!sid) return json({ error: 'sid is required' }, 400);
  const body = sanitizePrintPayload(await request.text());
  const upstream = await fetch(`${TARGET_HOST}/smartqr/printerad/printad?sid=${encodeURIComponent(sid)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  const printed = await readPrintResponse(upstream);
  const status = printed.result.ok ? upstream.status : (upstream.ok ? 502 : upstream.status);
  return new Response(printed.bodyText, {
    status,
    headers: { 'Content-Type': printed.contentType, 'Cache-Control': 'no-store' },
  });
}

async function fetchPublicImage(startUrl) {
  let current = startUrl;
  for (let hop = 0; hop < 5; hop += 1) {
    if (imageProxy.isBlockedImageUrl(current)) return { error: 'Image host is not allowed', status: 400 };
    let upstream;
    try {
      upstream = await fetch(current, { redirect: 'manual' });
    } catch {
      return { error: 'Image request failed', status: 502 };
    }
    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      if (!location) return { error: 'Image request failed', status: 502 };
      try {
        current = new URL(location, current);
      } catch {
        return { error: 'Image request failed', status: 502 };
      }
      continue;
    }
    return { upstream, finalUrl: current };
  }
  return { error: 'Too many image redirects', status: 400 };
}

async function proxyImage(url) {
  let target;
  try { target = new URL(url.searchParams.get('url')); } catch { return text('A valid image URL is required', 400); }
  if (!['http:', 'https:'].includes(target.protocol)) return text('Only HTTP(S) image URLs are supported', 400);
  if (imageProxy.isBlockedImageUrl(target)) return text('Image host is not allowed', 400);
  try {
    const fetched = await fetchPublicImage(target);
    if (fetched.error) return text(fetched.error, fetched.status);
    const upstream = fetched.upstream;
    if (!upstream.ok) return text('Image request failed', upstream.status || 502);
    const bytes = new Uint8Array(await upstream.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return text('Image is too large', 413);
    const contentType = imageProxy.resolveImageType(upstream.headers.get('content-type'), bytes);
    if (!contentType) return text('Only PNG, JPEG, GIF, WebP, or BMP images are allowed', 415);
    return new Response(bytes, { headers: imageProxy.imageProxyHeaders(contentType) });
  } catch {
    return text('Image request failed', 502);
  }
}

function parseDataUrl(dataUrl, maxBytes) {
  const match = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([a-z0-9+/=]+)$/i);
  if (!match) throw new Error('只支持 PNG、JPEG 或 WebP 图片');
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const binary = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
  if (!binary.length || binary.length > maxBytes) throw new Error(`图片大小必须在 ${Math.floor(maxBytes / (1024 * 1024))}MB 以内`);
  const extension = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1];
  return { mime, extension, binary };
}

function imageHostConfig(value = {}) {
  const provider = value.provider === 'cfbed' ? 'cfbed' : 'imgchr';
  if (provider === 'imgchr') return { provider, cacheExpireDays: 7, deleteExpiredCache: false };
  const base = new URL(String(value.baseUrl || '').trim());
  if (!['http:', 'https:'].includes(base.protocol)) throw new Error('CloudFlare ImgBed 地址只支持 HTTP 或 HTTPS');
  return {
    provider,
    baseUrl: base.toString().replace(/\/$/, ''),
    token: String(value.token || '').trim(),
    authCode: String(value.authCode || '').trim(),
    uploadChannel: String(value.uploadChannel || '').trim(),
    cacheExpireDays: Number.isFinite(Number(value.cacheExpireDays)) ? Number(value.cacheExpireDays) : 7,
    deleteExpiredCache: value.deleteExpiredCache === true,
  };
}

async function uploadToImgchr(dataUrl) {
  const { mime, extension, binary } = parseDataUrl(dataUrl, 8 * 1024 * 1024);
  const landing = await fetch('https://imgchr.com/', { headers: { 'User-Agent': 'WeChatPrinter/1.0' } });
  if (!landing.ok) throw new Error(`无法连接 Imgchr（HTTP ${landing.status}）`);
  const html = await landing.text();
  const token = html.match(/auth_token\s*=\s*["']([^"']+)["']/i)?.[1] || '';
  if (!token) throw new Error('Imgchr 未返回上传授权信息');
  const cookie = landing.headers.getSetCookie?.().map((value) => value.split(';')[0]).join('; ') || '';
  const form = new FormData();
  form.set('source', new File([binary], `receipt.${extension}`, { type: mime }));
  form.set('type', 'file');
  form.set('action', 'upload');
  form.set('privacy', '0');
  form.set('timestamp', `${Date.now()}`);
  form.set('auth_token', token);
  const uploaded = await fetch('https://imgchr.com/json', {
    method: 'POST',
    headers: { Accept: 'application/json', 'User-Agent': 'WeChatPrinter/1.0', ...(cookie ? { Cookie: cookie } : {}) },
    body: form,
  });
  const result = await uploaded.json().catch(() => ({}));
  const directUrl = result?.image?.url || result?.image?.image?.url || result?.success?.image?.url;
  const pageUrl = result?.image?.url_viewer || result?.image?.url_short || '';
  if (!uploaded.ok || !directUrl) throw new Error(result?.error?.message || result?.status_txt || `Imgchr 上传失败（HTTP ${uploaded.status}）`);
  return { directUrl, pageUrl };
}

async function uploadToCfBed(dataUrl, config) {
  const { mime, extension, binary } = parseDataUrl(dataUrl, 20 * 1024 * 1024);
  const query = new URLSearchParams({ returnFormat: 'full' });
  if (config.authCode) query.set('authCode', config.authCode);
  if (config.uploadChannel) query.set('uploadChannel', config.uploadChannel);
  const form = new FormData();
  form.set('file', new File([binary], `receipt.${extension}`, { type: mime }));
  const headers = { Accept: 'application/json', 'User-Agent': 'WeChatPrinter/1.0' };
  if (config.token) headers.Authorization = `Bearer ${config.token}`;
  const uploaded = await fetch(`${config.baseUrl}/upload?${query}`, { method: 'POST', headers, body: form });
  const result = await uploaded.json().catch(() => ({}));
  const item = Array.isArray(result) ? result[0] : result;
  let directUrl = item?.publicUrl || item?.url || item?.src;
  if (directUrl && !/^https?:\/\//i.test(directUrl)) directUrl = new URL(directUrl, `${config.baseUrl}/`).toString();
  if (!uploaded.ok || !directUrl) throw new Error(result?.message || result?.error || item?.message || `CloudFlare ImgBed 上传失败（HTTP ${uploaded.status}）`);
  return { directUrl, pageUrl: directUrl };
}

async function uploadHostedImage(dataUrl, settings) {
  const config = imageHostConfig(settings);
  return config.provider === 'cfbed' ? uploadToCfBed(dataUrl, config) : uploadToImgchr(dataUrl);
}

function emptyState() {
  return {
    running: false,
    token: '',
    sid: '',
    deviceSn: '',
    accountType: '',
    apiBase: 'https://api.telegram.org',
    maxPerMinute: 2,
    maxCharsPerTask: 0,
    photoEnabled: true,
    stickerEnabled: true,
    replyPrinting: '正在打印，请稍候。',
    replyPrinted: '已打印。',
    replyPrintFailed: '打印失败，请稍后重试。',
    replyUnsupported: '该消息类型不支持打印，请发送文字。',
    replyRateLimited: '操作太频繁，请稍后再试。',
    imageHost: { provider: 'imgchr' },
    adminUserIds: [],
    blacklist: {},
    webhookSecret: '',
  };
}

async function readState(env) {
  if (!env.TELEGRAM_STATE) return emptyState();
  const raw = await env.TELEGRAM_STATE.get(STATE_KEY);
  if (!raw) return emptyState();
  try { return { ...emptyState(), ...JSON.parse(raw) }; } catch { return emptyState(); }
}

async function writeState(env, state) {
  if (!env.TELEGRAM_STATE) throw new Error('托管 Telegram 需要绑定 KV 命名空间 TELEGRAM_STATE');
  const next = { ...emptyState(), ...state };
  delete next.logs;
  delete next.lastMessage;
  delete next.error;
  delete next.userTasks;
  await env.TELEGRAM_STATE.put(STATE_KEY, JSON.stringify(next));
  return next;
}

function publicStatus(state, runtime = {}) {
  const logs = runtime.logs || [];
  return {
    hosted: true,
    running: Boolean(state.running),
    lastMessage: runtime.lastMessage || '',
    error: runtime.error || '',
    retryCount: 0,
    logs,
    userCount: 0,
    messageCount: logs.length,
    queueCount: runtime.queueCount || 0,
    maxPerMinute: state.maxPerMinute,
    maxCharsPerTask: state.maxCharsPerTask,
    blacklist: Object.values(state.blacklist || {}),
    stickerEnabled: false,
    webmStickerEnabled: false,
    photoEnabled: state.photoEnabled !== false,
    imageHost: {
      provider: state.imageHost?.provider || 'imgchr',
      cacheExpireDays: state.imageHost?.cacheExpireDays ?? 7,
      deleteExpiredCache: false,
      cleanup: { permissionDisabled: false },
    },
    limitations: {
      stickers: 'Cloudflare Workers 没有 ffmpeg，托管模式会跳过 sticker 和 WebM。',
      photos: '托管模式会上传原图打印，不做本地 Floyd-Steinberg 处理。',
      proxy: '托管模式不支持 Telegram HTTP 代理。',
    },
  };
}

async function telegramApi(state, method, params) {
  const response = await fetch(`${state.apiBase}/bot${state.token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok === false) throw new Error(result.description || `Telegram ${method} 失败`);
  return result.result;
}

function webhookSecret(env, state) {
  return String(env.TELEGRAM_WEBHOOK_SECRET || state.webhookSecret || '').trim();
}

function listenerStub(env) {
  if (!env.TELEGRAM_LISTENER) throw new Error('托管 Telegram 需要绑定 Durable Object TELEGRAM_LISTENER');
  return env.TELEGRAM_LISTENER.getByName('listener');
}

function loginStub(env) {
  if (!env.LOGIN_THROTTLE) return null;
  return env.LOGIN_THROTTLE.getByName('login');
}

async function startTelegram(request, env) {
  if (!env.TELEGRAM_STATE) return json({ error: '托管 Telegram 需要绑定 KV 命名空间 TELEGRAM_STATE' }, 400);
  if (!env.TELEGRAM_LISTENER) return json({ error: '托管 Telegram 需要绑定 Durable Object TELEGRAM_LISTENER' }, 400);
  const body = await request.json().catch(() => ({}));
  const accountType = normalizeAccountType(body.account_type, null);
  if (!body.token || !body.sid || !body.device_sn || !hasAccountType(accountType)) {
    return json({ error: 'token、设备 SN、SID 和 account_type 都不能为空' }, 400);
  }
  if (body.proxy_enabled) return json({ error: '托管模式不支持 Telegram HTTP 代理，请关闭代理后再启动。' }, 400);
  const state = await readState(env);
  state.token = String(body.token).trim();
  state.sid = String(body.sid).trim();
  state.deviceSn = String(body.device_sn).trim();
  state.accountType = accountType;
  state.apiBase = String(body.api_base || 'https://api.telegram.org').replace(/\/$/, '');
  state.maxPerMinute = Math.max(0, Math.min(100, Math.floor(Number(body.max_per_minute) || 0))) || (body.max_per_minute === 0 ? 0 : 2);
  if (body.max_per_minute === 0 || body.max_per_minute === '0') state.maxPerMinute = 0;
  state.maxCharsPerTask = Math.max(0, Math.floor(Number(body.max_chars_per_task) || 0));
  state.photoEnabled = body.photo_enabled !== false;
  state.stickerEnabled = body.sticker_enabled !== false;
  state.replyPrinting = String(body.reply_printing || state.replyPrinting);
  state.replyPrinted = String(body.reply_printed || state.replyPrinted);
  state.replyPrintFailed = String(body.reply_print_failed || state.replyPrintFailed);
  state.replyUnsupported = String(body.reply_unsupported || '托管模式暂不支持 sticker 或 WebM，请发送文字或图片。');
  state.replyRateLimited = String(body.reply_rate_limited || state.replyRateLimited);
  state.imageHost = body.image_host || state.imageHost;
  state.adminUserIds = Array.isArray(body.admin_user_ids) ? body.admin_user_ids.map(String) : [];
  state.webhookSecret = webhookSecret(env, state) || crypto.randomUUID().replace(/-/g, '');
  await telegramApi(state, 'getMe', {});
  const origin = new URL(request.url).origin;
  await telegramApi(state, 'setWebhook', {
    url: `${origin}/api/telegram/webhook`,
    secret_token: state.webhookSecret,
    allowed_updates: ['message'],
    drop_pending_updates: true,
  });
  state.running = true;
  await listenerStub(env).reset();
  await listenerStub(env).noteStart();
  await writeState(env, state);
  return json({ running: true, hosted: true });
}

async function stopTelegram(env) {
  const state = await readState(env);
  if (state.token) {
    try { await telegramApi(state, 'deleteWebhook', { drop_pending_updates: false }); } catch (error) {
      if (env.TELEGRAM_LISTENER) await listenerStub(env).setError(error.message);
    }
  }
  state.running = false;
  state.token = '';
  if (env.TELEGRAM_LISTENER) {
    await listenerStub(env).noteStop();
    await listenerStub(env).resetQueue();
  }
  if (env.TELEGRAM_STATE) await writeState(env, state);
  return json({ running: false });
}

function senderName(from) {
  return [from?.first_name, from?.last_name].filter(Boolean).join(' ') || from?.username || '用户';
}

async function printNodes(state, nodes) {
  const payload = {
    device_sn: state.deviceSn,
    sid: state.sid,
    account_type: state.accountType,
    ad_content: { user_define_template: { root: nodes } },
  };
  const response = await fetch(`${TARGET_HOST}/smartqr/printerad/printad?sid=${encodeURIComponent(state.sid)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: sanitizePrintPayload(JSON.stringify(payload)),
  });
  const printed = await readPrintResponse(response);
  if (!printed.result.ok) throw new Error(printed.result.error);
}

async function reply(state, chatId, message) {
  if (!chatId || !message) return;
  await telegramApi(state, 'sendMessage', { chat_id: chatId, text: message });
}

async function handleWebhook(request, env) {
  const state = await readState(env);
  const expected = webhookSecret(env, state);
  const provided = request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
  if (!expected || !(await timingSafeEqual(expected, provided))) return text('unauthorized', 401);
  if (!state.running || !state.token) return json({ ok: true });
  const update = await request.json().catch(() => ({}));
  await listenerStub(env).handleUpdate(update);
  return json({ ok: true });
}

export class LoginThrottle extends DurableObject {
  async check(ip) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const record = await this.ctx.storage.get(`ip:${ip}`);
      return loginAllowed(record);
    });
  }

  async fail(ip) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const next = recordLoginFailure(await this.ctx.storage.get(`ip:${ip}`));
      await this.ctx.storage.put(`ip:${ip}`, next);
      return loginAllowed(next);
    });
  }

  async succeed(ip) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const record = await this.ctx.storage.get(`ip:${ip}`);
      if (record) await this.ctx.storage.delete(`ip:${ip}`);
    });
  }
}

export class TelegramListener extends DurableObject {
  async handleUpdate(update) {
    return this.ctx.blockConcurrencyWhile(() => this.processUpdate(update));
  }

  async runtime() {
    return {
      logs: (await this.ctx.storage.get('logs')) || [],
      lastMessage: (await this.ctx.storage.get('lastMessage')) || '',
      error: (await this.ctx.storage.get('error')) || '',
      queueCount: ((await this.ctx.storage.get('queue')) || []).length,
    };
  }

  async queueCount() {
    return ((await this.ctx.storage.get('queue')) || []).length;
  }

  async addLog(type, message, detail = '') {
    const logs = [...((await this.ctx.storage.get('logs')) || []), {
      time: new Date().toLocaleString('zh-CN'),
      type,
      message,
      detail,
    }].slice(-MAX_LOGS);
    await this.ctx.storage.put('logs', logs);
  }

  async setError(message) {
    await this.ctx.storage.put('error', String(message || ''));
  }

  async noteStart() {
    await this.ctx.storage.put('logs', []);
    await this.ctx.storage.put('lastMessage', '');
    await this.ctx.storage.put('error', '');
    await this.addLog('system', '托管监听已启动', '使用 Telegram webhook。500 ms 内的消息会合并打印。sticker 和 WebM 会跳过。');
  }

  async noteStop() {
    await this.addLog('system', '监听已停止');
  }

  async clearLogs() {
    await this.ctx.storage.put('logs', []);
  }

  async resetQueue() {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.delete('queue');
    await this.ctx.storage.delete('userTasks');
  }

  async reset() {
    await this.resetQueue();
    await this.ctx.storage.delete('logs');
    await this.ctx.storage.delete('lastMessage');
    await this.ctx.storage.delete('error');
  }

  async alarm() {
    return this.ctx.blockConcurrencyWhile(() => this.flushQueue());
  }

  async processUpdate(update) {
    const env = this.env;
    const state = await readState(env);
    if (!state.running || !state.token) return;
    const message = update?.message;
    if (!message) return;
    const sender = senderName(message.from);
    const userId = String(message.from?.id || message.chat?.id || 'unknown');
    const chatId = message.chat?.id;
    try {
      if (message.chat?.type !== 'private') {
        await this.addLog('ignored', `${sender} 的非私聊消息已忽略`);
        return;
      }
      const blocked = state.blacklist?.[userId];
      if (blocked && (blocked.blockedUntil === null || blocked.blockedUntil > Date.now())) {
        await this.addLog('blocked', `${sender} 的消息已拦截`, blocked.reason || '');
        await reply(state, chatId, state.replyRateLimited);
        return;
      }
      const textValue = typeof message.text === 'string' ? message.text : '';
      if (textValue.startsWith('/start') || textValue.startsWith('/whoami')) {
        await reply(state, chatId, textValue.startsWith('/whoami') ? `你的 Telegram ID 是 ${userId}` : '已连接小票机。请直接发送要打印的文字。');
        await this.addLog('filtered', `${sender} 的指令已回复`);
        return;
      }
      if (textValue.startsWith('/') || String(message.caption || '').startsWith('/')) {
        await this.addLog('ignored', `${sender} 的指令已忽略`);
        return;
      }
      if (message.sticker) {
        await this.addLog('filtered', `${sender} 的 sticker 已跳过`, 'Workers 无 ffmpeg');
        await reply(state, chatId, state.replyUnsupported);
        return;
      }
      if (message.photo) {
        await this.enqueuePhoto(state, message, sender, userId, chatId);
        return;
      }
      const task = textTaskNodes(sender, textValue);
      if (!task.printable || message.document || message.video || message.voice || message.animation || message.audio) {
        await this.addLog('filtered', `${sender} 的非文字消息已跳过`);
        await reply(state, chatId, state.replyUnsupported);
        return;
      }
      if (state.maxCharsPerTask && task.printable.length > state.maxCharsPerTask) {
        await this.addLog('limited', `${sender}：${task.printable}`, '超过字数限制');
        await reply(state, chatId, state.replyRateLimited);
        return;
      }
      await this.enqueueTask(state, {
        userId,
        chatId,
        kind: 'text',
        printText: `${sender}：${task.printable}`,
        nodes: task.nodes,
        continuationNodes: task.continuationNodes,
      });
    } catch (error) {
      await this.setError(error.message);
      await this.addLog('failed', `${sender} 的消息未打印`, error.message);
      try { await reply(state, chatId, state.replyPrintFailed); } catch { /* ignore reply failure */ }
    }
  }

  async enqueuePhoto(state, message, sender, userId, chatId) {
    if (!state.photoEnabled) {
      await this.addLog('filtered', `${sender} 的图片已跳过`);
      await reply(state, chatId, state.replyUnsupported);
      return;
    }
    const caption = typeof message.caption === 'string' ? message.caption : '';
    const printableCaption = printerText.printableText(caption).trim();
    if (state.maxCharsPerTask && printableCaption.length > state.maxCharsPerTask) {
      await this.addLog('limited', `${sender}：图片`, '超过字数限制');
      await reply(state, chatId, state.replyRateLimited);
      return;
    }
    const photo = message.photo[message.photo.length - 1];
    const file = await telegramApi(state, 'getFile', { file_id: photo.file_id });
    const fileResponse = await fetch(`${state.apiBase}/file/bot${state.token}/${file.file_path}`);
    if (!fileResponse.ok) throw new Error('无法下载 Telegram 图片');
    const bytes = new Uint8Array(await fileResponse.arrayBuffer());
    const uploaded = await uploadHostedImage(`data:image/jpeg;base64,${bytesToBase64(bytes)}`, state.imageHost);
    const task = photoTaskNodes(sender, uploaded.directUrl, caption);
    await this.enqueueTask(state, {
      userId,
      chatId,
      kind: 'image',
      printText: `${sender}：图片${printableCaption ? ` ${printableCaption}` : ''}`,
      nodes: task.nodes,
      continuationNodes: task.continuationNodes,
    });
  }

  async enqueueTask(state, item) {
    const queue = (await this.ctx.storage.get('queue')) || [];
    const userTasks = (await this.ctx.storage.get('userTasks')) || {};
    const alreadyQueued = queue.some((entry) => entry.userId === item.userId);
    const reserved = reserveUserTask(userTasks, item.userId, state.maxPerMinute, alreadyQueued);
    await this.ctx.storage.put('userTasks', reserved.userTasks);
    if (!reserved.allowed) {
      await this.addLog('limited', item.printText);
      await reply(state, item.chatId, state.replyRateLimited);
      return;
    }
    queue.push(item);
    await this.ctx.storage.put('queue', queue);
    await this.addLog('queued', item.printText, '等待 500 ms 合并窗口');
    await this.ctx.storage.setAlarm(Date.now() + MERGE_WINDOW_MS);
  }

  async flushQueue() {
    const queue = (await this.ctx.storage.get('queue')) || [];
    if (!queue.length) return;
    await this.ctx.storage.put('queue', []);
    const state = await readState(this.env);
    if (!state.running || !state.token) return;
    const nodes = telegramLayout.telegramPrintNodes(queue, [{ text: { column: [{ value: '-----------' }] } }]);
    try {
      for (const item of queue) await reply(state, item.chatId, state.replyPrinting);
      await printNodes(state, nodes);
      await this.ctx.storage.put('lastMessage', queue[queue.length - 1].printText);
      await this.ctx.storage.put('error', '');
      for (const item of queue) {
        await this.addLog('printed', item.printText, `批量任务 ${queue.length} 条消息`);
        await reply(state, item.chatId, state.replyPrinted);
      }
    } catch (error) {
      await this.setError(error.message);
      for (const item of queue) {
        await this.addLog('failed', item.printText, error.message);
        try { await reply(state, item.chatId, state.replyPrintFailed); } catch { /* ignore reply failure */ }
      }
    }
  }
}

async function guardLogin(request, env) {
  const stub = loginStub(env);
  if (!stub) return { allowed: true, retryAfterSeconds: 0 };
  return stub.check(clientIp(request));
}

async function failLogin(request, env) {
  const stub = loginStub(env);
  if (!stub) return { allowed: true, retryAfterSeconds: 0 };
  return stub.fail(clientIp(request));
}

async function succeedLogin(request, env) {
  const stub = loginStub(env);
  if (stub) await stub.succeed(clientIp(request));
}

async function handleApi(request, env, url) {
  if (request.method === 'POST' && url.pathname === '/api/login') {
    const gate = await guardLogin(request, env);
    if (!gate.allowed) {
      const retry = { 'Retry-After': String(gate.retryAfterSeconds) };
      const contentType = request.headers.get('content-type') || '';
      if (contentType.includes('application/json')) return json({ error: '尝试次数过多，请稍后再试' }, 429, retry);
      return loginPage('尝试次数过多，请稍后再试', 429);
    }
    const contentType = request.headers.get('content-type') || '';
    let password = '';
    if (contentType.includes('application/json')) password = String((await request.json().catch(() => ({}))).password || '');
    else password = String((await request.formData()).get('password') || '');
    if (!(await timingSafeEqual(password, env.SITE_PASSWORD || ''))) {
      const failed = await failLogin(request, env);
      if (!failed.allowed) {
        const retry = { 'Retry-After': String(failed.retryAfterSeconds) };
        if (contentType.includes('application/json')) return json({ error: '尝试次数过多，请稍后再试' }, 429, retry);
        return loginPage('尝试次数过多，请稍后再试', 429);
      }
      if (contentType.includes('application/json')) return json({ error: '密码不正确' }, 401);
      return loginPage('密码不正确');
    }
    await succeedLogin(request, env);
    const token = await signSession(await sessionSecret(env), Date.now() + SESSION_TTL_MS);
    return new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': sessionCookie(token, request) } });
  }
  if (request.method === 'POST' && url.pathname === '/api/logout') {
    return new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': clearSessionCookie(request) } });
  }
  if (request.method === 'POST' && url.pathname === '/api/telegram/webhook') return handleWebhook(request, env);

  if (!(await isAuthenticated(request, env))) return json({ error: 'unauthorized' }, 401);

  if (request.method === 'GET' && url.pathname === '/api/session') return json({ authenticated: true, hosted: true });
  if (request.method === 'POST' && url.pathname === '/api/print') return proxyPrint(request, url);
  if (request.method === 'GET' && url.pathname === '/api/image') return proxyImage(url);
  if (request.method === 'POST' && url.pathname === '/api/image-host/upload') {
    try {
      const payload = await request.json();
      return json(await uploadHostedImage(payload.dataUrl, payload.settings || payload.imageHost));
    } catch (error) {
      return json({ error: error.message }, 400);
    }
  }
  if (request.method === 'GET' && url.pathname === '/api/config') {
    return json({ hosted: true, storageMode: 'browser' });
  }
  if ((request.method === 'POST' || request.method === 'DELETE') && url.pathname === '/api/config') {
    return json({ error: '托管模式使用浏览器存储，不提供服务器配置文件。' }, 400);
  }
  if (request.method === 'POST' && url.pathname === '/api/settings/image-host') {
    try {
      const settings = imageHostConfig(await request.json().catch(() => ({})));
      if (env.TELEGRAM_STATE) {
        const state = await readState(env);
        state.imageHost = settings;
        await writeState(env, state);
      }
      return json({
        provider: settings.provider,
        baseUrl: settings.baseUrl || '',
        uploadChannel: settings.uploadChannel || '',
        cacheExpireDays: settings.cacheExpireDays,
        deleteExpiredCache: false,
        cleanup: { permissionDisabled: false },
      });
    } catch (error) {
      return json({ error: error.message }, 400);
    }
  }
  if (request.method === 'POST' && url.pathname === '/api/telegram/start') {
    try { return await startTelegram(request, env); } catch (error) { return json({ error: error.message }, 400); }
  }
  if (request.method === 'POST' && url.pathname === '/api/telegram/stop') return stopTelegram(env);
  if (request.method === 'GET' && url.pathname === '/api/telegram/status') {
    const runtime = env.TELEGRAM_LISTENER ? await listenerStub(env).runtime() : {};
    return json(publicStatus(await readState(env), runtime));
  }
  if (request.method === 'GET' && url.pathname === '/api/telegram/blacklist') return json({ blacklist: Object.values((await readState(env)).blacklist || {}) });
  if (request.method === 'POST' && url.pathname === '/api/telegram/logs/clear') {
    if (env.TELEGRAM_LISTENER) await listenerStub(env).clearLogs();
    return json({ cleared: true });
  }
  if (request.method === 'DELETE' && url.pathname.startsWith('/api/telegram/blacklist/')) {
    let userId;
    try {
      userId = decodeURIComponent(url.pathname.slice('/api/telegram/blacklist/'.length));
    } catch {
      return json({ error: 'invalid userId' }, 400);
    }
    const state = await readState(env);
    delete state.blacklist[userId];
    if (env.TELEGRAM_STATE) await writeState(env, state);
    return json({ removed: true, blacklist: Object.values(state.blacklist || {}) });
  }
  return text('Not found', 404);
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (!env.SITE_PASSWORD) return missingPasswordPage();

      if (url.pathname.startsWith('/api/')) return await handleApi(request, env, url);

      if (!(await isAuthenticated(request, env))) {
        if (request.method === 'GET' || request.method === 'HEAD') return loginPage();
        return text('unauthorized', 401);
      }

      return env.ASSETS.fetch(request);
    } catch {
      const url = new URL(request.url);
      if (url.pathname === '/api/image') return text('Image request failed', 502);
      if (url.pathname.startsWith('/api/')) return json({ error: 'Request failed' }, 500);
      return loginPage();
    }
  },
};
