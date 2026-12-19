import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  MessageCircle,
  Moon,
  Search,
  ShieldCheck,
  Star,
  Sun,
} from 'lucide-react';
import { Lang, ServiceAd, ThemeMode } from '../types/escrow';
import { tr } from '../i18n/translations';
import {
  CATEGORIES,
  formatMoney,
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_WHATSAPP_INTL,
} from '../utils/escrowLogic';

interface MarketplaceViewProps {
  ads: ServiceAd[];
  lang: Lang;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onStartEscrowForAd: (ad: ServiceAd) => void;
  onNewCustomDeal: () => void;
}

const STAGGER_DELAYS = [
  '[animation-delay:0ms]',
  '[animation-delay:35ms]',
  '[animation-delay:70ms]',
  '[animation-delay:105ms]',
  '[animation-delay:140ms]',
  '[animation-delay:175ms]',
  '[animation-delay:210ms]',
  '[animation-delay:245ms]',
  '[animation-delay:280ms]',
];

export function MarketplaceView({
  ads,
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onStartEscrowForAd,
  onNewCustomDeal,
}: MarketplaceViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('الكل');

  const publishedAds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ads.filter((ad) => {
      if (ad.status !== 'ok') return false;
      if (selectedCat !== 'الكل' && ad.cat !== selectedCat) return false;
      if (!q) return true;
      return (
        ad.title.toLowerCase().includes(q) ||
        ad.desc.toLowerCase().includes(q) ||
        ad.name.toLowerCase().includes(q) ||
        ad.cat.toLowerCase().includes(q)
      );
    });
  }, [ads, search, selectedCat]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Hero Banner & Workspace Utility Bar */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6 motion-enter">
        {/* Subtle breathing ambient background orbs */}
        <div
          aria-hidden="true"
          className="motion-ambient-orb pointer-events-none absolute -top-24 -end-20 w-72 h-72 rounded-full bg-amber-400/20 dark:bg-amber-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="motion-ambient-orb-alt pointer-events-none absolute -bottom-24 -start-16 w-64 h-64 rounded-full bg-yellow-400/20 dark:bg-yellow-500/10 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {tr('اختر الخدمة... مبلغك محفوظ عند المنصة حتى تعتمد التسليم.', lang)}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'ar'
                ? 'منصة وساطة مالية آمنة. عند التحرير يستلم مقدم الخدمة المبلغ كاملاً وتُخصم الرسوم والضريبة للمنصة، وعند الإرجاع يُرد لطالب الخدمة المبلغ بعد خصم الرسوم والضريبة للمنصة.'
                : 'Trusted escrow protection. On release, the provider receives 100% of the service amount; on refund, the requester receives their payment minus platform fee & VAT.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onNewCustomDeal}
              className="motion-press min-h-[44px] px-5 py-2.5 rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-sm font-semibold hover:-translate-y-0.5 hover:shadow-md hover:shadow-amber-900/20 whitespace-nowrap"
            >
              + {tr('طلب تعميد جديد', lang)}
            </button>

            <button
              type="button"
              onClick={onToggleLang}
              aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
              className="motion-press group min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Globe className="w-4 h-4 transition-transform duration-300 group-hover:rotate-12" />
              <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
              className="motion-press group min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 transition-transform duration-300 group-hover:rotate-45" />
              ) : (
                <Moon className="w-4 h-4 transition-transform duration-300 group-hover:-rotate-12" />
              )}
            </button>
          </div>
        </div>

        {/* Search & Category Filter Row */}
        <div className="relative space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="relative max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr('ابحث عن خدمة أو مقدم خدمة...', lang)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 ps-10 pe-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f] transition-shadow duration-150"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => {
              const active = selectedCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`motion-press min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:-translate-y-0.5'
                  }`}
                >
                  {tr(cat, lang)}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Services Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'ar' ? 'الخدمات المعتمدة' : 'Verified Services'}
          </h2>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {publishedAds.length} {lang === 'ar' ? 'خدمة' : 'services'}
          </span>
        </div>

        {publishedAds.length === 0 ? (
          <div className="motion-enter rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'لا توجد خدمات مطابقة لبحثك حالياً.' : 'No matching services found.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedCat('الكل');
              }}
              className="motion-press text-xs font-semibold text-[#8f640d] dark:text-[#e8be5a] hover:underline"
            >
              {lang === 'ar' ? 'إعادة ضبط البحث' : 'Reset filters'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {publishedAds.map((ad, idx) => {
              const delayClass = STAGGER_DELAYS[Math.min(idx, STAGGER_DELAYS.length - 1)];
              return (
                <article
                  key={`${selectedCat}-${ad.id}`}
                  className={`group motion-enter motion-card ${delayClass} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 hover:border-[#b5810f]/45 dark:hover:border-amber-500/45 hover:shadow-lg hover:shadow-amber-950/5 dark:hover:shadow-black/30`}
                >
                  <div className="space-y-2">
                    {/* Zero-pill quiet metadata line */}
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{tr(ad.cat, lang)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ad.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums text-amber-600 dark:text-amber-400 font-medium">
                        <Star className="w-3.5 h-3.5 fill-current transition-transform duration-200 group-hover:scale-110" />
                        {ad.rating.toFixed(1)}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {ad.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {ad.desc}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'تبدأ من' : 'Starts at'}
                      </span>
                      <span className="text-base font-bold text-[#7c560b] dark:text-[#f0cc6e] tabular-nums">
                        {formatMoney(ad.price, lang)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartEscrowForAd(ad)}
                      className="motion-press min-h-[42px] px-4 py-2 rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold hover:bg-[#634408] dark:hover:bg-[#e2b346] hover:scale-[1.02] whitespace-nowrap"
                    >
                      {tr('طلب تعميد', lang)}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Escrow Steps & Direct Support Footer */}
      <section className="motion-enter [animation-delay:160ms] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="group space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a] transition-transform duration-200 group-hover:scale-110" />
            <span>{lang === 'ar' ? '1. حفظ المبلغ بالضمان' : '1. Escrow Deposit'}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {lang === 'ar'
              ? 'تودع قيمة التعميد مع العمولة (35 ر.س حتى 1000 ر.س أو 4% فوق ذلك) + 15% ضريبة على الرسوم.'
              : 'Deposit deal amount plus escrow fee (35 SAR <= 1000 or 4% above) and 15% VAT on the fee.'}
          </p>
        </div>

        <div className="group space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <CheckCircle2 className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a] transition-transform duration-200 group-hover:scale-110" />
            <span>{lang === 'ar' ? '2. التحرير أو الإرجاع' : '2. Release or Refund'}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {lang === 'ar'
              ? 'عند التحرير يستلم مقدم الخدمة المبلغ كاملاً، وعند الإرجاع يُرد لطالب الخدمة المبلغ بعد خصم الرسوم والضريبة للمنصة.'
              : 'Provider receives full amount on release; requester receives payment minus fee & VAT on refund.'}
          </p>
        </div>

        <div className="space-y-2 flex flex-col justify-between">
          <div className="space-y-1">
            <span className="text-sm font-bold text-slate-900 dark:text-white block">
              {tr('رقم الإدارة', lang)}: <span dir="ltr" className="font-mono">{SUPPORT_PHONE_DISPLAY}</span>
            </span>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'للتعميد السريع أو الاستفسار المباشر' : 'For direct admin support'}
            </p>
          </div>
          <a
            href={`https://wa.me/${SUPPORT_WHATSAPP_INTL}`}
            target="_blank"
            rel="noopener noreferrer"
            className="motion-press min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:-translate-y-0.5 hover:opacity-95"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{tr('مباشر بدون وسيط؟ تواصل واتساب', lang)}</span>
          </a>
        </div>
      </section>
    </div>
  );
}
