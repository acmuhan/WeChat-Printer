import { useEffect, useRef, useState } from 'react';
import { FileInput, Save, Trash2 } from 'lucide-react';
import { DEFAULT_CACHE_EXPIRE_DAYS } from '../lib/constants.js';
import { normalizeCacheExpireDays } from '../lib/storage.js';
import Modal from '../components/Modal.jsx';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select.jsx';
import { Switch } from '../components/ui/switch.jsx';
import { Textarea } from '../components/ui/textarea.jsx';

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
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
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

  return (
    <>
      <h1 className="mb-8 text-xl font-semibold tracking-tight">设置</h1>

      <div className="max-w-xl">
      <section className="mb-10 space-y-4">
        <h2 className="text-sm font-medium">设备</h2>
        <div className="space-y-2"><Label>SN</Label><Input value={app.device.sn} onChange={(event) => app.updateDevice({ sn: event.target.value })} placeholder="机身标签上的 SN" autoComplete="off" /></div>
        <div className="space-y-2"><Label>SID</Label><Input value={app.device.sid} onChange={(event) => app.updateDevice({ sid: event.target.value })} placeholder="设备后台中的 SID" autoComplete="off" /></div>
        <div className="space-y-2"><Label>account_type</Label><Input value={app.device.accountType} inputMode="numeric" onChange={(event) => app.updateDevice({ accountType: event.target.value })} placeholder="2" autoComplete="off" /></div>
        {app.savedDevices.length ? (
          <div className="space-y-2">
            <Label>已保存</Label>
            <Select onValueChange={(value) => { if (value) app.loadSavedDevice(value); }}>
              <SelectTrigger aria-label="选择已保存设备"><SelectValue placeholder="选择设备" /></SelectTrigger>
              <SelectContent>
                {app.savedDevices.map((saved) => (
                  <SelectItem key={`${saved.sn}-${saved.sid}`} value={JSON.stringify([saved.sn, saved.sid, saved.account_type])}>
                    {saved.sn}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={app.saveDevice}><Save />保存</Button>
          <Button variant="outline" type="button" onClick={() => { setImportText(''); setImportOpen(true); }}><FileInput />导入 JSON</Button>
          <Button variant="ghost" size="icon" type="button" onClick={app.deleteSavedDevice} aria-label="删除已保存设备"><Trash2 /></Button>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-medium">图床</h2>
        <form className="space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          const saved = await app.saveImageHost(form);
          if (saved) dirtyRef.current = {};
        }}
        >
          <div className="space-y-2">
            <Label>存储位置</Label>
            <Select value={app.hosted ? 'browser' : app.pendingStorageMode} disabled={app.hosted} onValueChange={(value) => app.setPendingStorageMode(value === 'local' ? 'local' : 'browser')}>
              <SelectTrigger aria-label="存储位置"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="browser">浏览器</SelectItem>
                <SelectItem value="local">本地配置文件</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {app.hosted ? <p className="text-sm text-muted-foreground">配置保存在此浏览器。</p> : null}
          <div className="space-y-2">
            <Label>服务</Label>
            <Select value={form.provider} onValueChange={(value) => updateForm({ provider: value === 'cfbed' ? 'cfbed' : 'imgchr' })}>
              <SelectTrigger aria-label="图床服务"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="imgchr">路过图床</SelectItem>
                <SelectItem value="cfbed">CloudFlare ImgBed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.provider === 'cfbed' ? (
            <>
              <div className="space-y-2"><Label>站点地址</Label><Input type="url" value={form.baseUrl} onChange={(event) => updateForm({ baseUrl: event.target.value })} placeholder="https://img.example.com" /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label>API Token</Label><Input type="password" value={form.token} onChange={(event) => updateForm({ token: event.target.value })} autoComplete="off" /></div>
                <div className="space-y-2"><Label>上传认证码</Label><Input type="password" value={form.authCode} onChange={(event) => updateForm({ authCode: event.target.value })} autoComplete="off" /></div>
              </div>
              <div className="space-y-2">
                <Label>上传渠道</Label>
                <Select value={form.uploadChannel || 'default'} onValueChange={(value) => updateForm({ uploadChannel: value === 'default' ? '' : value })}>
                  <SelectTrigger aria-label="上传渠道"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">默认</SelectItem>
                    <SelectItem value="telegram">Telegram</SelectItem>
                    <SelectItem value="cfr2">Cloudflare R2</SelectItem>
                    <SelectItem value="s3">S3</SelectItem>
                    <SelectItem value="discord">Discord</SelectItem>
                    <SelectItem value="huggingface">HuggingFace</SelectItem>
                    <SelectItem value="webdav">WebDAV</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>缓存天数</Label><Input type="number" min="0" max="36500" value={form.cacheExpireDays} onChange={(event) => updateForm({ cacheExpireDays: event.target.value })} /></div>
              <label className="flex items-center justify-between gap-3 py-1">
                <span className="text-sm">删除过期图片</span>
                <Switch checked={form.deleteExpiredCache} onCheckedChange={(checked) => updateForm({ deleteExpiredCache: checked })} />
              </label>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">路过图床无需额外配置。缓存 {DEFAULT_CACHE_EXPIRE_DAYS} 天。</p>
          )}
          <Button type="submit" disabled={app.savingHost}>{app.savingHost ? '保存中' : '保存'}</Button>
        </form>
      </section>
      </div>

      <Modal open={importOpen} title="导入设备" onClose={() => setImportOpen(false)} wide>
        <p className="text-sm text-muted-foreground">粘贴含 device_sn、sid、account_type 的 JSON。</p>
        <Textarea className="min-h-40 font-mono text-xs" value={importText} onChange={(event) => setImportText(event.target.value)} spellCheck="false" aria-label="设备 JSON" />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={() => setImportOpen(false)}>取消</Button>
          <Button type="button" onClick={() => { if (app.importDeviceJson(importText)) setImportOpen(false); }}>导入</Button>
        </div>
      </Modal>
    </>
  );
}
