import { Radio, Square } from 'lucide-react';
import { Link } from 'react-router-dom';

function formatUntil(blockedUntil) {
  if (blockedUntil === null) return '永久';
  const timestamp = Number(blockedUntil);
  return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString('zh-CN') : '未知';
}

export default function ListenView({ app }) {
  const statusLabel = { active: '监听中', retrying: '重试中', error: '异常', idle: '未连接' }[app.telegramRuntime.status] || '未连接';
  const adminValue = Array.isArray(app.telegram.adminUserIds) ? app.telegram.adminUserIds.join(', ') : (app.telegram.adminUserIds || '');
  const penalties = app.telegram.rateLimitPenaltyMinutes || [2, 10, 1440];

  return (
    <>
      <header className="page-intro">
        <div>
          <p className="kicker">消息监听</p>
          <h1>让 Telegram 私聊消息自动变成小票。</h1>
          <p className="lede">只处理私聊文字、图片和已开启的 sticker。设备信息与文本打印共用，不必再填一遍。</p>
        </div>
        <div className={`status-chip ${app.telegramRuntime.status}`}>{statusLabel}</div>
      </header>

      <div className="listen-layout">
        <section className="panel">
          <div className="panel-heading"><div><p className="kicker">共享设备</p><h2>接收设备</h2></div></div>
          <dl className="device-summary">
            <div><dt>设备 SN</dt><dd>{app.device.sn || '未填写'}</dd></div>
            <div><dt>设备 SID</dt><dd>{app.device.sid || '未填写'}</dd></div>
            <div><dt>account_type</dt><dd>{app.device.accountType || '未填写'}</dd></div>
          </dl>
          <p className="help">如需修改，请到<Link to="/">文本打印</Link>更新共享设备。这里不再提供第二套输入框。</p>
        </section>

        <section className="panel">
          <div className="panel-heading"><div><p className="kicker">Telegram</p><h2>消息监听</h2></div><span className={`status-chip ${app.telegramRuntime.status}`}>{statusLabel}</span></div>
          <form onSubmit={(event) => { event.preventDefault(); if (app.telegramRuntime.pending) return; if (app.telegramRuntime.running) app.stopTelegram(); else app.startTelegram(); }}>
            <label className="field"><span>Telegram API 地址</span><input type="url" value={app.telegram.apiBase} onChange={(event) => app.updateTelegram({ apiBase: event.target.value })} /></label>
            <p className="help">支持兼容 Bot API 的镜像。Token 会发送给该服务，请只使用可信地址。</p>
            <label className="switch-row">
              <input type="checkbox" checked={app.telegram.proxyEnabled} onChange={(event) => app.updateTelegram({ proxyEnabled: event.target.checked })} />
              <span>通过 HTTP 代理访问 Telegram</span>
              <em>{app.telegram.proxyEnabled ? '已开启' : '直连'}</em>
            </label>
            {app.telegram.proxyEnabled ? <label className="field"><span>HTTP 代理地址</span><input type="url" value={app.telegram.proxyUrl} onChange={(event) => app.updateTelegram({ proxyUrl: event.target.value })} placeholder="例如：http://127.0.0.1:7890" /></label> : null}
            <label className="field"><span>Bot Token</span><input type="password" value={app.telegram.token} onChange={(event) => app.updateTelegram({ token: event.target.value })} placeholder="粘贴 BotFather 生成的 Bot Token" autoComplete="off" /></label>
            <button className="button primary wide" type="submit" disabled={app.telegramRuntime.pending}>
              {app.telegramRuntime.running ? <Square size={16} /> : <Radio size={16} />}
              {app.telegramRuntime.pending ? '处理中…' : app.telegramRuntime.running ? '停止监听' : '开始监听'}
            </button>
          </form>
          {app.hosted ? <p className="help">托管模式使用 Telegram webhook，不能长轮询。Cloudflare Workers 没有 ffmpeg，sticker 和 WebM 会跳过；图片会按原图上传后打印。</p> : null}
          <p className="help">最近事件：{app.telegramRuntime.last}</p>
          {app.telegramRuntime.running ? <p className="help">监听进行中。修改限流或回复文案后，需要重新开始监听才会生效。</p> : null}
        </section>
      </div>

      <section className="panel">
        <div className="panel-heading"><div><p className="kicker">规则</p><h2>回复与限制</h2></div></div>
        <div className="double-grid">
          <label className="field"><span>单个用户每分钟最多打印任务</span><input type="number" min="0" max="100" value={app.telegram.maxPerMinute} onChange={(event) => app.updateTelegram({ maxPerMinute: event.target.value })} /></label>
          <label className="field"><span>单个用户一次最多打印字数</span><input type="number" min="0" value={app.telegram.maxCharsPerTask} onChange={(event) => app.updateTelegram({ maxCharsPerTask: event.target.value })} /></label>
          <label className="field"><span>限流统计窗口（分钟）</span><input type="number" min="1" max="1440" value={app.telegram.rateLimitStrikeWindowMinutes} onChange={(event) => app.updateTelegram({ rateLimitStrikeWindowMinutes: event.target.value })} /></label>
          <label className="field"><span>第 1 次封禁分钟数</span><input type="number" min="0" value={penalties[0]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [event.target.value, penalties[1], penalties[2]] })} /></label>
          <label className="field"><span>第 2 次封禁分钟数</span><input type="number" min="0" value={penalties[1]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [penalties[0], event.target.value, penalties[2]] })} /></label>
          <label className="field"><span>第 3 次封禁分钟数</span><input type="number" min="0" value={penalties[2]} onChange={(event) => app.updateTelegram({ rateLimitPenaltyMinutes: [penalties[0], penalties[1], event.target.value] })} /></label>
        </div>
        <label className="switch-row"><input type="checkbox" checked={app.telegram.rateLimitBlacklistOnThird} onChange={(event) => app.updateTelegram({ rateLimitBlacklistOnThird: event.target.checked })} /><span>第三次触发后永久拉黑</span></label>
        <label className="field"><span>管理员 Telegram user_id</span><input value={adminValue} onChange={(event) => app.updateTelegram({ adminUserIds: event.target.value })} placeholder="例如：123456789，可用逗号分隔多个 ID" /></label>
        <label className="switch-row"><input type="checkbox" checked={app.telegram.stickerEnabled} onChange={(event) => app.updateTelegram({ stickerEnabled: event.target.checked })} /><span>允许打印 WebP sticker</span></label>
        <label className="switch-row"><input type="checkbox" checked={app.telegram.webmStickerEnabled} onChange={(event) => app.updateTelegram({ webmStickerEnabled: event.target.checked })} /><span>允许打印 WebM sticker</span></label>
        <label className="field compact"><span>WebM sticker 打印帧</span><select value={app.telegram.webmStickerFrame} onChange={(event) => app.updateTelegram({ webmStickerFrame: event.target.value })}><option value="first">第一帧</option><option value="second">第二帧</option><option value="penultimate">倒数第二帧（默认）</option><option value="last">最后一帧</option></select></label>
        <label className="switch-row"><input type="checkbox" checked={app.telegram.photoEnabled} onChange={(event) => app.updateTelegram({ photoEnabled: event.target.checked })} /><span>允许打印图片消息</span></label>
        <div className="double-grid">
          <label className="field"><span>开始打印时回复</span><input value={app.telegram.reply_printing} maxLength={500} onChange={(event) => app.updateTelegram({ reply_printing: event.target.value })} /></label>
          <label className="field"><span>打印成功时回复</span><input value={app.telegram.reply_printed} maxLength={500} onChange={(event) => app.updateTelegram({ reply_printed: event.target.value })} /></label>
          <label className="field"><span>打印失败时回复</span><input value={app.telegram.reply_print_failed} maxLength={500} onChange={(event) => app.updateTelegram({ reply_print_failed: event.target.value })} /></label>
          <label className="field"><span>不支持的消息回复</span><input value={app.telegram.reply_unsupported} maxLength={500} onChange={(event) => app.updateTelegram({ reply_unsupported: event.target.value })} /></label>
          <label className="field"><span>超过频率限制时回复</span><input value={app.telegram.reply_rate_limited} maxLength={500} onChange={(event) => app.updateTelegram({ reply_rate_limited: event.target.value })} /></label>
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><p className="kicker">黑名单</p><h2>黑名单管理</h2></div></div>
        {app.blacklist.length === 0 ? <p className="empty-state">暂无封禁用户。</p> : app.blacklist.map((entry) => (
          <div className="list-row" key={entry.userId}>
            <div>
              <strong>{entry.name || '未知用户'}{entry.username ? `（${entry.username.startsWith('@') ? entry.username : `@${entry.username}`}）` : ''}</strong>
              <p className="help">{formatUntil(entry.blockedUntil)}，{entry.reason || '多次触发频率限制'}</p>
            </div>
            <button className="button secondary" type="button" onClick={() => app.removeBlacklistUser(entry.userId)}>解除</button>
          </div>
        ))}
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div><p className="kicker">日志</p><h2>日志输出台</h2></div>
          <button className="chip-button" type="button" onClick={app.clearLogs}>清空日志</button>
        </div>
        <div className="log-list">
          {app.telegramRuntime.logs.length === 0 ? <p className="empty-state">监听启动后，这里会显示收到的消息、过滤结果、打印状态和回复状态。</p> : app.telegramRuntime.logs.slice().reverse().map((log, index) => (
            <div className={`log-row log-${log.type}`} key={`${log.time}-${index}`}>
              <span>{new Date(log.time).toLocaleTimeString('zh-CN', { hour12: false })}</span>
              <strong>{log.type}</strong>
              <span>{log.message}</span>
              {log.detail ? <em>{log.detail}</em> : null}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
