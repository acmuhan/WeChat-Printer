export const API_URL = '/api/print?sid=';
export const SAVED_DEVICES_KEY = 'wechat-printer.devices';
export const TELEGRAM_API_KEY = 'wechat-printer.telegram-api';
export const TELEGRAM_PROXY_KEY = 'wechat-printer.telegram-proxy';
export const TELEGRAM_RULES_KEY = 'wechat-printer.telegram-rules';
export const DEVICE_DRAFT_KEY = 'wechat-printer.device-draft';
export const TELEGRAM_DRAFT_KEY = 'wechat-printer.telegram-draft';
export const IMAGE_HOST_KEY = 'wechat-printer.image-host';
export const STORAGE_MODE_KEY = 'wechat-printer.storage-mode';
export const TEXT_LINE_CAPACITY = 32;
export const UINT32_MAX = 4294967295;
export const DEFAULT_CACHE_EXPIRE_DAYS = 7;
export const MAX_CACHE_EXPIRE_DAYS = 36500;
export const MAX_IMAGE_SIZE = 280;
export const MAX_TABLE_COLUMNS = 16;
export const MAX_TEXT_COLUMNS = 4;

export const DEFAULT_TELEGRAM = {
  apiBase: 'https://api.telegram.org',
  token: '',
  proxyEnabled: false,
  proxyUrl: '',
  maxPerMinute: 2,
  maxCharsPerTask: 0,
  rateLimitStrikeWindowMinutes: 1,
  rateLimitPenaltyMinutes: [2, 10, 1440],
  rateLimitBlacklistOnThird: false,
  adminUserIds: [],
  stickerEnabled: true,
  webmStickerEnabled: true,
  webmStickerFrame: 'penultimate',
  photoEnabled: true,
  reply_printing: '正在打印，请稍候。',
  reply_printed: '已打印。',
  reply_print_failed: '打印失败，请稍后重试。',
  reply_unsupported: '该消息类型不支持打印，请发送文字。',
  reply_rate_limited: '操作太频繁，请稍后再试。',
};

export const DEFAULT_IMAGE_HOST = {
  provider: 'imgchr',
  cacheExpireDays: DEFAULT_CACHE_EXPIRE_DAYS,
  deleteExpiredCache: false,
};
