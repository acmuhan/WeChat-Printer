import { useEffect, useRef, useState } from 'react';
import { Save } from 'lucide-react';
import { DEFAULT_CACHE_EXPIRE_DAYS } from '../lib/constants.js';
import { normalizeCacheExpireDays } from '../lib/storage.js';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select.jsx';
import { Switch } from '../components/ui/switch.jsx';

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
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">设置</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">选择图片去向，并决定配置存在哪里。</h1>
          <p className="mt-2 text-sm text-muted-foreground">{app.hosted ? '本地图片和 Telegram 图片都会由托管 Worker 上传到这里选择的图床。' : '本地图片和 Telegram 图片都会使用这里选择的图床上传。'}</p>
        </div>
        <Badge variant="secondary">{form.provider === 'cfbed' ? 'CloudFlare ImgBed' : '路过图床'}</Badge>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)]">
        <Card>
          <CardHeader>
            <CardDescription>存储与图床</CardDescription>
            <CardTitle>图床设置</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={async (event) => {
              event.preventDefault();
              const saved = await app.saveImageHost(form);
              if (saved) dirtyRef.current = {};
            }}
            >
              <div className="space-y-2">
                <Label>配置存储位置</Label>
                <Select value={app.hosted ? 'browser' : app.pendingStorageMode} disabled={app.hosted} onValueChange={(value) => app.setPendingStorageMode(value === 'local' ? 'local' : 'browser')}>
                  <SelectTrigger aria-label="配置存储位置"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="browser">浏览器存储</SelectItem>
                    <SelectItem value="local">本地配置文件</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <p className="text-sm text-muted-foreground">{app.hosted ? '托管模式把配置保存在当前浏览器。服务器不会把设备 SN、SID、Bot Token 或图床密钥回传给未登录用户。' : pendingCopy}</p>
              <div className="space-y-2">
                <Label>图床服务</Label>
                <Select value={form.provider} onValueChange={(value) => updateForm({ provider: value === 'cfbed' ? 'cfbed' : 'imgchr' })}>
                  <SelectTrigger aria-label="图床服务"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="imgchr">路过图床（Imgchr）</SelectItem>
                    <SelectItem value="cfbed">CloudFlare ImgBed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.provider === 'cfbed' ? (
                <>
                  <div className="space-y-2"><Label>站点地址 <span className="text-destructive">必填</span></Label><Input type="url" value={form.baseUrl} onChange={(event) => updateForm({ baseUrl: event.target.value })} placeholder="例如：https://img.example.com" /></div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label>API Token</Label><Input type="password" value={form.token} onChange={(event) => updateForm({ token: event.target.value })} autoComplete="off" /></div>
                    <div className="space-y-2"><Label>上传认证码</Label><Input type="password" value={form.authCode} onChange={(event) => updateForm({ authCode: event.target.value })} autoComplete="off" /></div>
                  </div>
                  <div className="space-y-2">
                    <Label>上传渠道</Label>
                    <Select value={form.uploadChannel || 'default'} onValueChange={(value) => updateForm({ uploadChannel: value === 'default' ? '' : value })}>
                      <SelectTrigger aria-label="上传渠道"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="default">使用站点默认渠道</SelectItem>
                        <SelectItem value="telegram">Telegram</SelectItem>
                        <SelectItem value="cfr2">Cloudflare R2</SelectItem>
                        <SelectItem value="s3">S3</SelectItem>
                        <SelectItem value="discord">Discord</SelectItem>
                        <SelectItem value="huggingface">HuggingFace</SelectItem>
                        <SelectItem value="webdav">WebDAV</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label>缓存过期天数</Label><Input type="number" min="0" max="36500" value={form.cacheExpireDays} onChange={(event) => updateForm({ cacheExpireDays: event.target.value })} /></div>
                  <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                    <span className="text-sm">自动删除过期远程图片</span>
                    <Switch checked={form.deleteExpiredCache} onCheckedChange={(checked) => updateForm({ deleteExpiredCache: checked })} />
                  </label>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">路过图床无需额外配置。相同 Telegram 媒体默认缓存 {DEFAULT_CACHE_EXPIRE_DAYS} 天。</p>
              )}
              <Button className="w-full" type="submit" disabled={app.savingHost}><Save />{app.savingHost ? '保存中…' : '保存图床设置'}</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>说明</CardDescription>
            <CardTitle>连接与安全</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div><strong>按需授权</strong><p className="mt-1 text-muted-foreground">仅上传需要 upload；开启自动删除还需要 delete 权限。</p></div>
            <div><strong>按选择保存</strong><p className="mt-1 text-muted-foreground">{app.hosted ? '托管模式把配置保存在当前浏览器。上传请求由 Cloudflare Worker 发出，未登录用户不能读取这些设置。' : '配置可保存在当前浏览器，也可以写入程序目录的 config.json。上传请求始终由本机服务发出。'}</p></div>
            <div><strong>直链输出</strong><p className="mt-1 text-muted-foreground">上传请求使用 returnFormat=full，优先读取响应中的 publicUrl。</p></div>
            <a className="inline-flex underline underline-offset-4" href="https://cfbed.sanyue.de/api/upload.html" target="_blank" rel="noreferrer">查看 CloudFlare ImgBed 上传 API</a>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
