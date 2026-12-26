import { Radio, Square } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/badge.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Input } from '../components/ui/input.jsx';
import { Label } from '../components/ui/label.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select.jsx';
import { Switch } from '../components/ui/switch.jsx';

function formatUntil(blockedUntil) {
  if (blockedUntil === null) return '永久';
  const timestamp = Number(blockedUntil);
  return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString('zh-CN') : '未知';
}

function statusVariant(status) {
  if (status === 'active') return 'success';
  if (status === 'retrying') return 'warning';
  if (status === 'error') return 'destructive';
  return 'secondary';
}

function SwitchRow({ checked, onCheckedChange, label, hint }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
      <span className="text-sm">{label}</span>
      <span className="flex items-center gap-2">
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
        <Switch checked={checked} onCheckedChange={onCheckedChange} />
      </span>
    </label>
  );
}

export default function ListenView({ app }) {
  const statusLabel = { active: '监听中', retrying: '重试中', error: '异常', idle: '未连接' }[app.telegramRuntime.status] || '未连接';
  const adminValue = Array.isArray(app.telegram.adminUserIds) ? app.telegram.adminUserIds.join(', ') : (app.telegram.adminUserIds || '');
  const penalties = app.telegram.rateLimitPenaltyMinutes || [2, 10, 1440];

  return (
    <>
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">消息监听</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">让 Telegram 私聊消息自动变成小票。</h1>
          <p className="mt-2 text-sm text-muted-foreground">只处理私聊文字、图片和已开启的 sticker。设备信息与文本打印共用，不必再填一遍。</p>
        </div>
        <Badge variant={statusVariant(app.telegramRuntime.status)}>{statusLabel}</Badge>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card>
          <CardHeader>
            <CardDescription>共享设备</CardDescription>
            <CardTitle>接收设备</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-3 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">设备 SN</dt><dd>{app.device.sn || '未填写'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">设备 SID</dt><dd>{app.device.sid || '未填写'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">account_type</dt><dd>{app.device.accountType || '未填写'}</dd></div>
            </dl>
            <p className="text-sm text-muted-foreground">如需修改，请到<Link className="mx-1 underline underline-offset-4" to="/">文本打印</Link>更新共享设备。这里不再提供第二套输入框。</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardDescription>Telegram</CardDescription>
              <CardTitle>消息监听</CardTitle>
            </div>
            <Badge variant={statusVariant(app.telegramRuntime.status)}>{statusLabel}</Badge>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (app.telegramRuntime.pending) return; if (app.telegramRuntime.running) app.stopTelegram(); else app.startTelegram(); }}>
              <div className="space-y-2">
                <Label>Telegram API 地址</Label>
                <Input type="url" value={app.telegram.apiBase} onChange={(event) => app.updateTelegram({ apiBase: event.target.value })} />
              </div>
              <p className="text-sm text-muted-foreground">支持兼容 Bot API 的镜像。Token 会发送给该服务，请只使用可信地址。</p>
              <SwitchRow checked={app.telegram.proxyEnabled} onCheckedChange={(checked) => app.updateTelegram({ proxyEnabled: checked })} label="通过 HTTP 代理访问 Telegram" hint={app.telegram.proxyEnabled ? '已开启' : '直连'} />
              {app.telegram.proxyEnabled ? (
                <div className="space-y-2">
                  <Label>HTTP 代理地址</Label>
                  <Input type="url" value={app.telegram.proxyUrl} onChange={(event) => app.updateTelegram({ proxyUrl: event.target.value })} placeholder="例如：http://127.0.0.1:7890" />
                </div>
              ) : null}
              <div className="space-y-2">
                <Label>Bot Token</Label>
                <Input type="password" value={app.telegram.token} onChange={(event) => app.updateTelegram({ token: event.target.value })} placeholder="粘贴 BotFather 生成的 Bot Token" autoComplete="off" />
              </div>
              <Button className="w-full" type="submit" disabled={app.telegramRuntime.pending}>
                {app.telegramRuntime.running ? <Square /> : <Radio />}
                {app.telegramRuntime.pending ? '处理中…' : app.telegramRuntime.running ? '停止监听' : '开始监听'}
              </Button>
            </form>
            {app.hosted ? <p className="mt-3 text-sm text-muted-foreground">托管模式使用 Telegram webhook，不能长轮询。Cloudflare Workers 没有 ffmpeg，sticker 和 WebM 会跳过；图片会按原图上传后打印。</p> : null}
            <p className="mt-3 text-sm text-muted-foreground">最近事件：{app.telegramRuntime.last}</p>
            {app.telegramRuntime.running ? <p className="mt-2 text-sm text-muted-foreground">监听进行中。修改限流或回复文案后，需要重新开始监听才会生效。</p> : null}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader>
          <CardDescription>规则</CardDescription>
          <CardTitle>回复与限制</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>单个用户每分钟最多打印任务</Label><Input type="number" min="0" max="100" value={app.telegram.maxPerMinute} onChange={(event) => app.updateTelegram({ maxPerMinute: event.target.value })} /></div>
            <div className="space-y-2"><Label>单个用户一次最多打印字数</Label><Input type="number" min="0" value={app.telegram.maxCharsPerTask} onChange={(event) => app.updateTelegram({ maxCharsPerTask: event.target.value })} /></div>
            <div className="space-y-2"><Label>限流统计窗口（分钟）</Label><Input type="number" min="1" max="1440" value={app.telegram.rateLimitStrikeWindowMinutes} onChange={(event) => app.updateTelegram({ rateLimitStrikeWindowMinutes: event.target.value })} /></div>
            <div className="space-y-2"><Label>第 1 次封禁分钟数</Label><Input type="number" min="0" value={penalties[0]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [event.target.value, penalties[1], penalties[2]] })} /></div>
            <div className="space-y-2"><Label>第 2 次封禁分钟数</Label><Input type="number" min="0" value={penalties[1]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [penalties[0], event.target.value, penalties[2]] })} /></div>
            <div className="space-y-2"><Label>第 3 次封禁分钟数</Label><Input type="number" min="0" value={penalties[2]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [penalties[0], penalties[1], event.target.value] })} /></div>
          </div>
          <SwitchRow checked={app.telegram.rateLimitBlacklistOnThird} onCheckedChange={(checked) => app.updateTelegram({ rateLimitBlacklistOnThird: checked })} label="第三次触发后永久拉黑" />
          <div className="space-y-2"><Label>管理员 Telegram user_id</Label><Input value={adminValue} onChange={(event) => app.updateTelegram({ adminUserIds: event.target.value })} placeholder="例如：123456789，可用逗号分隔多个 ID" /></div>
          <SwitchRow checked={app.telegram.stickerEnabled} onCheckedChange={(checked) => app.updateTelegram({ stickerEnabled: checked })} label="允许打印 WebP sticker" />
          <SwitchRow checked={app.telegram.webmStickerEnabled} onCheckedChange={(checked) => app.updateTelegram({ webmStickerEnabled: checked })} label="允许打印 WebM sticker" />
          <div className="space-y-2">
            <Label>WebM sticker 打印帧</Label>
            <Select value={app.telegram.webmStickerFrame} onValueChange={(value) => app.updateTelegram({ webmStickerFrame: value })}>
              <SelectTrigger aria-label="WebM sticker 打印帧"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="first">第一帧</SelectItem>
                <SelectItem value="second">第二帧</SelectItem>
                <SelectItem value="penultimate">倒数第二帧（默认）</SelectItem>
                <SelectItem value="last">最后一帧</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <SwitchRow checked={app.telegram.photoEnabled} onCheckedChange={(checked) => app.updateTelegram({ photoEnabled: checked })} label="允许打印图片消息" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>开始打印时回复</Label><Input value={app.telegram.reply_printing} maxLength={500} onChange={(event) => app.updateTelegram({ reply_printing: event.target.value })} /></div>
            <div className="space-y-2"><Label>打印成功时回复</Label><Input value={app.telegram.reply_printed} maxLength={500} onChange={(event) => app.updateTelegram({ reply_printed: event.target.value })} /></div>
            <div className="space-y-2"><Label>打印失败时回复</Label><Input value={app.telegram.reply_print_failed} maxLength={500} onChange={(event) => app.updateTelegram({ reply_print_failed: event.target.value })} /></div>
            <div className="space-y-2"><Label>不支持的消息回复</Label><Input value={app.telegram.reply_unsupported} maxLength={500} onChange={(event) => app.updateTelegram({ reply_unsupported: event.target.value })} /></div>
            <div className="space-y-2"><Label>超过频率限制时回复</Label><Input value={app.telegram.reply_rate_limited} maxLength={500} onChange={(event) => app.updateTelegram({ reply_rate_limited: event.target.value })} /></div>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-5">
        <CardHeader>
          <CardDescription>黑名单</CardDescription>
          <CardTitle>黑名单管理</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {app.blacklist.length === 0 ? <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">暂无封禁用户。</p> : app.blacklist.map((entry) => (
            <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-3" key={entry.userId}>
              <div>
                <strong>{entry.name || '未知用户'}{entry.username ? `（${entry.username.startsWith('@') ? entry.username : `@${entry.username}`}）` : ''}</strong>
                <p className="text-sm text-muted-foreground">{formatUntil(entry.blockedUntil)}，{entry.reason || '多次触发频率限制'}</p>
              </div>
              <Button variant="secondary" type="button" onClick={() => app.removeBlacklistUser(entry.userId)}>解除</Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="mt-5">
        <CardHeader className="flex-row items-start justify-between">
          <div>
            <CardDescription>日志</CardDescription>
            <CardTitle>日志输出台</CardTitle>
          </div>
          <Button variant="outline" size="sm" type="button" onClick={app.clearLogs}>清空日志</Button>
        </CardHeader>
        <CardContent>
          <div className="max-h-80 space-y-2 overflow-auto">
            {app.telegramRuntime.logs.length === 0 ? <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">监听启动后，这里会显示收到的消息、过滤结果、打印状态和回复状态。</p> : app.telegramRuntime.logs.slice().reverse().map((log, index) => (
              <div className="grid gap-1 rounded-md border px-3 py-2 text-sm sm:grid-cols-[auto_auto_minmax(0,1fr)]" key={`${log.time}-${index}`}>
                <span className="font-mono text-xs text-muted-foreground">{new Date(log.time).toLocaleTimeString('zh-CN', { hour12: false })}</span>
                <strong>{log.type}</strong>
                <span>{log.message}</span>
                {log.detail ? <em className="text-muted-foreground sm:col-span-3">{log.detail}</em> : null}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
