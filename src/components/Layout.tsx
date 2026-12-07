import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  FlaskConical,
  Home,
  Moon,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { useProgress } from '../hooks/useProgress';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { progress, toggleTheme } = useProgress();
  const location = useLocation();
  const navigate = useNavigate();

  const isSimPage = location.pathname.startsWith('/sim/');

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
      isActive
        ? 'text-blue-600 dark:text-blue-400 border-blue-600 dark:border-blue-400'
        : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line brand wordmark */}
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            BhoutoLab
          </Link>

          {/* Zone 2: 4 concise single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7"
          >
            <NavLink to="/" end className={navLinkClass}>
              হোম
            </NavLink>
            <NavLink to="/labs" className={navLinkClass}>
              সিমুলেশন
            </NavLink>
            <NavLink to="/formulas" className={navLinkClass}>
              সূত্রসমূহ
            </NavLink>
            <NavLink to="/progress" className={navLinkClass}>
              অগ্রগতি
            </NavLink>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate(isSimPage ? '/labs' : '/sim/projectile-motion')}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs sm:text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSimPage ? 'সব ল্যাব' : 'ল্যাব শুরু করুন'}
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 pb-20 md:pb-10">{children}</main>

      {/* Quiet footer (desktop & bottom of scroll) */}
      <footer className="hidden md:block border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-200">BhoutoLab</span>
            <span aria-hidden="true">·</span>
            <span>পদার্থবিজ্ঞান প্রথম পত্র (Physics 1st Paper)</span>
            <span aria-hidden="true">·</span>
            <span>১২টি ইন্টারঅ্যাক্টিভ সিমুলেশন</span>
          </div>
          <div className="flex items-center gap-3">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {progress.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>লাইট মোড</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>ডার্ক মোড</span>
                </>
              )}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <Home className="w-5 h-5" />
            <span>হোম</span>
          </NavLink>
          <NavLink
            to="/labs"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isActive || isSimPage
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <FlaskConical className="w-5 h-5" />
            <span>সিমুলেশন</span>
          </NavLink>
          <NavLink
            to="/formulas"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <BookOpen className="w-5 h-5" />
            <span>সূত্র</span>
          </NavLink>
          <NavLink
            to="/progress"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <TrendingUp className="w-5 h-5" />
            <span>অগ্রগতি</span>
          </NavLink>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
    <Compass className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-500" />
    <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
      {title}
    </h3>
    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
      {description}
    </p>
    {actionLabel && onAction ? (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
      >
        {actionLabel}
      </button>
    ) : null}
  </div>
);
