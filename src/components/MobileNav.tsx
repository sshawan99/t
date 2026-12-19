import { LayoutGrid, LogIn, LogOut, PlusCircle, Shield, Store, Users } from 'lucide-react';
import { AppScreen, BranchRole, Lang } from '../types/escrow';
import { tr } from '../i18n/translations';

interface MobileNavProps {
  screen: AppScreen;
  setScreen: (s: AppScreen) => void;
  isLoggedIn: boolean;
  branchRole: BranchRole;
  lang: Lang;
  onNewDeal: () => void;
  onLogout: () => void;
}

export function MobileNav({
  screen,
  setScreen,
  isLoggedIn,
  branchRole,
  lang,
  onNewDeal,
  onLogout,
}: MobileNavProps) {
  const accountScreen: AppScreen =
    branchRole === 'admin' ? 'admin' : branchRole === 'moderator' ? 'mod' : 'dash';
  const accountLabel =
    branchRole === 'admin'
      ? tr('لوحة الإدارة', lang)
      : branchRole === 'moderator'
        ? tr('فرع المشرفين', lang)
        : tr('لوحتي', lang);
  const AccountIcon =
    branchRole === 'admin' ? Shield : branchRole === 'moderator' ? Users : LayoutGrid;

  return (
    <nav
      aria-label="التنقل السفلي"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
    >
      <div className="grid grid-cols-4 h-full items-center">
        <button
          type="button"
          onClick={() => setScreen('market')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
            screen === 'market'
              ? 'text-[#8f640d] dark:text-[#e8be5a]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Store className="w-5 h-5" />
          <span>{tr('السوق', lang)}</span>
        </button>

        <button
          type="button"
          onClick={onNewDeal}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#7c560b] dark:text-[#f0cc6e] whitespace-nowrap"
        >
          <PlusCircle className="w-5 h-5" />
          <span>{tr('طلب تعميد', lang)}</span>
        </button>

        {isLoggedIn ? (
          <>
            <button
              type="button"
              onClick={() => setScreen(accountScreen)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                screen === accountScreen
                  ? 'text-[#8f640d] dark:text-[#e8be5a]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <AccountIcon className="w-5 h-5" />
              <span className="truncate max-w-[76px]">{accountLabel}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              <LogOut className="w-5 h-5" />
              <span>{tr('خروج', lang)}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setScreen('auth')}
              className={`min-h-[44px] col-span-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                screen === 'auth'
                  ? 'text-[#8f640d] dark:text-[#e8be5a]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <LogIn className="w-5 h-5" />
              <span>{tr('دخول', lang)}</span>
            </button>
          </>
        )}
      </div>
    </nav>
  );
}
