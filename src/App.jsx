import { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Braces, FileText, Moon, Printer, Radio, Settings, Sun } from 'lucide-react';
import NoticeBanner from './components/NoticeBanner.jsx';
import { Button } from './components/ui/button.jsx';
import { Skeleton } from './components/ui/skeleton.jsx';
import { Toaster } from './components/ui/sonner.jsx';
import { usePrinterApp } from './hooks/usePrinterApp.js';
import { cn } from './lib/utils.js';
import ListenView from './views/ListenView.jsx';
import PrintView from './views/PrintView.jsx';
import SettingsView from './views/SettingsView.jsx';

const NAV = [
  { to: '/', label: '打印', icon: FileText, end: true },
  { to: '/listen', label: '消息监听', icon: Radio },
  { to: '/developer', label: '开发者', icon: Braces },
  { to: '/settings', label: '设置', icon: Settings },
];

function navClass({ isActive }) {
  return cn(
    'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
    isActive && 'bg-accent text-foreground',
  );
}

export default function App() {
  const app = usePrinterApp();
  const location = useLocation();
  const developerMode = location.pathname === '/developer';
  const previousPath = useRef(null);
  const [theme, setTheme] = useState(() => document.documentElement.classList.contains('dark') ? 'dark' : 'light');

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    document.documentElement.classList.toggle('dark', next === 'dark');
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
    <div className="min-h-dvh bg-background text-foreground md:grid md:grid-cols-[240px_minmax(0,1fr)]">
      <a className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-foreground focus:px-3 focus:py-2 focus:text-background" href="#main">跳到主要内容</a>
      <aside className="hidden border-r bg-card md:sticky md:top-0 md:flex md:h-dvh md:flex-col">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Printer className="h-4 w-4" /></div>
          <div>
            <p className="text-xs text-muted-foreground">微信小票机</p>
            <p className="text-sm font-semibold">小票机打印台</p>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="功能导航">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {item.to === '/listen' && (app.telegramRuntime.status === 'active' || app.telegramRuntime.status === 'retrying') ? <i className="ml-auto h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" /> : null}
              </NavLink>
            );
          })}
        </nav>
        <div className="space-y-3 border-t px-4 py-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className={cn('h-2 w-2 rounded-full bg-muted-foreground', app.serverOnline && 'bg-emerald-500', app.serverOnline === false && 'bg-destructive')} />
            <span>{serverLabel}</span>
          </div>
          {telegramLabel ? <p>{telegramLabel}</p> : null}
          <Button variant="outline" size="sm" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}>
            {theme === 'dark' ? <Sun /> : <Moon />}
            {theme === 'dark' ? '浅色' : '深色'}
          </Button>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col pb-28 md:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/90 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground"><Printer className="h-4 w-4" /></div>
            <span className="text-sm font-semibold">小票机打印台</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn('h-2 w-2 rounded-full bg-muted-foreground', app.serverOnline && 'bg-emerald-500', app.serverOnline === false && 'bg-destructive')} aria-hidden="true" />
            <span className="sr-only">{serverLabel}</span>
            <Button variant="ghost" size="icon" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}>
              {theme === 'dark' ? <Sun /> : <Moon />}
            </Button>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {app.serverOnline === null ? (
            <div className="mb-4 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : null}
          {app.serverOnline === false ? <p className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{app.hosted ? '托管服务暂时不可用。请刷新页面或重新登录。' : '本地服务未连接。请先运行 node start-local.js。'}</p> : null}
          <NoticeBanner notice={app.noticeState} />
          <Routes>
            <Route path="/" element={<PrintView app={app} developerMode={false} />} />
            <Route path="/developer" element={<PrintView app={app} developerMode />} />
            <Route path="/listen" element={<ListenView app={app} />} />
            <Route path="/settings" element={<SettingsView app={app} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <footer className="mx-auto w-full max-w-6xl px-4 pb-4 text-xs text-muted-foreground">{app.hosted ? '托管服务 · 打印接口由 Cloudflare Worker 转发 · 58 mm 热敏小票' : '本地服务 · 打印接口由本机转发 · 58 mm 热敏小票'}</footer>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-card md:hidden" aria-label="功能导航">
        {NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => cn('flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground', isActive && 'text-foreground')}>
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
      <Toaster theme={theme} />
    </div>
  );
}
