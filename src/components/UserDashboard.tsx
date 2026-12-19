import { FormEvent, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Lock,
  MessageCircle,
  MessageSquare,
  PlusCircle,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { Deal, Lang, ServiceAd, ThemeMode, UserAccount, UserTab } from '../types/escrow';
import { tr } from '../i18n/translations';
import {
  CATEGORIES,
  formatMoney,
  maskPhone,
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_WHATSAPP_INTL,
  timeLeftLabel,
} from '../utils/escrowLogic';
import { AdStatusTag, DealStatusTag } from './StatusTag';

interface UserDashboardProps {
  user: UserAccount;
  deals: Deal[];
  ads: ServiceAd[];
  users: Record<string, UserAccount>;
  activeTab: UserTab;
  setActiveTab: (t: UserTab) => void;
  lang: Lang;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onOpenNewDeal: () => void;
  onOpenDepositDeal: (deal: Deal) => void;
  onMarkDelivered: (dealId: number) => void;
  onOpenReleaseDeal: (deal: Deal) => void;
  onOpenDisputeDeal: (deal: Deal) => void;
  onOpenChatDeal: (deal: Deal) => void;
  onOpenRateDeal: (deal: Deal) => void;
  onSubmitAd: (input: { cat: string; title: string; desc: string; price: number }) => Promise<{ ok: boolean; error?: string }>;
  onSaveVerification: (nationalId: string, iban: string, bankName: string) => { ok: boolean; error?: string };
  onMarkNotificationsRead: () => void;
  hasCloudSync?: boolean;
}

export function UserDashboard({
  user,
  deals,
  ads,
  users,
  activeTab,
  setActiveTab,
  lang,
  onOpenNewDeal,
  onOpenDepositDeal,
  onMarkDelivered,
  onOpenReleaseDeal,
  onOpenDisputeDeal,
  onOpenChatDeal,
  onOpenRateDeal,
  onSubmitAd,
  onSaveVerification,
  onMarkNotificationsRead,
  hasCloudSync,
}: UserDashboardProps) {
  // Publish listing form (Create-Only, no edits)
  const [adCat, setAdCat] = useState<string>('تصميم');
  const [adTitle, setAdTitle] = useState('');
  const [adDesc, setAdDesc] = useState('');
  const [adPrice, setAdPrice] = useState('');
  const [adError, setAdError] = useState<string | null>(null);
  const [adSubmitting, setAdSubmitting] = useState(false);

  // Verification form
  const [natId, setNatId] = useState(user.nationalId || '');
  const [iban, setIban] = useState(user.iban || '');
  const [bankName, setBankName] = useState(user.bankName || '');
  const [verError, setVerError] = useState<string | null>(null);

  const myDeals = deals.filter(
    (d) => d.req === user.phone || (d.prov === user.phone && Boolean(d.providerAddedToGroup)),
  );
  const myAds = ads.filter((a) => a.phone === user.phone);
  const unreadCount = user.notifications.filter((n) => !n.read).length;

  const handlePublishAd = async (e: FormEvent) => {
    e.preventDefault();
    setAdError(null);
    setAdSubmitting(true);
    try {
      const res = await onSubmitAd({
        cat: adCat,
        title: adTitle,
        desc: adDesc,
        price: Number(adPrice),
      });
      if (!res.ok) {
        setAdError(res.error || 'تعذر نشر الخدمة');
        return;
      }
      setAdTitle('');
      setAdDesc('');
      setAdPrice('');
    } finally {
      setAdSubmitting(false);
    }
  };

  const handleVerifySubmit = (e: FormEvent) => {
    e.preventDefault();
    setVerError(null);
    const res = onSaveVerification(natId, iban, bankName);
    if (!res.ok) {
      setVerError(res.error || 'بيانات غير صحيحة');
    }
  };

  const tabs: { id: UserTab; label: string }[] = [
    { id: 'deals', label: tr('تعميداتي', lang) },
    { id: 'ads', label: tr('نشر خدمة', lang) },
    { id: 'profile', label: tr('حسابي', lang) },
    { id: 'support', label: tr('الدعم الفني', lang) },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Member Branch Header & Wallet Summary */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#8f640d] dark:text-[#e8be5a]">
              {tr('فرع طالب الخدمة ومقدم الخدمة', lang)}
            </span>
            <span aria-hidden="true">·</span>
            <span dir="ltr" className="font-mono">
              {user.phone}
            </span>
            {user.verified && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'حساب موثق' : 'Verified'}
                </span>
              </>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {user.name}
          </h1>
          <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {tr('صلاحيات محدودة: نشر خدمة، تقييم، وطلب تعميد فقط (بدون تعديل)', lang)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenNewDeal}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{tr('طلب تعميد', lang)}</span>
          </button>
        </div>
      </section>

      {/* Section Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'profile' && unreadCount > 0) {
                  onMarkNotificationsRead();
                }
              }}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border inline-flex items-center gap-2 ${
                active
                  ? 'bg-[#7c560b] dark:bg-[#d4a235] border-[#7c560b] dark:border-[#d4a235] text-white dark:text-stone-950'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === 'profile' && unreadCount > 0 && (
                <span className="text-[11px] tabular-nums opacity-90">({unreadCount})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: My Deals */}
      {activeTab === 'deals' && (
        <section className="space-y-4">
          {myDeals.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {lang === 'ar'
                  ? 'لا توجد تعميدات حالياً. يمكنك طلب تعميد جديد لحفظ حقوقك.'
                  : 'No escrow deals yet. Request a new escrow deal to get started.'}
              </p>
              {!hasCloudSync && (
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed max-w-md mx-auto">
                  {lang === 'ar'
                    ? 'إذا أضافتك الإدارة أو أحد العملاء كمقدم خدمة من جهاز آخر، افتح رابط التعميد المرسل لك عبر الواتساب ليظهر التعميد والدردشة داخل حسابك تلقائياً.'
                    : 'If Admin or a client added you as a provider from another device, open the invite link sent via WhatsApp to see the deal and group chat in your account.'}
                </p>
              )}
              <button
                type="button"
                onClick={onOpenNewDeal}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold"
              >
                + {tr('طلب تعميد جديد', lang)}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {myDeals.map((deal) => {
                const isRequester = deal.req === user.phone;
                const isProvider = deal.prov === user.phone;
                const counterpartyPhone = isRequester ? deal.prov : deal.req;
                const counterpartyName = users[counterpartyPhone]?.name || maskPhone(counterpartyPhone);
                const deadlineText = timeLeftLabel(deal, Date.now(), lang);
                const alreadyRated = Boolean(deal.ratings?.some((r) => r.by === user.phone));

                return (
                  <article
                    key={deal.id}
                    className="motion-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md hover:shadow-slate-900/5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                            #{deal.orderNo}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            {isRequester ? (
                              <>
                                <span>{lang === 'ar' ? 'مقدم الخدمة:' : 'Provider:'}</span>
                                <span dir="ltr" className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                  {deal.prov || (lang === 'ar' ? 'غير محدد' : 'Not set')}
                                </span>
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                                    deal.providerAddedToGroup && deal.prov
                                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                                      : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {deal.providerAddedToGroup && deal.prov
                                    ? lang === 'ar'
                                      ? 'مضاف'
                                      : 'Added'
                                    : lang === 'ar'
                                      ? 'لم يضف بعد'
                                      : 'Not added yet'}
                                </span>
                              </>
                            ) : (
                              <>
                                <span>
                                  {lang === 'ar' ? 'طالب الخدمة:' : 'Requester:'} {counterpartyName}
                                </span>
                                <span className="rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.5 text-[10px] font-semibold">
                                  {lang === 'ar' ? 'تمت إضافتك كمقدم خدمة' : 'Added as Provider'}
                                </span>
                              </>
                            )}
                          </span>
                          {deadlineText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{deadlineText}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {deal.title}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {deal.desc}
                        </p>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <DealStatusTag status={deal.status} approved={deal.approved} lang={lang} />
                        <span className="text-lg font-bold text-[#7c560b] dark:text-[#f0cc6e] tabular-nums">
                          {formatMoney(deal.amount, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      {isRequester && deal.approved && deal.status === 'new' && (
                        <button
                          type="button"
                          onClick={() => onOpenDepositDeal(deal)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-xs font-semibold"
                        >
                          {tr('إيداع المبلغ', lang)}
                        </button>
                      )}

                      {isProvider && deal.status === 'funded' && (
                        <button
                          type="button"
                          onClick={() => onMarkDelivered(deal.id)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:opacity-95"
                        >
                          {tr('تحديد كمسلّم', lang)}
                        </button>
                      )}

                      {isRequester &&
                        (deal.status === 'funded' || deal.status === 'delivered') && (
                          <button
                            type="button"
                            onClick={() => onOpenReleaseDeal(deal)}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:opacity-95"
                          >
                            {tr('اعتماد وإفراج', lang)}
                          </button>
                        )}

                      {(deal.status === 'funded' || deal.status === 'delivered') && (
                        <button
                          type="button"
                          onClick={() => onOpenDisputeDeal(deal)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          {tr('فتح نزاع', lang)}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenChatDeal(deal)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{tr('دردشة المجموعة', lang)}</span>
                        <span className="tabular-nums opacity-75">({deal.msgs.length})</span>
                      </button>

                      {isRequester && deal.status === 'released' && !alreadyRated && (
                        <button
                          type="button"
                          onClick={() => onOpenRateDeal(deal)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5"
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>{tr('تقييم', lang)}</span>
                        </button>
                      )}

                      {alreadyRated && (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 px-2">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {lang === 'ar' ? 'تم التقييم' : 'Rated'}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Publish Service (Create-Only, NO edit rights) */}
      {activeTab === 'ads' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handlePublishAd}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 h-fit"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {tr('نشر خدمة', lang)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'انشر خدمتك في السوق. بعد الإرسال تُراجع من الإدارة (لا تتوفر صلاحية تعديل بعد النشر).'
                  : 'Submit a new service listing for Admin review (publish-only, no editing after submission).'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'التصنيف' : 'Category'}
              </label>
              <select
                value={adCat}
                onChange={(e) => setAdCat(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
              >
                {CATEGORIES.filter((c) => c !== 'الكل').map((c) => (
                  <option key={c} value={c}>
                    {tr(c, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'عنوان الخدمة' : 'Service Title'}
              </label>
              <input
                type="text"
                value={adTitle}
                onChange={(e) => setAdTitle(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: تصميم هوية تجارية متكاملة' : 'e.g. Brand identity design'}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'الوصف' : 'Description'}
              </label>
              <textarea
                rows={3}
                value={adDesc}
                onChange={(e) => setAdDesc(e.target.value)}
                placeholder={lang === 'ar' ? 'اشرح تفاصيل الخدمة ومدة التسليم...' : 'Describe scope and delivery timeline...'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'السعر المبدئي (ر.س)' : 'Starting Price (SAR)'}
              </label>
              <input
                type="number"
                dir="ltr"
                min="1"
                value={adPrice}
                onChange={(e) => setAdPrice(e.target.value)}
                placeholder="300"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            {adError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {adError}
              </p>
            )}

            <button
              type="submit"
              disabled={adSubmitting}
              className="w-full min-h-[44px] rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-sm font-semibold hover:opacity-95 disabled:opacity-60"
            >
              {tr('نشر خدمة', lang)}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'خدماتي المنشورة' : 'My Submitted Services'}
            </h3>
            {myAds.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                {lang === 'ar' ? 'لم تنشر أي خدمات بعد.' : 'You have not published any services yet.'}
              </div>
            ) : (
              myAds.map((ad) => (
                <article
                  key={ad.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{tr(ad.cat, lang)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatMoney(ad.price, lang)}</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{ad.title}</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{ad.desc}</p>
                  </div>
                  <AdStatusTag status={ad.status} lang={lang} />
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Profile & Verification */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleVerifySubmit}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {tr('البيانات والتوثيق', lang)}
            </h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {tr('رقم الهوية / الإقامة', lang)}
              </label>
              <input
                type="text"
                dir="ltr"
                value={natId}
                onChange={(e) => setNatId(e.target.value)}
                placeholder="10XXXXXXXX"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {tr('رقم الآيبان السعودي', lang)}
              </label>
              <input
                type="text"
                dir="ltr"
                value={iban}
                onChange={(e) => setIban(e.target.value)}
                placeholder="SA0380000000608010167519"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {tr('اسم البنك', lang)}
              </label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: مصرف الراجحي' : 'e.g. Al Rajhi Bank'}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            {verError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {verError}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-sm font-semibold"
            >
              {tr('حفظ بيانات التحقق', lang)}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a]" />
              <span>{lang === 'ar' ? 'الإشعارات' : 'Notifications'}</span>
            </h2>
            {user.notifications.length === 0 ? (
              <p className="text-sm text-slate-500">
                {lang === 'ar' ? 'لا توجد إشعارات جديدة.' : 'No notifications.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {user.notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-1"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{n.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: Support */}
      {activeTab === 'support' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-w-2xl">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {tr('الدعم الفني', lang)}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {lang === 'ar'
              ? `فريق الإدارة متاح على الرقم ${SUPPORT_PHONE_DISPLAY} للمساعدة في طلبات التعميد أو مراجعة النزاعات.`
              : `Platform Admin is available at ${SUPPORT_PHONE_DISPLAY} for escrow assistance and dispute review.`}
          </p>
          <a
            href={`https://wa.me/${SUPPORT_WHATSAPP_INTL}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 text-white px-5 py-2.5 text-sm font-semibold hover:opacity-95"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{tr('مباشر بدون وسيط؟ تواصل واتساب', lang)}</span>
          </a>
        </section>
      )}
    </div>
  );
}
