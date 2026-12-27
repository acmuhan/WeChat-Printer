import {
  DEFAULT_CACHE_EXPIRE_DAYS,
  DEFAULT_IMAGE_HOST,
  DEFAULT_TELEGRAM,
  DEVICE_DRAFT_KEY,
  IMAGE_HOST_KEY,
  MAX_CACHE_EXPIRE_DAYS,
  SAVED_DEVICES_KEY,
  STORAGE_MODE_KEY,
  TELEGRAM_API_KEY,
  TELEGRAM_DRAFT_KEY,
  TELEGRAM_PROXY_KEY,
  TELEGRAM_RULES_KEY,
} from './constants.js';
import { normalizeAccountType as normalizeStoredAccountType } from './compat.js';

export function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; }
}

export function writeDraft(key, values) {
  try { localStorage.setItem(key, JSON.stringify(values)); } catch { /* browser storage may be unavailable */ }
}

export function browserStorageMode() {
  return localStorage.getItem(STORAGE_MODE_KEY) === 'local' ? 'local' : 'browser';
}

export function normalizeCacheExpireDays(value) {
  if (value === undefined || value === null || String(value).trim() === '') return DEFAULT_CACHE_EXPIRE_DAYS;
  const days = Number(value);
  return Number.isFinite(days) ? Math.max(0, Math.min(MAX_CACHE_EXPIRE_DAYS, Math.floor(days))) : DEFAULT_CACHE_EXPIRE_DAYS;
}

export function normalizeAccountType(value) {
  const normalized = normalizeStoredAccountType(value, 2);
  return normalized === '' ? 2 : normalized;
}

export function readSavedDevices({ storageMode, localConfig, deviceDraft }) {
  let source;
  if (storageMode === 'local' && localConfig) {
    source = localConfig.device?.sn && localConfig.device?.sid ? [localConfig.device] : [];
  } else {
    const draft = deviceDraft || readDraft(DEVICE_DRAFT_KEY);
    const hasDraft = Object.prototype.hasOwnProperty.call(draft, 'sn')
      || Object.prototype.hasOwnProperty.call(draft, 'sid')
      || Object.prototype.hasOwnProperty.call(draft, 'accountType')
      || Object.prototype.hasOwnProperty.call(draft, 'account_type');
    if (hasDraft) source = draft.sn && draft.sid ? [draft] : [];
    else {
      try {
        const legacy = JSON.parse(localStorage.getItem(SAVED_DEVICES_KEY) || '[]');
        source = Array.isArray(legacy) && legacy.length ? [legacy[0]] : [];
      } catch { source = []; }
    }
  }
  return Array.isArray(source) ? source.filter((item) => item?.sn && item?.sid).map((item) => ({
    sn: String(item.sn),
    sid: String(item.sid),
    account_type: normalizeAccountType(item.account_type ?? item.accountType),
  })) : [];
}

export function clearBrowserConfig() {
  [SAVED_DEVICES_KEY, TELEGRAM_API_KEY, TELEGRAM_PROXY_KEY, TELEGRAM_RULES_KEY, DEVICE_DRAFT_KEY, TELEGRAM_DRAFT_KEY, IMAGE_HOST_KEY]
    .forEach((key) => localStorage.removeItem(key));
}

export function writeBrowserConfig(config) {
  localStorage.setItem(DEVICE_DRAFT_KEY, JSON.stringify({
    sn: config.device?.sn || '',
    sid: config.device?.sid || '',
    accountType: config.device?.accountType ?? config.device?.account_type ?? '',
  }));
  localStorage.setItem(TELEGRAM_DRAFT_KEY, JSON.stringify({
    proxyEnabled: Boolean(config.telegram?.proxyEnabled),
    apiBase: config.telegram?.apiBase || '',
    token: config.telegram?.token || '',
  }));
  localStorage.setItem(TELEGRAM_API_KEY, config.telegram?.apiBase || '');
  localStorage.setItem(TELEGRAM_PROXY_KEY, config.telegram?.proxyUrl || '');
  localStorage.setItem(TELEGRAM_RULES_KEY, JSON.stringify({
    maxPerMinute: config.telegram?.maxPerMinute ?? 2,
    maxCharsPerTask: config.telegram?.maxCharsPerTask ?? 0,
    rateLimitStrikeWindowMinutes: config.telegram?.rateLimitStrikeWindowMinutes ?? 1,
    rateLimitPenaltyMinutes: config.telegram?.rateLimitPenaltyMinutes || [2, 10, 1440],
    rateLimitBlacklistOnThird: config.telegram?.rateLimitBlacklistOnThird === true,
    adminUserIds: config.telegram?.adminUserIds || [],
    blacklist: config.telegram?.blacklist || [],
    stickerEnabled: config.telegram?.stickerEnabled !== false,
    webmStickerEnabled: config.telegram?.webmStickerEnabled !== false,
    webmStickerFrame: config.telegram?.webmStickerFrame || 'penultimate',
    photoEnabled: config.telegram?.photoEnabled !== false,
    reply_printing: config.telegram?.reply_printing || '',
    reply_printed: config.telegram?.reply_printed || '',
    reply_print_failed: config.telegram?.reply_print_failed || '',
    reply_unsupported: config.telegram?.reply_unsupported || '',
    reply_rate_limited: config.telegram?.reply_rate_limited || '',
    proxyEnabled: Boolean(config.telegram?.proxyEnabled),
  }));
  localStorage.setItem(IMAGE_HOST_KEY, JSON.stringify(config.imageHost || { provider: 'imgchr' }));
  localStorage.removeItem(SAVED_DEVICES_KEY);
}

export function readImageHostSettings() {
  try {
    const value = JSON.parse(localStorage.getItem(IMAGE_HOST_KEY) || '{}');
    return value?.provider === 'cfbed' ? {
      provider: 'cfbed',
      baseUrl: String(value.baseUrl || ''),
      token: String(value.token || ''),
      authCode: String(value.authCode || ''),
      uploadChannel: String(value.uploadChannel || ''),
      cacheExpireDays: normalizeCacheExpireDays(value.cacheExpireDays),
      deleteExpiredCache: value.deleteExpiredCache === true,
    } : { ...DEFAULT_IMAGE_HOST };
  } catch {
    return { ...DEFAULT_IMAGE_HOST };
  }
}

export function normalizeImageHost(value) {
  return value?.provider === 'cfbed'
    ? { ...value, cacheExpireDays: normalizeCacheExpireDays(value.cacheExpireDays), deleteExpiredCache: value.deleteExpiredCache === true }
    : { ...DEFAULT_IMAGE_HOST };
}

export function restoreBrowserState() {
  const device = readDraft(DEVICE_DRAFT_KEY);
  const telegramDraft = readDraft(TELEGRAM_DRAFT_KEY);
  const telegram = {
    ...DEFAULT_TELEGRAM,
    apiBase: telegramDraft.apiBase || localStorage.getItem(TELEGRAM_API_KEY) || DEFAULT_TELEGRAM.apiBase,
    token: typeof telegramDraft.token === 'string' ? telegramDraft.token : '',
    proxyEnabled: Boolean(telegramDraft.proxyEnabled),
    proxyUrl: telegramDraft.proxyUrl || localStorage.getItem(TELEGRAM_PROXY_KEY) || '',
  };
  try {
    const rules = JSON.parse(localStorage.getItem(TELEGRAM_RULES_KEY) || '{}');
    if (Object.prototype.hasOwnProperty.call(rules, 'maxPerMinute')) telegram.maxPerMinute = rules.maxPerMinute;
    if (Object.prototype.hasOwnProperty.call(rules, 'maxCharsPerTask') || Object.prototype.hasOwnProperty.call(rules, 'max_chars_per_task')) {
      telegram.maxCharsPerTask = rules.maxCharsPerTask ?? rules.max_chars_per_task;
    }
    if (Object.prototype.hasOwnProperty.call(rules, 'rateLimitStrikeWindowMinutes')) telegram.rateLimitStrikeWindowMinutes = rules.rateLimitStrikeWindowMinutes;
    if (Array.isArray(rules.rateLimitPenaltyMinutes)) telegram.rateLimitPenaltyMinutes = rules.rateLimitPenaltyMinutes;
    if (Object.prototype.hasOwnProperty.call(rules, 'rateLimitBlacklistOnThird')) telegram.rateLimitBlacklistOnThird = rules.rateLimitBlacklistOnThird === true;
    if (Array.isArray(rules.adminUserIds)) telegram.adminUserIds = rules.adminUserIds;
    if (Array.isArray(rules.blacklist)) telegram.blacklist = rules.blacklist;
    if (Object.prototype.hasOwnProperty.call(rules, 'stickerEnabled') || Object.prototype.hasOwnProperty.call(rules, 'sticker_enabled')) {
      telegram.stickerEnabled = (Object.prototype.hasOwnProperty.call(rules, 'stickerEnabled') ? rules.stickerEnabled : rules.sticker_enabled) !== false;
    }
    if (Object.prototype.hasOwnProperty.call(rules, 'webmStickerEnabled') || Object.prototype.hasOwnProperty.call(rules, 'webm_sticker_enabled')) {
      telegram.webmStickerEnabled = (Object.prototype.hasOwnProperty.call(rules, 'webmStickerEnabled') ? rules.webmStickerEnabled : rules.webm_sticker_enabled) !== false;
    }
    if (['first', 'second', 'penultimate', 'last'].includes(rules.webmStickerFrame || rules.webm_sticker_frame)) {
      telegram.webmStickerFrame = rules.webmStickerFrame || rules.webm_sticker_frame;
    }
    if (Object.prototype.hasOwnProperty.call(rules, 'photoEnabled') || Object.prototype.hasOwnProperty.call(rules, 'photo_enabled')) {
      telegram.photoEnabled = (Object.prototype.hasOwnProperty.call(rules, 'photoEnabled') ? rules.photoEnabled : rules.photo_enabled) !== false;
    }
    ['reply_printing', 'reply_printed', 'reply_print_failed', 'reply_unsupported', 'reply_rate_limited'].forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(rules, key)) telegram[key] = rules[key];
    });
  } catch { /* ignore invalid local preferences */ }

  const sn = typeof device.sn === 'string' ? device.sn : (typeof telegramDraft.deviceSn === 'string' ? telegramDraft.deviceSn : '');
  const sid = typeof device.sid === 'string' ? device.sid : (typeof telegramDraft.sid === 'string' ? telegramDraft.sid : '');
  const accountType = device.accountType ?? device.account_type ?? telegramDraft.accountType ?? telegramDraft.account_type ?? '';
  return {
    device: { sn, sid, accountType: accountType == null ? '' : String(accountType) },
    telegram,
    imageHost: readImageHostSettings(),
  };
}

export function applyServerConfig(config) {
  const value = config || {};
  const telegram = { ...DEFAULT_TELEGRAM, ...(value.telegram || {}) };
  telegram.adminUserIds = Array.isArray(telegram.adminUserIds) ? telegram.adminUserIds : [];
  telegram.rateLimitPenaltyMinutes = Array.isArray(telegram.rateLimitPenaltyMinutes) ? telegram.rateLimitPenaltyMinutes : [2, 10, 1440];
  telegram.webmStickerFrame = ['first', 'second', 'penultimate', 'last'].includes(telegram.webmStickerFrame) ? telegram.webmStickerFrame : 'penultimate';
  return {
    device: {
      sn: value.device?.sn || '',
      sid: value.device?.sid || '',
      accountType: String(value.device?.accountType ?? value.device?.account_type ?? ''),
    },
    telegram,
    imageHost: normalizeImageHost(value.imageHost),
    blacklist: Array.isArray(value.telegram?.blacklist) ? value.telegram.blacklist : [],
  };
}
