import { Link } from 'react-router-dom';
import { Radio, Square } from 'lucide-react';
import { Button } from '../components/ui/button.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select.jsx';
import { Switch } from '../components/ui/switch.jsx';

function formatUntil(blockedUntil) {
  if (blockedUntil === null) return '永久';
  const timestamp = Number(blockedUntil);
  return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString('zh-CN') : '未知';
}

function SwitchRow({ checked, onCheckedChange, label }) {
  return (
    <label className="flex items-center justify-between gap-3 py-1">
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </label>
  );
}

export default function ListenView({ app }) {
  const statusLabel = { active: '监听中', retrying: '重试中', error: '异常', idle: '未连接' }[app.telegramRuntime.status] || '未连接';
  const adminValue = Array.isArray(app.telegram.adminUserIds) ? app.telegram.adminUserIds.join(', ') : (app.telegram.adminUserIds || '');
  const penalties = app.telegram.rateLimitPenaltyMinutes || [2, 10, 1440];
  const deviceReady = Boolean(app.device.sn.trim() && app.device.sid.trim() && String(app.device.accountType).trim());

  return (
    <>
      <header className="mb-8 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">监听</h1>
        <span className="text-sm text-muted-foreground">{statusLabel}</span>
      </header>

      <section className="mb-10 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium">设备</h2>
          {deviceReady ? <Link to="/settings" className="text-sm">{app.device.sn}</Link> : <Link to="/settings" className="text-sm text-muted-foreground">未配置设备</Link>}
        </div>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (app.telegramRuntime.pending) return; if (app.telegramRuntime.running) app.stopTelegram(); else app.startTelegram(); }}>
          <div className="space-y-2">
            <Label>API 地址</Label>
            <Input type="url" value={app.telegram.apiBase} onChange={(event) => app.updateTelegram({ apiBase: event.target.value })} />
          </div>
          <SwitchRow checked={app.telegram.proxyEnabled} onCheckedChange={(checked) => app.updateTelegram({ proxyEnabled: checked })} label="HTTP 代理" />
          {app.telegram.proxyEnabled ? (
            <div className="space-y-2">
              <Label>代理地址</Label>
              <Input type="url" value={app.telegram.proxyUrl} onChange={(event) => app.updateTelegram({ proxyUrl: event.target.value })} placeholder="http://127.0.0.1:7890" />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label>Bot Token</Label>
            <Input type="password" value={app.telegram.token} onChange={(event) => app.updateTelegram({ token: event.target.value })} autoComplete="off" />
          </div>
          <Button type="submit" disabled={app.telegramRuntime.pending}>
            {app.telegramRuntime.running ? <Square /> : <Radio />}
            {app.telegramRuntime.pending ? '处理中' : app.telegramRuntime.running ? '停止' : '开始'}
          </Button>
        </form>
        {app.hosted ? <p className="text-sm text-muted-foreground">托管模式不打印 sticker 和 WebM。</p> : null}
        {app.telegramRuntime.last ? <p className="text-sm text-muted-foreground">{app.telegramRuntime.last}</p> : null}
        {app.telegramRuntime.running ? <p className="text-sm text-muted-foreground">改规则后需重新开始。</p> : null}
      </section>

      <section className="mb-10 space-y-4">
        <h2 className="text-sm font-medium">规则</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label>每分钟上限</Label><Input type="number" min="0" max="100" value={app.telegram.maxPerMinute} onChange={(event) => app.updateTelegram({ maxPerMinute: event.target.value })} /></div>
          <div className="space-y-2"><Label>单次字数上限</Label><Input type="number" min="0" value={app.telegram.maxCharsPerTask} onChange={(event) => app.updateTelegram({ maxCharsPerTask: event.target.value })} /></div>
          <div className="space-y-2"><Label>统计窗口（分钟）</Label><Input type="number" min="1" max="1440" value={app.telegram.rateLimitStrikeWindowMinutes} onChange={(event) => app.updateTelegram({ rateLimitStrikeWindowMinutes: event.target.value })} /></div>
          <div className="space-y-2"><Label>第 1 次封禁（分钟）</Label><Input type="number" min="0" value={penalties[0]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [event.target.value, penalties[1], penalties[2]] })} /></div>
          <div className="space-y-2"><Label>第 2 次封禁（分钟）</Label><Input type="number" min="0" value={penalties[1]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [penalties[0], event.target.value, penalties[2]] })} /></div>
          <div className="space-y-2"><Label>第 3 次封禁（分钟）</Label><Input type="number" min="0" value={penalties[2]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [penalties[0], penalties[1], event.target.value] })} /></div>
        </div>
        <SwitchRow checked={app.telegram.rateLimitBlacklistOnThird} onCheckedChange={(checked) => app.updateTelegram({ rateLimitBlacklistOnThird: checked })} label="第三次后永久拉黑" />
        <div className="space-y-2"><Label>管理员 ID</Label><Input value={adminValue} onChange={(event) => app.updateTelegram({ adminUserIds: event.target.value })} placeholder="123456789" /></div>
        <SwitchRow checked={app.telegram.stickerEnabled} onCheckedChange={(checked) => app.updateTelegram({ stickerEnabled: checked })} label="打印 WebP sticker" />
        <SwitchRow checked={app.telegram.webmStickerEnabled} onCheckedChange={(checked) => app.updateTelegram({ webmStickerEnabled: checked })} label="打印 WebM sticker" />
        <div className="space-y-2">
          <Label>WebM 帧</Label>
          <Select value={app.telegram.webmStickerFrame} onValueChange={(value) => app.updateTelegram({ webmStickerFrame: value })}>
            <SelectTrigger aria-label="WebM 帧"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="first">第一帧</SelectItem>
              <SelectItem value="second">第二帧</SelectItem>
              <SelectItem value="penultimate">倒数第二帧</SelectItem>
              <SelectItem value="last">最后一帧</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <SwitchRow checked={app.telegram.photoEnabled} onCheckedChange={(checked) => app.updateTelegram({ photoEnabled: checked })} label="打印图片" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label>开始时回复</Label><Input value={app.telegram.reply_printing} maxLength={500} onChange={(event) => app.updateTelegram({ reply_printing: event.target.value })} /></div>
          <div className="space-y-2"><Label>成功时回复</Label><Input value={app.telegram.reply_printed} maxLength={500} onChange={(event) => app.updateTelegram({ reply_printed: event.target.value })} /></div>
          <div className="space-y-2"><Label>失败时回复</Label><Input value={app.telegram.reply_print_failed} maxLength={500} onChange={(event) => app.updateTelegram({ reply_print_failed: event.target.value })} /></div>
          <div className="space-y-2"><Label>不支持时回复</Label><Input value={app.telegram.reply_unsupported} maxLength={500} onChange={(event) => app.updateTelegram({ reply_unsupported: event.target.value })} /></div>
          <div className="space-y-2"><Label>超限时回复</Label><Input value={app.telegram.reply_rate_limited} maxLength={500} onChange={(event) => app.updateTelegram({ reply_rate_limited: event.target.value })} /></div>
        </div>
      </section>

      <section className="mb-10 space-y-3">
        <h2 className="text-sm font-medium">黑名单</h2>
        {app.blacklist.length === 0 ? <p className="text-sm text-muted-foreground">没有封禁用户</p> : app.blacklist.map((entry) => (
          <div className="flex items-center justify-between gap-3 py-2" key={entry.userId}>
            <div>
              <p className="text-sm">{entry.name || '未知用户'}{entry.username ? `（${entry.username.startsWith('@') ? entry.username : `@${entry.username}`}）` : ''}</p>
              <p className="text-sm text-muted-foreground">{formatUntil(entry.blockedUntil)}</p>
            </div>
            <Button variant="ghost" type="button" onClick={() => app.removeBlacklistUser(entry.userId)}>解除</Button>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">日志</h2>
          <Button variant="ghost" size="sm" type="button" onClick={app.clearLogs}>清空</Button>
        </div>
        {app.telegramRuntime.logs.length === 0 ? <p className="text-sm text-muted-foreground">暂无日志</p> : app.telegramRuntime.logs.slice().reverse().map((log, index) => (
          <div className="grid gap-1 py-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)]" key={`${log.time}-${index}`}>
            <span className="font-mono text-xs text-muted-foreground">{new Date(log.time).toLocaleTimeString('zh-CN', { hour12: false })}</span>
            <span>{log.message}</span>
            {log.detail ? <em className="text-muted-foreground sm:col-span-2">{log.detail}</em> : null}
          </div>
        ))}
      </section>
    </>
  );
}
