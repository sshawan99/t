import { AppScreen, BranchRole, Lang } from '../types/escrow';
import { tr } from '../i18n/translations';

interface HeaderProps {
  screen: AppScreen;
  setScreen: (s: AppScreen) => void;
  isLoggedIn: boolean;
  branchRole: BranchRole;
  lang: Lang;
  onNewDeal: () => void;
  onLogout: () => void;
}

export function Header({
  screen,
  setScreen,
  isLoggedIn,
  branchRole,
  lang,
  onNewDeal,
  onLogout,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-14 md:h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element Brand wordmark */}
        <button
          type="button"
          onClick={() => setScreen('market')}
          className="motion-press text-base md:text-lg font-bold tracking-tight text-[#12304a] dark:text-sky-400 whitespace-nowrap shrink-0 hover:opacity-85"
        >
          {tr('إنجاز للتعميد', lang)}
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => setScreen('market')}
            className={`welcome-motion-btn motion-press whitespace-nowrap shrink-0 px-3.5 py-1.5 rounded-full border-b-2 inline-flex items-center hover:scale-105 ${
              screen === 'market'
                ? 'border-[#0f766e] bg-teal-50/70 dark:bg-teal-950/40 font-semibold'
                : 'border-transparent hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
            }`}
          >
            <span className="welcome-motion-float inline-flex items-center">
              <span className="welcome-motion-text bg-gradient-to-r from-[#12304a] via-[#0f766e] to-[#12304a] dark:from-sky-300 dark:via-teal-300 dark:to-sky-300 bg-clip-text text-transparent font-bold">
                {lang === 'ar' ? 'حياك الله, نورت' : 'Welcome!'}
              </span>
            </span>
          </button>

          {isLoggedIn && branchRole === 'member' && (
            <button
              type="button"
              onClick={() => setScreen('dash')}
              className={`motion-press whitespace-nowrap shrink-0 py-1 border-b-2 ${
                screen === 'dash'
                  ? 'border-[#0f766e] text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('لوحتي', lang)}
            </button>
          )}

          {isLoggedIn && branchRole === 'moderator' && (
            <button
              type="button"
              onClick={() => setScreen('mod')}
              className={`motion-press whitespace-nowrap shrink-0 py-1 border-b-2 ${
                screen === 'mod'
                  ? 'border-[#0f766e] text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('فرع المشرفين', lang)}
            </button>
          )}

          {isLoggedIn && branchRole === 'admin' && (
            <button
              type="button"
              onClick={() => setScreen('admin')}
              className={`motion-press whitespace-nowrap shrink-0 py-1 border-b-2 ${
                screen === 'admin'
                  ? 'border-[#0f766e] text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('لوحة الإدارة', lang)}
            </button>
          )}

          {isLoggedIn && (
            <button
              type="button"
              onClick={onLogout}
              className="motion-press whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
            >
              {tr('خروج', lang)}
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action CTA */}
        <div className="flex items-center shrink-0">
          {isLoggedIn ? (
            <button
              type="button"
              onClick={onNewDeal}
              className="motion-press min-h-[40px] px-4 py-2 rounded-lg bg-[#12304a] dark:bg-sky-600 text-white text-xs sm:text-sm font-semibold hover:bg-[#0d2438] dark:hover:bg-sky-500 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
            >
              + {tr('طلب تعميد', lang)}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setScreen('auth')}
              className="motion-press min-h-[40px] px-4 py-2 rounded-lg bg-[#12304a] dark:bg-sky-600 text-white text-xs sm:text-sm font-semibold hover:bg-[#0d2438] dark:hover:bg-sky-500 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
            >
              {tr('دخول', lang)}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
