import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Braces, FileText, Moon, Printer, Radio, Settings, Sun } from 'lucide-react';
import NoticeBanner from './components/NoticeBanner.jsx';
import { Button } from './components/ui/button.jsx';
import { Toaster } from './components/ui/sonner.jsx';
import { usePrinterApp } from './hooks/usePrinterApp.js';
import { cn } from './lib/utils.js';
import ListenView from './views/ListenView.jsx';
import PrintView from './views/PrintView.jsx';
import SettingsView from './views/SettingsView.jsx';

const NAV = [
  { to: '/', label: '打印', icon: FileText, end: true },
  { to: '/listen', label: '监听', icon: Radio },
  { to: '/developer', label: '开发者', icon: Braces },
  { to: '/settings', label: '设置', icon: Settings },
];

function navClass({ isActive }) {
  return cn(
    'flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
    isActive && 'bg-accent text-foreground',
  );
}

export default function App() {
  const app = usePrinterApp();
  const location = useLocation();
  const developerMode = location.pathname === '/developer';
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

  const serverLabel = app.serverOnline === false
    ? (app.hosted ? '服务不可用' : '本地服务未连接')
    : '';

  return (
    <div className="min-h-dvh bg-background text-foreground md:grid md:grid-cols-[220px_minmax(0,1fr)]">
      <a className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-foreground focus:px-3 focus:py-2 focus:text-background" href="#main">跳到主要内容</a>
      <aside className="hidden border-r md:sticky md:top-0 md:flex md:h-dvh md:flex-col">
        <div className="flex items-center gap-2 px-4 py-5">
          <Printer className="h-4 w-4" />
          <p className="text-sm font-medium">小票机</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-2" aria-label="功能导航">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {item.to === '/listen' && (app.telegramRuntime.status === 'active' || app.telegramRuntime.status === 'retrying') ? <i className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" /> : null}
              </NavLink>
            );
          })}
        </nav>
        <div className="space-y-3 px-4 py-4">
          {serverLabel ? <p className="text-xs text-destructive">{serverLabel}</p> : null}
          <Button variant="ghost" size="sm" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}>
            {theme === 'dark' ? <Sun /> : <Moon />}
            {theme === 'dark' ? '浅色' : '深色'}
          </Button>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col pb-28 md:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/90 px-4 py-3 backdrop-blur md:hidden">
          <span className="text-sm font-medium">小票机</span>
          <Button variant="ghost" size="icon" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}>
            {theme === 'dark' ? <Sun /> : <Moon />}
          </Button>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8">
          {app.serverOnline === false ? <p className="mb-4 text-sm text-destructive">{app.hosted ? '服务暂时不可用，请刷新或重新登录。' : '本地服务未连接。请先运行 node start-local.js。'}</p> : null}
          <NoticeBanner notice={app.noticeState} />
          <Routes>
            <Route path="/" element={<PrintView app={app} developerMode={false} />} />
            <Route path="/developer" element={<PrintView app={app} developerMode />} />
            <Route path="/listen" element={<ListenView app={app} />} />
            <Route path="/settings" element={<SettingsView app={app} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-background md:hidden" aria-label="功能导航">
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
