import { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Braces, FileText, Moon, Printer, Radio, Settings, Sun } from 'lucide-react';
import NoticeBanner from './components/NoticeBanner.jsx';
import { usePrinterApp } from './hooks/usePrinterApp.js';
import ListenView from './views/ListenView.jsx';
import PrintView from './views/PrintView.jsx';
import SettingsView from './views/SettingsView.jsx';

function navClass({ isActive }) {
  return `nav-link${isActive ? ' active' : ''}`;
}

export default function App() {
  const app = usePrinterApp();
  const location = useLocation();
  const developerMode = location.pathname === '/developer';
  const previousPath = useRef(null);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light');

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('wechat-printer.theme', next); } catch { /* ignore */ }
    setTheme(next);
  }

  useEffect(() => {
    if (developerMode) app.enterDeveloperMode();
  }, [developerMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const defaults = {
      '/': ['打印前检查', '请确认设备 SN、SID、account_type 已填写，并确保当前网络可以访问微信支付打印接口。'],
      '/developer': ['开发者模式', '可直接编辑请求 JSON。预览会跟随有效 JSON 更新；格式无效时保留上一份有效预览。'],
      '/listen': ['消息过滤规则', '只打印 Telegram 私聊文字、已开启的图片和 WebP/WebM sticker。群聊、频道和其他类型会被跳过。'],
      '/settings': ['图床与存储', app.hosted ? '托管模式把配置保存在当前浏览器。' : app.storageMode === 'local' ? '当前从本地 config.json 读取配置。' : '当前使用浏览器存储。保存图床设置后才会切换存储位置。'],
    };
    const next = defaults[location.pathname] || defaults['/'];
    const pathChanged = previousPath.current !== location.pathname;
    previousPath.current = location.pathname;
    if (app.noticeState.type === 'error') return;
    if (!pathChanged && app.noticeState.title !== '图床与存储') return;
    app.showNotice('info', next[0], next[1]);
  }, [location.pathname, app.storageMode, app.hosted]); // eslint-disable-line react-hooks/exhaustive-deps

  const serverLabel = app.serverOnline === null
    ? (app.hosted ? '正在检测托管服务' : '正在检测本地服务')
    : app.serverOnline
      ? (app.hosted ? '托管服务已连接' : '本地服务已连接')
      : (app.hosted ? '托管服务未连接' : '本地服务未连接');
  const telegramLabel = app.telegramRuntime.status === 'active' ? 'Telegram 监听中' : app.telegramRuntime.status === 'retrying' ? 'Telegram 重试中' : app.telegramRuntime.status === 'error' ? 'Telegram 监听异常' : '';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">跳到主要内容</a>
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Printer size={18} /></div>
          <div>
            <p className="kicker">微信小票机</p>
            <p className="brand-title">小票机打印台</p>
          </div>
        </div>
        <nav className="topnav" aria-label="功能导航">
          <NavLink to="/" end className={navClass}><FileText size={16} /><span>文本打印</span></NavLink>
          <NavLink to="/listen" className={navClass}><Radio size={16} /><span>消息监听</span>{app.telegramRuntime.status === 'active' || app.telegramRuntime.status === 'retrying' ? <i className="nav-dot" aria-hidden="true" /> : null}</NavLink>
          <NavLink to="/developer" className={navClass}><Braces size={16} /><span>开发者模式</span></NavLink>
          <NavLink to="/settings" className={navClass}><Settings size={16} /><span>设置</span></NavLink>
        </nav>
        <div className="topbar-meta" aria-live="polite">
          <span className={`connection-dot${app.serverOnline ? ' online' : app.serverOnline === false ? ' offline' : ''}`} aria-hidden="true" />
          <span>{serverLabel}</span>
          {telegramLabel ? <><span className="meta-divider" aria-hidden="true" /><span>{telegramLabel}</span></> : null}
          <button className="icon-button theme-toggle" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <main id="main" className="workspace">
        {app.serverOnline === null ? <p className="loading-state">正在读取打印服务状态…</p> : null}
        {app.serverOnline === false ? <p className="error-state">{app.hosted ? '托管服务暂时不可用。请刷新页面或重新登录。' : '本地服务未连接。请先运行 node start-local.js。'}</p> : null}
        <NoticeBanner notice={app.noticeState} />
        <Routes>
          <Route path="/" element={<PrintView app={app} developerMode={false} />} />
          <Route path="/developer" element={<PrintView app={app} developerMode />} />
          <Route path="/listen" element={<ListenView app={app} />} />
          <Route path="/settings" element={<SettingsView app={app} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">{app.hosted ? '托管服务 · 打印接口由 Cloudflare Worker 转发 · 58 mm 热敏小票' : '本地服务 · 打印接口由本机转发 · 58 mm 热敏小票'}</footer>
    </div>
  );
}
