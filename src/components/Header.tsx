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
          className="motion-press text-base md:text-lg font-bold tracking-tight text-[#7c560b] dark:text-[#f0cc6e] whitespace-nowrap shrink-0 hover:opacity-85"
        >
          {lang === 'ar' ? 'الذهبي للوساطة المالية' : 'Al-Thahabi Escrow'}
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => setScreen('market')}
            className={`welcome-motion-btn motion-press whitespace-nowrap shrink-0 px-3.5 py-1.5 rounded-full border-b-2 inline-flex items-center hover:scale-105 ${
              screen === 'market'
                ? 'border-[#b5810f] bg-amber-50/80 dark:bg-amber-950/40 font-semibold'
                : 'border-transparent hover:bg-amber-50/60 dark:hover:bg-stone-800/60'
            }`}
          >
            <span className="welcome-motion-float inline-flex items-center">
              <span className="welcome-motion-text bg-gradient-to-r from-[#7c560b] via-[#c4921e] to-[#7c560b] dark:from-[#f0cc6e] dark:via-[#d4a235] dark:to-[#f0cc6e] bg-clip-text text-transparent font-bold">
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
                  ? 'border-[#b5810f] text-slate-900 dark:text-white font-semibold'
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
                  ? 'border-[#b5810f] text-slate-900 dark:text-white font-semibold'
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
                  ? 'border-[#b5810f] text-slate-900 dark:text-white font-semibold'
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
              className="motion-press min-h-[40px] px-4 py-2 rounded-lg bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold hover:bg-[#634408] dark:hover:bg-[#e2b346] hover:-translate-y-0.5 whitespace-nowrap shrink-0"
            >
              + {tr('طلب تعميد', lang)}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setScreen('auth')}
              className="motion-press min-h-[40px] px-4 py-2 rounded-lg bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold hover:bg-[#634408] dark:hover:bg-[#e2b346] hover:-translate-y-0.5 whitespace-nowrap shrink-0"
            >
              {tr('دخول', lang)}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
