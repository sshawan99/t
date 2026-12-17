import { useState } from 'react';
import {
  Check,
  Clock,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminTab,
  Deal,
  FirebaseAdminSession,
  Lang,
  Moderator,
  ServiceAd,
  UserAccount,
} from '../types/escrow';
import { tr } from '../i18n/translations';
import {
  ADMIN_EMAIL,
  ADMIN_PHONE,
  calcRefundAmounts,
  calcReleaseAmounts,
  formatMoney,
} from '../utils/escrowLogic';
import { AdStatusTag, DealStatusTag } from './StatusTag';

interface AdminDashboardProps {
  deals: Deal[];
  ads: ServiceAd[];
  mods: Moderator[];
  users: Record<string, UserAccount>;
  platformFees: number;
  firebaseAdmin: FirebaseAdminSession | null;
  activeTab: AdminTab;
  setActiveTab: (t: AdminTab) => void;
  lang: Lang;
  onApproveDeal: (dealId: number, approve: boolean) => Promise<void>;
  onReleaseDeal: (dealId: number) => void;
  onRefundDeal: (dealId: number) => Promise<void>;
  onModerateAd: (adId: number, status: 'ok' | 'no') => Promise<void>;
  onOpenAddMod: () => void;
  onRemoveModerator: (phone: string) => Promise<void>;
  onOpenChatDeal: (deal: Deal) => void;
}

export function AdminDashboard({
  deals,
  ads,
  mods,
  users,
  platformFees,
  firebaseAdmin,
  activeTab,
  setActiveTab,
  lang,
  onApproveDeal,
  onReleaseDeal,
  onRefundDeal,
  onModerateAd,
  onOpenAddMod,
  onRemoveModerator,
  onOpenChatDeal,
}: AdminDashboardProps) {
  const [dealFilter, setDealFilter] = useState<string>('all');

  const pendingDeals = deals.filter((d) => !d.approved && d.status === 'new');
  const pendingAds = ads.filter((a) => a.status === 'pending');
  const disputedDeals = deals.filter((d) => d.status === 'disputed');

  const filteredDeals = deals.filter((d) => (dealFilter === 'all' ? true : d.status === dealFilter));
  const memberAccounts = Object.values(users);

  const tabs: { id: AdminTab; label: string; badge?: number }[] = [
    {
      id: 'approvals',
      label: lang === 'ar' ? 'بانتظار الاعتماد' : 'Approvals',
      badge: pendingDeals.length + pendingAds.length,
    },
    { id: 'deals', label: lang === 'ar' ? 'التعميدات والنزاعات' : 'Deals & Disputes', badge: disputedDeals.length },
    { id: 'ads', label: lang === 'ar' ? 'الإعلانات' : 'Listings' },
    { id: 'mods', label: lang === 'ar' ? 'فرع المشرفين' : 'Moderators Branch', badge: mods.length },
    { id: 'users', label: lang === 'ar' ? 'الأعضاء' : 'Members' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Admin Header & KPI Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#0f766e]" />
              <span className="font-semibold text-[#0f766e] dark:text-teal-400">
                {tr('لوحة الإدارة', lang)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                <Mail className="w-3.5 h-3.5" />
                {firebaseAdmin?.email || ADMIN_EMAIL}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                <Phone className="w-3.5 h-3.5" />
                {ADMIN_PHONE}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'إدارة المنصة والفروع' : 'Platform & Branch Governance'}
            </h1>
          </div>

          <button
            type="button"
            onClick={onOpenAddMod}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#12304a] dark:bg-sky-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{tr('إضافة مشرف', lang)}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60">
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'إيرادات الرسوم والضريبة' : 'Platform Fees & VAT'}
            </span>
            <span className="text-lg font-bold text-[#12304a] dark:text-sky-400 tabular-nums">
              {formatMoney(platformFees, lang)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60">
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'تعميدات بانتظار الاعتماد' : 'Pending Approvals'}
            </span>
            <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {pendingDeals.length}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60">
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'النزاعات المفتوحة' : 'Open Disputes'}
            </span>
            <span className="text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              {disputedDeals.length}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60">
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'أعضاء فرع المشرفين' : 'Moderators'}
            </span>
            <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {mods.length}
            </span>
          </div>
        </div>
      </section>

      {/* Admin Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border inline-flex items-center gap-2 ${
                active
                  ? 'bg-[#12304a] dark:bg-sky-600 border-[#12304a] dark:border-sky-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span className="text-[11px] tabular-nums opacity-85">({tab.badge})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab: Approvals */}
      {activeTab === 'approvals' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'طلبات التعميد الجديدة' : 'Pending Escrow Requests'}
            </h2>
            {pendingDeals.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                {lang === 'ar' ? 'لا توجد طلبات تعميد بانتظار الاعتماد.' : 'No pending deal approvals.'}
              </div>
            ) : (
              pendingDeals.map((d) => (
                <article
                  key={d.id}
                  className="motion-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md hover:shadow-slate-900/5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 font-mono">
                        #{d.orderNo} · {d.req} → {d.prov}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{d.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{d.desc}</p>
                    </div>
                    <span className="text-sm font-bold text-[#12304a] dark:text-sky-400 tabular-nums shrink-0">
                      {formatMoney(d.amount, lang)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onApproveDeal(d.id, true)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('اعتماد', lang)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onApproveDeal(d.id, false)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{tr('رفض', lang)}</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'إعلانات الخدمات الجديدة' : 'Pending Service Listings'}
            </h2>
            {pendingAds.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                {lang === 'ar' ? 'لا توجد إعلانات بانتظار المراجعة.' : 'No pending listings.'}
              </div>
            ) : (
              pendingAds.map((ad) => (
                <article
                  key={ad.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {tr(ad.cat, lang)} · {ad.name}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{ad.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{ad.desc}</p>
                    </div>
                    <span className="text-sm font-bold text-[#12304a] dark:text-sky-400 tabular-nums shrink-0">
                      {formatMoney(ad.price, lang)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onModerateAd(ad.id, 'ok')}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('اعتماد', lang)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onModerateAd(ad.id, 'no')}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{tr('رفض', lang)}</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        </div>
      )}

      {/* Tab: Deals & Disputes */}
      {activeTab === 'deals' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { k: 'all', l: tr('الكل', lang) },
              { k: 'new', l: lang === 'ar' ? 'جديد' : 'New' },
              { k: 'funded', l: tr('محجوز بالضمان', lang) },
              { k: 'delivered', l: tr('تم التسليم', lang) },
              { k: 'disputed', l: tr('متنازع عليه', lang) },
              { k: 'released', l: tr('مكتمل ومفرج', lang) },
              { k: 'cancelled', l: tr('ملغي', lang) },
            ].map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setDealFilter(f.k)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium ${
                  dealFilter === f.k
                    ? 'bg-[#12304a] dark:bg-sky-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f.l}
              </button>
            ))}
          </div>

          {filteredDeals.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
              {lang === 'ar' ? 'لا توجد تعميدات في هذا التصنيف.' : 'No deals match this filter.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDeals.map((d) => {
                const rel = calcReleaseAmounts(d.amount);
                const ref = calcRefundAmounts(d.amount);
                const canResolve = d.status === 'funded' || d.status === 'delivered' || d.status === 'disputed';
                return (
                  <article
                    key={d.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500 font-mono">
                          #{d.orderNo} · {d.req} → {d.prov}
                        </p>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{d.title}</h3>
                      </div>
                      <div className="flex items-center gap-3">
                        <DealStatusTag status={d.status} approved={d.approved} lang={lang} />
                        <span className="text-base font-bold text-[#12304a] dark:text-sky-400 tabular-nums">
                          {formatMoney(d.amount, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      {!d.approved && d.status === 'new' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void onApproveDeal(d.id, true)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                          >
                            {tr('اعتماد', lang)}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onApproveDeal(d.id, false)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                          >
                            {tr('رفض', lang)}
                          </button>
                        </>
                      )}

                      {canResolve && (
                        <>
                          <button
                            type="button"
                            onClick={() => onReleaseDeal(d.id)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                          >
                            {lang === 'ar'
                              ? `تحرير لمقدم الخدمة (${formatMoney(rel.providerReceives, lang)} كامل)`
                              : `Release Full (${formatMoney(rel.providerReceives, lang)})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRefundDeal(d.id)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                          >
                            {lang === 'ar'
                              ? `إرجاع لطالب الخدمة (${formatMoney(ref.requesterRefund, lang)} بعد خصم ${formatMoney(ref.platformFeeTotal, lang)})`
                              : `Refund Minus Fee (${formatMoney(ref.requesterRefund, lang)})`}
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenChatDeal(d)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{tr('المحادثة', lang)}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab: Ads */}
      {activeTab === 'ads' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ads.map((ad) => (
            <article
              key={ad.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">
                    {tr(ad.cat, lang)} · {ad.name} · <span className="font-mono">{ad.phone}</span>
                  </p>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{ad.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{ad.desc}</p>
                </div>
                <AdStatusTag status={ad.status} lang={lang} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-sm font-bold text-[#12304a] dark:text-sky-400 tabular-nums">
                  {formatMoney(ad.price, lang)}
                </span>
                <div className="flex items-center gap-2">
                  {ad.status !== 'ok' && (
                    <button
                      type="button"
                      onClick={() => void onModerateAd(ad.id, 'ok')}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      {tr('اعتماد', lang)}
                    </button>
                  )}
                  {ad.status !== 'no' && (
                    <button
                      type="button"
                      onClick={() => void onModerateAd(ad.id, 'no')}
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                    >
                      {tr('رفض', lang)}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Tab: Moderators Branch */}
      {activeTab === 'mods' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {tr('فرع المشرفين', lang)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'حسابات المشرفين المضافة هنا تكون في وضع المتابعة حتى يتم منحها الصلاحيات من قِبل الإدارة لاحقاً.'
                  : 'Added moderators remain in view-only monitoring until specific permissions are granted later.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddMod}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0f766e] text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('إضافة مشرف', lang)}</span>
            </button>
          </div>

          {mods.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              {lang === 'ar' ? 'لا يوجد مشرفون مضافون في فرع المشرفين حالياً.' : 'No moderators added yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {mods.map((m) => (
                <div key={m.phone} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{m.name}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span dir="ltr" className="font-mono">
                        {m.phone}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                        <Clock className="w-3.5 h-3.5" />
                        {m.permissionsNote}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onRemoveModerator(m.phone)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{tr('إزالة', lang)}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab: Members */}
      {activeTab === 'users' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950/70 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-4 py-3 font-medium">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                  <th className="text-start px-4 py-3 font-medium">{lang === 'ar' ? 'الجوال' : 'Phone'}</th>
                  <th className="text-start px-4 py-3 font-medium">{lang === 'ar' ? 'الفرع' : 'Branch'}</th>
                  <th className="text-end px-4 py-3 font-medium">{lang === 'ar' ? 'التوثيق' : 'Verification'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {memberAccounts.map((u) => {
                  const roleLabel =
                    u.phone === ADMIN_PHONE
                      ? lang === 'ar'
                        ? 'الآدمن الرئيسي'
                        : 'Admin'
                      : mods.some((m) => m.phone === u.phone)
                        ? tr('فرع المشرفين', lang)
                        : tr('فرع طالب الخدمة ومقدم الخدمة', lang);
                  return (
                    <tr key={u.phone} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{u.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300" dir="ltr">
                        {u.phone}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{roleLabel}</td>
                      <td className="px-4 py-3 text-end text-xs font-medium text-slate-700 dark:text-slate-300">
                        {u.verified ? (lang === 'ar' ? 'موثق' : 'Verified') : lang === 'ar' ? 'غير موثق' : 'Unverified'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
