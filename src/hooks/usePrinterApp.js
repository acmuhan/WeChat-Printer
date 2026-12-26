import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { containsUnsupportedText, isSidExpired } from '../lib/compat.js';
import {
  API_URL,
  DEFAULT_IMAGE_HOST,
  DEFAULT_TELEGRAM,
  DEVICE_DRAFT_KEY,
  IMAGE_HOST_KEY,
  SAVED_DEVICES_KEY,
  STORAGE_MODE_KEY,
  TELEGRAM_API_KEY,
  TELEGRAM_DRAFT_KEY,
  TELEGRAM_PROXY_KEY,
  TELEGRAM_RULES_KEY,
  UINT32_MAX,
} from '../lib/constants.js';
import { defaultContentItems } from '../lib/items.js';
import { buildPayload, developerPreviewIssue, generatedJson, validateDeveloperJson } from '../lib/payload.js';
import {
  applyServerConfig,
  browserStorageMode,
  clearBrowserConfig,
  normalizeCacheExpireDays,
  normalizeImageHost,
  readSavedDevices,
  restoreBrowserState,
  writeBrowserConfig,
  writeDraft,
} from '../lib/storage.js';

const emptyDevice = { sn: '', sid: '', accountType: '' };

function notice(type, title, message) {
  return { type: type || 'info', title, message };
}

export function usePrinterApp() {
  const restored = restoreBrowserState();
  const [device, setDevice] = useState(restored.device.sn || restored.device.sid || restored.device.accountType ? restored.device : emptyDevice);
  const [contentItems, setContentItems] = useState(defaultContentItems);
  const [telegram, setTelegram] = useState({ ...DEFAULT_TELEGRAM, ...restored.telegram });
  const [imageHost, setImageHost] = useState(restored.imageHost || { ...DEFAULT_IMAGE_HOST });
  const [storageMode, setStorageMode] = useState(browserStorageMode);
  const [pendingStorageMode, setPendingStorageMode] = useState(browserStorageMode);
  const [localConfig, setLocalConfig] = useState(null);
  const [blacklist, setBlacklist] = useState(Array.isArray(restored.telegram.blacklist) ? restored.telegram.blacklist : []);
  const [noticeState, setNoticeState] = useState(notice('info', '打印前检查', '请确认设备 SN、SID、account_type 已填写，并确保当前网络可以访问微信支付打印接口。'));
  const [printStatus, setPrintStatus] = useState('准备打印');
  const [serverOnline, setServerOnline] = useState(null);
  const [hosted, setHosted] = useState(false);
  const [telegramRuntime, setTelegramRuntime] = useState({
    running: false,
    status: 'idle',
    last: '未收到消息',
    logs: [],
    pending: false,
  });
  const [developerJson, setDeveloperJson] = useState('');
  const [developerDirty, setDeveloperDirty] = useState(false);
  const [developerStatus, setDeveloperStatus] = useState({ message: 'JSON 可编辑', type: '' });
  const [serverResponse, setServerResponse] = useState('尚未发送请求');
  const [printing, setPrinting] = useState(false);
  const [savingHost, setSavingHost] = useState(false);
  const [deviceVersion, setDeviceVersion] = useState(0);
  const hydrating = useRef(true);
  const saveTimer = useRef(null);
  const pendingLocalSave = useRef(null);
  const autosaveSuspended = useRef(false);
  const inflightSave = useRef(Promise.resolve());
  const lastCleanupNotice = useRef('');
  const storageModeRef = useRef(storageMode);
  storageModeRef.current = storageMode;

  const savedDevices = useMemo(
    () => readSavedDevices({ storageMode, localConfig }),
    [storageMode, localConfig, deviceVersion],
  );

  const jsonText = useMemo(() => generatedJson(device, contentItems), [device, contentItems]);

  const currentConfig = useCallback(() => ({
    device: { sn: device.sn, sid: device.sid, accountType: device.accountType },
    telegram: {
      apiBase: telegram.apiBase,
      token: telegram.token,
      proxyEnabled: telegram.proxyEnabled,
      proxyUrl: telegram.proxyUrl,
      maxPerMinute: Number(telegram.maxPerMinute) || 0,
      maxCharsPerTask: Number(telegram.maxCharsPerTask) || 0,
      stickerEnabled: telegram.stickerEnabled,
      rateLimitStrikeWindowMinutes: Number(telegram.rateLimitStrikeWindowMinutes) || 1,
      rateLimitPenaltyMinutes: (telegram.rateLimitPenaltyMinutes || [2, 10, 1440]).map((value) => Number(value) || 0),
      rateLimitBlacklistOnThird: telegram.rateLimitBlacklistOnThird,
      adminUserIds: Array.isArray(telegram.adminUserIds) ? telegram.adminUserIds : String(telegram.adminUserIds || '').split(',').map((value) => value.trim()).filter(Boolean),
      blacklist,
      webmStickerEnabled: telegram.webmStickerEnabled,
      webmStickerFrame: telegram.webmStickerFrame,
      photoEnabled: telegram.photoEnabled,
      reply_printing: telegram.reply_printing,
      reply_printed: telegram.reply_printed,
      reply_print_failed: telegram.reply_print_failed,
      reply_unsupported: telegram.reply_unsupported,
      reply_rate_limited: telegram.reply_rate_limited,
    },
    imageHost,
  }), [device, telegram, imageHost, blacklist]);

  const showNotice = useCallback((type, title, message) => {
    setNoticeState(notice(type, title, message));
    if (type === 'success') toast.success(title, { description: message });
    if (type === 'error') toast.error(title, { description: message });
  }, []);

  const persistDeviceDraft = useCallback((nextDevice) => {
    if (storageModeRef.current === 'local') return;
    writeDraft(DEVICE_DRAFT_KEY, { sn: nextDevice.sn, sid: nextDevice.sid, accountType: nextDevice.accountType });
  }, []);

  const persistTelegramDraft = useCallback((nextTelegram) => {
    if (storageModeRef.current === 'local') return;
    writeDraft(TELEGRAM_DRAFT_KEY, {
      proxyEnabled: nextTelegram.proxyEnabled,
      apiBase: nextTelegram.apiBase,
      token: nextTelegram.token,
      proxyUrl: nextTelegram.proxyUrl,
    });
    try { localStorage.setItem(TELEGRAM_PROXY_KEY, nextTelegram.proxyUrl || ''); } catch { /* ignore */ }
  }, []);

  const persistTelegramRules = useCallback((nextTelegram, nextBlacklist = blacklist) => {
    if (storageModeRef.current === 'local') return;
    const rules = {
      maxPerMinute: Number.isFinite(Number(nextTelegram.maxPerMinute)) ? Math.max(0, Math.min(100, Math.floor(Number(nextTelegram.maxPerMinute)))) : 2,
      maxCharsPerTask: Number.isFinite(Number(nextTelegram.maxCharsPerTask)) ? Math.max(0, Math.min(UINT32_MAX, Math.floor(Number(nextTelegram.maxCharsPerTask)))) : 0,
      rateLimitStrikeWindowMinutes: Number.isFinite(Number(nextTelegram.rateLimitStrikeWindowMinutes)) ? Math.max(1, Math.min(1440, Math.floor(Number(nextTelegram.rateLimitStrikeWindowMinutes)))) : 1,
      rateLimitPenaltyMinutes: (nextTelegram.rateLimitPenaltyMinutes || [2, 10, 1440]).map((value) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(525600, Math.floor(Number(value)))) : 0),
      rateLimitBlacklistOnThird: nextTelegram.rateLimitBlacklistOnThird === true,
      adminUserIds: Array.isArray(nextTelegram.adminUserIds) ? nextTelegram.adminUserIds : String(nextTelegram.adminUserIds || '').split(',').map((value) => value.trim()).filter(Boolean),
      blacklist: nextBlacklist,
      reply_printing: nextTelegram.reply_printing,
      reply_printed: nextTelegram.reply_printed,
      reply_print_failed: nextTelegram.reply_print_failed,
      reply_unsupported: nextTelegram.reply_unsupported,
      reply_rate_limited: nextTelegram.reply_rate_limited,
      sticker_enabled: nextTelegram.stickerEnabled,
      webm_sticker_enabled: nextTelegram.webmStickerEnabled,
      webm_sticker_frame: nextTelegram.webmStickerFrame,
      photo_enabled: nextTelegram.photoEnabled,
      proxyEnabled: Boolean(nextTelegram.proxyEnabled),
    };
    try { localStorage.setItem(TELEGRAM_RULES_KEY, JSON.stringify(rules)); } catch { /* ignore */ }
  }, [blacklist]);

  const scheduleLocalConfigSave = useCallback((config) => {
    if (storageModeRef.current !== 'local' || autosaveSuspended.current) return;
    const next = config || currentConfig();
    if (hydrating.current) {
      pendingLocalSave.current = next;
      return;
    }
    setLocalConfig(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      if (autosaveSuspended.current || storageModeRef.current !== 'local') return;
      inflightSave.current = (async () => {
        try {
          const response = await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
          if (!response.ok) throw new Error('本地配置文件写入失败');
        } catch (error) {
          showNotice('error', '本地配置保存失败', error.message);
        }
      })();
    }, 250);
  }, [currentConfig, showNotice]);

  const updateDevice = useCallback((patch) => {
    setDevice((current) => {
      const next = { ...current, ...patch };
      persistDeviceDraft(next);
      return next;
    });
  }, [persistDeviceDraft]);

  const updateTelegram = useCallback((patch) => {
    setTelegram((current) => {
      const next = { ...current, ...patch };
      persistTelegramDraft(next);
      persistTelegramRules(next);
      return next;
    });
  }, [persistTelegramDraft, persistTelegramRules]);

  useEffect(() => {
    if (storageMode === 'local') scheduleLocalConfigSave();
  }, [device, telegram, imageHost, blacklist, storageMode, scheduleLocalConfigSave]);

  const notifyUnsupported = useCallback((value) => {
    if (containsUnsupportedText(value)) {
      showNotice('info', '不支持的字符将被忽略', '这台打印机不支持部分 emoji、上下标和修饰字符；它们不会出现在预览和打印内容中，点击“发送打印”仍会继续发送请求。');
    }
  }, [showNotice]);

  const handleCleanupStatus = useCallback((cleanup) => {
    if (!cleanup?.permissionDisabled) return false;
    const message = cleanup.notice || 'CloudFlare ImgBed API Token 未配置或没有 delete 权限，已自动关闭自动删除过期图片。';
    setImageHost((current) => {
      if (!current.deleteExpiredCache) return current;
      const next = { ...current, deleteExpiredCache: false };
      if (storageModeRef.current !== 'local') {
        try { localStorage.setItem(IMAGE_HOST_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      }
      return next;
    });
    if (message !== lastCleanupNotice.current) {
      lastCleanupNotice.current = message;
      showNotice('error', '已自动关闭过期图片删除', message);
    }
    return true;
  }, [showNotice]);

  const syncImageHostSettings = useCallback(async (settings = imageHost) => {
    const response = await fetch('/api/settings/image-host', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || '无法同步图床设置');
    return { result, disabled: handleCleanupStatus(result.cleanup) };
  }, [handleCleanupStatus, imageHost]);

  useEffect(() => {
    let cancelled = false;
    let configLoaded = false;
    async function bootWrapped() {
      try {
        const response = await fetch('/api/config', { cache: 'no-store' });
        if (response.status === 401) {
          window.location.reload();
          return;
        }
        if (!response.ok) throw new Error('无法读取本地配置文件');
        const config = await response.json();
        if (cancelled) return;
        setServerOnline(true);
        setHosted(config.hosted === true);
        configLoaded = config.storageMode === 'local';
        if (config.storageMode === 'local') {
          const applied = applyServerConfig(config);
          setLocalConfig(config);
          setStorageMode('local');
          setPendingStorageMode('local');
          setDevice(applied.device);
          setTelegram(applied.telegram);
          setImageHost(applied.imageHost);
          setBlacklist(applied.blacklist);
          clearBrowserConfig();
          try { await syncImageHostSettings(applied.imageHost); } catch { /* ignore */ }
        } else if (browserStorageMode() === 'local') {
          setStorageMode('browser');
          setPendingStorageMode('browser');
          localStorage.setItem(STORAGE_MODE_KEY, 'browser');
          showNotice('error', '本地配置不可用', '未找到有效的 config.json，已回退到浏览器配置。');
        }
      } catch (error) {
        if (cancelled) return;
        setServerOnline(false);
        if (browserStorageMode() === 'local') {
          setStorageMode('browser');
          setPendingStorageMode('browser');
          localStorage.setItem(STORAGE_MODE_KEY, 'browser');
          showNotice('error', '本地配置读取失败', `${error.message}，已回退到浏览器配置。`);
        }
      } finally {
        hydrating.current = false;
        if (pendingLocalSave.current && storageModeRef.current === 'local' && !autosaveSuspended.current) {
          const queued = pendingLocalSave.current;
          pendingLocalSave.current = null;
          scheduleLocalConfigSave(queued);
        }
      }
      if (!configLoaded) {
        try { await syncImageHostSettings(); } catch { /* server may still be starting */ }
      }
    }
    bootWrapped();
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const result = await fetch('/api/telegram/status').then((response) => response.json());
        if (cancelled) return;
        setServerOnline(true);
        const running = Boolean(result.running || (result.retryCount && result.retryCount <= 3));
        const status = result.error && !result.running ? 'error' : result.retryCount ? 'retrying' : result.running ? 'active' : 'idle';
        setTelegramRuntime((current) => ({
          ...current,
          running,
          status,
          last: result.error
            ? `错误：${result.error}${result.running && result.retryCount ? `（正在重试 ${result.retryCount}/3）` : ''}`
            : result.lastMessage
              ? `最近打印：${result.lastMessage}`
              : current.last,
          logs: result.logs || [],
        }));
        handleCleanupStatus(result.imageHost?.cleanup);
        const nextBlacklist = Array.isArray(result.blacklist) ? result.blacklist : [];
        setBlacklist((current) => {
          if (JSON.stringify(nextBlacklist) === JSON.stringify(current)) return current;
          persistTelegramRules(telegram, nextBlacklist);
          return nextBlacklist;
        });
      } catch {
        if (!cancelled) setServerOnline(false);
      }
    }
    poll();
    const timer = setInterval(poll, 2500);
    return () => { cancelled = true; clearInterval(timer); };
  }, [handleCleanupStatus, persistTelegramRules, telegram]);

  const saveDevice = useCallback(() => {
    const sn = device.sn.trim();
    const sid = device.sid.trim();
    const accountType = String(device.accountType).trim();
    if (!sn || !sid || !accountType || !Number.isFinite(Number(accountType))) {
      showNotice('error', '无法保存设备', '请填写有效的设备 SN、设备 SID 和 account_type。');
      return;
    }
    persistDeviceDraft({ sn, sid, accountType });
    setDeviceVersion((value) => value + 1);
    if (storageMode === 'local') {
      const next = currentConfig();
      next.device = { sn, sid, accountType };
      scheduleLocalConfigSave(next);
      setLocalConfig(next);
    }
    showNotice('success', '设备已保存', '设备信息已保存为唯一共享 device，文本打印和 Telegram 会共用这一组信息。');
  }, [currentConfig, device, persistDeviceDraft, scheduleLocalConfigSave, showNotice, storageMode]);

  const loadSavedDevice = useCallback((value) => {
    let parsed;
    try { parsed = JSON.parse(value); } catch { return; }
    if (!Array.isArray(parsed) || parsed.length < 2) return;
    const next = { sn: parsed[0], sid: parsed[1], accountType: String(parsed[2] ?? 2) };
    setDevice(next);
    persistDeviceDraft(next);
    showNotice('info', '设备已调用', '已加载保存的设备信息，可以直接编辑或发送打印。');
  }, [persistDeviceDraft, showNotice]);

  const deleteSavedDevice = useCallback(() => {
    const next = { ...emptyDevice };
    setDevice(next);
    persistDeviceDraft(next);
    if (storageMode === 'local') {
      const config = currentConfig();
      config.device = { sn: '', sid: '', accountType: '' };
      scheduleLocalConfigSave(config);
      setLocalConfig(config);
    } else {
      writeDraft(DEVICE_DRAFT_KEY, { sn: '', sid: '', accountType: '' });
      localStorage.removeItem(SAVED_DEVICES_KEY);
    }
    setDeviceVersion((value) => value + 1);
    showNotice('info', '设备已删除', '已清除唯一共享 device 的设备信息。');
  }, [currentConfig, persistDeviceDraft, scheduleLocalConfigSave, showNotice, storageMode]);

  const importDeviceJson = useCallback((raw) => {
    let payload;
    try { payload = JSON.parse(String(raw || '').trim()); } catch (error) {
      showNotice('error', 'JSON 导入失败', `JSON 格式错误：${error.message}`);
      return false;
    }
    const sn = payload && payload.device_sn != null ? String(payload.device_sn).trim() : '';
    const sid = payload && payload.sid != null ? String(payload.sid).trim() : '';
    const accountType = payload && payload.account_type != null ? String(payload.account_type).trim() : '';
    if (!sn || !sid || !accountType || !Number.isFinite(Number(accountType))) {
      showNotice('error', 'JSON 导入失败', 'JSON 顶层必须包含有效的 device_sn、sid 和 account_type。');
      return false;
    }
    const next = { sn, sid, accountType };
    setDevice(next);
    persistDeviceDraft(next);
    setDeviceVersion((value) => value + 1);
    showNotice('success', '设备 JSON 已导入', `已提取并选中设备 ${sn}。`);
    return true;
  }, [persistDeviceDraft, showNotice]);

  const clearContent = useCallback(() => {
    setContentItems(defaultContentItems());
    setDeveloperDirty(false);
    setPrintStatus('准备打印');
    showNotice('info', '内容已清空', '票面内容已重置。设备 SN、SID 和 account_type 保持不变。');
  }, [showNotice]);

  const printReceipt = useCallback(async ({ developerMode }) => {
    let sidExpired = false;
    let developerPayload = null;
    if (developerMode) {
      const validation = validateDeveloperJson(developerJson);
      setDeveloperStatus({ message: validation.message, type: validation.ok ? 'valid' : 'invalid' });
      if (!validation.ok) {
        showNotice('error', 'JSON 格式错误', `${validation.message} 请修正后再发送。`);
        return;
      }
      developerPayload = validation.value;
    }
    const requestDeviceSn = developerMode ? String(developerPayload.device_sn || '').trim() : device.sn.trim();
    const requestSid = developerMode ? String(developerPayload.sid || '').trim() : device.sid.trim();
    const requestAccountType = developerMode ? developerPayload.account_type : String(device.accountType).trim();
    const accountTypeText = requestAccountType == null ? '' : String(requestAccountType).trim();
    if (!requestDeviceSn || !requestSid || !accountTypeText || !Number.isFinite(Number(accountTypeText))) {
      showNotice('error', '还缺少设备信息', developerMode ? '请在请求 JSON 中填写有效的 device_sn、sid 和 account_type，再发送打印请求。' : '请填写有效的设备 SN、设备 SID 和 account_type，再发送打印请求。');
      if (developerMode) setDeveloperStatus({ message: 'JSON 中必须包含有效的 device_sn、sid 和 account_type。', type: 'invalid' });
      return;
    }
    setPrinting(true);
    showNotice('info', '正在发送', '正在连接微信支付打印接口，请稍候。');
    try {
      let items = contentItems;
      if (!developerMode) {
        const snapshot = contentItems.map((item) => ({ ...item }));
        const uploaded = [];
        for (let index = 0; index < snapshot.length; index += 1) {
          const item = snapshot[index];
          if (item.type !== 'image' || !item.processedDataUrl || item.uploadedUrl) continue;
          showNotice('info', '正在上传图片', '正在将处理后的图片上传到当前图床，请稍候。');
          const uploadResponse = await fetch('/api/image-host/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dataUrl: item.processedDataUrl, settings: imageHost }),
          });
          const uploadResult = await uploadResponse.json().catch(() => ({}));
          if (!uploadResponse.ok || !uploadResult.directUrl) throw new Error(uploadResult.error || '图片上传失败');
          snapshot[index] = { ...item, url: uploadResult.directUrl, uploadedUrl: uploadResult.directUrl };
          uploaded.push({ id: item.id, processedDataUrl: item.processedDataUrl, url: uploadResult.directUrl });
        }
        items = snapshot;
        if (uploaded.length) {
          setContentItems((current) => current.map((item) => {
            const match = uploaded.find((entry) => entry.id === item.id && entry.processedDataUrl === item.processedDataUrl);
            return match ? { ...item, url: match.url, uploadedUrl: match.url } : item;
          }));
        }
      }
      const requestPayload = developerMode ? developerPayload : buildPayload(device, items);
      const response = await fetch(`${API_URL}${encodeURIComponent(developerMode ? requestPayload.sid : requestSid)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload),
      });
      const responseText = await response.text();
      if (developerMode) {
        const headers = {};
        response.headers.forEach((value, key) => { headers[key] = value; });
        let parsedBody = responseText;
        try { parsedBody = responseText ? JSON.parse(responseText) : ''; } catch { /* keep text */ }
        setServerResponse(JSON.stringify({ status: response.status, status_text: response.statusText, headers, body: parsedBody }, null, 2));
      }
      let responseBody;
      try { responseBody = responseText ? JSON.parse(responseText) : {}; } catch { responseBody = {}; }
      if (isSidExpired(responseBody) || isSidExpired(responseText)) {
        sidExpired = true;
        throw new Error('SID 已失效');
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (typeof responseBody.errcode === 'number' && responseBody.errcode !== 0) {
        throw new Error(responseBody.msg || `接口业务错误码 ${responseBody.errcode}`);
      }
      showNotice('success', '打印请求已发送', '设备接口返回成功，请检查小票机是否开始出纸。');
      setPrintStatus('已发送');
    } catch (error) {
      if (sidExpired) {
        showNotice('error', 'SID 已失效', developerMode ? '请在请求 JSON 中重新填写有效的 sid 后再发送。' : '请重新填写设备 SID 后再发送。');
        setPrintStatus('SID 已失效');
        return;
      }
      if (developerMode) setServerResponse(JSON.stringify({ error: error.message, message: '未收到服务器响应' }, null, 2));
      const corsHint = error instanceof TypeError ? '浏览器可能拦截了跨域请求（CORS），请确认本地服务正在运行。' : `接口返回异常：${error.message}`;
      showNotice('error', '打印请求失败', corsHint);
      setPrintStatus('请求失败');
    } finally {
      setPrinting(false);
    }
  }, [contentItems, developerJson, device, imageHost, showNotice]);

  const startTelegram = useCallback(async () => {
    setTelegramRuntime((current) => ({ ...current, pending: true }));
    const adminUserIds = Array.isArray(telegram.adminUserIds)
      ? telegram.adminUserIds
      : String(telegram.adminUserIds || '').split(',').map((value) => value.trim()).filter(Boolean);
    const maxPerMinute = Number.isFinite(Number(telegram.maxPerMinute)) ? Math.max(0, Math.min(100, Math.floor(Number(telegram.maxPerMinute)))) : 2;
    const maxCharsPerTask = Number.isFinite(Number(telegram.maxCharsPerTask)) ? Math.max(0, Math.min(UINT32_MAX, Math.floor(Number(telegram.maxCharsPerTask)))) : 0;
    if (!telegram.apiBase || !telegram.token || !device.sn.trim() || !device.sid.trim() || !String(device.accountType).trim() || !Number.isFinite(Number(device.accountType)) || (telegram.proxyEnabled && !telegram.proxyUrl.trim())) {
      showNotice('error', '无法启动 Telegram', telegram.proxyEnabled ? '请填写 Telegram API 地址、HTTP 代理地址、Bot Token、设备 SN、设备 SID 和 account_type。' : '请填写 Telegram API 地址、Bot Token、设备 SN、设备 SID 和 account_type。');
      setTelegramRuntime((current) => ({ ...current, pending: false }));
      return;
    }
    try {
      const response = await fetch('/api/telegram/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_base: telegram.apiBase.trim(),
          proxy_enabled: telegram.proxyEnabled,
          proxy_url: telegram.proxyUrl.trim(),
          max_per_minute: maxPerMinute,
          max_chars_per_task: maxCharsPerTask,
          rate_limit_strike_window_minutes: Number(telegram.rateLimitStrikeWindowMinutes) || 1,
          rate_limit_penalty_minutes: (telegram.rateLimitPenaltyMinutes || [2, 10, 1440]).map((value) => Number(value) || 0),
          rate_limit_blacklist_on_third: telegram.rateLimitBlacklistOnThird,
          admin_user_ids: adminUserIds,
          blacklist,
          sticker_enabled: telegram.stickerEnabled,
          webm_sticker_enabled: telegram.webmStickerEnabled,
          webm_sticker_frame: telegram.webmStickerFrame,
          photo_enabled: telegram.photoEnabled,
          image_host: imageHost,
          reply_printing: telegram.reply_printing,
          reply_printed: telegram.reply_printed,
          reply_print_failed: telegram.reply_print_failed,
          reply_unsupported: telegram.reply_unsupported,
          reply_rate_limited: telegram.reply_rate_limited,
          token: telegram.token.trim(),
          device_sn: device.sn.trim(),
          sid: device.sid.trim(),
          account_type: String(device.accountType).trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '启动失败');
      if (storageMode === 'browser') {
        localStorage.setItem(TELEGRAM_API_KEY, telegram.apiBase);
        localStorage.setItem(TELEGRAM_PROXY_KEY, telegram.proxyUrl);
        persistTelegramRules(telegram, blacklist);
      }
      setTelegramRuntime((current) => ({ ...current, running: true, status: 'active', last: '监听已启动，正在等待文字、图片或 WebP/WebM sticker。', pending: false }));
      showNotice('success', 'Telegram 已连接', '机器人正在监听私聊文字、图片和已开启的 WebP/WebM sticker。');
    } catch (error) {
      setTelegramRuntime((current) => ({ ...current, status: 'error', last: `错误：${error.message}`, pending: false }));
      showNotice('error', 'Telegram 连接失败', error.message);
    }
  }, [blacklist, device, imageHost, persistTelegramRules, showNotice, storageMode, telegram]);

  const stopTelegram = useCallback(async () => {
    setTelegramRuntime((current) => ({ ...current, pending: true }));
    try {
      const response = await fetch('/api/telegram/stop', { method: 'POST' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || '停止失败');
      setTelegramRuntime((current) => ({ ...current, running: false, status: 'idle', last: '监听已停止。', pending: false }));
      showNotice('info', 'Telegram 已停止', '机器人已停止监听。');
    } catch (error) {
      setTelegramRuntime((current) => ({ ...current, status: 'error', last: `错误：${error.message}`, pending: false }));
      showNotice('error', 'Telegram 停止失败', error.message);
    }
  }, [showNotice]);

  const removeBlacklistUser = useCallback(async (userId) => {
    try {
      const response = await fetch(`/api/telegram/blacklist/${encodeURIComponent(userId)}`, { method: 'DELETE' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || '解除封禁失败');
      const next = Array.isArray(result.blacklist) ? result.blacklist : blacklist.filter((entry) => String(entry.userId) !== String(userId));
      setBlacklist(next);
      persistTelegramRules(telegram, next);
      showNotice('success', '已解除封禁', `用户 ${userId} 已从黑名单移除。`);
    } catch (error) {
      showNotice('error', '解除封禁失败', error.message);
    }
  }, [blacklist, persistTelegramRules, showNotice, telegram]);

  const clearLogs = useCallback(async () => {
    await fetch('/api/telegram/logs/clear', { method: 'POST' });
    setTelegramRuntime((current) => ({ ...current, logs: [] }));
  }, []);

  const saveImageHost = useCallback(async (formSettings) => {
    if (formSettings.provider === 'cfbed' && !formSettings.baseUrl) {
      showNotice('error', '无法保存图床设置', '请填写 CloudFlare ImgBed 站点地址。');
      return false;
    }
    setSavingHost(true);
    const targetMode = pendingStorageMode === 'local' ? 'local' : 'browser';
    const switchingToBrowser = storageMode === 'local' && targetMode === 'browser';
    if (switchingToBrowser) {
      autosaveSuspended.current = true;
      clearTimeout(saveTimer.current);
      pendingLocalSave.current = null;
      try { await inflightSave.current; } catch { /* previous write already reported */ }
    }
    try {
      const settings = formSettings.provider === 'cfbed'
        ? { ...formSettings, cacheExpireDays: normalizeCacheExpireDays(formSettings.cacheExpireDays), deleteExpiredCache: formSettings.deleteExpiredCache === true }
        : { ...DEFAULT_IMAGE_HOST };
      setImageHost(settings);
      const config = currentConfig();
      config.imageHost = settings;
      if (targetMode === 'local') {
        const response = await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '本地配置文件写入失败');
        setLocalConfig(result.config || config);
        clearBrowserConfig();
      } else {
        writeBrowserConfig(config);
        const response = await fetch('/api/config', { method: 'DELETE' });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '无法清除本地配置文件');
        setLocalConfig(null);
      }
      setStorageMode(targetMode);
      storageModeRef.current = targetMode;
      localStorage.setItem(STORAGE_MODE_KEY, targetMode);
      lastCleanupNotice.current = '';
      const syncResult = await syncImageHostSettings(settings);
      if (syncResult.disabled) return true;
      const cacheText = settings.provider === 'cfbed'
        ? (settings.cacheExpireDays === 0 ? '缓存永不过期' : `缓存 ${settings.cacheExpireDays} 天后重新上传`)
        : '缓存 7 天后重新上传';
      const deleteText = settings.deleteExpiredCache ? '，并每天本地 0 点（当天启动未检查时补做）自动删除过期远程图片' : '';
      const providerText = settings.provider === 'cfbed' ? 'CloudFlare ImgBed' : '路过图床';
      showNotice('success', '图床设置已保存', `后续图片和 Telegram sticker 将上传到${providerText}，${cacheText}${deleteText}。当前配置保存在${targetMode === 'local' ? '本地 config.json' : '当前浏览器'}。`);
      return true;
    } catch (error) {
      showNotice('error', '图床设置保存失败', error.message);
      return false;
    } finally {
      autosaveSuspended.current = false;
      setSavingHost(false);
    }
  }, [currentConfig, pendingStorageMode, showNotice, storageMode, syncImageHostSettings]);

  const enterDeveloperMode = useCallback(() => {
    setDeveloperJson(jsonText);
    setDeveloperDirty(false);
    setDeveloperStatus({ message: 'JSON 可编辑。预览会根据当前 JSON 更新；格式无效时保留上一份有效预览。', type: '' });
  }, [jsonText]);

  const resetDeveloperJson = useCallback(() => {
    setDeveloperJson(jsonText);
    setDeveloperDirty(false);
    setDeveloperStatus({ message: 'JSON 已恢复为当前票面内容', type: 'valid' });
  }, [jsonText]);

  const changeDeveloperJson = useCallback((value) => {
    setDeveloperJson(value);
    setDeveloperDirty(true);
    notifyUnsupported(value);
    const validation = validateDeveloperJson(value);
    const previewIssue = validation.ok ? developerPreviewIssue(validation.value) : '';
    setDeveloperStatus({
      message: !validation.ok ? validation.message : previewIssue ? `JSON 可以解析，但预览无法显示：${previewIssue}` : 'JSON 格式正确，预览已按 JSON 更新',
      type: validation.ok && !previewIssue ? 'valid' : 'invalid',
    });
  }, [notifyUnsupported]);

  useEffect(() => {
    if (!developerDirty) setDeveloperJson(jsonText);
  }, [jsonText, developerDirty]);

  return {
    device,
    updateDevice,
    contentItems,
    setContentItems,
    telegram,
    updateTelegram,
    imageHost,
    setImageHost,
    storageMode,
    pendingStorageMode,
    setPendingStorageMode,
    savedDevices,
    jsonText,
    noticeState,
    showNotice,
    printStatus,
    serverOnline,
    hosted,
    telegramRuntime,
    blacklist,
    developerJson,
    developerDirty,
    developerStatus,
    serverResponse,
    printing,
    savingHost,
    notifyUnsupported,
    saveDevice,
    loadSavedDevice,
    deleteSavedDevice,
    importDeviceJson,
    clearContent,
    printReceipt,
    startTelegram,
    stopTelegram,
    removeBlacklistUser,
    clearLogs,
    saveImageHost,
    enterDeveloperMode,
    resetDeveloperJson,
    changeDeveloperJson,
    normalizeImageHost,
  };
}
