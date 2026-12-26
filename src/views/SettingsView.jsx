import { useEffect, useRef, useState } from 'react';
import { Save } from 'lucide-react';
import { DEFAULT_CACHE_EXPIRE_DAYS } from '../lib/constants.js';
import { normalizeCacheExpireDays } from '../lib/storage.js';

function formFromHost(imageHost) {
  return {
    provider: imageHost.provider || 'imgchr',
    baseUrl: imageHost.baseUrl || '',
    token: imageHost.token || '',
    authCode: imageHost.authCode || '',
    uploadChannel: imageHost.uploadChannel || '',
    cacheExpireDays: normalizeCacheExpireDays(imageHost.cacheExpireDays),
    deleteExpiredCache: imageHost.deleteExpiredCache === true,
  };
}

export default function SettingsView({ app }) {
  const [form, setForm] = useState(() => formFromHost(app.imageHost));
  const dirtyRef = useRef({});

  useEffect(() => {
    const next = formFromHost(app.imageHost);
    setForm((current) => {
      const merged = { ...next };
      Object.keys(dirtyRef.current).forEach((key) => {
        if (dirtyRef.current[key]) merged[key] = current[key];
      });
      return merged;
    });
  }, [app.imageHost]);

  function updateForm(patch) {
    Object.keys(patch).forEach((key) => { dirtyRef.current[key] = true; });
    setForm((current) => ({ ...current, ...patch }));
  }

  const storageCopy = app.storageMode === 'local'
    ? '当前从本地 config.json 读取。'
    : '当前使用浏览器存储。';
  const pendingCopy = app.pendingStorageMode === app.storageMode
    ? storageCopy
    : app.pendingStorageMode === 'local'
      ? `${storageCopy} 保存后将改为写入项目目录的 config.json。`
      : `${storageCopy} 保存后将改为写入当前浏览器。`;

  return (
    <>
      <header className="page-intro">
        <div>
          <p className="kicker">设置</p>
          <h1>选择图片去向，并决定配置存在哪里。</h1>
          <p className="lede">{app.hosted ? '本地图片和 Telegram 图片都会由托管 Worker 上传到这里选择的图床。' : '本地图片和 Telegram 图片都会使用这里选择的图床上传。'}</p>
        </div>
        <div className="status-chip">{form.provider === 'cfbed' ? 'CloudFlare ImgBed' : '路过图床'}</div>
      </header>

      <div className="settings-layout">
        <section className="panel">
          <div className="panel-heading"><div><p className="kicker">存储与图床</p><h2>图床设置</h2></div></div>
          <form onSubmit={async (event) => {
            event.preventDefault();
            const saved = await app.saveImageHost(form);
            if (saved) dirtyRef.current = {};
          }}
          >
            <label className="field">
              <span>配置存储位置</span>
              <select value={app.hosted ? 'browser' : app.pendingStorageMode} disabled={app.hosted} onChange={(event) => app.setPendingStorageMode(event.target.value === 'local' ? 'local' : 'browser')}>
                <option value="browser">浏览器存储</option>
                <option value="local">本地配置文件</option>
              </select>
            </label>
            <p className="help">{app.hosted ? '托管模式把配置保存在当前浏览器。服务器不会把设备 SN、SID、Bot Token 或图床密钥回传给未登录用户。' : pendingCopy}</p>
            <label className="field">
              <span>图床服务</span>
              <select value={form.provider} onChange={(event) => updateForm({ provider: event.target.value === 'cfbed' ? 'cfbed' : 'imgchr' })}>
                <option value="imgchr">路过图床（Imgchr）</option>
                <option value="cfbed">CloudFlare ImgBed</option>
              </select>
            </label>
            {form.provider === 'cfbed' ? (
              <>
                <label className="field"><span>站点地址 <em>必填</em></span><input type="url" value={form.baseUrl} onChange={(event) => updateForm({ baseUrl: event.target.value })} placeholder="例如：https://img.example.com" /></label>
                <div className="double-grid">
                  <label className="field"><span>API Token</span><input type="password" value={form.token} onChange={(event) => updateForm({ token: event.target.value })} autoComplete="off" /></label>
                  <label className="field"><span>上传认证码</span><input type="password" value={form.authCode} onChange={(event) => updateForm({ authCode: event.target.value })} autoComplete="off" /></label>
                </div>
                <label className="field compact">
                  <span>上传渠道</span>
                  <select value={form.uploadChannel} onChange={(event) => updateForm({ uploadChannel: event.target.value })}>
                    <option value="">使用站点默认渠道</option>
                    <option value="telegram">Telegram</option>
                    <option value="cfr2">Cloudflare R2</option>
                    <option value="s3">S3</option>
                    <option value="discord">Discord</option>
                    <option value="huggingface">HuggingFace</option>
                    <option value="webdav">WebDAV</option>
                  </select>
                </label>
                <label className="field compact"><span>缓存过期天数</span><input type="number" min="0" max="36500" value={form.cacheExpireDays} onChange={(event) => updateForm({ cacheExpireDays: event.target.value })} /></label>
                <label className="switch-row"><input type="checkbox" checked={form.deleteExpiredCache} onChange={(event) => updateForm({ deleteExpiredCache: event.target.checked })} /><span>自动删除过期远程图片</span></label>
              </>
            ) : (
              <p className="help">路过图床无需额外配置。相同 Telegram 媒体默认缓存 {DEFAULT_CACHE_EXPIRE_DAYS} 天。</p>
            )}
            <button className="button primary wide" type="submit" disabled={app.savingHost}><Save size={16} />{app.savingHost ? '保存中…' : '保存图床设置'}</button>
          </form>
        </section>

        <aside className="panel">
          <div className="panel-heading"><div><p className="kicker">说明</p><h2>连接与安全</h2></div></div>
          <ul className="info-list">
            <li><strong>按需授权</strong><span>仅上传需要 upload；开启自动删除还需要 delete 权限。</span></li>
            <li><strong>按选择保存</strong><span>{app.hosted ? '托管模式把配置保存在当前浏览器。上传请求由 Cloudflare Worker 发出，未登录用户不能读取这些设置。' : '配置可保存在当前浏览器，也可以写入程序目录的 config.json。上传请求始终由本机服务发出。'}</span></li>
            <li><strong>直链输出</strong><span>上传请求使用 returnFormat=full，优先读取响应中的 publicUrl。</span></li>
          </ul>
          <a className="text-link" href="https://cfbed.sanyue.de/api/upload.html" target="_blank" rel="noreferrer">查看 CloudFlare ImgBed 上传 API</a>
        </aside>
      </div>
    </>
  );
}
